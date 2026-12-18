import { describe, expect, it } from 'vitest';
import {
  blankPagesNeeded,
  bookletPageOrder,
  buildBookletSheets,
  buildFoldedBookLeaves,
  buildPlan,
  buildPrintInstructions,
  computeMarks,
  defaultConfig,
  resolveSignatureSize,
  type BookletConfig,
  type DocumentInfo,
  type LayoutConfig,
} from '@printlayout/shared';

function fakeDocument(pageCount: number, width = 419.53, height = 595.28): DocumentInfo {
  return {
    documentId: 'booklet-test',
    fileName: 'booklet.pdf',
    sizeBytes: 1024,
    pageCount,
    pages: Array.from({ length: pageCount }, (_, i) => ({
      number: i + 1,
      width,
      height,
      rotation: 0,
    })),
  };
}

function booklet(overrides: Partial<BookletConfig> = {}): BookletConfig {
  return { ...defaultConfig().booklet, autoSignature: false, signatureSize: 8, ...overrides };
}

function config(overrides: Partial<LayoutConfig> = {}): LayoutConfig {
  return {
    ...defaultConfig(),
    mode: 'booklet',
    sheet: { presetId: 'A4', orientation: 'portrait' },
    booklet: booklet(),
    ...overrides,
  } as LayoutConfig;
}

/**
 * A folded sheet contributes the spread it is drawn as, so the printed order is verified by
 * reading each side left to right. `bookletPageOrder` covers the same ground from the
 * sequence module; the plan tests below check the geometry of the same arrangement.
 */
