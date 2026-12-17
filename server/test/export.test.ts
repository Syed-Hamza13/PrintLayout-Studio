import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  APP_VERSION,
  buildPlan,
  defaultConfig,
  formatSize,
  fromPoints,
  type DocumentInfo,
  type ExportScope,
  type LayoutConfig,
} from '@printlayout/shared';
import { exportImposedPdf } from '../src/services/export/exporter.js';
import { inspectPdf } from '../src/services/pdf/inspect.js';
import { layoutConfigSchema } from '../src/validators/schemas.js';
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  updateTemplate,
} from '../src/services/templates/template-store.js';

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'printlayout-test-'));
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function makeSource(options: {
  pages: number;
  size?: [number, number];
  rotate?: Record<number, number>;
}): Promise<{ path: string; info: DocumentInfo }> {
  const doc = await PDFDocument.create();
  const [width, height] = options.size ?? [595.28, 841.89];
  for (let i = 0; i < options.pages; i += 1) {
    const page = doc.addPage([width, height]);
    page.drawText(`PAGE ${i + 1}`, { x: 40, y: height / 2, size: 40 });
    page.drawRectangle({ x: 10, y: 10, width: 60, height: 60 });
    const rotation = options.rotate?.[i + 1];
    if (rotation) page.setRotation(degrees(rotation));
  }
  const path = join(dir, `source-${options.pages}-${width}x${height}-${Math.random().toString(36).slice(2)}.pdf`);
  writeFileSync(path, await doc.save());
  const info = await inspectPdf(
    Buffer.from(
      await import('node:fs').then(({ readFileSync }) => readFileSync(path)),
    ),
    'source.pdf',
    'test-document-id',
  );
  return { path, info };
}

function config(overrides: Partial<LayoutConfig> = {}): LayoutConfig {
  return { ...defaultConfig(), ...overrides } as LayoutConfig;
}

async function runExport(
  source: { path: string; info: DocumentInfo },
  cfg: LayoutConfig,
  scope: ExportScope = 'combined',
  fileName?: string,
) {
  return exportImposedPdf({ sourcePath: source.path, info: source.info, config: cfg, scope, fileName });
}

/** pdf-lib rewrites the Info dictionary on `load`, so metadata must be read with the update disabled. */
async function loadWithoutMetadataUpdate(buffer: Buffer) {
  return PDFDocument.load(buffer, { updateMetadata: false });
}

