import type { BookletConfig, NupConfig } from './types.js';

export const STANDARD_SIGNATURE_SIZES = [4, 8, 12, 16, 24, 32];

/** Booklet faces always print whole spreads, so the value is snapped to an even number. */
export function normalizePagesPerSide(pagesPerSide: number): number {
  const snapped = Math.round((pagesPerSide || 2) / 2) * 2;
  return Math.min(16, Math.max(2, snapped));
}

/** Spreads stacked on one face of the physical sheet. */
export function bookletSpreadsPerSide(pagesPerSide: number): number {
  return normalizePagesPerSide(pagesPerSide) / 2;
}

/** Positions a physical booklet sheet carries: both faces times the pages per face. A signature
 * has to divide by this, otherwise the last sheet of the nest would be incomplete.
 */
export function bookletPositionsPerSheet(pagesPerSide: number): number {
  return normalizePagesPerSide(pagesPerSide) * 2;
}

/**
 * True when 4-per-side booklet sheets use 2-fold quarto imposition (top row rotated 180°
 * so folding horizontally then vertically yields a complete upright booklet without cutting).
 */
export function isQuartoFoldBooklet(booklet: Pick<BookletConfig, 'pagesPerSide' | 'sheetStyle'>): boolean {
  return normalizePagesPerSide(booklet.pagesPerSide) === 4 && (booklet.sheetStyle ?? 'fold') === 'fold';
}

/**
 * True when 8-per-side booklet sheets use 3-fold octavo imposition (4x2 grid, top row rotated 180°).
 */
export function isOctavoFoldBooklet(booklet: Pick<BookletConfig, 'pagesPerSide' | 'sheetStyle'>): boolean {
  return normalizePagesPerSide(booklet.pagesPerSide) === 8 && (booklet.sheetStyle ?? 'fold') === 'fold';
}

/** True when a multi-spread booklet sheet is folded directly instead of cut-and-nested. */
export function isFoldedBooklet(booklet: Pick<BookletConfig, 'pagesPerSide' | 'sheetStyle'>): boolean {
  return isQuartoFoldBooklet(booklet) || isOctavoFoldBooklet(booklet);
}

/** A source page number, or `null` for a deliberately blank position. */
export type Slot = number | null;

export interface SheetSlots {
  front: Slot[];
  back: Slot[] | null;
  /** 1-based signature the sheet belongs to. */
  signature: number;
}

/**
 * Sequential N-up: consecutive pages, padded to a full grid so every sheet carries the
 * same cell layout. Trailing blanks are dropped when `includeBlankPages` is false.
 */
export function buildNupSheets(pages: Slot[], nup: NupConfig): SheetSlots[] {
  const capacity = Math.max(1, nup.columns * nup.rows);
  const sheets: SheetSlots[] = [];
  const source = pages.length === 0 ? [] : pages;

  for (let start = 0; start < source.length; start += capacity) {
    const chunk = source.slice(start, start + capacity);
    const slots: Slot[] = [...chunk];
    while (slots.length < capacity) slots.push(null);
    if (!nup.includeBlankPages) {
      while (slots.length > chunk.length && slots[slots.length - 1] === null) slots.pop();
    }
    sheets.push({ front: slots, back: null, signature: 1 });
  }

  if (sheets.length === 0) sheets.push({ front: [], back: null, signature: 1 });
  return sheets;
}

/**
 * Booklet imposition.
 *
 * A signature of N content positions (N always a multiple of 4) folds from N/4 sheets.
 * For sheet `s` (0-based) of a left-bound signature the arrangement is:
 *
 *   front: [N-2s] [2s+1]      back: [2s+2] [N-2s-1]
 *
 * so an 8-page signature prints sheet 1 as `8|1` then `2|7` and sheet 2 as `6|3` then
 * `4|5` — folding those sheets gives the reading order 1..8. A right-bound book is the
 * horizontal mirror of the same maths.
 */
