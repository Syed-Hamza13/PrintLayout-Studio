import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { PDFEmbeddedPage, PDFPage } from 'pdf-lib';
import {
  APP_NAME,
  APP_VERSION,
  buildPlan,
  colorToRgb,
  computeMarks,
  type CropFractions,
  type DocumentInfo,
  type ExportScope,
  type ImpositionPlan,
  type LayoutConfig,
  type PlacedPage,
  type PlanWarning,
  type SidePlan,
} from '@printlayout/shared';
import { badRequest } from '../../middleware/errors.js';
import { sanitizeFileName } from '../pdf/inspect.js';

export interface ExportResult {
  buffer: Buffer;
  fileName: string;
  sheetCount: number;
  pageCount: number;
  warnings: PlanWarning[];
  plan: ImpositionPlan;
}

function defaultFileName(sourceName: string, scope: ExportScope): string {
  const base = sanitizeFileName(sourceName).replace(/\.pdf$/i, '');
  return `${base}-${scope === 'combined' ? 'imposed' : scope}.pdf`;
}

export async function exportImposedPdf(options: {
  sourcePath: string;
  info: DocumentInfo;
  config: LayoutConfig;
  scope: ExportScope;
  fileName?: string;
}): Promise<ExportResult> {
  const { sourcePath, info, config, scope } = options;
  const plan = buildPlan(info, config);
  const sourceBytes = readFileSync(sourcePath);
  const sourceDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true, updateMetadata: false });

  const outputFileName = options.fileName ?? defaultFileName(info.fileName, scope);
  const out = await PDFDocument.create();
  out.setProducer(`${APP_NAME} ${APP_VERSION}`);
  out.setCreator(`${APP_NAME} ${APP_VERSION}`);
  out.setTitle(outputFileName.replace(/\.pdf$/i, ''));
  const font = await out.embedFont(StandardFonts.Helvetica);
  const sheetWidth = plan.sheetSize.width;
  const sheetHeight = plan.sheetSize.height;
  const cache = new Map<string, PDFEmbeddedPage>();
  const warnings: PlanWarning[] = [...plan.warnings];

  const sides = selectSides(plan, config, scope);
  if (sides.length === 0) {
    throw badRequest(
      scope === 'back-only'
        ? 'This layout has no back faces to print. Turn on "Print on both sides" first, or export the fronts.'
        : 'This layout has no pages to print. Check the page range and the sheet size.',
    );
  }
  const pairs = new Map<number, SidePlan[]>();
  for (const side of sides) {
    const list = pairs.get(side.sheetIndex) ?? [];
    list.push(side);
    pairs.set(side.sheetIndex, list);
  }

  for (const side of sides) {
    const page = out.addPage([sheetWidth, sheetHeight]);

    for (const placed of side.pages) {
      if (placed.blank || placed.sourcePage === null) continue;
      const embedded = await getEmbedded(out, sourceDoc, placed, info, cache, warnings);
      if (!embedded) continue;
      const sourceRotation = info.pages[placed.sourcePage - 1]?.rotation ?? 0;
      drawPlacedPage(page, embedded, placed, sheetHeight, sourceRotation);
    }

    const marks = computeMarks(plan, side, config, plan.sheets.length);
    drawMarks(page, marks, sheetHeight, font);
  }

  const bytes = await out.save({ useObjectStreams: true });

  return {
    buffer: Buffer.from(bytes),
    fileName: outputFileName,
    sheetCount: pairs.size,
    pageCount: sides.length,
    warnings,
    plan,
  };
}

function selectSides(plan: ImpositionPlan, config: LayoutConfig, scope: ExportScope): SidePlan[] {
  if (scope === 'front-only') return plan.sides.filter((side) => side.side === 'front');
  if (scope === 'back-only') {
    const backs = plan.sides.filter((side) => side.side === 'back');
    return config.duplex.reverseBackOrder ? [...backs].reverse() : backs;
  }
  return plan.sides;
}