describe('PDF export integrity', () => {
  it('writes a valid PDF whose pages are the chosen sheet size', async () => {
    const source = await makeSource({ pages: 20 });
    const result = await runExport(
      source,
      config({
        nup: { ...defaultConfig().nup, pagesPerSheet: 4, columns: 2, rows: 2, autoGrid: false },
      }),
      'combined',
      'printlayout-export-test.pdf',
    );

    const reloaded = await PDFDocument.load(result.buffer);
    expect(reloaded.getPageCount()).toBe(5);
    expect(result.pageCount).toBe(5);
    const size = reloaded.getPage(0).getSize();
    expect(fromPoints(size.width, 'mm')).toBeCloseTo(210, 0);
    expect(fromPoints(size.height, 'mm')).toBeCloseTo(297, 0);
    expect(result.fileName).toBe('printlayout-export-test.pdf');
  });

  it('derives a descriptive download name from the source document when none is given', async () => {
    const source = await makeSource({ pages: 4 });
    const cfg = config();
    const duplex = config({ duplex: { ...defaultConfig().duplex, enabled: true } });
    expect((await runExport(source, cfg, 'combined')).fileName).toBe('source-imposed.pdf');
    expect((await runExport(source, cfg, 'front-only')).fileName).toBe('source-front-only.pdf');
    expect((await runExport(source, duplex, 'back-only')).fileName).toBe('source-back-only.pdf');
  });

  it('refuses to write an empty back-side file when the layout has no backs', async () => {
    const source = await makeSource({ pages: 4 });
    await expect(runExport(source, config(), 'back-only')).rejects.toThrow(/no back faces/i);
  });

  it('records the application version in the document producer', async () => {
    const source = await makeSource({ pages: 2 });
    const result = await runExport(source, config());
    const reloaded = await loadWithoutMetadataUpdate(result.buffer);
    expect(reloaded.getProducer()).toContain(`PrintLayout Studio ${APP_VERSION}`);
    expect(reloaded.getCreator()).toContain(`PrintLayout Studio ${APP_VERSION}`);
  });

  it('scales pages down so 4-up fits an A4 sheet without distortion', async () => {
    const source = await makeSource({ pages: 4 });
    const cfg = config({
      nup: { ...defaultConfig().nup, pagesPerSheet: 4, columns: 2, rows: 2, autoGrid: false },
    });
    const result = await runExport(source, cfg);
    const plan = result.plan;
    const aspects = plan.sides[0].pages.map((placed) => placed.box.width / placed.box.height);
    const sourceAspect = source.info.pages[0].width / source.info.pages[0].height;
    for (const aspect of aspects) expect(aspect).toBeCloseTo(sourceAspect, 2);
    expect(plan.grid.cellSize.width).toBeGreaterThan(0);
  });

  it('produces front-only and back-only files for manual duplex', async () => {
    const source = await makeSource({ pages: 8 });
    const cfg = config({
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, columns: 1, rows: 2, autoGrid: false },
      duplex: { ...defaultConfig().duplex, enabled: true, manual: true },
    });

    const fronts = await runExport(source, cfg, 'front-only');
    const backs = await runExport(source, cfg, 'back-only');
    expect(await PDFDocument.load(fronts.buffer)).not.toBeNull();
    expect(fronts.pageCount).toBe(2);
    expect(backs.pageCount).toBe(2);

    const reversed = await runExport(
      source,
      { ...cfg, duplex: { ...cfg.duplex, reverseBackOrder: true } },
      'back-only',
    );
    expect(reversed.pageCount).toBe(2);
  });

  it('exports an 8-page booklet as four sides on A4', async () => {
    const source = await makeSource({ pages: 8, size: [419.53, 595.28] });
    const cfg = config({
      mode: 'booklet',
      sheet: { presetId: 'A4', orientation: 'portrait' },
      booklet: { ...defaultConfig().booklet, autoSignature: false, signatureSize: 8 },
    });
    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);
    expect(reloaded.getPageCount()).toBe(4);
    expect(result.plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([8, 1]);
    expect(result.plan.sheets[0].back?.pages.map((p) => p.sourcePage)).toEqual([2, 7]);
  });

  it('handles source pages of different sizes and orientations', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]).drawText('portrait', { x: 40, y: 400, size: 24 });
    doc.addPage([841.89, 595.28]).drawText('landscape', { x: 40, y: 300, size: 24 });
    doc.addPage([419.53, 595.28]).drawText('a5', { x: 40, y: 300, size: 24 });
    const path = join(dir, 'mixed-sizes.pdf');
    writeFileSync(path, await doc.save());
    const info = await inspectPdf(Buffer.from(await import('node:fs').then((m) => m.readFileSync(path))), 'mixed.pdf', 'mixed-doc');
    const cfg = config({
      nup: { ...defaultConfig().nup, pagesPerSheet: 3, columns: 1, rows: 3, autoGrid: false },
    });
    const result = await exportImposedPdf({ sourcePath: path, info, config: cfg });
    const reloaded = await PDFDocument.load(result.buffer);
    expect(reloaded.getPageCount()).toBe(1);
    for (const placed of result.plan.sides[0].pages) {
      expect(placed.box.width).toBeLessThanOrEqual(placed.cell.width + 0.01);
      expect(placed.box.height).toBeLessThanOrEqual(placed.cell.height + 0.01);
    }
  });

  it('bakes the /Rotate value so a rotated page lands upright in its cell', async () => {
    const source = await makeSource({ pages: 2, size: [595.28, 841.89], rotate: { 2: 90 } });
    const cfg = config({
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, columns: 2, rows: 1, autoGrid: false },
    });
    const plan = buildPlan(source.info, cfg);
    const rotated = plan.sides[0].pages[1];
    // The MediaBox is A4 portrait, but /Rotate 90 means the page is *shown* in landscape.
    expect(rotated.naturalSize.width).toBeGreaterThan(rotated.naturalSize.height);
    expect(rotated.box.width).toBeLessThanOrEqual(rotated.cell.width + 0.01);
    expect(rotated.box.height).toBeLessThanOrEqual(rotated.cell.height + 0.01);

    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);
    expect(reloaded.getPageCount()).toBe(1);
    expect(reloaded.getPage(0).getRotation().angle).toBe(0);
  });

  it('turns a landscape page sideways when auto-rotate is asked for', async () => {
    const source = await makeSource({ pages: 2, size: [595.28, 841.89], rotate: { 2: 90 } });
    const cfg = config({
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, columns: 2, rows: 1, autoGrid: false },
      rotation: { ...defaultConfig().rotation, autoRotateLandscape: true },
    });
    const plan = buildPlan(source.info, cfg);
    const rotated = plan.sides[0].pages[1];
    expect(rotated.autoRotated).toBe(true);
    // Rotating the visual-landscape page back by 90° makes it fill a portrait cell.
    expect(rotated.box.height).toBeGreaterThan(rotated.box.width);

    const result = await runExport(source, cfg);
    expect(await PDFDocument.load(result.buffer)).not.toBeNull();
  });

  it('draws printing marks only when they are enabled', async () => {
    const source = await makeSource({ pages: 4 });
    const base = config({
      nup: { ...defaultConfig().nup, pagesPerSheet: 4, columns: 2, rows: 2, autoGrid: false },
    });
    const withoutMarks = await runExport(source, base);
    const withMarks = await runExport(
      source,
      config({
        ...base,
        marks: { ...defaultConfig().marks, crop: true, registration: true, sheetLabels: true, pageLabels: true },
      }),
    );
    expect(withMarks.buffer.length).toBeGreaterThan(withoutMarks.buffer.length);
  });

  it('respects a custom page selection and reports the used pages', async () => {
    const source = await makeSource({ pages: 12 });
    const cfg = config({
      pageSelection: { strategy: 'custom', range: '3-5' },
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, columns: 1, rows: 2, autoGrid: false },
    });
    const result = await runExport(source, cfg);
    expect(result.plan.requestedSourcePages).toEqual([3, 4, 5]);
    expect(result.plan.usedPageCount).toBe(3);
    expect(result.sheetCount).toBe(2);
  });

  it('supports a custom sheet size expressed in the active unit', async () => {
    const source = await makeSource({ pages: 2 });
    const cfg = config({
      unit: 'cm',
      sheet: { presetId: 'custom', orientation: 'portrait', customWidth: 10, customHeight: 15 },
    });
    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);
    const size = reloaded.getPage(0).getSize();
    expect(formatSize(size.width, size.height, 'cm')).toBe('10.0 x 15.0 cm');
  });
});

