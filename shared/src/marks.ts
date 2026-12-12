import { isFoldedBooklet, isOctavoFoldBooklet } from './sequence.js';
import type { ImpositionPlan, LayoutConfig, RectPt, SidePlan, SizePt } from './types.js';
import { roundPoints, toPoints } from './units.js';

export interface MarkLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Cut guides are dashed so they read as "cut here" instead of a printed rule. */
  dashed?: boolean;
}

export interface MarkCircle {
  cx: number;
  cy: number;
  r: number;
}

export interface MarkRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MarkLabel {
  text: string;
  x: number;
  y: number;
  size: number;
  align: 'left' | 'center' | 'right';
}

export interface SheetMarks {
  lines: MarkLine[];
  circles: MarkCircle[];
  rects: MarkRect[];
  labels: MarkLabel[];
  strokeWidth: number;
  color: string;
}

interface MarkGeometry {
  length: number;
  offset: number;
  thickness: number;
}

function geometry(config: LayoutConfig): MarkGeometry {
  return {
    length: Math.max(1, toPoints(config.marks.size, config.unit)),
    offset: Math.max(0, toPoints(config.marks.offset, config.unit)),
    thickness: Math.max(0.25, toPoints(config.marks.thickness, config.unit)),
  };
}

function inside(rect: RectPt, sheet: SizePt): boolean {
  return (
    rect.x >= -0.01 &&
    rect.y >= -0.01 &&
    rect.x + rect.width <= sheet.width + 0.01 &&
    rect.y + rect.height <= sheet.height + 0.01
  );
}

/** Trim corners: a short horizontal and vertical tick outside each page box. */
function cornerMarks(box: RectPt, sheet: SizePt, geo: MarkGeometry): MarkLine[] {
  const gap = geo.offset;
  const len = geo.length;
  const candidates: MarkLine[] = [
    { x1: box.x - gap - len, y1: box.y, x2: box.x - gap, y2: box.y },
    { x1: box.x + box.width + gap, y1: box.y, x2: box.x + box.width + gap + len, y2: box.y },
    { x1: box.x, y1: box.y - gap - len, x2: box.x, y2: box.y - gap },
    { x1: box.x, y1: box.y + box.height + gap, x2: box.x, y2: box.y + box.height + gap + len },
    { x1: box.x + box.width, y1: box.y - gap - len, x2: box.x + box.width, y2: box.y - gap },
    { x1: box.x + box.width, y1: box.y + box.height + gap, x2: box.x + box.width, y2: box.y + box.height + gap + len },
    { x1: box.x - gap - len, y1: box.y + box.height, x2: box.x - gap, y2: box.y + box.height },
    { x1: box.x + box.width + gap, y1: box.y + box.height, x2: box.x + box.width + gap + len, y2: box.y + box.height },
  ];

  return candidates.filter((line) =>
    inside(
      {
        x: Math.min(line.x1, line.x2),
        y: Math.min(line.y1, line.y2),
        width: Math.abs(line.x2 - line.x1) + Math.abs(line.y2 - line.y1),
        height: Math.abs(line.y2 - line.y1) + Math.abs(line.x2 - line.x1),
      },
      sheet,
    ),
  );
}

