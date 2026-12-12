import { describe, expect, it } from 'vitest';
import {
  buildPlan,
  computeMarks,
  defaultConfig,
  describeOrientation,
  formatPageList,
  fromPoints,
  getPreset,
  parsePageRange,
  PageRangeError,
  PAPER_PRESETS,
  resolveSheetSize,
  toPoints,
  validatePageRange,
  type DocumentInfo,
} from '@printlayout/shared';

describe('page range parsing', () => {
  it('returns every page for an empty selection', () => {
    expect(parsePageRange('', 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRange('all', 3)).toEqual([1, 2, 3]);
  });

  it('parses a contiguous range', () => {
    expect(parsePageRange('2-5', 8)).toEqual([2, 3, 4, 5]);
  });

  it('parses a comma separated list', () => {
    expect(parsePageRange('1,3,5,7', 8)).toEqual([1, 3, 5, 7]);
  });

  it('parses mixed ranges and single pages', () => {
    expect(parsePageRange('1-3, 7', 8)).toEqual([1, 2, 3, 7]);
    expect(parsePageRange('1-10, 15-20', 20)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 16, 17, 18, 19, 20,
    ]);
  });

  it('parses odd and even', () => {
    expect(parsePageRange('odd', 6)).toEqual([1, 3, 5]);
    expect(parsePageRange('even', 6)).toEqual([2, 4, 6]);
  });

  it('accepts spaces around the hyphen', () => {
    expect(parsePageRange('1 - 3', 5)).toEqual([1, 2, 3]);
  });

  it('rejects pages beyond the document', () => {
    expect(() => parsePageRange('1-30', 20)).toThrow(PageRangeError);
    expect(validatePageRange('30', 20)).toMatch(/has 20 pages/);
  });

  it('rejects a backwards range with a helpful message', () => {
    expect(validatePageRange('9-5', 20)).toMatch(/Use "5-9"/);
  });

  it('rejects nonsense input', () => {
    expect(validatePageRange('first-ten', 20)).toMatch(/not a page or range/);
  });

  it('compresses a page list for display', () => {
    expect(formatPageList([1, 2, 3, 5])).toBe('1-3, 5');
    expect(formatPageList([4])).toBe('4');
  });
});

describe('unit conversion', () => {
  it('converts millimetres to points using 72 pt per inch', () => {
    expect(toPoints(25.4, 'mm')).toBeCloseTo(72, 6);
    expect(fromPoints(72, 'mm')).toBeCloseTo(25.4, 6);
  });

  it('converts centimetres and inches', () => {
    expect(toPoints(2.54, 'cm')).toBeCloseTo(72, 6);
    expect(toPoints(1, 'in')).toBeCloseTo(72, 6);
    expect(toPoints(1, 'pt')).toBe(1);
  });
});

describe('paper presets', () => {
  it('exposes every size the interface promises', () => {
    const ids = PAPER_PRESETS.map((preset) => preset.id);
    for (const expected of [
      'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8',
      'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6',
      'letter', 'legal', 'tabloid', 'ledger', 'executive', 'half_letter',
      'SRA0', 'SRA1', 'SRA2', 'SRA3', 'SRA4',
    ]) {
      expect(ids).toContain(expected);
    }
  });

  it('stores A4 as 210 x 297 mm in points', () => {
    const size = resolveSheetSize({ presetId: 'A4', orientation: 'portrait' }, 'mm');
    expect(fromPoints(size.width, 'mm')).toBeCloseTo(210, 0);
    expect(fromPoints(size.height, 'mm')).toBeCloseTo(297, 0);
  });

  it('swaps to landscape when asked', () => {
    const size = resolveSheetSize({ presetId: 'A4', orientation: 'landscape' }, 'mm');
    expect(size.width).toBeGreaterThan(size.height);
  });

  it('keeps Letter at 8.5 x 11 inches', () => {
    const size = resolveSheetSize({ presetId: 'letter', orientation: 'portrait' }, 'in');
    expect(fromPoints(size.width, 'in')).toBeCloseTo(8.5, 2);
    expect(fromPoints(size.height, 'in')).toBeCloseTo(11, 2);
  });

  it('honours the chosen orientation for 11x17 sheets', () => {
    const ledger = resolveSheetSize({ presetId: 'ledger', orientation: 'landscape' }, 'in');
    const tabloid = resolveSheetSize({ presetId: 'tabloid', orientation: 'portrait' }, 'in');
    expect(ledger.width).toBeGreaterThan(ledger.height);
    expect(tabloid.height).toBeGreaterThan(tabloid.width);
  });

  it('accepts a custom size in the active unit', () => {
    const size = resolveSheetSize(
      { presetId: 'custom', orientation: 'portrait', customWidth: 100, customHeight: 150 },
      'mm',
    );
    expect(fromPoints(size.width, 'mm')).toBeCloseTo(100, 3);
    expect(describeOrientation(size)).toBe('portrait');
  });

  it('falls back to A4 for an unknown preset', () => {
    expect(getPreset('nope')).toBeUndefined();
    const size = resolveSheetSize({ presetId: 'nope', orientation: 'portrait' }, 'mm');
    expect(fromPoints(size.height, 'mm')).toBeCloseTo(297, 0);
  });
});

describe('sheet and page number marks', () => {
  const doc: DocumentInfo = {
    documentId: 'marks-test',
    fileName: 'marks.pdf',
    sizeBytes: 100,
    pageCount: 4,
    pages: Array.from({ length: 4 }, (_, i) => ({ number: i + 1, width: 419.53, height: 595.28, rotation: 0 })),
  };

  it('keeps sheet numbers and page numbers disabled by default', () => {
    const cfg = defaultConfig();
    expect(cfg.marks.sheetLabels).toBe(false);
    expect(cfg.marks.pageLabels).toBe(false);

    const plan = buildPlan(doc, cfg);
    const marks = computeMarks(plan, plan.sheets[0].front, cfg, plan.sheets.length);
    expect(marks.labels).toHaveLength(0);
  });

  it('prints sheet number and page numbers inside the sheet when enabled', () => {
    const cfg = defaultConfig();
    cfg.nup.pagesPerSheet = 4;
    cfg.nup.autoGrid = false;
    cfg.nup.columns = 2;
    cfg.nup.rows = 2;
    cfg.marks.sheetLabels = true;
    cfg.marks.pageLabels = true;

    const plan = buildPlan(doc, cfg);
    const marks = computeMarks(plan, plan.sheets[0].front, cfg, plan.sheets.length);
    const texts = marks.labels.map((label) => label.text);
    expect(texts).toContain('Sheet 1 of 1 (front)');
    expect(texts).toEqual(expect.arrayContaining(['P1', 'P2', 'P3', 'P4']));
    for (const label of marks.labels) {
      expect(label.y).toBeLessThanOrEqual(plan.sheetSize.height);
      expect(label.y).toBeGreaterThan(0);
    }
  });
});
