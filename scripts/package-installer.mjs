import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const appVersion = String(pkg.version || '0.1.0').replace(/[^0-9.]/g, '') || '0.1.0';
const portableExe = join(root, 'dist', 'PrintLayout-Studio-Portable', 'PrintLayout-Studio.exe');

const INNO_CANDIDATES = [
  process.env.ISCC_PATH,
  'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
  'C:\\Program Files\\Inno Setup 6\\ISCC.exe',
  join(process.env.LOCALAPPDATA || '', 'Programs', 'Inno Setup 6', 'ISCC.exe'),
].filter(Boolean);

function findIscc() {
  for (const candidate of INNO_CANDIDATES) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  const where = spawnSync('where', ['iscc'], { encoding: 'utf8' });
  if (where.status === 0 && where.stdout.trim()) {
    return where.stdout.trim().split(/\r?\n/)[0];
  }
  return null;
}

if (process.platform !== 'win32') {
  throw new Error('Windows installer packaging must be run on Windows.');
}

if (!existsSync(portableExe)) {
  console.log('[installer] Portable runtime not found yet — running package:portable first...');
  execFileSync(process.execPath, [join(root, 'scripts', 'package-portable.mjs')], { cwd: root, stdio: 'inherit' });
}

const iscc = findIscc();
if (!iscc) {
  console.error('[installer] Inno Setup 6 (ISCC.exe) is not installed on this machine.');
  console.error('Install it with: winget install JRSoftware.InnoSetup');
  console.error('Or push a version tag (e.g. v0.1.0) so GitHub Actions builds PrintLayout-Studio-Setup.exe automatically.');
  process.exit(1);
}

console.log(`[installer] Compiling PrintLayout-Studio-Setup.exe (v${appVersion})...`);
execFileSync(
  iscc,
  [`/DAppVersion=${appVersion}`, `/DRepoRoot=${root}`, join(root, 'scripts', 'installer.iss')],
  { cwd: root, stdio: 'inherit' },
);

console.log(`\n[installer] Done: ${resolve(join(root, 'dist', 'PrintLayout-Studio-Setup.exe'))}`);
