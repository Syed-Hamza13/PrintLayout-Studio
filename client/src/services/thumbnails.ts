import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type ThumbnailMap = ReadonlyMap<number, HTMLCanvasElement>;

/** Fast base resolution used only for very large PDFs (> 36 pages) before hi-res upgrades visible sheets. */
export const THUMBNAIL_MAX_SIDE = 680;

/** Direct HD resolution loaded upfront for <= 36 page PDFs and on-demand for larger PDFs. */
export const HIRES_MAX_SIDE = 1600;

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const bytes = await file.arrayBuffer();
  return pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
}

export async function renderThumbnail(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  maxSide = THUMBNAIL_MAX_SIDE,
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNumber);
  // getViewport already folds the page's own /Rotate value in, matching the plan's natural size.
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(maxSide / base.width, maxSide / base.height);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot create a drawing surface for the PDF preview.');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  page.cleanup();
  return canvas;
}