describe('booklet signature maths', () => {
  it('reproduces the 8-page worked example from the specification', () => {
    const sheets = buildBookletSheets([1, 2, 3, 4, 5, 6, 7, 8], booklet({ signatureSize: 8 }));
    expect(sheets).toHaveLength(2);
    expect(sheets[0].front).toEqual([8, 1]);
    expect(sheets[0].back).toEqual([2, 7]);
    expect(sheets[1].front).toEqual([6, 3]);
    expect(sheets[1].back).toEqual([4, 5]);
  });

  it('builds the 4-page booklet as one sheet', () => {
    const sheets = buildBookletSheets([1, 2, 3, 4], booklet({ signatureSize: 4 }));
    expect(sheets).toEqual([{ front: [4, 1], back: [2, 3], signature: 1 }]);
  });

  it('builds a 16-page booklet as four sheets in the correct spread order', () => {
    const pages = Array.from({ length: 16 }, (_, i) => i + 1);
    const sheets = buildBookletSheets(pages, booklet({ signatureSize: 16 }));
    expect(sheets).toHaveLength(4);
    expect(sheets.map((s) => s.front)).toEqual([
      [16, 1],
      [14, 3],
      [12, 5],
      [10, 7],
    ]);
    expect(sheets.map((s) => s.back)).toEqual([
      [2, 15],
      [4, 13],
      [6, 11],
      [8, 9],
    ]);
  });

  it('builds a 32-page booklet as eight sheets', () => {
    const pages = Array.from({ length: 32 }, (_, i) => i + 1);
    const sheets = buildBookletSheets(pages, booklet({ signatureSize: 32 }));
    expect(sheets).toHaveLength(8);
    expect(sheets[0].front).toEqual([32, 1]);
    expect(sheets[7].front).toEqual([18, 15]);
    expect(sheets[7].back).toEqual([16, 17]);
  });

  it('inserts blank pages automatically for a 6-page document', () => {
    const sheets = buildBookletSheets([1, 2, 3, 4, 5, 6], booklet({ signatureSize: 8 }));
    expect(sheets).toHaveLength(2);
    const all = sheets.flatMap((s) => [...s.front, ...(s.back ?? [])]);
    expect(all.filter((slot) => slot === null)).toHaveLength(2);
    expect(all.filter((slot) => slot !== null).sort((a, b) => (a as number) - (b as number))).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it('splits long documents into multiple signatures', () => {
    const pages = Array.from({ length: 24 }, (_, i) => i + 1);
    const sheets = buildBookletSheets(pages, booklet({ signatureSize: 8 }));
    expect(sheets).toHaveLength(6);
    expect(sheets.map((s) => s.signature)).toEqual([1, 1, 2, 2, 3, 3]);
    // Each signature is self-contained: the second one starts at page 9, so its outer
    // spread pairs page 16 with page 9.
    expect(sheets[2].front).toEqual([16, 9]);
  });

  it('mirrors the spread for right-bound (RTL) books', () => {
    const pages = [1, 2, 3, 4, 5, 6, 7, 8];
    const left = buildBookletSheets(pages, booklet({ binding: 'left' }));
    const right = buildBookletSheets(pages, booklet({ binding: 'right' }));
    expect(right[0].front).toEqual([...left[0].front].reverse());
    expect(right[0].back).toEqual([...left[0].back!].reverse());
  });

  it('keeps every page exactly once in print order', () => {
    const pages = Array.from({ length: 14 }, (_, i) => i + 1);
    const order = bookletPageOrder(pages, booklet({ signatureSize: 16 }));
    expect([...order].sort((a, b) => a - b)).toEqual(pages);
    expect(order).toHaveLength(pages.length);
  });

  it('auto-calculates a signature that fits the document', () => {
    const auto = booklet({ autoSignature: true, signatureSize: 0 });
    expect(resolveSignatureSize(6, auto)).toBe(8);
    expect(resolveSignatureSize(8, auto)).toBe(8);
    expect(resolveSignatureSize(20, auto)).toBe(24);
    expect(resolveSignatureSize(40, auto)).toBe(16);
  });

  it('reports how many blanks a signature needs', () => {
    expect(blankPagesNeeded(8)).toBe(0);
    expect(blankPagesNeeded(6)).toBe(2);
    expect(blankPagesNeeded(1)).toBe(3);
  });

  it('honours manual leading and trailing blanks', () => {
    const withLeading = buildBookletSheets([1, 2, 3, 4], booklet({ leadingBlank: true, signatureSize: 8 }));
    const firstSpread = [...withLeading[0].front, ...(withLeading[0].back ?? [])];
    expect(firstSpread.filter((slot) => slot === null).length).toBeGreaterThan(0);
  });
});

describe('booklet plan', () => {
  it('emits a front and a back side per physical sheet', () => {
    const doc = fakeDocument(8);
    const plan = buildPlan(doc, config());
    expect(plan.sheets).toHaveLength(2);
    expect(plan.sides).toHaveLength(4);
    expect(plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([8, 1]);
    expect(plan.sheets[0].back?.pages.map((p) => p.sourcePage)).toEqual([2, 7]);
  });

  it('lays the two pages side by side inside the sheet', () => {
    const doc = fakeDocument(8);
    const plan = buildPlan(doc, config());
    const [left, right] = plan.sheets[0].front.pages;
    expect(left.box.x).toBeLessThan(right.box.x);
    expect(Math.abs(left.box.y - right.box.y)).toBeLessThan(0.01);
    expect(right.box.x + right.box.width).toBeLessThanOrEqual(plan.sheetSize.width + 0.01);
  });

  it('widens the spine gap with the binding allowance', () => {
    const doc = fakeDocument(8);
    const tight = buildPlan(doc, config({ spacing: { ...defaultConfig().spacing, bindingAllowance: 0 } }));
    const loose = buildPlan(doc, config({ spacing: { ...defaultConfig().spacing, bindingAllowance: 20 } }));
    const gap = (plan: typeof tight): number => {
      const [l, r] = plan.sheets[0].front.pages;
      return r.box.x - (l.box.x + l.box.width);
    };
    expect(gap(loose)).toBeGreaterThan(gap(tight));
  });

  it('shifts inner sheets outward when creep compensation is on', () => {
    const doc = fakeDocument(16);
    const cfg = config({
      booklet: booklet({ signatureSize: 16 }),
      spacing: { ...defaultConfig().spacing, creep: 1.5 },
    });
    const plan = buildPlan(doc, cfg);
    const outerLeft = plan.sheets[0].front.pages[0].creepOffset;
    const innerLeft = plan.sheets[1].front.pages[0].creepOffset;
    expect(outerLeft).toBe(0);
    expect(innerLeft).toBeLessThan(0);
    expect(Math.abs(innerLeft)).toBeGreaterThan(Math.abs(outerLeft));
  });

  it('flags the signature padding as an informational warning', () => {
    const doc = fakeDocument(6);
    const plan = buildPlan(doc, config());
    expect(plan.warnings.some((w) => w.message.includes('blank page'))).toBe(true);
  });

  it('omits the empty final face when blank pages are excluded', () => {
    const doc = fakeDocument(1);
    const cfg = config({
      mode: 'booklet',
      booklet: booklet({ autoSignature: false, signatureSize: 4, includeBlankPages: false }),
    });
    const withBlanks = buildPlan(doc, config({ mode: 'booklet', booklet: booklet({ autoSignature: false, signatureSize: 4 }) }));
    const trimmed = buildPlan(doc, cfg);

    expect(withBlanks.sides).toHaveLength(2);
    expect(trimmed.sides).toHaveLength(1);
    expect(trimmed.sheets[0].back).toBeNull();
    expect(trimmed.warnings.some((warning) => warning.message.includes('empty face'))).toBe(true);
  });
});

describe('booklet pages per side (folded quarto & cut-and-nest)', () => {
  it('lays out an 8-page quarto sheet for 2-fold binding with top row rotated 180°', () => {
    const sheets = buildBookletSheets([1, 2, 3, 4, 5, 6, 7, 8], booklet({ signatureSize: 8, pagesPerSide: 4 }));
    expect(sheets).toHaveLength(1);
    expect(sheets[0].front).toEqual([5, 4, 8, 1]);
    expect(sheets[0].back).toEqual([3, 6, 2, 7]);

    const plan = buildPlan(
      fakeDocument(8),
      config({
        booklet: booklet({ signatureSize: 8, pagesPerSide: 4 }),
        marks: { ...defaultConfig().marks, fold: true },
      }),
    );
    expect(plan.grid).toMatchObject({ columns: 2, rows: 2 });
    expect(plan.grid.cutLines).toHaveLength(0);
    expect(plan.sheets[0].front.pages.map((page) => [page.sourcePage, page.rotation])).toEqual([
      [5, 180],
      [4, 180],
      [8, 0],
      [1, 0],
    ]);
    expect(plan.sheets[0].back?.pages.map((page) => [page.sourcePage, page.rotation])).toEqual([
      [3, 180],
      [6, 180],
      [2, 0],
      [7, 0],
    ]);

    const marks = computeMarks(plan, plan.sheets[0].front, config({ booklet: booklet({ signatureSize: 8, pagesPerSide: 4 }), marks: { ...defaultConfig().marks, fold: true } }), 1);
    // Vertical center fold ticks (top/bottom) + horizontal center fold ticks (left/right).
    expect(marks.lines.filter((line) => !line.dashed)).toHaveLength(4);
  });

  it('nests sixteen pages onto two folded quarto sheets when signatureSize is manually 16', () => {
    const pages = Array.from({ length: 16 }, (_, i) => i + 1);
    const sheets = buildBookletSheets(pages, booklet({ autoSignature: false, signatureSize: 16, pagesPerSide: 4 }));
    expect(sheets).toHaveLength(2);
    expect(sheets[0].front).toEqual([13, 4, 16, 1]);
    expect(sheets[0].back).toEqual([3, 14, 2, 15]);
    expect(sheets[1].front).toEqual([9, 8, 12, 5]);
    expect(sheets[1].back).toEqual([7, 10, 6, 11]);
  });

  it('lays out a 32-page document as 4 sequential 8-page quarto sheets in autoSignature mode', () => {
    const autoQuarto = booklet({ autoSignature: true, signatureSize: 0, pagesPerSide: 4 });
    expect(resolveSignatureSize(32, autoQuarto)).toBe(8);

    const plan = buildPlan(fakeDocument(32), config({ booklet: autoQuarto }));
    expect(plan.sheets).toHaveLength(4);
    expect(plan.sheets.map((s) => s.signature)).toEqual([1, 2, 3, 4]);

    // Sheet 1: pages 1-8
    expect(plan.sheets[0].front.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [5, 180],
      [4, 180],
      [8, 0],
      [1, 0],
    ]);
    expect(plan.sheets[0].back?.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [3, 180],
      [6, 180],
      [2, 0],
      [7, 0],
    ]);

    // Sheet 2: pages 9-16
    expect(plan.sheets[1].front.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [13, 180],
      [12, 180],
      [16, 0],
      [9, 0],
    ]);
    expect(plan.sheets[1].back?.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [11, 180],
      [14, 180],
      [10, 0],
      [15, 0],
    ]);

    // Sheet 3: pages 17-24
    expect(plan.sheets[2].front.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [21, 180],
      [20, 180],
      [24, 0],
      [17, 0],
    ]);
    expect(plan.sheets[2].back?.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [19, 180],
      [22, 180],
      [18, 0],
      [23, 0],
    ]);

    // Sheet 4: pages 25-32
    expect(plan.sheets[3].front.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [29, 180],
      [28, 180],
      [32, 0],
      [25, 0],
    ]);
    expect(plan.sheets[3].back?.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [27, 180],
      [30, 180],
      [26, 0],
      [31, 0],
    ]);
  });

  it('pads 6-page and 7-page documents cleanly in quarto fold mode', () => {
    const six = buildBookletSheets([1, 2, 3, 4, 5, 6], booklet({ autoSignature: true, pagesPerSide: 4 }));
    expect(six).toHaveLength(1);
    expect(six[0].front).toEqual([5, 4, null, 1]);
    expect(six[0].back).toEqual([3, 6, 2, null]);

    const seven = buildBookletSheets([1, 2, 3, 4, 5, 6, 7], booklet({ autoSignature: true, pagesPerSide: 4 }));
    expect(seven).toHaveLength(1);
    expect(seven[0].front).toEqual([5, 4, null, 1]);
    expect(seven[0].back).toEqual([3, 6, 2, 7]);
  });

  it('lays out 8 pages per side as a 4x2 3-fold octavo sheet by default', () => {
    const autoOctavo = booklet({ autoSignature: true, signatureSize: 0, pagesPerSide: 8 });
    expect(resolveSignatureSize(32, autoOctavo)).toBe(16);

    const plan = buildPlan(
      fakeDocument(32),
      config({
        sheet: { presetId: 'A4', orientation: 'landscape' },
        booklet: autoOctavo,
      }),
    );
    expect(plan.grid).toMatchObject({ columns: 4, rows: 2 });
    expect(plan.grid.cutLines).toHaveLength(0);
    expect(plan.sheets).toHaveLength(2);
    expect(plan.sheets[0].front.pages.map((p) => [p.sourcePage, p.rotation])).toEqual([
      [5, 180],
      [12, 180],
      [13, 180],
      [4, 180],
      [8, 0],
      [9, 0],
      [16, 0],
      [1, 0],
    ]);
    expect(plan.sheets[1].front.pages.map((p) => p.sourcePage)).toEqual([21, 28, 29, 20, 24, 25, 32, 17]);
  });

  it('mirrors quarto fold rows horizontally for right-bound books', () => {
    const sheets = buildBookletSheets(
      [1, 2, 3, 4, 5, 6, 7, 8],
      booklet({ signatureSize: 8, pagesPerSide: 4, binding: 'right' }),
    );
    expect(sheets[0].front).toEqual([4, 5, 1, 8]);
    expect(sheets[0].back).toEqual([6, 3, 7, 2]);
  });

  it('keeps cut-nest signature rounding for stacked press sections', () => {
    const cfg = booklet({ autoSignature: true, signatureSize: 0, pagesPerSide: 4, sheetStyle: 'cut-nest' });
    expect(resolveSignatureSize(10, cfg)).toBe(16);
    expect(blankPagesNeeded(10, 8)).toBe(6);
  });

  it('stacks two spreads on a face without rotating when sheetStyle is cut-nest', () => {
    const sheets = buildBookletSheets(
      [1, 2, 3, 4, 5, 6, 7, 8],
      booklet({ signatureSize: 8, pagesPerSide: 4, sheetStyle: 'cut-nest' }),
    );
    expect(sheets).toHaveLength(1);
    expect(sheets[0].front).toEqual([8, 1, 6, 3]);
    expect(sheets[0].back).toEqual([2, 7, 4, 5]);
  });

  it('nests sixteen pages onto two physical sheets at four per side in cut-nest mode', () => {
    const pages = Array.from({ length: 16 }, (_, i) => i + 1);
    const sheets = buildBookletSheets(pages, booklet({ signatureSize: 16, pagesPerSide: 4, sheetStyle: 'cut-nest' }));
    expect(sheets).toHaveLength(2);
    expect(sheets[0].front).toEqual([16, 1, 14, 3]);
    expect(sheets[0].back).toEqual([2, 15, 4, 13]);
    expect(sheets[1].front).toEqual([12, 5, 10, 7]);
    expect(sheets[1].back).toEqual([6, 11, 8, 9]);
  });

  it('rounds the cut-nest signature up so the last nested sheet is never short', () => {
    const cfg = booklet({ autoSignature: true, signatureSize: 0, pagesPerSide: 4, sheetStyle: 'cut-nest' });
    expect(resolveSignatureSize(10, cfg)).toBe(16);
    expect(blankPagesNeeded(10, 8)).toBe(6);
  });

  it('gives cut-nest stacked spreads their own rows and a section cut line', () => {
    const plan = buildPlan(
      fakeDocument(8),
      config({ booklet: booklet({ signatureSize: 8, pagesPerSide: 4, sheetStyle: 'cut-nest' }) }),
    );
    expect(plan.grid).toMatchObject({ columns: 2, rows: 2 });
    expect(plan.grid.cells).toHaveLength(4);
    expect(plan.grid.cells[2].y).toBeGreaterThan(plan.grid.cells[0].y);
    expect(plan.grid.cutLines).toHaveLength(1);
    expect(plan.sheets[0].front.pages.map((page) => page.label)).toEqual(['P8', 'P1', 'P6', 'P3']);
  });

  it('tells the user to fold horizontally then vertically in quarto mode and cut/nest in cut-nest mode', () => {
    const foldCfg = config({ booklet: booklet({ signatureSize: 8, pagesPerSide: 4, sheetStyle: 'fold' }) });
    const foldInstructions = buildPrintInstructions(foldCfg, buildPlan(fakeDocument(8), foldCfg));
    expect(foldInstructions.steps.map((step) => step.title)).not.toContain('5. Cut the sections and nest them');
    expect(foldInstructions.folding.join(' ')).toContain('180°');

    const nestCfg = config({ booklet: booklet({ signatureSize: 8, pagesPerSide: 4, sheetStyle: 'cut-nest' }) });
    const nestInstructions = buildPrintInstructions(nestCfg, buildPlan(fakeDocument(8), nestCfg));
    expect(nestInstructions.steps.map((step) => step.title)).toContain('5. Cut the sections and nest them');
    expect(nestInstructions.headline).toContain('4 pages per side');
    expect(nestInstructions.folding.join(' ')).toContain('cut on the section lines');
  });
});

