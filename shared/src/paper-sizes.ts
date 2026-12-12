import type { PaperPreset, SheetSelection, SizePt } from './types.js';
import { toPoints, type Unit } from './units.js';

export const PAPER_PRESETS: PaperPreset[] = [
  { id: 'A0', name: 'A0', group: 'iso_a', width: 841, height: 1189, sourceUnit: 'mm' },
  { id: 'A1', name: 'A1', group: 'iso_a', width: 594, height: 841, sourceUnit: 'mm' },
  { id: 'A2', name: 'A2', group: 'iso_a', width: 420, height: 594, sourceUnit: 'mm' },
  { id: 'A3', name: 'A3', group: 'iso_a', width: 297, height: 420, sourceUnit: 'mm' },
  { id: 'A4', name: 'A4', group: 'iso_a', width: 210, height: 297, sourceUnit: 'mm' },
  { id: 'A5', name: 'A5', group: 'iso_a', width: 148, height: 210, sourceUnit: 'mm' },
  { id: 'A6', name: 'A6', group: 'iso_a', width: 105, height: 148, sourceUnit: 'mm' },
  { id: 'A7', name: 'A7', group: 'iso_a', width: 74, height: 105, sourceUnit: 'mm' },
  { id: 'A8', name: 'A8', group: 'iso_a', width: 52, height: 74, sourceUnit: 'mm' },
  { id: 'B0', name: 'B0', group: 'iso_b', width: 1000, height: 1414, sourceUnit: 'mm' },
  { id: 'B1', name: 'B1', group: 'iso_b', width: 707, height: 1000, sourceUnit: 'mm' },
  { id: 'B2', name: 'B2', group: 'iso_b', width: 500, height: 707, sourceUnit: 'mm' },
  { id: 'B3', name: 'B3', group: 'iso_b', width: 353, height: 500, sourceUnit: 'mm' },
  { id: 'B4', name: 'B4', group: 'iso_b', width: 250, height: 353, sourceUnit: 'mm' },
  { id: 'B5', name: 'B5', group: 'iso_b', width: 176, height: 250, sourceUnit: 'mm' },
  { id: 'B6', name: 'B6', group: 'iso_b', width: 125, height: 176, sourceUnit: 'mm' },
  { id: 'letter', name: 'Letter', group: 'north_america', width: 8.5, height: 11, sourceUnit: 'in' },
  { id: 'legal', name: 'Legal', group: 'north_america', width: 8.5, height: 14, sourceUnit: 'in' },
  { id: 'tabloid', name: 'Tabloid', group: 'north_america', width: 11, height: 17, sourceUnit: 'in' },
  { id: 'ledger', name: 'Ledger', group: 'north_america', width: 17, height: 11, sourceUnit: 'in' },
  {
    id: 'executive',
    name: 'Executive',
    group: 'north_america',
    width: 7.25,
    height: 10.5,
    sourceUnit: 'in',
  },
  {
    id: 'half_letter',
    name: 'Half Letter',
    group: 'north_america',
    width: 5.5,
    height: 8.5,
    sourceUnit: 'in',
  },
  { id: 'SRA0', name: 'SRA0', group: 'print_sra', width: 900, height: 1280, sourceUnit: 'mm' },
  { id: 'SRA1', name: 'SRA1', group: 'print_sra', width: 630, height: 900, sourceUnit: 'mm' },
  { id: 'SRA2', name: 'SRA2', group: 'print_sra', width: 450, height: 630, sourceUnit: 'mm' },
  { id: 'SRA3', name: 'SRA3', group: 'print_sra', width: 320, height: 450, sourceUnit: 'mm' },
  { id: 'SRA4', name: 'SRA4', group: 'print_sra', width: 225, height: 320, sourceUnit: 'mm' },
];

export const PAPER_GROUPS: { id: PaperPreset['group']; label: string }[] = [
  { id: 'iso_a', label: 'ISO A series' },
  { id: 'iso_b', label: 'ISO B series' },
  { id: 'north_america', label: 'North American' },
  { id: 'print_sra', label: 'Printing industry (SRA)' },
];

const PRESET_INDEX = new Map(PAPER_PRESETS.map((preset) => [preset.id, preset]));

export function getPreset(id: string): PaperPreset | undefined {
  return PRESET_INDEX.get(id);
}

/** Tabloid is the 11x17 cut with the short edge bound, Ledger the same sheet turned. */
export function resolveSheetSize(sheet: SheetSelection, unit: Unit): SizePt {
  let width: number;
  let height: number;

  if (sheet.presetId === 'custom') {
    width = toPoints(sheet.customWidth ?? 0, unit);
    height = toPoints(sheet.customHeight ?? 0, unit);
  } else {
    const preset = PRESET_INDEX.get(sheet.presetId) ?? PRESET_INDEX.get('A4')!;
    width = toPoints(preset.width, preset.sourceUnit);
    height = toPoints(preset.height, preset.sourceUnit);
  }

  const wantLandscape = sheet.orientation === 'landscape';
  const isLandscape = width > height;
  if (wantLandscape !== isLandscape && width !== height) {
    [width, height] = [height, width];
  }

  return { width, height };
}

export function describeOrientation(size: SizePt): 'portrait' | 'landscape' | 'square' {
  if (Math.abs(size.width - size.height) < 0.01) return 'square';
  return size.width > size.height ? 'landscape' : 'portrait';
}
