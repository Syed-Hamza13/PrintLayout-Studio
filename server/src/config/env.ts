import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** .../server/src/config -> .../server/src -> .../server -> repo root */
export const REPO_ROOT = process.env.PRINTLAYOUT_ROOT
  ? resolve(process.env.PRINTLAYOUT_ROOT)
  : resolve(here, '..', '..', '..');

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const ENV = {
  /** Local-first: bind to loopback unless the operator deliberately opts out. */
  host: process.env.HOST ?? '127.0.0.1',
  port: num(process.env.PORT, 8787),
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 60),
  tmpDir: process.env.TMP_DIR ? resolve(process.env.TMP_DIR) : join(REPO_ROOT, 'tmp'),
  dataDir: process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : join(REPO_ROOT, 'data'),
  /** Uploaded documents and exports older than this are removed by the sweeper. */
  ttlMinutes: num(process.env.TMP_TTL_MINUTES, 120),
  clientDist: process.env.CLIENT_DIST ? resolve(process.env.CLIENT_DIST) : join(REPO_ROOT, 'client', 'dist'),
  clientPublic: process.env.CLIENT_PUBLIC ? resolve(process.env.CLIENT_PUBLIC) : join(REPO_ROOT, 'client', 'public'),
} as const;

export const MAX_UPLOAD_BYTES = ENV.maxUploadMb * 1024 * 1024;