export function computeMarks(
  plan: ImpositionPlan,
  side: SidePlan,
  config: LayoutConfig,
  sheetTotal: number,
): SheetMarks {
  const sheet = plan.sheetSize;
  const geo = geometry(config);
  const lines: MarkLine[] = [];
  const circles: MarkCircle[] = [];
  const rects: MarkRect[] = [];
  const labels: MarkLabel[] = [];
  const bleed = toPoints(config.bleed, config.unit);
  const labelSize = Math.min(11, Math.max(5, geo.length * 0.6));

  const boxes = side.pages.filter((page) => !page.blank).map((page) => page.box);

  if (config.marks.crop) {
    for (const box of boxes) lines.push(...cornerMarks(box, sheet, geo));
  }

  if (config.marks.fold && plan.grid.columns >= 2) {
    const half = geo.length / 2;
    const octavoFold = config.mode === 'booklet' && isOctavoFoldBooklet(config.booklet);
    const centerXs = new Set<number>();
    for (const form of plan.grid.forms) {
      centerXs.add(roundPoints(form.x + form.width / 2));
      if (octavoFold) {
        centerXs.add(roundPoints(form.x + form.width * 0.25));
        centerXs.add(roundPoints(form.x + form.width * 0.75));
      }
    }
    for (const centerX of centerXs) {
      lines.push({ x1: centerX, y1: 0, x2: centerX, y2: half });
      lines.push({ x1: centerX, y1: sheet.height - half, x2: centerX, y2: sheet.height });
    }
    if (config.mode === 'booklet' && isFoldedBooklet(config.booklet)) {
      const centerYs = new Set(plan.grid.forms.map((form) => roundPoints(form.y + form.height / 2)));
      for (const centerY of centerYs) {
        lines.push({ x1: 0, y1: centerY, x2: half, y2: centerY });
        lines.push({ x1: sheet.width - half, y1: centerY, x2: sheet.width, y2: centerY });
      }
    }
  }

  // Cut guides are part of the layout, not decoration: without them a nested booklet or a
  // multi-copy sheet cannot be trimmed apart, so they print whatever the mark toggles say.
  lines.push(...plan.grid.cutLines.map((line) => ({ ...line, dashed: true })));

  if (config.marks.registration) {
    const inset = geo.offset + geo.length;
    const r = geo.length / 2.5;
    for (const [cx, cy] of [
      [inset, inset],
      [sheet.width - inset, inset],
      [inset, sheet.height - inset],
      [sheet.width - inset, sheet.height - inset],
    ]) {
      circles.push({ cx: roundPoints(cx), cy: roundPoints(cy), r: roundPoints(r) });
      lines.push({ x1: cx - r * 2, y1: cy, x2: cx + r * 2, y2: cy });
      lines.push({ x1: cx, y1: cy - r * 2, x2: cx, y2: cy + r * 2 });
    }
  }

  if (config.marks.center) {
    const tick = geo.length;
    const cx = sheet.width / 2;
    const cy = sheet.height / 2;
    lines.push({ x1: cx, y1: 0, x2: cx, y2: tick });
    lines.push({ x1: cx, y1: sheet.height, x2: cx, y2: sheet.height - tick });
    lines.push({ x1: 0, y1: cy, x2: tick, y2: cy });
    lines.push({ x1: sheet.width, y1: cy, x2: sheet.width - tick, y2: cy });
  }

  if (config.marks.bleedGuides && bleed > 0) {
    for (const box of boxes) {
      rects.push({
        x: roundPoints(box.x - bleed),
        y: roundPoints(box.y - bleed),
        width: roundPoints(box.width + bleed * 2),
        height: roundPoints(box.height + bleed * 2),
      });
    }
  }

  if (config.marks.pageLabels) {
    for (const page of side.pages) {
      const below = page.box.y + page.box.height + 2 + labelSize;
      const fits = below <= sheet.height - 1;
      labels.push({
        text: page.label,
        x: roundPoints(page.box.x + page.box.width / 2),
        y: roundPoints(fits ? below : page.box.y + labelSize + 2),
        size: roundPoints(labelSize),
        align: 'center',
      });
    }
  }

  if (config.marks.sheetLabels) {
    const sideLabel = side.side === 'back' ? 'back' : 'front';
    const signatureLabel = plan.mode === 'booklet' ? ` sig ${side.signature} of ${maxSignature(plan)}` : '';
    labels.push({
      text: `Sheet ${side.sheetIndex + 1} of ${sheetTotal}${signatureLabel} (${sideLabel})`,
      x: roundPoints(Math.max(geo.offset + 1, 6)),
      y: roundPoints(sheet.height - Math.max(geo.offset + 1, 6)),
      size: roundPoints(labelSize),
      align: 'left',
    });
  }

  return {
    lines: lines.map(roundLine),
    circles,
    rects,
    labels,
    strokeWidth: roundPoints(geo.thickness),
    color: normalizeColor(config.marks.color),
  };
}

function maxSignature(plan: ImpositionPlan): number {
  return plan.sheets.reduce((max, sheet) => Math.max(max, sheet.signature), 1);
}

function roundLine(line: MarkLine): MarkLine {
  return {
    x1: roundPoints(line.x1),
    y1: roundPoints(line.y1),
    x2: roundPoints(line.x2),
    y2: roundPoints(line.y2),
    dashed: line.dashed,
  };
}

export function normalizeColor(input: string): string {
  const value = (input ?? '').trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    const [r, g, b] = value.slice(1).split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return '#000000';
}

/** Converts "#rrggbb" to the 0..1 triples pdf-lib expects. */
export function colorToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeColor(hex);
  return {
    r: parseInt(safe.slice(1, 3), 16) / 255,
    g: parseInt(safe.slice(3, 5), 16) / 255,
    b: parseInt(safe.slice(5, 7), 16) / 255,
  };
}
