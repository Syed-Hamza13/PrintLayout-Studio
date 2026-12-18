import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { APP_VERSION, REPO_URL } from '@printlayout/shared';
import { ENV, REPO_ROOT } from '../../config/env.js';
import { badRequest } from '../../middleware/errors.js';

const execFileAsync = promisify(execFile);

const REPO_SLUG = 'Syed-Hamza13/PrintLayout-Studio';
const GITHUB_API = `https://api.github.com/repos/${REPO_SLUG}`;
const PORTABLE_ASSET_NAME = 'PrintLayout-Studio-Portable.zip';

export interface BuildInfo {
  version: string;
  commit: string | null;
  shortCommit: string | null;
  builtAt: string | null;
}

export interface UpdateStatus {
  mode: 'packaged' | 'source';
  currentVersion: string;
  currentCommit: string | null;
  shortCommit: string | null;
  builtAt: string | null;
  latestVersion: string;
  latestCommit: string | null;
  latestShortCommit: string | null;
  latestCommitMessage: string | null;
  latestCommitDate: string | null;
  updateAvailable: boolean;
  buildPending: boolean;
  canAutoUpdate: boolean;
  releaseUrl: string;
  checkedAt: string;
  error?: string;
}

export interface ApplyUpdateResult {
  status: 'updated' | 'restarting' | 'up-to-date';
  mode: 'packaged' | 'source';
  message: string;
  latestCommit?: string | null;
  latestVersion?: string;
}

interface GitHubCommitResponse {
  sha?: string;
  commit?: {
    message?: string;
    committer?: { date?: string };
    author?: { date?: string };
  };
}

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
  updated_at?: string;
  size?: number;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  assets?: GitHubAsset[];
}

function isPackagedRuntime(): boolean {
  return existsSync(join(REPO_ROOT, 'server.cjs'));
}

function isSourceGitRepo(): boolean {
  return !isPackagedRuntime() && existsSync(join(REPO_ROOT, '.git'));
}

export function readLocalBuildInfo(): BuildInfo {
  if (isPackagedRuntime()) {
    const infoPath = join(REPO_ROOT, 'build-info.json');
    if (existsSync(infoPath)) {
      try {
        const parsed = JSON.parse(readFileSync(infoPath, 'utf8')) as Partial<BuildInfo>;
        return {
          version: typeof parsed.version === 'string' ? parsed.version : APP_VERSION,
          commit: typeof parsed.commit === 'string' ? parsed.commit : null,
          shortCommit:
            typeof parsed.shortCommit === 'string'
              ? parsed.shortCommit
              : typeof parsed.commit === 'string'
                ? parsed.commit.slice(0, 7)
                : null,
          builtAt: typeof parsed.builtAt === 'string' ? parsed.builtAt : null,
        };
      } catch {
        // Fall through to file mtime fallback.
      }
    }
    try {
      const mtime = statSync(join(REPO_ROOT, 'server.cjs')).mtime.toISOString();
      return { version: APP_VERSION, commit: null, shortCommit: null, builtAt: mtime };
    } catch {
      return { version: APP_VERSION, commit: null, shortCommit: null, builtAt: null };
    }
  }

  return { version: APP_VERSION, commit: null, shortCommit: null, builtAt: null };
}

