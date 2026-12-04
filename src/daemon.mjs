import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSessionTelemetry } from './telemetry.mjs';
import { buildInjectorBootstrap, UI_VERSION } from './ui_script.mjs';
import { applyUpdate, checkForUpdate, cleanVersion, compareSemver, restartDaemonIfWindows } from './updater.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const POLL_MS = 1200;
const UPDATE_CHECK_INTERVAL_MS = 3 * 24 * 3600 * 1000; // 3 days
const UPDATE_STATE_FILE = join(__dir, 'update-state.json');
const SELF_LOG_FILE = process.platform === 'win32' && !process.stdout.isTTY ? join(__dir, 'daemon.log') : null;

function candidatePortFiles() {
  const home = homedir();
  const list = [
    join(home, '.workbuddy', 'app', 'session', 'DevToolsActivePort'),
    join(home, '.workbuddy', 'app', 'DevToolsActivePort'),
    join(home, '.workbuddy', 'DevToolsActivePort'),
  ];
  if (process.platform === 'win32') {
    if (process.env.APPDATA) {
      list.push(join(process.env.APPDATA, 'WorkBuddy', 'DevToolsActivePort'));
      list.push(join(process.env.APPDATA, 'WorkBuddy', 'session', 'DevToolsActivePort'));
    }
    if (process.env.LOCALAPPDATA) {
      list.push(join(process.env.LOCALAPPDATA, 'WorkBuddy', 'DevToolsActivePort'));
    }
  } else if (process.platform === 'darwin') {
    list.push(join(home, 'Library', 'Application Support', 'WorkBuddy', 'DevToolsActivePort'));
  }
  return list;
}

function log(msg) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const line = `[${ts}] [wb-capsule] ${msg}\n`;
  if (SELF_LOG_FILE) {
    try { appendFileSync(SELF_LOG_FILE, line, 'utf8'); } catch {}
  } else {
    process.stdout.write(line);
  }
}

function readCdpPort() {
  let best = null;
  for (const file of candidatePortFiles()) {
    try {
      if (!existsSync(file)) continue;
      const st = statSync(file);
      const line = readFileSync(file, 'utf8').trim().split(/\r?\n/)[0];
      const port = Number(line);
      if (Number.isInteger(port) && port > 0 && port <= 65535) {
        if (!best || st.mtimeMs > best.mtimeMs) {
          best = { port, file, mtimeMs: st.mtimeMs };
        }
      }
    } catch {
      // ignore transient read error
    }
  }
  return best?.port ?? null;
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('ws open timeout')); }, 5000);
      const onOpen = () => { cleanup(); resolve(); };
      const onErr = (e) => { cleanup(); reject(new Error(e?.message || 'ws error')); };
      const cleanup = () => {
        clearTimeout(timer);
        this.ws?.removeEventListener('open', onOpen);
        this.ws?.removeEventListener('error', onErr);
      };
      this.ws.addEventListener('open', onOpen);
      this.ws.addEventListener('error', onErr);
    });
    this.ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
          else resolve(msg.result);
        }
      } catch {}
    });
    this.ws.addEventListener('close', () => {
      this.closed = true;
      for (const { reject } of this.pending.values()) {
        reject(new Error('ws closed'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}) {
    if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('ws not open'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP timeout: ' + method));
        }
      }, 6000);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: false,
    });
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'eval error');
    }
    return res?.result?.value;
  }

  close() {
    this.closed = true;
    try { this.ws?.close(); } catch {}
  }
}

let activeClient = null;
let activeTargetId = null;
let lastPushedSig = '';
let lastStatusLog = '';
let lastPushedUpdateSig = '';
let updateBusy = false;
function loadPersistedUpdateState() {
  const cur = cleanVersion(UI_VERSION);
  const base = {
    status: 'idle',
    currentVersion: cur,
    latestVersion: null,
    hasUpdate: false,
    releaseUrl: null,
    message: '',
    checkedAt: 0,
  };
  try {
    if (!existsSync(UPDATE_STATE_FILE)) return base;
    const saved = JSON.parse(readFileSync(UPDATE_STATE_FILE, 'utf8'));
    if (!saved || typeof saved !== 'object') return base;
    const latest = saved.latestVersion ? cleanVersion(saved.latestVersion) : null;
    const hasUpdate = Boolean(latest && compareSemver(latest, cur) > 0);
    return {
      ...base,
      status: hasUpdate ? 'available' : 'idle',
      latestVersion: latest,
      hasUpdate,
      releaseUrl: saved.releaseUrl || null,
      message: hasUpdate ? `发现新版本 v${latest}` : '',
      checkedAt: Number(saved.checkedAt) || 0,
    };
  } catch {
    return base;
  }
}

function savePersistedUpdateState(st) {
  try {
    writeFileSync(UPDATE_STATE_FILE, JSON.stringify({
      checkedAt: st.checkedAt || Date.now(),
      latestVersion: st.latestVersion || null,
      releaseUrl: st.releaseUrl || null,
    }, null, 2), 'utf8');
  } catch {}
}

