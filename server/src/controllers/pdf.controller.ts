import type { Request, Response } from 'express';
import {
  APP_NAME,
  APP_VERSION,
  buildPlan,
  buildPrintInstructions,
  formatSize,
  type DocumentInfo,
  type ExportScope,
  type LayoutConfig,
} from '@printlayout/shared';
import { badRequest, notFound } from '../middleware/errors.js';
import { inspectPdf, sanitizeFileName } from '../services/pdf/inspect.js';
import {
  forgetDocument,
  getDocument,
  getJob,
  registerDocument,
  registerJob,
  storeUploadedPdf,
} from '../services/pdf/storage.js';
import { exportImposedPdf } from '../services/export/exporter.js';
import { layoutConfigSchema } from '../validators/schemas.js';
import { ENV } from '../config/env.js';

function readConfig(body: unknown): LayoutConfig {
  const parsed = layoutConfigSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const field = first?.path.join('.') || undefined;
    throw badRequest(
      first ? `Layout setting "${field}" is not valid: ${first.message}` : 'Invalid layout settings.',
      field ? { field } : undefined,
    );
  }
  return parsed.data as LayoutConfig;
}

function requireDocument(id: string): { id: string; path: string; info: DocumentInfo } {
  const doc = getDocument(id);
  if (!doc) {
    throw notFound('That uploaded document is no longer on the server. Upload the PDF again.');
  }
  return doc;
}

export async function uploadPdf(req: Request, res: Response): Promise<void> {
  const file = req.file;
  if (!file) throw badRequest('No PDF was received. Choose a file and try again.');

  const stored = storeUploadedPdf(file.buffer);
  const info = await inspectPdf(file.buffer, sanitizeFileName(file.originalname ?? 'document.pdf'), stored.id);

  registerDocument({
    id: stored.id,
    path: stored.path,
    fileName: info.fileName,
    sizeBytes: file.buffer.length,
    createdAt: Date.now(),
    info,
  });

  res.json({ document: info });
}

export async function documentInfo(req: Request, res: Response): Promise<void> {
  const doc = requireDocument(req.params.documentId);
  res.json({ document: doc.info });
}

export async function documentFile(req: Request, res: Response): Promise<void> {
  const doc = requireDocument(req.params.documentId);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${sanitizeFileName(doc.info.fileName)}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(doc.path);
}

export async function deleteDocument(req: Request, res: Response): Promise<void> {
  const removed = forgetDocument(req.params.documentId);
  if (!removed) throw notFound('That document was already removed.');
  res.json({ deleted: true });
}

export async function previewPlan(req: Request, res: Response): Promise<void> {
  const body = req.body as { documentId?: string; config?: unknown };
  const doc = requireDocument(String(body.documentId ?? ''));
  const config = readConfig(body.config);
  const plan = buildPlan(doc.info, config);
  res.json({
    plan,
    instructions: buildPrintInstructions(config, plan),
    sheetSizeLabel: formatSize(plan.sheetSize.width, plan.sheetSize.height, config.unit),
  });
}

export async function impositionNup(req: Request, res: Response): Promise<void> {
  await impositionByMode(req, res, 'nup');
}

export async function impositionBooklet(req: Request, res: Response): Promise<void> {
  await impositionByMode(req, res, 'booklet');
}

async function impositionByMode(req: Request, res: Response, mode: 'nup' | 'booklet'): Promise<void> {
  const body = req.body as { documentId?: string; config?: unknown };
  const doc = requireDocument(String(body.documentId ?? ''));
  const base = readConfig(body.config);
  const config: LayoutConfig = { ...base, mode };
  const plan = buildPlan(doc.info, config);
  res.json({
    mode,
    plan,
    instructions: buildPrintInstructions(config, plan),
    sheetSizeLabel: formatSize(plan.sheetSize.width, plan.sheetSize.height, config.unit),
  });
}

export async function exportPdf(req: Request, res: Response): Promise<void> {
  const body = req.body as { documentId?: string; config?: unknown; scope?: ExportScope; fileName?: string };
  const doc = requireDocument(String(body.documentId ?? ''));
  const config = readConfig(body.config);
  const scope: ExportScope = body.scope ?? 'combined';

  const result = await exportImposedPdf({
    sourcePath: doc.path,
    info: doc.info,
    config,
    scope,
    fileName: body.fileName,
  });

  const job = registerJob(result.buffer, result.fileName, result.pageCount);

  res.json({
    jobId: job.id,
    fileName: job.fileName,
    downloadUrl: `/api/pdf/download/${job.id}`,
    sheetCount: result.sheetCount,
    pageCount: result.pageCount,
    sizeBytes: job.sizeBytes,
    sheetSize: formatSize(result.plan.sheetSize.width, result.plan.sheetSize.height, config.unit),
    warnings: result.warnings,
    instructions: buildPrintInstructions(config, result.plan),
  });
}

export async function downloadPdf(req: Request, res: Response): Promise<void> {
  const job = getJob(String(req.params.jobId ?? ''));
  if (!job) throw notFound('That generated file has expired. Run the export again.');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeFileName(job.fileName)}"`);
  res.setHeader('Content-Length', String(job.sizeBytes));
  res.sendFile(job.path);
}

export function meta(_req: Request, res: Response): void {
  res.json({
    name: APP_NAME,
    version: APP_VERSION,
    host: ENV.host,
    maxUploadMb: ENV.maxUploadMb,
    tmpDir: ENV.tmpDir,
  });
}
