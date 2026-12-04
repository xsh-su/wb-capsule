import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_SLUG = 'xsh-su/wb-capsule';
const CORE_FILES = ['daemon.mjs', 'telemetry.mjs', 'ui_script.mjs', 'updater.mjs'];

export function parseSemver(v) {
  const m = String(v || '').match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

export function cleanVersion(v) {
  const m = String(v || '').match(/(\d+\.\d+\.\d+)/);
  return m ? m[1] : String(v || '').replace(/^v/i, '');
}

export function readInstalledVersion(installDir) {
  try {
    const p = join(installDir, 'ui_script.mjs');
    if (existsSync(p)) {
      const txt = readFileSync(p, 'utf8');
      const m = txt.match(/UI_VERSION\s*=\s*['"]([^'"]+)['"]/);
      if (m) return cleanVersion(m[1]);
    }
  } catch {}
  return '0.0.0';
}

async function fetchJson(url, timeoutMs = 10000) {
  const res = await fetch(url, {
    headers: {
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'wb-capsule-updater',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'wb-capsule-updater' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export async function checkForUpdate(currentVersion) {
  const cur = cleanVersion(currentVersion);
  let latest = null;
  let tag = null;
  let releaseUrl = `https://github.com/${REPO_SLUG}/releases/latest`;

  // 1. Prefer GitHub Releases API
  try {
    const rel = await fetchJson(`https://api.github.com/repos/${REPO_SLUG}/releases/latest`, 9000);
    if (rel?.tag_name) {
      tag = String(rel.tag_name);
      latest = cleanVersion(tag);
      if (rel.html_url) releaseUrl = String(rel.html_url);
    }
  } catch {
    // 2. Fallback to raw package.json on main (avoids GitHub API rate limit)
    const pkg = await fetchJson(`https://raw.githubusercontent.com/${REPO_SLUG}/main/package.json`, 9000);
    if (pkg?.version) {
      latest = cleanVersion(pkg.version);
      tag = `v${latest}`;
    }
  }

  if (!latest) throw new Error('无法解析远程版本号');
  const hasUpdate = compareSemver(latest, cur) > 0;
  return {
    ok: true,
    currentVersion: cur,
    latestVersion: latest,
    tag: tag || `v${latest}`,
    hasUpdate,
    releaseUrl,
    checkedAt: Date.now(),
  };
}

function validateJsSyntax(filePath) {
  execFileSync(process.execPath, ['--check', filePath], {
    stdio: 'pipe',
    timeout: 8000,
  });
}

async function fetchCoreFileWithFallback(relPath, preferredRef) {
  const refs = preferredRef && preferredRef !== 'main' ? [preferredRef, 'main'] : ['main'];
  let lastErr = null;
  for (const ref of refs) {
    const url = `https://raw.githubusercontent.com/${REPO_SLUG}/${encodeURIComponent(ref)}/${relPath}`;
    try {
      const content = await fetchText(url, 15000);
      if (!content || content.length < 40 || /^\s*<!doctype\s+html/i.test(content)) {
        throw new Error(`文件内容异常 (${relPath})`);
      }
      return content;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error(`下载失败: ${relPath}`);
}

export async function applyUpdate(installDir, options = {}) {
  const { force = false, currentVersion = null, onProgress = null } = options;
  const cur = cleanVersion(currentVersion || readInstalledVersion(installDir));
  onProgress?.('checking', '检查最新版本...');
  const info = await checkForUpdate(cur);
  if (!force && !info.hasUpdate) {
    return {
      ok: true,
      updated: false,
      alreadyLatest: true,
      currentVersion: cur,
      latestVersion: info.latestVersion,
      releaseUrl: info.releaseUrl,
      message: `当前已是最新版本 v${cur}`,
    };
  }

  mkdirSync(installDir, { recursive: true });
  const stageDir = join(installDir, `.update-stage-${Date.now()}`);
  mkdirSync(stageDir, { recursive: true });

  const downloaded = [];
  const backups = [];
  try {
    onProgress?.('downloading', `正在下载 v${info.latestVersion}...`);
    for (const file of CORE_FILES) {
      const content = await fetchCoreFileWithFallback(`src/${file}`, info.tag);
      const tmpPath = join(stageDir, file);
      writeFileSync(tmpPath, content, 'utf8');
      validateJsSyntax(tmpPath);
      downloaded.push({ file, tmpPath });
    }

    // Best-effort sync helper scripts for each OS
    const platformScripts = process.platform === 'win32'
      ? ['update-win.ps1', 'update-win.bat', 'uninstall-win.ps1', 'uninstall-win.bat']
      : (process.platform === 'darwin' ? ['update-mac.sh', 'uninstall-mac.sh'] : []);
    for (const sf of platformScripts) {
      try {
        const sc = await fetchCoreFileWithFallback(sf, info.tag);
        const tmpS = join(stageDir, sf);
        writeFileSync(tmpS, sc, 'utf8');
        downloaded.push({ file: sf, tmpPath: tmpS, optional: true });
      } catch {
        // Optional helper script failure should not block core update
      }
    }

    onProgress?.('installing', `校验通过，正在写入 v${info.latestVersion}...`);
    for (const item of downloaded) {
      const target = join(installDir, item.file);
      const bak = target + '.bak';
      if (existsSync(target)) {
        copyFileSync(target, bak);
        backups.push({ target, bak });
      }
      try {
        renameSync(item.tmpPath, target);
      } catch {
        copyFileSync(item.tmpPath, target);
      }
    }

    for (const b of backups) {
      try { unlinkSync(b.bak); } catch {}
    }
    try { rmSync(stageDir, { recursive: true, force: true }); } catch {}

    return {
      ok: true,
      updated: true,
      alreadyLatest: false,
      previousVersion: cur,
      latestVersion: info.latestVersion,
      releaseUrl: info.releaseUrl,
      message: `已更新至 v${info.latestVersion}`,
    };
  } catch (err) {
    // Roll back any overwritten files
    for (const b of backups) {
      try {
        if (existsSync(b.bak)) copyFileSync(b.bak, b.target);
        unlinkSync(b.bak);
      } catch {}
    }
    try { rmSync(stageDir, { recursive: true, force: true }); } catch {}
    throw err;
  }
}

export function restartDaemonIfWindows(installDir) {
  if (process.platform !== 'win32') return false;
  const daemonPath = join(installDir, 'daemon.mjs');
  if (!existsSync(daemonPath)) return false;
  try {
    // Directly spawn signed node.exe hidden (zero wscript.exe / cmd.exe LOLBin usage)
    const execFlags = (process.execArgv || []).filter((a) => /experimental-sqlite|disable-warning|no-warnings/i.test(a));
    if (!execFlags.some((a) => /disable-warning|no-warnings/i.test(a))) {
      execFlags.push('--disable-warning=ExperimentalWarning');
    }
    const child = spawn(process.execPath, [...execFlags, daemonPath, '--delay-ms', '1500'], {
      cwd: installDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

// CLI entrypoint: node updater.mjs [--check | --apply] [--force] [--dir <path>]
const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  const args = process.argv.slice(2);
  const modeCheck = args.includes('--check');
  const force = args.includes('--force');
  const jsonOut = args.includes('--json');
  const dirIdx = args.indexOf('--dir');
  const defaultDir = dirname(fileURLToPath(import.meta.url));
  const installDir = dirIdx >= 0 && args[dirIdx + 1]
    ? args[dirIdx + 1]
    : (existsSync(join(homedir(), '.workbuddy-capsule', 'daemon.mjs'))
        ? join(homedir(), '.workbuddy-capsule')
        : defaultDir);

  (async () => {
    try {
      if (modeCheck) {
        const res = await checkForUpdate(readInstalledVersion(installDir));
        if (jsonOut) {
          console.log(JSON.stringify(res, null, 2));
        } else if (res.hasUpdate) {
          console.log(`发现新版本: v${res.currentVersion} -> v${res.latestVersion} (${res.releaseUrl})`);
        } else {
          console.log(`当前已是最新版本: v${res.currentVersion}`);
        }
        process.exit(0);
      }

      const res = await applyUpdate(installDir, {
        force,
        onProgress: (_, msg) => { if (!jsonOut) console.log(`    ${msg}`); },
      });
      if (jsonOut) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(res.message);
      }
      process.exit(0);
    } catch (e) {
      if (jsonOut) {
        console.log(JSON.stringify({ ok: false, error: e.message }));
      } else {
        console.error(`更新失败: ${e.message}`);
      }
      process.exit(1);
    }
  })();
}