export function buildBookletSheets(input: Slot[], booklet: BookletConfig): SheetSlots[] {
  const pages = withOptionalBlanks(input, booklet);
  const signatureSize = resolveSignatureSize(pages.length, booklet);
  const sheets: SheetSlots[] = [];

  if (pages.length === 0) return sheets;

  let signature = 0;
  for (let offset = 0; offset < pages.length; offset += signatureSize) {
    signature += 1;
    const chunk = pages.slice(offset, offset + signatureSize);
    for (const sheet of layoutSignature(chunk, booklet)) {
      sheets.push({ ...sheet, signature });
    }
  }

  return sheets;
}

function layoutSignature(chunk: Slot[], booklet: BookletConfig): SheetSlots[] {
  const spreads = bookletSpreadsPerSide(booklet.pagesPerSide);
  const padded: Slot[] = [...chunk];
  while (padded.length % (4 * spreads) !== 0) padded.push(null);
  const total = padded.length;

  if (isQuartoFoldBooklet(booklet)) {
    return layoutQuartoFoldSignature(padded, total, booklet.binding);
  }
  if (isOctavoFoldBooklet(booklet)) {
    return layoutOctavoFoldSignature(padded, total, booklet.binding);
  }

  // One virtual sheet per spread pair: the classic saddle-stitch order.
  const virtual: { front: Slot[]; back: Slot[] }[] = [];
  for (let s = 0; s < total / 4; s += 1) {
    const frontOuter = padded[total - 1 - 2 * s];
    const frontInner = padded[2 * s];
    const backOuter = padded[2 * s + 1];
    const backInner = padded[total - 2 - 2 * s];

    virtual.push({
      front: booklet.binding === 'right' ? [frontInner, frontOuter] : [frontOuter, frontInner],
      back: booklet.binding === 'right' ? [backInner, backOuter] : [backOuter, backInner],
    });
  }

  // Stacking `spreads` virtual sheets on one physical sheet keeps every spread upright: the
  // sheet is cut along the section lines and the strips nest outermost-first.
  const sheets: SheetSlots[] = [];
  for (let start = 0; start < virtual.length; start += spreads) {
    const front: Slot[] = [];
    const back: Slot[] = [];
    for (const sheet of virtual.slice(start, start + spreads)) {
      front.push(...sheet.front);
      back.push(...sheet.back);
    }
    sheets.push({ front, back, signature: 0 });
  }

  return sheets;
}

/**
 * 2-fold quarto imposition (4 pages per side = 8 pages per physical sheet).
 * For an 8-page sheet (`total = 8`, `s = 0`), left-bound places:
 *   front top (180°): [5, 4]   front bottom (0°): [8, 1]
 *   back  top (180°): [3, 6]   back  bottom (0°): [2, 7]
 * Folding the top half behind the bottom half, then the left half behind the right half,
 * yields reading order 1..8 with every page upright. Multi-sheet signatures fold each sheet
 * the same way and nest inner folded sheets inside outer ones.
 */
function layoutQuartoFoldSignature(padded: Slot[], total: number, binding: BookletConfig['binding']): SheetSlots[] {
  const sheets: SheetSlots[] = [];
  const mirror = (pair: [Slot, Slot]): [Slot, Slot] => (binding === 'right' ? [pair[1], pair[0]] : pair);

  for (let s = 0; s < total / 8; s += 1) {
    const frontTop = mirror([padded[total - 4 - 4 * s], padded[4 * s + 3]]);
    const frontBottom = mirror([padded[total - 1 - 4 * s], padded[4 * s]]);
    const backTop = mirror([padded[4 * s + 2], padded[total - 3 - 4 * s]]);
    const backBottom = mirror([padded[4 * s + 1], padded[total - 2 - 4 * s]]);

    sheets.push({
      front: [...frontTop, ...frontBottom],
      back: [...backTop, ...backBottom],
      signature: 0,
    });
  }

  return sheets;
}

