import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

let DatabaseSync = null;
try {
  const mod = await import('node:sqlite');
  DatabaseSync = mod.DatabaseSync || null;
} catch {
  DatabaseSync = null;
}

const WB_HOME = join(homedir(), '.workbuddy');
const DB_PATH = join(WB_HOME, 'workbuddy.db');
const PROJECTS_DIR = join(WB_HOME, 'projects');

const fileIndex = new Map(); // sessionId -> filePath
let lastIndexScan = 0;
const parsedCache = new Map(); // filePath -> { key, data }

function refreshFileIndex(force = false) {
  const now = Date.now();
  if (!force && now - lastIndexScan < 15_000 && fileIndex.size > 0) return;
  lastIndexScan = now;
  try {
    if (!existsSync(PROJECTS_DIR)) return;
    const dirs = readdirSync(PROJECTS_DIR, { withFileTypes: true });
    for (const d of dirs) {
      if (!d.isDirectory()) continue;
      const fullDir = join(PROJECTS_DIR, d.name);
      let entries;
      try {
        entries = readdirSync(fullDir);
      } catch {
        continue;
      }
      for (const name of entries) {
        if (!name.endsWith('.jsonl')) continue;
        const sid = name.slice(0, -6);
        fileIndex.set(sid, join(fullDir, name));
      }
    }
  } catch {
    // Ignore transient fs errors
  }
}

function findSessionFile(sessionId) {
  if (!sessionId) return null;
  let path = fileIndex.get(sessionId);
  if (path && existsSync(path)) return path;
  refreshFileIndex(true);
  path = fileIndex.get(sessionId);
  return path && existsSync(path) ? path : null;
}

function queryDbSession(sessionId) {
  if (!DatabaseSync || !sessionId || !existsSync(DB_PATH)) return null;
  let db;
  try {
    db = new DatabaseSync(DB_PATH, { readOnly: true });
    const sRow = db
      .prepare('SELECT id, title, custom_title, model, thought_level, context_window, updated_at FROM sessions WHERE id = ?')
      .get(sessionId);
    const uRow = db
      .prepare('SELECT used, size, updated_at, credit_json FROM session_usage WHERE session_id = ?')
      .get(sessionId);
    let creditsTotal = null;
    if (uRow?.credit_json) {
      try {
        const obj = JSON.parse(uRow.credit_json);
        if (obj && typeof obj === 'object') {
          let sum = 0;
          let count = 0;
          for (const v of Object.values(obj)) {
            if (typeof v === 'number' && Number.isFinite(v)) {
              sum += v;
              count++;
            }
          }
          if (count > 0) creditsTotal = Math.round(sum * 100) / 100;
        }
      } catch {
        // ignore malformed json
      }
    }
    return {
      title: sRow?.custom_title || sRow?.title || '',
      model: sRow?.model || null,
      thoughtLevel: sRow?.thought_level || null,
      contextWindow: sRow?.context_window || uRow?.size || null,
      used: uRow?.used || null,
      updatedAt: Math.max(sRow?.updated_at || 0, uRow?.updated_at || 0) || null,
      creditsTotal,
    };
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {}
  }
}

function parseJsonlSession(filePath) {
  if (!filePath) return null;
  let stat;
  try {
    stat = statSync(filePath);
  } catch {
    return null;
  }
  const key = `${stat.ino}:${stat.size}:${Math.trunc(stat.mtimeMs)}`;
  const cached = parsedCache.get(filePath);
  if (cached && cached.key === key) return cached.data;

  let raw;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }

  const lines = raw.split(/\r?\n/);
  let contextTokens = 0;
  let usageByCategory = null;
  let lastUsage = null;
  let lastActivityAt = 0;
  let totalInput = 0;
  let totalCacheRead = 0;
  let totalOutput = 0;
  let cacheMissCount = 0;
  let requestCount = 0;
  let lastModel = null;

  let prevStepTs = 0;
  let lastTps = null;
  let lastDurationSec = null;
  const tpsSamples = [];
  let lastUserSendTs = 0;

  for (const line of lines) {
    if (!line || line[0] !== '{') continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const ts = typeof obj.timestamp === 'number' ? obj.timestamp : 0;
    if (ts > lastActivityAt) lastActivityAt = ts;

    const baggage = obj?._meta?.baggage;
    if (typeof baggage === 'string') {
      const m = /workbuddy\.client_send_time=(\d+)/.exec(baggage);
      if (m) {
        const sendTs = Number(m[1]);
        if (sendTs > lastUserSendTs) lastUserSendTs = sendTs;
      }
    }

    if (obj.type === 'message' && obj.role === 'user' && ts > 0) {
      prevStepTs = ts;
    } else if (obj.type === 'function_call_result' && ts > 0) {
      prevStepTs = ts;
    }

    if (obj.providerData && typeof obj.providerData === 'object') {
      const m = obj.providerData.model || obj.providerData.modelId || obj.providerData.modelName;
      if (typeof m === 'string' && m) lastModel = m;
    }

    if (obj.type === 'context-usage') {
      if (typeof obj.contextTokens === 'number' && obj.contextTokens > 0) {
        contextTokens = obj.contextTokens;
      }
      if (obj.usageByCategory && typeof obj.usageByCategory === 'object') {
        usageByCategory = obj.usageByCategory;
      }
    }

    const msg = obj.message;
    if (msg && typeof msg === 'object') {
      if (typeof msg.model === 'string' && msg.model) lastModel = msg.model;
      const u = msg.usage;
      if (u && typeof u === 'object') {
        const inp = Number(u.input_tokens || 0);
        const out = Number(u.output_tokens || 0);
        const cacheRead = Number(u.cache_read_input_tokens || 0);
        if (inp > 0 || out > 0) {
          requestCount++;
          totalInput += inp;
          totalCacheRead += cacheRead;
          totalOutput += out;
          if (inp >= 2000 && cacheRead / inp < 0.1) {
            cacheMissCount++;
          }
          lastUsage = { input: inp, output: out, cacheRead, ts };
          if (inp > 0 && contextTokens === 0) contextTokens = inp;

          const startTs = prevStepTs > 0 && ts > prevStepTs ? prevStepTs : (lastUserSendTs > 0 && ts > lastUserSendTs ? lastUserSendTs : 0);
          if (startTs > 0 && out >= 15) {
            const durSec = (ts - startTs) / 1000;
            if (durSec >= 0.25 && durSec <= 240) {
              const tps = out / durSec;
              if (tps >= 1 && tps <= 400) {
                lastTps = Math.round(tps * 10) / 10;
                lastDurationSec = Math.round(durSec * 10) / 10;
                tpsSamples.push(tps);
              }
            }
          }
          if (ts > 0) prevStepTs = ts;
        }
      }
    }
  }

  if (lastUsage && lastUsage.input > 0 && (!usageByCategory || lastUsage.ts > lastActivityAt - 10_000)) {
    contextTokens = Math.max(contextTokens, lastUsage.input);
  }

  const avgTps = tpsSamples.length
    ? Math.round((tpsSamples.reduce((a, b) => a + b, 0) / tpsSamples.length) * 10) / 10
    : null;

  const data = {
    contextTokens,
    usageByCategory,
    lastUsage,
    totalInput,
    totalCacheRead,
    totalOutput,
    cacheMissCount,
    requestCount,
    lastActivityAt,
    lastTps,
    avgTps,
    lastDurationSec,
    lastModel,
  };

  if (parsedCache.size > 40) {
    const oldest = parsedCache.keys().next().value;
    parsedCache.delete(oldest);
  }
  parsedCache.set(filePath, { key, data });
  return data;
}

