import { computeMarks, type ImpositionPlan, type LayoutConfig, type PlacedPage, type SidePlan } from '@printlayout/shared';
import type { ThumbnailMap } from './thumbnails';

export interface GuideOptions {
  showMargins: boolean;
  showCells: boolean;
  showPageLabels: boolean;
}

export interface SheetDrawOptions {
  canvas: HTMLCanvasElement;
  plan: ImpositionPlan;
  side: SidePlan;
  config: LayoutConfig;
  pxPerPt: number;
  thumbs: ThumbnailMap;
  getHiResCanvas?: (pageNumber: number | null) => HTMLCanvasElement | null;
  guides: GuideOptions;
}

const GUIDE = '#93c5fd';
const CELL = '#c8d3e8';
const BLANK = '#e6ebf5';
const ROTATED = '#d97706';

const mipCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement[]>();

/**
 * Downscaling a 2400px canvas directly to ~200px in one Canvas2D drawImage call produces
 * broken, speckled strokes in Chromium/Skia. Halving iteratively into a cached mip chain
 * keeps every downscale step <= 2x so text stays legible at any zoom level.
 */
function pickMipSource(source: HTMLCanvasElement, targetDeviceW: number, targetDeviceH: number): HTMLCanvasElement {
  const reqW = Math.max(1, targetDeviceW);
  const reqH = Math.max(1, targetDeviceH);
  if (source.width <= reqW * 2 && source.height <= reqH * 2) return source;

  let chain = mipCache.get(source);
  if (!chain) {
    chain = [source];
    mipCache.set(source, chain);
  }

  let best = chain[0];
  for (let i = 1; i < 6; i += 1) {
    let next = chain[i];
    if (!next) {
      const prev = chain[i - 1];
      const nw = Math.floor(prev.width / 2);
      const nh = Math.floor(prev.height / 2);
      if (nw < 64 || nh < 64) break;
      const step = document.createElement('canvas');
      step.width = nw;
      step.height = nh;
      const sctx = step.getContext('2d');
      if (!sctx) break;
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(prev, 0, 0, nw, nh);
      chain[i] = step;
      next = step;
    }

    if (next.width >= reqW && next.height >= reqH) {
      best = next;
    } else {
      break;
    }
  }
  return best;
}

/** Paints one physical sheet exactly the way the exporter lays it out. */
export function drawSheet({
  canvas,
  plan,
  side,
  config,
  pxPerPt,
  thumbs,
  getHiResCanvas,
  guides,
}: SheetDrawOptions): void {
  const k = pxPerPt;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const width = Math.max(1, Math.round(plan.sheetSize.width * k));
  const height = Math.max(1, Math.round(plan.sheetSize.height * k));

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (guides.showMargins) drawGuides(ctx, plan, k);
  if (guides.showCells) drawCells(ctx, plan, side, k);

  for (const placed of side.pages) drawPlaced(ctx, placed, k, dpr, thumbs, getHiResCanvas);

  drawMarks(ctx, plan, side, config, k);
  if (guides.showPageLabels) {
    for (const placed of side.pages) drawPageChip(ctx, placed, k);
  }
}

function drawGuides(ctx: CanvasRenderingContext2D, plan: ImpositionPlan, k: number): void {
  const area = plan.grid.contentArea;
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = GUIDE;
  ctx.strokeRect(area.x * k, area.y * k, area.width * k, area.height * k);
  ctx.restore();
}

function drawCells(ctx: CanvasRenderingContext2D, plan: ImpositionPlan, side: SidePlan, k: number): void {
  const { cells } = plan.grid;
  if (!side.pages[0] || cells.length === 0) return;

  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = CELL;
  for (const cell of cells) {
    ctx.strokeRect(cell.x * k, cell.y * k, cell.width * k, cell.height * k);
  }
  ctx.restore();
}

