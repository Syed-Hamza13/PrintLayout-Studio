import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sharedEntry = join(root, 'shared', 'dist', 'index.js');
const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';

// Node refuses to spawn .cmd directly (CVE-2024-27980), so Windows needs a shell.
const spawnOptions = { cwd: root, stdio: 'inherit', shell: isWindows };

/** With a shell, Node concatenates rather than escapes arguments, so pass one string. */
function npmRun(...args) {
  return isWindows ? [`${npm} ${args.join(' ')}`, []] : [npm, args];
}

const children = [];
let shuttingDown = false;

function run(label, command, args) {
  const child = spawn(command, args, spawnOptions);
  child.name = label;
  children.push(child);
  child.on('exit', (code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    stopAll();
    process.exit(code ?? 0);
  });
  return child;
}

function stopAll() {
  for (const child of children) {
    if (child.killed || child.exitCode !== null) continue;
    if (isWindows) {
      // Killing the cmd wrapper leaves npm's own node process alive, so take the tree.
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill();
    }
  }
}

async function waitForSharedBuild(timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  while (!existsSync(sharedEntry)) {
    if (Date.now() > deadline) {
      throw new Error('Timed out waiting for shared/dist/index.js to be built.');
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

process.on('SIGINT', () => {
  stopAll();
  process.exit(0);
});

console.log('[dev] building shared types + engine...');
await new Promise((resolve, reject) => {
  const [cmd, args] = npmRun('run', 'build', '--workspace', '@printlayout/shared');
  const build = spawn(cmd, args, spawnOptions);
  build.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('shared build failed'))));
});
await waitForSharedBuild();

console.log('[dev] watching shared engine...');
run('shared', ...npmRun('run', 'dev', '--workspace', '@printlayout/shared'));
console.log('[dev] starting server on http://localhost:8787 ...');
run('server', ...npmRun('run', 'dev', '--workspace', '@printlayout/server'));
console.log('[dev] starting client on http://localhost:5173 ...');
run('client', ...npmRun('run', 'dev', '--workspace', '@printlayout/client'));