describe('exporting nested booklets and duplicate forms', () => {
  it('writes a 4-per-side folded quarto booklet as one physical sheet with top row rotated 180°', async () => {
    const source = await makeSource({ pages: 8, size: [419.53, 595.28] });
    const cfg = config({
      mode: 'booklet',
      booklet: { ...defaultConfig().booklet, autoSignature: false, signatureSize: 8, pagesPerSide: 4 },
    });
    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);

    expect(result.plan.sheets).toHaveLength(1);
    expect(reloaded.getPageCount()).toBe(2);
    expect(result.plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([5, 4, 8, 1]);
    expect(result.plan.sheets[0].front.pages.map((p) => p.rotation)).toEqual([180, 180, 0, 0]);
    expect(result.plan.sheets[0].back?.pages.map((p) => p.sourcePage)).toEqual([3, 6, 2, 7]);
    expect(result.plan.sheets[0].back?.pages.map((p) => p.rotation)).toEqual([180, 180, 0, 0]);

    const rows = new Set(result.plan.sheets[0].front.pages.map((p) => p.cell.y));
    expect(rows.size).toBe(2);
  });

  it('exports a 32-page 4-per-side folded quarto PDF as 4 sequential 8-page sheets', async () => {
    const source = await makeSource({ pages: 32, size: [419.53, 595.28] });
    const cfg = config({
      mode: 'booklet',
      booklet: { ...defaultConfig().booklet, autoSignature: true, signatureSize: 0, pagesPerSide: 4 },
    });
    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);

    expect(result.plan.sheets).toHaveLength(4);
    expect(reloaded.getPageCount()).toBe(8);
    expect(result.plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([5, 4, 8, 1]);
    expect(result.plan.sheets[0].back?.pages.map((p) => p.sourcePage)).toEqual([3, 6, 2, 7]);
    expect(result.plan.sheets[1].front.pages.map((p) => p.sourcePage)).toEqual([13, 12, 16, 9]);
    expect(result.plan.sheets[1].back?.pages.map((p) => p.sourcePage)).toEqual([11, 14, 10, 15]);
    expect(result.plan.sheets[3].front.pages.map((p) => p.sourcePage)).toEqual([29, 28, 32, 25]);
  });

  it('writes a 4-per-side cut-nest booklet as one physical sheet with upright spreads', async () => {
    const source = await makeSource({ pages: 8, size: [419.53, 595.28] });
    const cfg = config({
      mode: 'booklet',
      booklet: {
        ...defaultConfig().booklet,
        autoSignature: false,
        signatureSize: 8,
        pagesPerSide: 4,
        sheetStyle: 'cut-nest',
      },
    });
    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);

    expect(result.plan.sheets).toHaveLength(1);
    expect(reloaded.getPageCount()).toBe(2);
    expect(result.plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([8, 1, 6, 3]);
    expect(result.plan.sheets[0].back?.pages.map((p) => p.sourcePage)).toEqual([2, 7, 4, 5]);
    expect(result.plan.sheets[0].front.pages.every((p) => p.rotation === 0)).toBe(true);
  });

  it('draws every copy on the sheet when copies per sheet is above one', async () => {
    const source = await makeSource({ pages: 4, size: [419.53, 595.28] });
    const cfg = config({
      copiesPerSheet: 2,
      nup: { ...defaultConfig().nup, pagesPerSheet: 2, columns: 1, rows: 2, autoGrid: false },
    });
    const result = await runExport(source, cfg);
    const reloaded = await PDFDocument.load(result.buffer);

    expect(reloaded.getPageCount()).toBe(2);
    expect(result.plan.sheets[0].front.pages.map((p) => p.sourcePage)).toEqual([1, 2, 1, 2]);
    expect(result.plan.grid.forms).toHaveLength(2);
    expect(result.buffer.length).toBeGreaterThan(0);
  });
});

