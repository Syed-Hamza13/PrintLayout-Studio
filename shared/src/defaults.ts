import type { LayoutConfig, PageRotation } from './types.js';

export const PAGES_PER_SHEET_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 9, 12, 16];

export const SIGNATURE_SIZE_OPTIONS = [4, 8, 12, 16, 24, 32];

/** Booklet faces always hold whole spreads, so every value is even. */
export const BOOKLET_PAGES_PER_SIDE_OPTIONS = [2, 4, 8, 16];

export const COPIES_PER_SHEET_OPTIONS = [1, 2, 4];

export const READING_ORDERS: { id: LayoutConfig['nup']['order']; label: string; hint: string }[] = [
  { id: 'across_lr', label: 'Left to right, top to bottom', hint: 'Normal western reading order across the rows.' },
  { id: 'across_rl', label: 'Right to left, top to bottom', hint: 'For right-to-left scripts and mirrored layouts.' },
  { id: 'down_tb', label: 'Top to bottom, left to right', hint: 'Fills each column before moving right.' },
  { id: 'down_bt', label: 'Bottom to top, left to right', hint: 'Fills each column upwards, then moves right.' },
  {
    id: 'down_bt_rl',
    label: 'Bottom to top, right to left',
    hint: 'Fills each column upwards, then moves left — the mirror order for right-to-left books.',
  },
];

export const SCALING_MODES: { id: LayoutConfig['scaling']['mode']; label: string; hint: string }[] = [
  { id: 'fit', label: 'Fit to cell', hint: 'Shrink or grow proportionally so the whole page fits.' },
  { id: 'fill', label: 'Fill cell', hint: 'Cover the cell completely, cropping only when allowed.' },
  { id: 'original', label: 'Original size', hint: 'Print at the PDF’s own dimensions, no scaling.' },
  { id: 'custom', label: 'Custom scale', hint: 'Use the percentage you typed.' },
];

export const ROTATION_OPTIONS: PageRotation[] = [0, 90, 180, 270];

export function defaultConfig(): LayoutConfig {
  return {
    mode: 'nup',
    unit: 'mm',
    sheet: { presetId: 'A4', orientation: 'portrait' },
    copiesPerSheet: 1,
    nup: {
      pagesPerSheet: 2,
      autoGrid: true,
      columns: 2,
      rows: 1,
      order: 'across_lr',
      includeBlankPages: true,
    },
    booklet: {
      signatureSize: 0,
      autoSignature: true,
      pagesPerSide: 2,
      sheetStyle: 'fold',
      pageAlignment: 'center',
      binding: 'left',
      includeBlankPages: true,
      leadingBlank: false,
      trailingBlank: false,
    },
    spacing: {
      marginTop: 8,
      marginBottom: 8,
      marginLeft: 10,
      marginRight: 10,
      gutterH: 4,
      gutterV: 4,
      innerGutter: 0,
      outerGutter: 0,
      bindingAllowance: 0,
      creep: 0,
    },
    alignment: { horizontal: 'center', vertical: 'center', centerH: true, centerV: true },
    scaling: { mode: 'fit', customPercent: 100, allowCrop: false },
    rotation: {
      autoDetectOrientation: true,
      autoRotateLandscape: false,
      fixedRotation: 0,
      perPage: {},
    },
    duplex: {
      enabled: false,
      flip: 'long-edge',
      manual: false,
      reverseBackOrder: false,
      backSideRotation: 'auto',
    },
    marks: {
      crop: false,
      fold: false,
      registration: false,
      center: false,
      bleedGuides: false,
      sheetLabels: false,
      pageLabels: false,
      size: 5,
      offset: 3,
      thickness: 0.3,
      color: '#0f172a',
    },
    bleed: 0,
    pageSelection: { strategy: 'all', range: '' },
  };
}

export function cloneConfig(config: LayoutConfig): LayoutConfig {
  return {
    ...config,
    sheet: { ...config.sheet },
    nup: { ...config.nup },
    booklet: { ...config.booklet },
    spacing: { ...config.spacing },
    alignment: { ...config.alignment },
    scaling: { ...config.scaling },
    rotation: { ...config.rotation, perPage: { ...config.rotation.perPage } },
    duplex: { ...config.duplex },
    marks: { ...config.marks },
    pageSelection: { ...config.pageSelection },
  };
}
