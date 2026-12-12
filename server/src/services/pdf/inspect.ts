import { PDFDocument } from 'pdf-lib';
import type { DocumentInfo, DocumentPageInfo } from '@printlayout/shared';
import { badRequest } from '../../middleware/errors.js';

const PDF_MAGIC = '%PDF-';

/** Extension alone proves nothing, so the header bytes decide. */
export function assertPdfMagic(bytes: Buffer): void {
  if (bytes.length < PDF_MAGIC.length) {
    throw badRequest('The uploaded file is empty, so it cannot be a PDF.');
  }
  const header = bytes.subarray(0, 1024).toString('latin1');
  if (!header.includes(PDF_MAGIC)) {
    throw badRequest('That file is not a PDF. Please choose a document ending in .pdf.');
  }
}

export async function inspectPdf(
  bytes: Buffer,
  fileName: string,
  documentId: string,
): Promise<DocumentInfo> {
  assertPdfMagic(bytes);

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    throw badRequest(
      'This PDF could not be opened. It may be corrupted or use a feature the PDF library cannot read.',
    );
  }

  if (doc.isEncrypted) {
    throw badRequest(
      'This PDF is password protected. PrintLayout Studio cannot open encrypted files - remove the password in your PDF reader first.',
    );
  }

  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw badRequest('This PDF reports zero pages, so there is nothing to arrange.');
  }

  const pages: DocumentPageInfo[] = doc.getPages().map((page, index) => {
    const size = page.getSize();
    const rotation = normaliseRotation(page.getRotation().angle);
    return {
      number: index + 1,
      width: round(size.width),
      height: round(size.height),
      rotation,
    };
  });

  return {
    documentId,
    fileName,
    sizeBytes: bytes.length,
    pageCount,
    pages,
  };
}

export function normaliseRotation(angle: number): number {
  const positive = ((Math.round(angle) % 360) + 360) % 360;
  // PDF /Rotate values are multiples of 90 in practice; snap near-misses.
  return Math.round(positive / 90) * 90 % 360;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Strips path separators and characters a filesystem would reject. */
export function sanitizeFileName(name: string): string {
  const base = (name || 'document').split(/[\\/]/).pop() ?? 'document';
  // eslint-disable-next-line no-control-regex -- matching control chars is the point: they must never survive into a filename.
  const cleaned = base.replace(/[<>:"|?*\u0000-\u001f]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 180) : 'document.pdf';
}