export function readSessionTelemetry(sessionId, fallbackMaxTokens = 300000) {
  const dbInfo = queryDbSession(sessionId);
  const filePath = findSessionFile(sessionId);
  const jl = parseJsonlSession(filePath);

  const maxTokens =
    dbInfo?.contextWindow ||
    (fallbackMaxTokens && fallbackMaxTokens > 0 ? fallbackMaxTokens : 300000);
  const usedTokens = jl?.contextTokens || dbInfo?.used || 0;
  const remainingTokens = Math.max(0, maxTokens - usedTokens);
  const usedPct = maxTokens > 0 && usedTokens > 0
    ? Math.min(100, Math.round((usedTokens / maxTokens) * 1000) / 10)
    : 0;

  let categories = null;
  if (jl?.usageByCategory) {
    const c = jl.usageByCategory;
    const rawItems = [
      { key: 'systemPrompt', label: '系统', color: '#d4940a', tokens: Number(c.systemPrompt || 0) },
      { key: 'conversation', label: '对话', color: '#388bfd', tokens: Number(c.conversation || 0) },
      { key: 'tools', label: '工具', color: '#00b386', tokens: Number(c.tools || 0) },
      { key: 'mcp', label: 'MCP', color: '#e86a24', tokens: Number(c.mcp || 0) },
      { key: 'skills', label: '技能', color: '#a855f7', tokens: Number(c.skills || 0) },
    ].filter(x => x.tokens > 0);
    if (rawItems.length > 0) {
      const denom = Math.max(maxTokens, usedTokens, 1);
      categories = rawItems.map(item => ({
        ...item,
        pctOfWindow: Math.round((item.tokens / denom) * 1000) / 10,
      }));
    }
  }

  const lastCachePct =
    jl?.lastUsage && jl.lastUsage.input > 0
      ? Math.min(100, Math.round((jl.lastUsage.cacheRead / jl.lastUsage.input) * 1000) / 10)
      : null;
  const totalCachePct =
    jl && jl.totalInput > 0
      ? Math.min(100, Math.round((jl.totalCacheRead / jl.totalInput) * 1000) / 10)
      : null;

  return {
    sessionId: sessionId || null,
    hasData: Boolean(sessionId && (usedTokens > 0 || jl?.requestCount > 0)),
    title: dbInfo?.title || '',
    model: dbInfo?.model || jl?.lastModel || null,
    thoughtLevel: dbInfo?.thoughtLevel || null,
    usedTokens,
    maxTokens,
    remainingTokens,
    usedPct,
    categories,
    lastCachePct,
    lastCacheRead: jl?.lastUsage?.cacheRead || 0,
    cacheMissCount: jl?.cacheMissCount || 0,
    totalCachePct,
    totalCacheRead: jl?.totalCacheRead || 0,
    totalInput: jl?.totalInput || 0,
    totalOutput: jl?.totalOutput || 0,
    requestCount: jl?.requestCount || 0,
    lastActivityAt: jl?.lastActivityAt || dbInfo?.updatedAt || 0,
    lastTps: jl?.lastTps ?? null,
    avgTps: jl?.avgTps ?? null,
    lastDurationSec: jl?.lastDurationSec ?? null,
    creditsTotal: dbInfo?.creditsTotal ?? null,
    now: Date.now(),
  };
}