/**
 * 3-fold octavo imposition (8 pages per side = 16 pages per physical sheet, 4x2 grid).
 * For a 16-page sheet (`total = 16`, `s = 0`), left-bound places:
 *   front top (180°): [5, 12, 13, 4]   front bottom (0°): [8, 9, 16, 1]
 *   back  top (180°): [3, 14, 11, 6]   back  bottom (0°): [2, 15, 10, 7]
 * Fold top behind bottom, left half behind right half, then quarter-fold left behind right.
 */
function layoutOctavoFoldSignature(padded: Slot[], total: number, binding: BookletConfig['binding']): SheetSlots[] {
  const sheets: SheetSlots[] = [];
  const mirror = (row: Slot[]): Slot[] => (binding === 'right' ? [...row].reverse() : row);

  for (let s = 0; s < total / 16; s += 1) {
    const low = 8 * s;
    const high = total - 1 - 8 * s;
    const frontTop = mirror([padded[low + 4], padded[high - 4], padded[high - 3], padded[low + 3]]);
    const frontBottom = mirror([padded[low + 7], padded[high - 7], padded[high], padded[low]]);
    const backTop = mirror([padded[low + 2], padded[high - 2], padded[high - 5], padded[low + 5]]);
    const backBottom = mirror([padded[low + 1], padded[high - 1], padded[high - 6], padded[low + 6]]);

    sheets.push({
      front: [...frontTop, ...frontBottom],
      back: [...backTop, ...backBottom],
      signature: 0,
    });
  }

  return sheets;
}

/** Optional manual blanks, inserted before the signature padding runs. */
export function withOptionalBlanks(pages: Slot[], booklet: BookletConfig): Slot[] {
  const out: Slot[] = [...pages];
  if (booklet.leadingBlank) out.unshift(null);
  if (booklet.trailingBlank) out.push(null);
  return out;
}

/**
 * Booklet faces are two columns wide for 2-per-side, 2x2 quarto, and cut-and-nest modes;
 * 8-per-side folded octavo uses a 4x2 grid.
 */
export function bookletGrid(
  pagesPerSide: number,
  sheetStyle: BookletConfig['sheetStyle'] = 'fold',
): { columns: number; rows: number } {
  if (isOctavoFoldBooklet({ pagesPerSide, sheetStyle })) {
    return { columns: 4, rows: 2 };
  }
  return { columns: 2, rows: bookletSpreadsPerSide(pagesPerSide) };
}

export function resolveSignatureSize(pageCount: number, booklet: BookletConfig): number {
  const step = bookletPositionsPerSheet(booklet.pagesPerSide);
  if (!booklet.autoSignature && booklet.signatureSize >= 4) {
    return Math.max(step, Math.ceil(booklet.signatureSize / step) * step);
  }
  // Folded quarto (8pp) and octavo (16pp) sheets each fold into their own complete section in reading order.
  if (isFoldedBooklet(booklet)) {
    return step;
  }
  for (const size of STANDARD_SIGNATURE_SIZES) {
    if (size % step === 0 && size >= pageCount) return size;
  }
  if (step <= 4) return 16;
  // Long documents keep a stackable signature instead of one enormous section.
  const largest = [...STANDARD_SIGNATURE_SIZES].reverse().find((size) => size % step === 0);
  return Math.max(step, largest ?? step);
}

export function signatureCount(pageCount: number, signatureSize: number): number {
  if (signatureSize <= 0 || pageCount <= 0) return 0;
  return Math.ceil(pageCount / signatureSize);
}

/** A booklet signature only folds correctly when its length fills every sheet of the nest. */
export function blankPagesNeeded(pageCount: number, step = 4): number {
  const size = Math.max(4, step);
  const remainder = pageCount % size;
  return remainder === 0 ? 0 : size - remainder;
}

/** Every source page the booklet prints, in print order — used to validate the algorithm. */
export function bookletPageOrder(input: Slot[], booklet: BookletConfig): number[] {
  const sheets = buildBookletSheets(input, booklet);
  const order: number[] = [];
  for (const sheet of sheets) {
    for (const slot of [...sheet.front, ...(sheet.back ?? [])]) {
      if (slot !== null) order.push(slot);
    }
  }
  return order;
}