function drawPlaced(
  ctx: CanvasRenderingContext2D,
  placed: PlacedPage,
  k: number,
  dpr: number,
  thumbs: ThumbnailMap,
  getHiResCanvas?: (pageNumber: number | null) => HTMLCanvasElement | null,
): void {
  const bx = placed.box.x * k;
  const by = placed.box.y * k;
  const bw = placed.box.width * k;
  const bh = placed.box.height * k;

  if (placed.blank || placed.sourcePage === null) {
    drawBlank(ctx, bx, by, bw, bh);
    return;
  }

  const thumb = getHiResCanvas?.(placed.sourcePage) ?? thumbs.get(placed.sourcePage);
  if (!thumb) {
    drawPlaceholder(ctx, bx, by, bw, bh, placed.label);
    return;
  }

  const angle = (placed.rotation * Math.PI) / 180;
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();
  ctx.translate(bx + bw / 2, by + bh / 2);
  if (angle !== 0) ctx.rotate(angle);

  if (placed.crop) {
    const src = pickMipSource(
      thumb,
      (bw * dpr) / Math.max(0.05, placed.crop.w),
      (bh * dpr) / Math.max(0.05, placed.crop.h),
    );
    const sx = placed.crop.x * src.width;
    const sy = placed.crop.y * src.height;
    const sw = Math.max(1, placed.crop.w * src.width);
    const sh = Math.max(1, placed.crop.h * src.height);
    ctx.drawImage(src, sx, sy, sw, sh, -bw / 2, -bh / 2, bw, bh);
  } else {
    const dw = placed.naturalSize.width * placed.scale * k;
    const dh = placed.naturalSize.height * placed.scale * k;
    const src = pickMipSource(thumb, dw * dpr, dh * dpr);
    ctx.drawImage(src, -dw / 2, -dh / 2, dw, dh);
  }
  ctx.restore();

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = placed.overflow ? '#dc2626' : '#c8d3e8';
  ctx.strokeRect(bx, by, bw, bh);
  if (placed.autoRotated) {
    ctx.setLineDash([4, 2]);
    ctx.strokeStyle = ROTATED;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
  }
  ctx.restore();
}

function drawBlank(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = BLANK;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#9aabd0';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y + h);
  ctx.moveTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.stroke();
  ctx.restore();
}

function drawPlaceholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string): void {
  ctx.save();
  ctx.fillStyle = '#f4f6fb';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = CELL;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#6680b4';
  ctx.font = `${Math.max(9, Math.min(14, h / 8))}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
}

function drawPageChip(ctx: CanvasRenderingContext2D, placed: PlacedPage, k: number): void {
  const text = placed.blank ? 'blank' : placed.label;
  const size = Math.max(9, Math.min(12, placed.box.width * k * 0.14));
  ctx.save();
  ctx.font = `600 ${size}px Inter, sans-serif`;
  const pad = size * 0.45;
  const w = ctx.measureText(text).width + pad * 2;
  const h = size + pad * 1.2;
  const x = placed.box.x * k + 3;
  const y = placed.box.y * k + 3;
  ctx.fillStyle = placed.autoRotated ? 'rgba(217, 119, 6, 0.92)' : 'rgba(27, 36, 56, 0.82)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, x + pad, y + pad * 0.6);
  ctx.restore();
}

function drawMarks(
  ctx: CanvasRenderingContext2D,
  plan: ImpositionPlan,
  side: SidePlan,
  config: LayoutConfig,
  k: number,
): void {
  const marks = computeMarks(plan, side, config, plan.sheets.length);
  if (marks.lines.length + marks.circles.length + marks.rects.length + marks.labels.length === 0) return;

  ctx.save();
  ctx.strokeStyle = marks.color;
  ctx.fillStyle = marks.color;
  ctx.lineWidth = Math.max(0.6, marks.strokeWidth * k);
  ctx.lineCap = 'square';

  ctx.beginPath();
  for (const line of marks.lines) {
    if (line.dashed) continue;
    ctx.moveTo(line.x1 * k, line.y1 * k);
    ctx.lineTo(line.x2 * k, line.y2 * k);
  }
  ctx.stroke();

  if (marks.lines.some((line) => line.dashed)) {
    ctx.setLineDash([4 * k, 3 * k]);
    ctx.beginPath();
    for (const line of marks.lines) {
      if (!line.dashed) continue;
      ctx.moveTo(line.x1 * k, line.y1 * k);
      ctx.lineTo(line.x2 * k, line.y2 * k);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const circle of marks.circles) {
    ctx.beginPath();
    ctx.arc(circle.cx * k, circle.cy * k, Math.max(0.5, circle.r * k), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.setLineDash([3 * k, 2 * k]);
  for (const rect of marks.rects) {
    ctx.strokeRect(rect.x * k, rect.y * k, rect.width * k, rect.height * k);
  }
  ctx.setLineDash([]);

  for (const label of marks.labels) {
    ctx.font = `${Math.max(6, label.size * k)}px Inter, sans-serif`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = label.align === 'center' ? 'center' : label.align === 'right' ? 'right' : 'left';
    ctx.fillText(label.text, label.x * k, label.y * k);
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