async function readLocalSourceCommit(): Promise<string | null> {
  if (!isSourceGitRepo()) return null;
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, timeout: 4000 });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'PrintLayout-Studio-Updater',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function inspectSourceUpdate(): Promise<UpdateStatus> {
  const currentCommit = await readLocalSourceCommit();
  const checkedAt = new Date().toISOString();
  const releaseUrl = `${REPO_URL}/releases/latest`;

  let latestCommit: string | null = null;
  let latestCommitMessage: string | null = null;
  let latestCommitDate: string | null = null;
  let behindCount = 0;

  try {
    await execFileAsync('git', ['fetch', 'origin', 'main'], { cwd: REPO_ROOT, timeout: 10000 });
    const [headOut, msgOut, dateOut, countOut] = await Promise.all([
      execFileAsync('git', ['rev-parse', 'origin/main'], { cwd: REPO_ROOT, timeout: 4000 }),
      execFileAsync('git', ['log', '-1', '--pretty=%s', 'origin/main'], { cwd: REPO_ROOT, timeout: 4000 }),
      execFileAsync('git', ['log', '-1', '--pretty=%cI', 'origin/main'], { cwd: REPO_ROOT, timeout: 4000 }),
      execFileAsync('git', ['rev-list', '--count', 'HEAD..origin/main'], { cwd: REPO_ROOT, timeout: 4000 }),
    ]);
    latestCommit = headOut.stdout.trim() || null;
    latestCommitMessage = msgOut.stdout.trim() || null;
    latestCommitDate = dateOut.stdout.trim() || null;
    behindCount = Number.parseInt(countOut.stdout.trim(), 10) || 0;
  } catch (gitErr) {
    // Fallback to GitHub REST API if git remote fetch isn't available.
    try {
      const remoteCommit = await fetchJson<GitHubCommitResponse>(`${GITHUB_API}/commits/main`);
      latestCommit = remoteCommit.sha ?? null;
      latestCommitMessage = remoteCommit.commit?.message?.split('\n')[0] ?? null;
      latestCommitDate = remoteCommit.commit?.committer?.date ?? remoteCommit.commit?.author?.date ?? null;
      behindCount = latestCommit && currentCommit && latestCommit !== currentCommit ? 1 : 0;
    } catch (apiErr) {
      const msg =
        apiErr instanceof Error ? apiErr.message : gitErr instanceof Error ? gitErr.message : 'Unable to reach GitHub.';
      return {
        mode: 'source',
        currentVersion: APP_VERSION,
        currentCommit,
        shortCommit: currentCommit ? currentCommit.slice(0, 7) : null,
        builtAt: null,
        latestVersion: APP_VERSION,
        latestCommit: null,
        latestShortCommit: null,
        latestCommitMessage: null,
        latestCommitDate: null,
        updateAvailable: false,
        buildPending: false,
        canAutoUpdate: false,
        releaseUrl,
        checkedAt,
        error: `Could not check GitHub for updates: ${msg}`,
      };
    }
  }

  return {
    mode: 'source',
    currentVersion: APP_VERSION,
    currentCommit,
    shortCommit: currentCommit ? currentCommit.slice(0, 7) : null,
    builtAt: null,
    latestVersion: APP_VERSION,
    latestCommit,
    latestShortCommit: latestCommit ? latestCommit.slice(0, 7) : null,
    latestCommitMessage,
    latestCommitDate,
    updateAvailable: behindCount > 0,
    buildPending: false,
    canAutoUpdate: behindCount > 0,
    releaseUrl,
    checkedAt,
  };
}

