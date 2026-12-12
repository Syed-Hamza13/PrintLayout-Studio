import { createApp } from './app.js';
import { ENV } from './config/env.js';
import { purgeTempDir, startSweeper } from './services/pdf/storage.js';

const purged = purgeTempDir();
startSweeper();

const app = createApp();

const server = app.listen(ENV.port, ENV.host, () => {
  const loopback = ENV.host === '0.0.0.0' ? '127.0.0.1' : ENV.host;
  console.log(`PrintLayout Studio API listening on http://${loopback}:${ENV.port}`);
  console.log(`Temporary files: ${ENV.tmpDir}${purged > 0 ? ` (cleared ${purged} leftover entr${purged === 1 ? 'y' : 'ies'})` : ''}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