let updateState = loadPersistedUpdateState();

async function pushUpdateStateToPage(force = false) {
  if (!activeClient || activeClient.closed) return;
  const sig = JSON.stringify(updateState);
  if (!force && sig === lastPushedUpdateSig) return;
  lastPushedUpdateSig = sig;
  try {
    await activeClient.eval(`window.__wbCapsuleUpdateMeta && window.__wbCapsuleUpdateMeta(${sig})`);
  } catch {}
}

async function runCheckUpdate(silent = false) {
  if (updateBusy) return;
  updateBusy = true;
  if (!silent) {
    updateState = { ...updateState, status: 'checking', message: '检查更新中...' };
    await pushUpdateStateToPage(true);
  }
  try {
    const res = await checkForUpdate(UI_VERSION);
    updateState = {
      status: res.hasUpdate ? 'available' : (silent ? 'idle' : 'latest'),
      currentVersion: res.currentVersion,
      latestVersion: res.latestVersion,
      hasUpdate: res.hasUpdate,
      releaseUrl: res.releaseUrl,
      message: res.hasUpdate ? `发现新版本 v${res.latestVersion}` : `已是最新 v${res.currentVersion}`,
      checkedAt: res.checkedAt,
    };
    if (res.hasUpdate) log(`update available: v${res.currentVersion} -> v${res.latestVersion}`);
    savePersistedUpdateState(updateState);
  } catch (e) {
    if (!silent) {
      updateState = {
        ...updateState,
        status: 'error',
        message: `检查失败: ${e.message}`,
      };
    }
  } finally {
    updateBusy = false;
    await pushUpdateStateToPage(true);
  }
}

async function runApplyUpdate() {
  if (updateBusy) return;
  updateBusy = true;
  updateState = { ...updateState, status: 'updating', message: '正在下载并校验更新...' };
  await pushUpdateStateToPage(true);
  try {
    const res = await applyUpdate(__dir, {
      force: false,
      currentVersion: UI_VERSION,
      onProgress: (_, msg) => {
        updateState = { ...updateState, status: 'updating', message: msg };
        pushUpdateStateToPage(true);
      },
    });
    if (res.updated) {
      updateState = {
        ...updateState,
        status: 'restarting',
        hasUpdate: false,
        latestVersion: res.latestVersion,
        message: `已更新至 v${res.latestVersion}，热加载中...`,
      };
      await pushUpdateStateToPage(true);
      savePersistedUpdateState({ ...updateState, checkedAt: Date.now() });
      log(`updated to v${res.latestVersion}, restarting daemon for hot reload`);
      restartDaemonIfWindows(__dir);
      setTimeout(() => {
        if (activeClient) activeClient.close();
        process.exit(0);
      }, 450);
    } else {
      updateState = {
        ...updateState,
        status: 'latest',
        hasUpdate: false,
        latestVersion: res.latestVersion,
        message: `已是最新 v${res.currentVersion}`,
      };
      await pushUpdateStateToPage(true);
    }
  } catch (e) {
    log(`update failed: ${e.message}`);
    updateState = {
      ...updateState,
      status: 'error',
      message: `更新失败: ${e.message}`,
    };
    await pushUpdateStateToPage(true);
  } finally {
    updateBusy = false;
  }
}

function logOnce(msg) {
  if (msg !== lastStatusLog) {
    lastStatusLog = msg;
    log(msg);
  }
}

async function discoverPageTarget(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) return null;
  const list = await res.json();
  const pages = list.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  return (
    pages.find((t) => /workbuddy/i.test(String(t.url || '')) && /renderer|index\.html/i.test(String(t.url || ''))) ||
    pages.find((t) => /app\.asar/i.test(String(t.url || '')) && /renderer/i.test(String(t.url || ''))) ||
    pages.find((t) => /workbuddy/i.test(String(t.title || ''))) ||
    pages[0] ||
    null
  );
}

const PROBE_PAGE_STATE_EXPR = `(() => {
  const rootEl = document.getElementById('root') || document.body?.firstElementChild;
  const rk = rootEl && Object.keys(rootEl).find(k => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
  let sessionId = null;
  if (rk) {
    const stack = [rootEl[rk]];
    const seen = new Set();
    let steps = 0;
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    while (stack.length && steps < 2600) {
      steps++;
      const f = stack.pop();
      if (!f || seen.has(f)) continue;
      seen.add(f);
      const name = f.type?.displayName || f.type?.name || '';
      const p = f.memoizedProps;
      if (p && typeof p === 'object') {
        if (['DetailPanel', 'DetailPanelInner', 'DetailPanelContent', 'SidebarNext', 'ShareSelectionProvider', 'BrowserPreviewSurfaceBridgeHost'].includes(name)) {
          const cand = p.sessionId || p.currentSessionId || p.activeSessionId;
          if (typeof cand === 'string' && uuidRe.test(cand)) { sessionId = cand; break; }
        }
      }
      if (f.child) stack.push(f.child);
      if (f.sibling) stack.push(f.sibling);
    }
  }
  let maxTokens = null;
  const trigger = document.querySelector('.cr-model-selector__trigger');
  if (trigger) {
    const fk = Object.keys(trigger).find(k => k.startsWith('__reactFiber$'));
    let cur = fk ? trigger[fk] : null;
    for (let i = 0; i < 35 && cur; i++, cur = cur.return) {
      const prov = cur.memoizedProps?.provider;
      if (prov?.selectedModel) {
        const sel = prov.selectedModel;
        const full = Array.isArray(prov.options) ? prov.options.find(o => o.id === sel.id) : null;
        maxTokens = full?.selectedContextWindow || sel.maxInputTokens || full?.maxInputTokens || null;
        break;
      }
    }
  }
  let action = null;
  if (window.__wbCapsuleAction) {
    action = window.__wbCapsuleAction;
    window.__wbCapsuleAction = null;
  }
  return {
    installed: window.__wbCapsuleVersion || null,
    sessionId,
    maxTokens,
    action,
  };
})()`;