export async function checkForUpdates(): Promise<{
  status: UpdateStatus;
  portableAssetUrl: string | null;
}> {
  const packaged = isPackagedRuntime();
  if (!packaged && isSourceGitRepo()) {
    return { status: await inspectSourceUpdate(), portableAssetUrl: null };
  }

  const local = readLocalBuildInfo();
  const checkedAt = new Date().toISOString();

  try {
    const [commitData, latestRelease, currentTagRelease] = await Promise.all([
      fetchJson<GitHubCommitResponse>(`${GITHUB_API}/commits/main`),
      fetchJson<GitHubReleaseResponse>(`${GITHUB_API}/releases/latest`).catch(() => null),
      fetchJson<GitHubReleaseResponse>(`${GITHUB_API}/releases/tags/v${local.version}`).catch(() => null),
    ]);

    const releaseData = (() => {
      if (latestRelease && currentTagRelease) {
        const cmp = compareSemver(
          (latestRelease.tag_name ?? '').replace(/^v/i, ''),
          (currentTagRelease.tag_name ?? '').replace(/^v/i, ''),
        );
        return cmp >= 0 ? latestRelease : currentTagRelease;
      }
      return latestRelease ?? currentTagRelease;
    })();

    const latestCommit = commitData.sha ?? null;
    const latestCommitMessage = commitData.commit?.message?.split('\n')[0] ?? null;
    const latestCommitDate = commitData.commit?.committer?.date ?? commitData.commit?.author?.date ?? null;
    const latestVersion = releaseData?.tag_name ? releaseData.tag_name.replace(/^v/i, '') : local.version;
    const releaseUrl = releaseData?.html_url ?? `${REPO_URL}/releases/latest`;
    const portableAsset = releaseData?.assets?.find((item) => item.name === PORTABLE_ASSET_NAME) ?? null;

    const versionNewer = compareSemver(latestVersion, local.version) > 0;
    const commitNewer = Boolean(latestCommit && local.commit && latestCommit !== local.commit);
    const assetMs = portableAsset?.updated_at ? Date.parse(portableAsset.updated_at) : 0;
    const localBuiltMs = local.builtAt ? Date.parse(local.builtAt) : 0;
    const commitMs = latestCommitDate ? Date.parse(latestCommitDate) : 0;

    // Legacy v1.0.0 builds created before build-info.json lack a stored commit SHA; use asset timestamp.
    const legacyOutdated = !local.commit && assetMs > localBuiltMs + 120_000;
    const updateAvailable = versionNewer || commitNewer || legacyOutdated;
    const buildPending = Boolean(
      updateAvailable && (!portableAsset?.browser_download_url || (commitMs > 0 && assetMs < commitMs - 30_000)),
    );

    return {
      status: {
        mode: packaged ? 'packaged' : 'source',
        currentVersion: local.version,
        currentCommit: local.commit,
        shortCommit: local.shortCommit,
        builtAt: local.builtAt,
        latestVersion,
        latestCommit,
        latestShortCommit: latestCommit ? latestCommit.slice(0, 7) : null,
        latestCommitMessage,
        latestCommitDate,
        updateAvailable,
        buildPending,
        canAutoUpdate: Boolean(packaged && updateAvailable && !buildPending && portableAsset?.browser_download_url),
        releaseUrl,
        checkedAt,
      },
      portableAssetUrl: portableAsset?.browser_download_url ?? null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach GitHub.';
    return {
      status: {
        mode: packaged ? 'packaged' : 'source',
        currentVersion: local.version,
        currentCommit: local.commit,
        shortCommit: local.shortCommit,
        builtAt: local.builtAt,
        latestVersion: local.version,
        latestCommit: null,
        latestShortCommit: null,
        latestCommitMessage: null,
        latestCommitDate: null,
        updateAvailable: false,
        buildPending: false,
        canAutoUpdate: false,
        releaseUrl: `${REPO_URL}/releases/latest`,
        checkedAt,
        error: `Could not check GitHub for updates: ${msg}`,
      },
      portableAssetUrl: null,
    };
  }
}

export async function applyUpdate(): Promise<ApplyUpdateResult> {
  const { status, portableAssetUrl } = await checkForUpdates();
  if (status.error) throw badRequest(status.error);
  if (!status.updateAvailable) {
    return {
      status: 'up-to-date',
      mode: status.mode,
      message: 'You already have the latest version installed.',
      latestCommit: status.latestCommit,
      latestVersion: status.latestVersion,
    };
  }
  if (status.buildPending) {
    throw badRequest('Latest changes on main are still compiling on GitHub Actions. Try again in 1–2 minutes.');
  }

  if (status.mode === 'source') {
    return applySourceUpdate(status);
  }

  if (process.platform !== 'win32') {
    throw badRequest('Automatic binary self-update is only supported on Windows. Pull changes from Git instead.');
  }
  if (!portableAssetUrl) {
    throw badRequest('No Windows update archive was found in the latest GitHub release.');
  }

  return applyPackagedWindowsUpdate(status, portableAssetUrl);
}

async function applySourceUpdate(status: UpdateStatus): Promise<ApplyUpdateResult> {
  try {
    const { stdout: dirty } = await execFileAsync('git', ['status', '--porcelain'], { cwd: REPO_ROOT, timeout: 4000 });
    if (dirty.trim()) {
      throw badRequest('Local source folder has uncommitted changes. Commit or stash them before auto-updating.');
    }
    await execFileAsync('git', ['pull', '--ff-only', 'origin', 'main'], { cwd: REPO_ROOT, timeout: 30000 });
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    await execFileAsync(npmCmd, ['run', 'build'], {
      cwd: REPO_ROOT,
      timeout: 180000,
      shell: process.platform === 'win32',
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AppError') throw err;
    throw badRequest(err instanceof Error ? `Update failed: ${err.message}` : 'Source update failed.');
  }

  const runningBuiltServer = Boolean(process.argv[1]?.endsWith('server.js'));
  if (runningBuiltServer) {
    const serverEntry = join(REPO_ROOT, 'server', 'dist', 'server.js');
    const delayCmd = `setTimeout(() => { require('child_process').spawn(process.execPath, [${JSON.stringify(serverEntry)}], { cwd: ${JSON.stringify(REPO_ROOT)}, detached: true, stdio: 'ignore' }).unref(); }, 900);`;
    const child = spawn(process.execPath, ['-e', delayCmd], {
      cwd: REPO_ROOT,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: process.env,
    });
    child.unref();
    setTimeout(() => process.exit(0), 400);
    return {
      status: 'restarting',
      mode: 'source',
      message: 'Pulled latest main changes and rebuilt! Restarting server…',
      latestCommit: status.latestCommit,
      latestVersion: status.latestVersion,
    };
  }

  return {
    status: 'updated',
    mode: 'source',
    message: 'Pulled latest main changes and rebuilt successfully!',
    latestCommit: status.latestCommit,
    latestVersion: status.latestVersion,
  };
}

async function applyPackagedWindowsUpdate(status: UpdateStatus, assetUrl: string): Promise<ApplyUpdateResult> {
  const allowedHost = /^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//i;
  if (!allowedHost.test(assetUrl)) {
    throw badRequest('Refused to download update from an untrusted URL.');
  }

  const updateDir = join(ENV.tmpDir, 'update');
  const zipPath = join(updateDir, 'update.zip');
  const extractDir = join(updateDir, 'extracted');
  rmSync(updateDir, { recursive: true, force: true });
  mkdirSync(extractDir, { recursive: true });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch(assetUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'PrintLayout-Studio-Updater' },
    });
    if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1_000_000 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      throw new Error('Downloaded update file is not a valid ZIP archive.');
    }
    writeFileSync(zipPath, buf);
  } catch (err) {
    throw badRequest(err instanceof Error ? err.message : 'Failed to download update archive.');
  } finally {
    clearTimeout(timer);
  }

  try {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
      ],
      { timeout: 60_000 },
    );
  } catch (err) {
    throw badRequest(err instanceof Error ? `Failed to unpack update: ${err.message}` : 'Failed to unpack update.');
  }

  const candidateRoot = existsSync(join(extractDir, 'PrintLayout-Studio-Portable', 'runtime', 'server.cjs'))
    ? join(extractDir, 'PrintLayout-Studio-Portable')
    : existsSync(join(extractDir, 'runtime', 'server.cjs'))
      ? extractDir
      : null;

  if (!candidateRoot || !existsSync(join(candidateRoot, 'runtime', 'client', 'index.html'))) {
    throw badRequest('Update package does not contain a valid PrintLayout Studio runtime.');
  }

  const installDir = dirname(REPO_ROOT);
  const psPath = join(updateDir, 'apply-update.ps1');
  const logPath = join(ENV.tmpDir, 'update.log');
  const script = `
param(
  [int]$ServerPid,
  [string]$SourceDir,
  [string]$InstallDir,
  [string]$CleanupDir,
  [string]$LogPath
)
$ErrorActionPreference = 'Continue'
function Write-Log([string]$msg) {
  try { "$(Get-Date -Format 'HH:mm:ss') $msg" | Add-Content -Path $LogPath } catch {}
}
function Copy-WithRetry([string]$src, [string]$dst) {
  for ($try = 0; $try -lt 8; $try++) {
    try {
      Copy-Item -Force $src $dst -ErrorAction Stop
      return $true
    } catch {
      Start-Sleep -Milliseconds 300
    }
  }
  Write-Log "Failed to copy $src -> $dst"
  return $false
}

Write-Log "Updater started (PID=$ServerPid, InstallDir=$InstallDir)"
Start-Sleep -Milliseconds 800

for ($i = 0; $i -lt 25; $i++) {
  $srv = Get-Process -Id $ServerPid -ErrorAction SilentlyContinue
  $tray = Get-Process -Name 'PrintLayout-Studio' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($InstallDir, [System.StringComparison]::OrdinalIgnoreCase) }
  $nodes = Get-Process -Name 'node' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($InstallDir, [System.StringComparison]::OrdinalIgnoreCase) }
  if (-not $srv -and -not $tray -and -not $nodes) { break }
  if ($i -gt 6) {
    if ($srv) { Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue }
    foreach ($n in $nodes) { Stop-Process -Id $n.Id -Force -ErrorAction SilentlyContinue }
    foreach ($t in $tray) { Stop-Process -Id $t.Id -Force -ErrorAction SilentlyContinue }
  }
  Start-Sleep -Milliseconds 250
}

$dstRuntime = Join-Path $InstallDir 'runtime'
$srcRuntime = Join-Path $SourceDir 'runtime'
New-Item -ItemType Directory -Force -Path $dstRuntime | Out-Null

$dstClient = Join-Path $dstRuntime 'client'
if (Test-Path $dstClient) { Remove-Item -Recurse -Force $dstClient -ErrorAction SilentlyContinue }
Copy-Item -Recurse -Force (Join-Path $srcRuntime 'client') $dstClient

foreach ($file in @('server.cjs', 'build-info.json', 'app.ico', 'node.exe')) {
  $s = Join-Path $srcRuntime $file
  if (Test-Path $s) { Copy-WithRetry $s (Join-Path $dstRuntime $file) | Out-Null }
}

foreach ($top in @('PrintLayout-Studio.exe', 'Start PrintLayout Studio.bat', 'README.txt')) {
  $s = Join-Path $SourceDir $top
  if (Test-Path $s) { Copy-WithRetry $s (Join-Path $InstallDir $top) | Out-Null }
}

$exe = Join-Path $InstallDir 'PrintLayout-Studio.exe'
if (Test-Path $exe) {
  Write-Log "Launching $exe --no-browser"
  Start-Process -FilePath $exe -ArgumentList '--no-browser' -WorkingDirectory $InstallDir
} else {
  Write-Log "Launching node server.cjs"
  Start-Process -FilePath (Join-Path $dstRuntime 'node.exe') -ArgumentList (Join-Path $dstRuntime 'server.cjs') -WorkingDirectory $InstallDir -WindowStyle Hidden
}

Start-Sleep -Seconds 2
Remove-Item -Recurse -Force $CleanupDir -ErrorAction SilentlyContinue
Write-Log "Updater completed."
`;
  writeFileSync(psPath, script.trimStart(), 'utf8');

  // Spawning powershell.exe directly with Node detached:true hangs PowerShell console init on Windows.
  // Launching via cmd.exe /c start /b + -EncodedCommand avoids both console-init hangs and path-quoting issues.
  const psExe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const q = (val: string) => `'${val.replace(/'/g, "''")}'`;
  const psInvoke = `& ${q(psPath)} -ServerPid ${process.pid} -SourceDir ${q(candidateRoot)} -InstallDir ${q(installDir)} -CleanupDir ${q(updateDir)} -LogPath ${q(logPath)}`;
  const encoded = Buffer.from(psInvoke, 'utf16le').toString('base64');

  const child = spawn(
    'cmd.exe',
    ['/d', '/c', 'start', '/b', '', psExe, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
    {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    },
  );
  child.unref();

  setTimeout(() => process.exit(0), 500);

  return {
    status: 'restarting',
    mode: 'packaged',
    message: 'Update downloaded! Restarting PrintLayout Studio…',
    latestCommit: status.latestCommit,
    latestVersion: status.latestVersion,
  };
}
