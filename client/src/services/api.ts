import type {
  DocumentInfo,
  ExportScope,
  ImpositionPlan,
  LayoutConfig,
  LayoutTemplate,
  PlanWarning,
  PrintInstructions,
} from '@printlayout/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly field?: string;

  constructor(message: string, status: number, field?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
  }
}

export interface ServerMeta {
  name: string;
  version: string;
  host: string;
  maxUploadMb: number;
  tmpDir: string;
}

export interface ExportResponse {
  jobId: string;
  fileName: string;
  downloadUrl: string;
  sheetCount: number;
  pageCount: number;
  sizeBytes: number;
  sheetSize: string;
  warnings: PlanWarning[];
  instructions: PrintInstructions;
}

export interface PreviewResponse {
  plan: ImpositionPlan;
  instructions: PrintInstructions;
  sheetSizeLabel: string;
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const parsed = readErrorDetail(body);
    throw new ApiError(parsed.message ?? `The local server replied with ${res.status}.`, res.status, parsed.field);
  }
  return body as T;
}

/** The server answers failures as `{ error: { code, message, details } }`; older replies use a plain string. */
function readErrorDetail(body: unknown): { message: string | null; field?: string } {
  if (!body || typeof body !== 'object' || !('error' in body)) return { message: null };
  const error = (body as { error: unknown }).error;
  if (typeof error === 'string') return { message: error };
  if (error && typeof error === 'object') {
    const message = 'message' in error && typeof (error as { message: unknown }).message === 'string'
      ? (error as { message: string }).message
      : null;
    const details = 'details' in error ? (error as { details: unknown }).details : null;
    const field =
      details && typeof details === 'object' && 'field' in details && typeof (details as { field: unknown }).field === 'string'
        ? (details as { field: string }).field
        : undefined;
    return { message, field };
  }
  return { message: null };
}

export async function fetchMeta(): Promise<ServerMeta> {
  return parse<ServerMeta>(await fetch('/api/meta'));
}

export interface UpdateStatusResponse {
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

export interface ApplyUpdateResponse {
  status: 'updated' | 'restarting' | 'up-to-date';
  mode: 'packaged' | 'source';
  message: string;
  latestCommit?: string | null;
  latestVersion?: string;
}

export async function checkAppUpdates(): Promise<UpdateStatusResponse> {
  const res = await fetch('/api/update/status');
  const body = await parse<{ update: UpdateStatusResponse }>(res);
  return body.update;
}

export async function applyAppUpdate(): Promise<ApplyUpdateResponse> {
  const res = await fetch('/api/update/apply', { method: 'POST' });
  return parse<ApplyUpdateResponse>(res);
}

export async function pingServerHealth(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadPdf(file: File): Promise<DocumentInfo> {
  const form = new FormData();
  form.append('file', file, file.name);
  const res = await fetch('/api/pdf/upload', { method: 'POST', body: form });
  const body = await parse<{ document: DocumentInfo }>(res);
  return body.document;
}

export async function fetchDocumentInfo(documentId: string): Promise<DocumentInfo> {
  const res = await fetch(`/api/pdf/${encodeURIComponent(documentId)}/info`);
  const body = await parse<{ document: DocumentInfo }>(res);
  return body.document;
}

export async function fetchDocumentFile(documentId: string, fileName: string): Promise<File> {
  const res = await fetch(`/api/pdf/${encodeURIComponent(documentId)}/file`);
  if (!res.ok) throw new ApiError('The stored PDF could not be restored.', res.status);
  const blob = await res.blob();
  return new File([blob], fileName, { type: 'application/pdf' });
}

export async function deleteDocument(documentId: string): Promise<void> {
  await fetch(`/api/pdf/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
}

export async function fetchTemplates(): Promise<LayoutTemplate[]> {
  const res = await fetch('/api/templates');
  const body = await parse<{ templates: LayoutTemplate[] }>(res);
  return body.templates;
}

export async function saveTemplate(name: string, config: LayoutConfig): Promise<LayoutTemplate> {
  const res = await fetch('/api/templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, config }),
  });
  const body = await parse<{ template: LayoutTemplate }>(res);
  return body.template;
}

export async function updateTemplateRequest(
  templateId: string,
  patch: { name?: string; config?: LayoutConfig },
): Promise<LayoutTemplate> {
  const res = await fetch(`/api/templates/${encodeURIComponent(templateId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const body = await parse<{ template: LayoutTemplate }>(res);
  return body.template;
}

export async function deleteTemplateRequest(templateId: string): Promise<void> {
  await parse<{ deleted: boolean }>(
    await fetch(`/api/templates/${encodeURIComponent(templateId)}`, { method: 'DELETE' }),
  );
}

export async function requestPreview(documentId: string, config: LayoutConfig): Promise<PreviewResponse> {
  const res = await fetch('/api/pdf/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentId, config }),
  });
  return parse<PreviewResponse>(res);
}

export async function requestExport(options: {
  documentId: string;
  config: LayoutConfig;
  scope: ExportScope;
  fileName?: string;
}): Promise<ExportResponse> {
  const res = await fetch('/api/pdf/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  return parse<ExportResponse>(res);
}

/** Fetches the generated job as a blob so the download keeps the name we chose. */
export async function downloadExport(downloadUrl: string, fileName: string): Promise<void> {
  const res = await fetch(downloadUrl);
  if (!res.ok) throw new ApiError('The generated PDF could not be downloaded. Run the export again.', res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