describe('copies per sheet', () => {
  it('tiles two identical forms with a cut line between them', () => {
    const plan = buildPlan(fakeDocument(8), config({ copiesPerSheet: 2 }));
    expect(plan.grid.forms).toHaveLength(2);
    expect(plan.grid.cells).toHaveLength(4);
    expect(plan.sheets[0].front.pages.map((page) => page.label)).toEqual(['P8', 'P1', 'P8', 'P1']);
    expect(plan.grid.cells[2].x).toBeGreaterThan(plan.grid.cells[0].x);
    expect(plan.grid.cutLines.some((line) => line.x1 === line.x2)).toBe(true);
  });

  it('quarters the sheet for four copies', () => {
    const plan = buildPlan(fakeDocument(8), config({ copiesPerSheet: 4 }));
    expect(plan.grid.forms).toHaveLength(4);
    expect(plan.sheets[0].front.pages).toHaveLength(8);
    const tops = new Set(plan.grid.cells.map((cell) => cell.y));
    expect(tops.size).toBe(2);
  });

  it('keeps a single form when copies is one', () => {
    const single = buildPlan(fakeDocument(8), config());
    expect(single.grid.forms).toHaveLength(1);
    expect(single.grid.cells).toHaveLength(2);
    expect(single.grid.cutLines).toHaveLength(0);
  });

  it('prints the cut guide even with every mark toggle off', () => {
    const cfg = config({
      booklet: booklet({ signatureSize: 8, pagesPerSide: 4, sheetStyle: 'cut-nest' }),
      marks: { ...defaultConfig().marks, crop: false, fold: false, registration: false, center: false },
    });
    const plan = buildPlan(fakeDocument(8), cfg);
    const marks = computeMarks(plan, plan.sheets[0].front, cfg, plan.sheets.length);
    const guides = marks.lines.filter((line) => line.dashed);

    expect(guides).toHaveLength(1);
    expect(guides[0]).toMatchObject({ y1: expect.any(Number), y2: expect.any(Number) });
    expect(marks.lines.length - guides.length).toBe(0);
  });
});

