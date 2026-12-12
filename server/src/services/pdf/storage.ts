import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentInfo } from '@printlayout/shared';
import { ENV } from '../../config/env.js';

export interface StoredDocument {
  id: string;
  path: string;
  fileName: string;
  sizeBytes: number;
  createdAt: number;
  info: DocumentInfo;
}

export interface StoredJob {
  id: string;
  path: string;
  fileName: string;
  sizeBytes: number;
  createdAt: number;
  pageCount: number;
}

const documents = new Map<string, StoredDocument>();
const jobs = new Map<string, StoredJob>();

export function ensureTempDirs(): { docsDir: string; jobsDir: string } {
  const docsDir = join(ENV.tmpDir, 'documents');
  const jobsDir = join(ENV.tmpDir, 'exports');
  mkdirSync(docsDir, { recursive: true });
  mkdirSync(jobsDir, { recursive: true });
  return { docsDir, jobsDir };
}

export function storeUploadedPdf(buffer: Buffer): { id: string; path: string } {
  const { docsDir } = ensureTempDirs();
  const id = randomUUID();
  const path = join(docsDir, `${id}.pdf`);
  writeFileSync(path, buffer);
  return { id, path };
}

export function registerDocument(doc: StoredDocument): void {
  documents.set(doc.id, doc);
}

export function getDocument(id: string): StoredDocument | undefined {
  const known = documents.get(id);
  if (known && existsSync(known.path)) return known;
  return undefined;
}

export function forgetDocument(id: string): boolean {
  const doc = documents.get(id);
  if (!doc) return false;
  removeQuietly(doc.path);
  documents.delete(id);
  return true;
}

export function registerJob(buffer: Buffer, fileName: string, pageCount: number): StoredJob {
  const { jobsDir } = ensureTempDirs();
  const id = randomUUID();
  const path = join(jobsDir, `${id}.pdf`);
  writeFileSync(path, buffer);
  const job: StoredJob = {
    id,
    path,
    fileName,
    sizeBytes: buffer.length,
    createdAt: Date.now(),
    pageCount,
  };
  jobs.set(id, job);
  return job;
}

export function getJob(id: string): StoredJob | undefined {
  return jobs.get(id);
}

export function forgetJob(id: string): boolean {
  const job = jobs.get(id);
  if (!job) return false;
  removeQuietly(job.path);
  jobs.delete(id);
  return true;
}

export function documentCount(): number {
  return documents.size;
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    /* a missing file is already the desired state */
  }
}

/** Called on boot: an abandoned temp folder from a previous run must not linger. */
export function purgeTempDir(): number {
  if (!existsSync(ENV.tmpDir)) return 0;
  let removed = 0;
  for (const entry of readdirSync(ENV.tmpDir, { withFileTypes: true })) {
    const full = join(ENV.tmpDir, entry.name);
    try {
      rmSync(full, { recursive: true, force: true });
      removed += 1;
    } catch {
      /* ignore files locked by another process */
    }
  }
  documents.clear();
  jobs.clear();
  ensureTempDirs();
  return removed;
}

/** Sweeper for abandoned uploads/exports while the server stays running. */
export function sweepExpired(): number {
  const cutoff = Date.now() - ENV.ttlMinutes * 60_000;
  let removed = 0;
  for (const [id, doc] of documents) {
    if (doc.createdAt < cutoff) {
      removeQuietly(doc.path);
      documents.delete(id);
      removed += 1;
    }
  }
  for (const [id, job] of jobs) {
    if (job.createdAt < cutoff) {
      removeQuietly(job.path);
      jobs.delete(id);
      removed += 1;
    }
  }
  return removed;
}

export function startSweeper(intervalMinutes = 5): NodeJS.Timeout {
  const timer = setInterval(() => sweepExpired(), intervalMinutes * 60_000);
  timer.unref();
  return timer;
}