describe('JSON template store', () => {
  it('saves, lists, updates, and deletes named layout templates on disk', () => {
    const storeFile = join(dir, 'templates.json');
    expect(listTemplates(storeFile)).toEqual([]);

    const cfg = config({ mode: 'booklet', booklet: { ...defaultConfig().booklet, pagesPerSide: 4 } });
    const created = createTemplate('8-Page Quarto A4', cfg, storeFile);
    expect(created.name).toBe('8-Page Quarto A4');
    expect(listTemplates(storeFile)).toHaveLength(1);

    const updated = updateTemplate(
      created.id,
      { name: 'Quarto A4 Updated', config: { ...cfg, copiesPerSheet: 2 } },
      storeFile,
    );
    expect(updated?.name).toBe('Quarto A4 Updated');
    expect(updated?.config.copiesPerSheet).toBe(2);

    expect(deleteTemplate(created.id, storeFile)).toBe(true);
    expect(deleteTemplate(created.id, storeFile)).toBe(false);
    expect(listTemplates(storeFile)).toEqual([]);
  });

  it('keeps templates sorted most-recently-updated first across reloads', () => {
    const storeFile = join(dir, 'templates-order.json');
    const first = createTemplate('First', config(), storeFile);
    const second = createTemplate('Second', config({ mode: 'booklet' }), storeFile);
    const list = listTemplates(storeFile);
    expect(list.map((item) => item.id)).toEqual([second.id, first.id]);
  });

  it('validates and exports converted marks.thickness across inches, cm, and pt custom sheets', async () => {
    const source = await makeSource({ pages: 8 });
    const inchCfg = config({
      mode: 'booklet',
      unit: 'in',
      sheet: { presetId: 'custom', orientation: 'portrait', customWidth: 18, customHeight: 23 },
      booklet: { ...defaultConfig().booklet, pagesPerSide: 4, sheetStyle: 'fold' },
      marks: { ...defaultConfig().marks, crop: true, size: 0.197, offset: 0.118, thickness: 0.012 },
    });
    expect(layoutConfigSchema.safeParse(inchCfg).success).toBe(true);
    const exported = await runExport(source, inchCfg);
    const reloaded = await PDFDocument.load(exported.buffer);
    const pageSize = reloaded.getPage(0).getSize();
    expect(pageSize.width).toBeCloseTo(18 * 72, 1);
    expect(pageSize.height).toBeCloseTo(23 * 72, 1);

    const cmCfg = config({
      unit: 'cm',
      marks: { ...defaultConfig().marks, size: 0.5, offset: 0.3, thickness: 0.03 },
    });
    expect(layoutConfigSchema.safeParse(cmCfg).success).toBe(true);

    const tooThin = config({
      unit: 'in',
      marks: { ...defaultConfig().marks, thickness: 0.0002 },
    });
    const bad = layoutConfigSchema.safeParse(tooThin);
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues[0]?.path).toEqual(['marks', 'thickness']);
    }
  });
});