describe('folded book preview leaves', () => {
  it('simulates 32-page 4-per-side folded quarto into sequential book pages 1..32 with upright orientation', () => {
    const cfg = config({
      booklet: booklet({ autoSignature: true, signatureSize: 0, pagesPerSide: 4, sheetStyle: 'fold' }),
      duplex: { ...defaultConfig().duplex, enabled: true, flip: 'short-edge' },
    });
    const plan = buildPlan(fakeDocument(32), cfg);
    const leaves = buildFoldedBookLeaves(plan, cfg);

    expect(leaves).toHaveLength(16);
    const flatPages = leaves.flatMap((leaf) => [leaf.recto.sourcePage, leaf.verso.sourcePage]);
    expect(flatPages).toEqual(Array.from({ length: 32 }, (_, i) => i + 1));
    expect(leaves.every((leaf) => leaf.recto.rotation === 0 && leaf.verso.rotation === 0)).toBe(true);
    expect(leaves[0].recto.sheetNumber).toBe(1);
    expect(leaves[4].recto.sheetNumber).toBe(2);
  });

  it('simulates 2-per-side, 8-per-side octavo, cut-and-nest, and RTL binding into exact reading order', () => {
    const twoPerSide = config({ booklet: booklet({ autoSignature: true, pagesPerSide: 2 }) });
    const twoLeaves = buildFoldedBookLeaves(buildPlan(fakeDocument(8), twoPerSide), twoPerSide);
    expect(twoLeaves.flatMap((l) => [l.recto.sourcePage, l.verso.sourcePage])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const octavo = config({
      sheet: { presetId: 'A4', orientation: 'landscape' },
      booklet: booklet({ autoSignature: true, pagesPerSide: 8, sheetStyle: 'fold' }),
    });
    const octavoLeaves = buildFoldedBookLeaves(buildPlan(fakeDocument(16), octavo), octavo);
    expect(octavoLeaves.flatMap((l) => [l.recto.sourcePage, l.verso.sourcePage])).toEqual(
      Array.from({ length: 16 }, (_, i) => i + 1),
    );
    expect(octavoLeaves.every((l) => l.recto.rotation === 0 && l.verso.rotation === 0)).toBe(true);

    const cutNest = config({
      booklet: booklet({ autoSignature: false, signatureSize: 16, pagesPerSide: 4, sheetStyle: 'cut-nest' }),
    });
    const nestLeaves = buildFoldedBookLeaves(buildPlan(fakeDocument(16), cutNest), cutNest);
    expect(nestLeaves.flatMap((l) => [l.recto.sourcePage, l.verso.sourcePage])).toEqual(
      Array.from({ length: 16 }, (_, i) => i + 1),
    );

    const rtl = config({
      booklet: booklet({ autoSignature: true, pagesPerSide: 4, sheetStyle: 'fold', binding: 'right' }),
    });
    const rtlLeaves = buildFoldedBookLeaves(buildPlan(fakeDocument(8), rtl), rtl);
    expect(rtlLeaves.flatMap((l) => [l.recto.sourcePage, l.verso.sourcePage])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('aligns narrow slim pages at the center fold in spine mode vs centering in each cell', () => {
    // Narrow/tall pages (e.g. 320 x 840 pt): fills height cleanly, narrower than cell width.
    const slimDoc = {
      documentId: 'slim-doc',
      fileName: 'slim-book.pdf',
      sizeBytes: 1024,
      pageCount: 16,
      pages: Array.from({ length: 16 }, (_, i) => ({
        number: i + 1,
        width: 320,
        height: 840,
        rotation: 0,
      })),
    };

    const baseQuarto = config({
      spacing: { ...defaultConfig().spacing, gutterH: 0, gutterV: 0 },
      booklet: booklet({ autoSignature: true, pagesPerSide: 4, sheetStyle: 'fold', pageAlignment: 'center' }),
    });
    const centeredPlan = buildPlan(slimDoc, baseQuarto);
    const [_cTL, _cTR, cBL, cBR] = centeredPlan.sheets[0].front.pages;
    // In center mode, bottom-left's right edge stays strictly inside its cell, leaving a center gap.
    expect(cBL.box.x + cBL.box.width).toBeLessThan(cBL.cell.x + cBL.cell.width - 5);
    expect(cBR.box.x).toBeGreaterThan(cBR.cell.x + 5);

    const spineQuarto = config({
      spacing: { ...defaultConfig().spacing, gutterH: 0, gutterV: 0 },
      booklet: booklet({ autoSignature: true, pagesPerSide: 4, sheetStyle: 'fold', pageAlignment: 'spine' }),
    });
    const spinePlan = buildPlan(slimDoc, spineQuarto);
    const [sTL, sTR, sBL, sBR] = spinePlan.sheets[0].front.pages;
    // Left column (0) hugs right edge; right column (1) hugs left edge -> 0 gap between facing pages.
    expect(sTL.box.x + sTL.box.width).toBeCloseTo(sTL.cell.x + sTL.cell.width, 2);
    expect(sTR.box.x).toBeCloseTo(sTR.cell.x, 2);
    expect(sBL.box.x + sBL.box.width).toBeCloseTo(sBL.cell.x + sBL.cell.width, 2);
    expect(sBR.box.x).toBeCloseTo(sBR.cell.x, 2);
    expect(sBL.box.x + sBL.box.width).toBeCloseTo(sBR.box.x, 2);
    expect(sTL.box.x + sTL.box.width).toBeCloseTo(sTR.box.x, 2);

    // In 4x2 octavo, spreads are (col 0 | col 1) and (col 2 | col 3), so even cols hug right & odd cols hug left.
    const octavoSpine = config({
      sheet: { presetId: 'A4', orientation: 'landscape' },
      spacing: { ...defaultConfig().spacing, gutterH: 0, gutterV: 0 },
      booklet: booklet({ autoSignature: true, pagesPerSide: 8, sheetStyle: 'fold', pageAlignment: 'spine' }),
    });
    const octPlan = buildPlan(slimDoc, octavoSpine);
    const bot = octPlan.sheets[0].front.pages.slice(4, 8);
    expect(bot[0].box.x + bot[0].box.width).toBeCloseTo(bot[1].box.x, 2);
    expect(bot[2].box.x + bot[2].box.width).toBeCloseTo(bot[3].box.x, 2);
  });

  it('supports horizontal, vertical, and both center-fold joining even with default gaps', () => {
    const shortDoc = {
      documentId: 'short-doc',
      fileName: 'short.pdf',
      sizeBytes: 1024,
      pageCount: 8,
      pages: Array.from({ length: 8 }, (_, i) => ({
        number: i + 1,
        width: 500,
        height: 400,
        rotation: 0,
      })),
    };

    const horizOnly = buildPlan(
      shortDoc,
      config({
        spacing: { ...defaultConfig().spacing, gutterH: 10, gutterV: 10 },
        booklet: booklet({ autoSignature: true, pagesPerSide: 4, sheetStyle: 'fold', pageAlignment: 'horizontal' }),
      }),
    );
    const [hTL, hTR, hBL, hBR] = horizOnly.sheets[0].front.pages;
    expect(hBL.box.x + hBL.box.width).toBeCloseTo(hBR.box.x, 2);
    // Vertical gap remains in horizontal-only mode.
    expect(hBL.box.y - (hTL.box.y + hTL.box.height)).toBeGreaterThan(8);
    expect(hTR.box.y).toBeLessThan(hBR.box.y);

    const bothAxes = buildPlan(
      shortDoc,
      config({
        spacing: { ...defaultConfig().spacing, gutterH: 10, gutterV: 10 },
        booklet: booklet({ autoSignature: true, pagesPerSide: 4, sheetStyle: 'fold', pageAlignment: 'both' }),
      }),
    );
    const [bTL, _bTR, bBL, bBR] = bothAxes.sheets[0].front.pages;
    expect(bBL.box.x + bBL.box.width).toBeCloseTo(bBR.box.x, 2);
    expect(bTL.box.y + bTL.box.height).toBeCloseTo(bBL.box.y, 2);
  });
});