async function tick() {
  const port = readCdpPort();
  if (!port) {
    if (activeClient) { activeClient.close(); activeClient = null; activeTargetId = null; }
    logOnce('waiting for WorkBuddy CDP (--remote-debugging-port=0)');
    return;
  }

  let target;
  try {
    target = await discoverPageTarget(port);
  } catch {
    if (activeClient) { activeClient.close(); activeClient = null; activeTargetId = null; }
    logOnce(`CDP port ${port} unreachable, waiting...`);
    return;
  }

  if (!target) {
    logOnce('no WorkBuddy page target found yet');
    return;
  }

  if (!activeClient || activeClient.closed || activeTargetId !== target.id) {
    if (activeClient) activeClient.close();
    const client = new CdpClient(target.webSocketDebuggerUrl);
    try {
      await client.connect();
      activeClient = client;
      activeTargetId = target.id;
      lastPushedSig = '';
      logOnce(`connected to WorkBuddy (${target.title || target.id}) on port ${port}`);
    } catch (e) {
      logOnce(`connect failed: ${e.message}`);
      return;
    }
  }

  try {
    const state = await activeClient.eval(PROBE_PAGE_STATE_EXPR);
    const { version, script } = buildInjectorBootstrap();
    if (!state || state.installed !== version) {
      await activeClient.eval(script);
      lastPushedSig = '';
      lastPushedUpdateSig = '';
      log(`injected wb-capsule UI (${version})`);
    }
    await pushUpdateStateToPage(false);
    if (state?.action?.type === 'check-update') {
      runCheckUpdate(false);
    } else if (state?.action?.type === 'apply-update') {
      runApplyUpdate();
    }
    const telemetry = readSessionTelemetry(state?.sessionId || null, state?.maxTokens || 300000);
    const minuteBucket = Math.floor(telemetry.now / 10_000);
    const sig = JSON.stringify({ ...telemetry, now: minuteBucket });
    if (sig !== lastPushedSig) {
      lastPushedSig = sig;
      await activeClient.eval(`window.__wbCapsuleUpdate && window.__wbCapsuleUpdate(${JSON.stringify(telemetry)})`);
    }
  } catch (e) {
    logOnce(`sync error: ${e.message}`);
    if (activeClient) {
      activeClient.close();
      activeClient = null;
      activeTargetId = null;
    }
  }
}

const watchedFiles = ['daemon.mjs', 'telemetry.mjs', 'ui_script.mjs', 'updater.mjs'].map((f) => join(__dir, f));
const snapshotFiles = () => watchedFiles.map((f) => {
  try { const s = statSync(f); return `${s.mtimeMs}:${s.size}`; } catch { return ''; }
}).join('|');
const initialSnap = snapshotFiles();

function maybeAutoCheckUpdate() {
  const last = Number(updateState.checkedAt) || 0;
  if (Date.now() - last >= UPDATE_CHECK_INTERVAL_MS) {
    runCheckUpdate(true);
  }
}

const delayArgIdx = process.argv.indexOf('--delay-ms');
const startDelayMs = delayArgIdx >= 0 ? Math.max(0, Math.min(10000, Number(process.argv[delayArgIdx + 1]) || 0)) : 0;

function startDaemonLoop() {
  log(`daemon started (${process.platform}, node ${process.version})`);
  setTimeout(() => { maybeAutoCheckUpdate(); }, 8000);
  setInterval(() => { maybeAutoCheckUpdate(); }, 3600 * 1000);
  loop();
  setInterval(loop, POLL_MS);
}

let busy = false;
async function loop() {
  if (!updateBusy && snapshotFiles() !== initialSnap) {
    log('source files changed, exiting for clean restart');
    if (activeClient) activeClient.close();
    process.exit(0);
  }
  if (!busy) {
    busy = true;
    try { await tick(); } finally { busy = false; }
  }
}

if (startDelayMs > 0) {
  setTimeout(startDaemonLoop, startDelayMs);
} else {
  startDaemonLoop();
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    log(`stopping on ${sig}`);
    if (activeClient) activeClient.close();
    process.exit(0);
  });
}
