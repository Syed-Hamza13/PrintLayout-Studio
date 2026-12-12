import { describe, expect, it } from 'vitest';
import {
  autoGrid,
  buildNupSheets,
  buildPlan,
  defaultConfig,
  slotToCell,
  type DocumentInfo,
  type LayoutConfig,
} from '@printlayout/shared';

function fakeDocument(pageCount: number, width = 595.28, height = 841.89): DocumentInfo {
  return {
    documentId: 'test-doc',
    fileName: 'test.pdf',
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

function nupConfig(overrides: Partial<LayoutConfig> = {}): LayoutConfig {
  return { ...defaultConfig(), ...overrides } as LayoutConfig;
}

describe('N-up sheet building', () => {
  const grid = (pagesPerSheet: number) => {
    const g = autoGrid(pagesPerSheet, { width: 210, height: 297 }, 1 / Math.SQRT2);
    return { ...defaultConfig().nup, pagesPerSheet, columns: g.columns, rows: g.rows, autoGrid: false };
  };

  it('places 1 page per sheet for the whole document', () => {
    const sheets = buildNupSheets(Array.from({ length: 7 }, (_, i) => i + 1), grid(1));
    expect(sheets).toHaveLength(7);
    expect(sheets.map((s) => s.front)).toEqual([[1], [2], [3], [4], [5], [6], [7]]);
  });

  it('places 2 pages per sheet', () => {
    const sheets = buildNupSheets(Array.from({ length: 6 }, (_, i) => i + 1), grid(2));
    expect(sheets).toHaveLength(3);
    expect(sheets.map((s) => s.front)).toEqual([[1, 2], [3, 4], [5, 6]]);
  });

  it('places 4 pages per sheet', () => {
    const sheets = buildNupSheets(Array.from({ length: 10 }, (_, i) => i + 1), grid(4));
    expect(sheets).toHaveLength(3);
    expect(sheets[0].front).toEqual([1, 2, 3, 4]);
    expect(sheets[2].front).toEqual([9, 10, null, null]);
  });

  it('places 6 pages per sheet', () => {
    const sheets = buildNupSheets(Array.from({ length: 8 }, (_, i) => i + 1), grid(6));
    expect(sheets).toHaveLength(2);
    expect(sheets[1].front).toEqual([7, 8, null, null, null, null]);
  });

  it('places 8 pages per sheet', () => {
    const sheets = buildNupSheets(Array.from({ length: 20 }, (_, i) => i + 1), grid(8));
    expect(sheets).toHaveLength(3);
    expect(sheets[2].front).toEqual([17, 18, 19, 20, null, null, null, null]);
  });

  it('handles an odd page count without losing pages', () => {
    const pages = Array.from({ length: 21 }, (_, i) => i + 1);
    const sheets = buildNupSheets(pages, grid(4));
    const flat = sheets.flatMap((s) => s.front).filter((v): v is number => v !== null);
    expect(flat).toEqual(pages);
  });

  it('respects a custom rows x columns grid', () => {
    const cfg = { ...grid(6), columns: 2, rows: 3 };
    const sheets = buildNupSheets([1, 2, 3, 4, 5, 6, 7], cfg);
    expect(sheets[1].front).toEqual([7, null, null, null, null, null]);
  });

  it('drops trailing blanks when blanks are excluded', () => {
    const cfg = { ...grid(4), includeBlankPages: false };
    const sheets = buildNupSheets([1, 2, 3, 4, 5], cfg);
    expect(sheets[1].front).toEqual([5]);
  });
});

describe('reading order -> cell mapping', () => {
  it('fills left to right, top to bottom', () => {
    expect([0, 1, 2, 3].map((i) => slotToCell(i, 2, 2, 'across_lr'))).toEqual([
      { columns: 0, rows: 0 },
      { columns: 1, rows: 0 },
      { columns: 0, rows: 1 },
      { columns: 1, rows: 1 },
    ]);
  });

  it('fills right to left, top to bottom', () => {
    expect([0, 1, 2].map((i) => slotToCell(i, 3, 1, 'across_rl'))).toEqual([
      { columns: 2, rows: 0 },
      { columns: 1, rows: 0 },
      { columns: 0, rows: 0 },
    ]);
  });

  it('fills top to bottom, left to right', () => {
    expect([0, 1, 2, 3].map((i) => slotToCell(i, 2, 2, 'down_tb'))).toEqual([
      { columns: 0, rows: 0 },
      { columns: 0, rows: 1 },
      { columns: 1, rows: 0 },
      { columns: 1, rows: 1 },
    ]);
  });

  it('fills bottom to top, left to right', () => {
    expect([0, 1, 2, 3].map((i) => slotToCell(i, 2, 2, 'down_bt'))).toEqual([
      { columns: 0, rows: 1 },
      { columns: 0, rows: 0 },
      { columns: 1, rows: 1 },
      { columns: 1, rows: 0 },
    ]);
  });

  it('fills bottom to top, right to left', () => {
    expect([0, 1, 2, 3].map((i) => slotToCell(i, 2, 2, 'down_bt_rl'))).toEqual([
      { columns: 1, rows: 1 },
      { columns: 1, rows: 0 },
      { columns: 0, rows: 1 },
      { columns: 0, rows: 0 },
    ]);
  });
});

describe('auto grid', () => {
  it('uses 2x1 for two portrait pages on a portrait sheet', () => {
    expect(autoGrid(2, { width: 190, height: 277 }, 0.707).columns).toBe(1);
    expect(autoGrid(2, { width: 190, height: 277 }, 0.707).rows).toBe(2);
  });

  it('uses 2x2 for four pages', () => {
    expect(autoGrid(4, { width: 190, height: 277 }, 0.707)).toEqual({ columns: 2, rows: 2 });
  });

  it('uses 3x2 for six pages on a landscape sheet', () => {
    expect(autoGrid(6, { width: 277, height: 190 }, 0.707)).toEqual({ columns: 3, rows: 2 });
  });

  it('uses 4x4 for sixteen pages', () => {
    expect(autoGrid(16, { width: 190, height: 277 }, 0.707)).toEqual({ columns: 4, rows: 4 });
  });

  it('still returns something usable for prime counts', () => {
    expect(autoGrid(5, { width: 190, height: 277 }, 0.707)).toEqual({ columns: 1, rows: 5 });
  });
});

describe('N-up plan geometry', () => {
  it('never lets a page escape its cell in fit mode', () => {
    const doc = fakeDocument(9);
    const cfg = nupConfig({
      mode: 'nup',
      nup: { ...defaultConfig().nup, pagesPerSheet: 9, columns: 3, rows: 3, autoGrid: false },
    });
    const plan = buildPlan(doc, cfg);
    expect(plan.sheets).toHaveLength(1);
    for (const placed of plan.sides[0].pages) {
      expect(placed.box.x).toBeGreaterThanOrEqual(placed.cell.x - 0.01);
      expect(placed.box.y).toBeGreaterThanOrEqual(placed.cell.y - 0.01);
      expect(placed.box.x + placed.box.width).toBeLessThanOrEqual(placed.cell.x + placed.cell.width + 0.01);
      expect(placed.box.y + placed.box.height).toBeLessThanOrEqual(placed.cell.y + placed.cell.height + 0.01);
    }
  });

  it('keeps the aspect ratio of the source page', () => {
    const doc = fakeDocument(4);
    const cfg = nupConfig({
      nup: { ...defaultConfig().nup, pagesPerSheet: 4, columns: 2, rows: 2, autoGrid: false },
    });
    const plan = buildPlan(doc, cfg);
    const [first] = plan.sides[0].pages;
    const sourceAspect = doc.pages[0].width / doc.pages[0].height;
    expect(first.box.width / first.box.height).toBeCloseTo(sourceAspect, 3);
  });

  it('counts one output side per sheet when duplex is off', () => {
    const doc = fakeDocument(8);
    const cfg = nupConfig({
      nup: { ...defaultConfig().nup, pagesPerSheet: 4, columns: 2, rows: 2, autoGrid: false },
      duplex: { ...defaultConfig().duplex, enabled: false },
    });
    const plan = buildPlan(doc, cfg);
    expect(plan.sheets).toHaveLength(2);
    expect(plan.outputPageCount).toBe(2);
  });

  it('pairs front and back sides when duplex is on', () => {
    const doc = fakeDocument(8);
    const cfg = nupConfig({
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, columns: 1, rows: 2, autoGrid: false },
      duplex: { ...defaultConfig().duplex, enabled: true },
    });
    const plan = buildPlan(doc, cfg);
    // 4 chunks of 2 pages -> 2 sheets, each with a front and a back side.
    expect(plan.sheets).toHaveLength(2);
    expect(plan.sheets[0].back).not.toBeNull();
    expect(plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([1, 2]);
    expect(plan.sheets[0].back?.pages.map((p) => p.sourcePage)).toEqual([3, 4]);
    expect(plan.outputPageCount).toBe(4);
  });

  it('produces a blank back side when the page count does not fill the last sheet', () => {
    const doc = fakeDocument(3);
    const cfg = nupConfig({
      nup: { ...defaultConfig().nup, pagesPerSheet: 1, columns: 1, rows: 1, autoGrid: false },
      duplex: { ...defaultConfig().duplex, enabled: true },
    });
    const plan = buildPlan(doc, cfg);
    expect(plan.sheets).toHaveLength(2);
    expect(plan.sheets[1].back?.pages).toEqual([]);
    expect(plan.sheets[1].back?.isVirtual).toBe(true);
  });

  it('adapts to a landscape sheet size', () => {
    const doc = fakeDocument(4);
    const cfg = nupConfig({
      sheet: { presetId: 'A4', orientation: 'landscape' },
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, autoGrid: true },
    });
    const plan = buildPlan(doc, cfg);
    expect(plan.sheetSize.width).toBeGreaterThan(plan.sheetSize.height);
    expect(plan.grid.columns * plan.grid.rows).toBeGreaterThanOrEqual(2);
  });
});