async function getEmbedded(
  out: PDFDocument,
  source: PDFDocument,
  placed: PlacedPage,
  info: DocumentInfo,
  cache: Map<string, PDFEmbeddedPage>,
  warnings: PlanWarning[],
): Promise<PDFEmbeddedPage | null> {
  const sourceRotation = info.pages[(placed.sourcePage ?? 1) - 1]?.rotation ?? 0;
  const total = (sourceRotation + placed.rotation) % 360;
  let crop = placed.crop;

  if (crop && total !== 0 && total !== 180) {
    warnings.push({
      level: 'info',
      message: `Cropping a page rotated ${total} degrees is not supported, so page ${placed.sourcePage} was fitted instead.`,
    });
    crop = undefined;
  }

  const key = `${placed.sourcePage}|${total}|${crop ? `${crop.x},${crop.y},${crop.w},${crop.h}` : 'full'}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const index = (placed.sourcePage ?? 1) - 1;
  if (index < 0 || index >= info.pageCount) return null;

  let embedded: PDFEmbeddedPage;
  if (!crop) {
    // pdf-lib ignores /Rotate for embedded pages, so the exporter applies rotation itself.
    const [page] = await out.embedPdf(source, [index]);
    embedded = page;
  } else {
    embedded = await embedCropped(out, source, index, total, crop);
  }

  cache.set(key, embedded);
  return embedded;
}

async function embedCropped(
  out: PDFDocument,
  source: PDFDocument,
  index: number,
  totalRotation: number,
  crop: CropFractions,
): Promise<PDFEmbeddedPage> {
  const temp = await PDFDocument.create();
  const [page] = await temp.copyPages(source, [index]);
  temp.addPage(page);
  // The exporter rotates at draw time, so the copied page must not carry /Rotate.
  page.setRotation(degrees(0));
  const box = page.getMediaBox();
  const rect = cropRectInPageSpace(box.width, box.height, totalRotation, crop);
  page.setMediaBox(box.x + rect.x, box.y + rect.y, rect.width, rect.height);
  page.setCropBox(box.x + rect.x, box.y + rect.y, rect.width, rect.height);

  const reloaded = await PDFDocument.load(await temp.save());
  const [embedded] = await out.embedPdf(reloaded, [0]);
  return embedded;
}

function cropRectInPageSpace(
  width: number,
  height: number,
  rotation: number,
  crop: CropFractions,
): { x: number; y: number; width: number; height: number } {
  if (rotation === 180) {
    return {
      x: (1 - crop.x - crop.w) * width,
      y: (1 - crop.y - crop.h) * height,
      width: crop.w * width,
      height: crop.h * height,
    };
  }
  return {
    x: crop.x * width,
    y: (1 - crop.y - crop.h) * height,
    width: crop.w * width,
    height: crop.h * height,
  };
}

/**
 * Places one page inside its cell. `box` is top-left based (like the preview) while PDF
 * pages are bottom-left based, and pdf-lib rotates counter-clockwise around the anchor,
 * so both the anchor and the angle depend on the total clockwise rotation.
 */
function drawPlacedPage(
  page: PDFPage,
  embedded: PDFEmbeddedPage,
  placed: PlacedPage,
  sheetHeight: number,
  sourceRotation: number,
): void {
  const scale = placed.scale;
  const pw = embedded.width * scale;
  const ph = embedded.height * scale;
  const x0 = placed.box.x;
  const y0 = sheetHeight - placed.box.y - placed.box.height;
  const rotation = (((sourceRotation + placed.rotation) % 360) + 360) % 360;

  let x = x0;
  let y = y0;
  let counterClockwise = 0;

  if (rotation === 90) {
    x = x0;
    y = y0 + pw;
    counterClockwise = 270;
  } else if (rotation === 180) {
    x = x0 + pw;
    y = y0 + ph;
    counterClockwise = 180;
  } else if (rotation === 270) {
    x = x0 + ph;
    y = y0;
    counterClockwise = 90;
  }

  page.drawPage(embedded, {
    x,
    y,
    width: pw,
    height: ph,
    rotate: degrees(counterClockwise),
    opacity: 1,
  });
}

function drawMarks(
  page: PDFPage,
  marks: ReturnType<typeof computeMarks>,
  sheetHeight: number,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
): void {
  const { r, g, b } = colorToRgb(marks.color);
  const color = rgb(r, g, b);

  for (const line of marks.lines) {
    page.drawLine({
      start: { x: line.x1, y: sheetHeight - line.y1 },
      end: { x: line.x2, y: sheetHeight - line.y2 },
      thickness: marks.strokeWidth,
      color,
      dashArray: line.dashed ? [4, 3] : undefined,
    });
  }

  for (const circle of marks.circles) {
    page.drawCircle({
      x: circle.cx,
      y: sheetHeight - circle.cy,
      size: circle.r,
      borderColor: color,
      borderWidth: marks.strokeWidth,
    });
  }

  for (const rect of marks.rects) {
    page.drawRectangle({
      x: rect.x,
      y: sheetHeight - rect.y - rect.height,
      width: rect.width,
      height: rect.height,
      borderColor: color,
      borderWidth: marks.strokeWidth,
      borderDashArray: [3, 2],
    });
  }

  for (const label of marks.labels) {
    const textWidth = font.widthOfTextAtSize(label.text, label.size);
    let x = label.x;
    if (label.align === 'center') x = label.x - textWidth / 2;
    else if (label.align === 'right') x = label.x - textWidth;
    page.drawText(label.text, {
      x,
      y: sheetHeight - label.y,
      size: label.size,
      font,
      color,
    });
  }
}
