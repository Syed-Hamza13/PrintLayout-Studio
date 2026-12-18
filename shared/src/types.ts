import type { Unit } from './units.js';

export type PrintMode = 'nup' | 'booklet';

export type SheetOrientation = 'portrait' | 'landscape';

export type ReadingOrder = 'across_lr' | 'across_rl' | 'down_tb' | 'down_bt' | 'down_bt_rl';

export type ScalingMode = 'fit' | 'fill' | 'original' | 'custom';

export type HAlign = 'left' | 'center' | 'right';

export type VAlign = 'top' | 'center' | 'bottom';

export type PageRotation = 0 | 90 | 180 | 270;

export type SheetSide = 'front' | 'back';

export type DuplexFlip = 'long-edge' | 'short-edge';

export type BackSideRotation = 'auto' | 'none' | '180';

export type ExportScope = 'combined' | 'front-only' | 'back-only';

export interface SizePt {
  width: number;
  height: number;
}

export interface RectPt extends SizePt {
  /** Top-left based coordinates, matching how a preview is drawn. */
  x: number;
  y: number;
}

export interface PaperPreset {
  id: string;
  name: string;
  group: 'iso_a' | 'iso_b' | 'north_america' | 'print_sra';
  /** Short edge first; the preset is stored portrait. */
  width: number;
  height: number;
  sourceUnit: Unit;
}

export interface SheetSelection {
  presetId: string | 'custom';
  orientation: SheetOrientation;
  customWidth?: number;
  customHeight?: number;
}

export interface DocumentPageInfo {
  number: number;
  width: number;
  height: number;
  rotation: number;
}

export interface DocumentInfo {
  documentId: string;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  pages: DocumentPageInfo[];
}

export interface SpacingConfig {
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  gutterH: number;
  gutterV: number;
  innerGutter: number;
  outerGutter: number;
  bindingAllowance: number;
  creep: number;
}

export interface NupConfig {
  pagesPerSheet: number;
  autoGrid: boolean;
  columns: number;
  rows: number;
  order: ReadingOrder;
  includeBlankPages: boolean;
}

export type BookletSheetStyle = 'fold' | 'cut-nest';

export type BookletPageAlignment = 'center' | 'horizontal' | 'vertical' | 'both' | 'spine';

export interface BookletConfig {
  /** Pages per signature; must be a multiple of 4. `0` means auto-calculate. */
  signatureSize: number;
  autoSignature: boolean;
  /**
   * PDF pages printed on each face of the physical sheet: 2, 4, 8 or 16.
   * Above 2 the sheet carries stacked spreads (`cut-nest`) or, at 4 per side,
   * a 2-fold quarto sheet (`fold`) where the top row prints upside down.
   */
  pagesPerSide: number;
  /**
   * How 4-per-side sheets are arranged:
   * - `'fold'`: 2-fold quarto (top row rotated 180°, fold horizontally then vertically).
   * - `'cut-nest'`: stacked upright spreads (cut along section lines and nest).
   */
  sheetStyle: BookletSheetStyle;
  /**
   * How pages sit relative to booklet fold lines:
   * - `'center'`: centered inside each cell (uses Horizontal/Vertical gaps).
   * - `'horizontal'`: pulls left & right pages together horizontally across the center spine (0 horizontal gap).
   * - `'vertical'`: pulls top & bottom rows together vertically across the horizontal head fold (0 vertical gap).
   * - `'both'` (or `'spine'`): joins both horizontally and vertically at the center fold lines.
   */
  pageAlignment?: BookletPageAlignment;
  binding: 'left' | 'right';
  includeBlankPages: boolean;
  leadingBlank: boolean;
  trailingBlank: boolean;
}

export interface ScalingConfig {
  mode: ScalingMode;
  customPercent: number;
  allowCrop: boolean;
}

export interface RotationConfig {
  autoDetectOrientation: boolean;
  autoRotateLandscape: boolean;
  fixedRotation: PageRotation;
  perPage: Record<string, PageRotation>;
}

export interface DuplexConfig {
  enabled: boolean;
  flip: DuplexFlip;
  manual: boolean;
  reverseBackOrder: boolean;
  backSideRotation: BackSideRotation;
}

export interface MarksConfig {
  crop: boolean;
  fold: boolean;
  registration: boolean;
  center: boolean;
  bleedGuides: boolean;
  sheetLabels: boolean;
  pageLabels: boolean;
  /** All geometry values are expressed in the active measurement unit. */
  size: number;
  offset: number;
  thickness: number;
  color: string;
}

export interface LayoutConfig {
  mode: PrintMode;
  unit: Unit;
  sheet: SheetSelection;
  /** Identical copies of the whole form tiled on one sheet, for cut-apart duplicates. */
  copiesPerSheet: number;
  nup: NupConfig;
  booklet: BookletConfig;
  spacing: SpacingConfig;
  alignment: { horizontal: HAlign; vertical: VAlign; centerH: boolean; centerV: boolean };
  scaling: ScalingConfig;
  rotation: RotationConfig;
  duplex: DuplexConfig;
  marks: MarksConfig;
  bleed: number;
  pageSelection: { strategy: 'all' | 'odd' | 'even' | 'custom'; range: string };
}

export interface CropFractions {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedPage {
  /** 1-based page number in the source PDF, or `null` for a synthetic blank. */
  sourcePage: number | null;
  blank: boolean;
  slot: number;
  cell: RectPt;
  /** Final drawn box, already inside its cell and in top-left coordinates. */
  box: RectPt;
  /** Natural size of the source page in points, after its own /Rotate value. */
  naturalSize: SizePt;
  scale: number;
  rotation: PageRotation;
  autoRotated: boolean;
  /** Set when `fill` scaling needs the page trimmed to its cell. */
  crop?: CropFractions;
  overflow: boolean;
  creepOffset: number;
  label: string;
}

export interface SidePlan {
  side: SheetSide;
  /** Index within the output PDF (0-based). */
  outputPageIndex: number;
  sheetIndex: number;
  signature: number;
  pages: PlacedPage[];
  /** Whole-side rotation applied for duplex/short-edge compensation. */
  rotation: 0 | 180;
  isVirtual: boolean;
}

export interface SheetPlan {
  index: number;
  number: number;
  signature: number;
  front: SidePlan;
  back: SidePlan | null;
}

export interface GridGeometry {
  columns: number;
  rows: number;
  contentArea: RectPt;
  cellSize: SizePt;
  /** Every cell rect of one face, copies included, in slot order per copy. */
  cells: RectPt[];
  /** One rect per copy block; a single entry when the sheet carries one form. */
  forms: RectPt[];
  /** Lines the bindery cuts along: copy separators and stacked booklet sections. */
  cutLines: CutLine[];
}

export interface CutLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlanWarning {
  level: 'info' | 'warning';
  message: string;
}

export interface ImpositionPlan {
  mode: PrintMode;
  unit: Unit;
  sheetSize: SizePt;
  grid: GridGeometry;
  sheets: SheetPlan[];
  sides: SidePlan[];
  requestedSourcePages: number[];
  outputPageCount: number;
  usedPageCount: number;
  blankPageCount: number;
  warnings: PlanWarning[];
}

export interface ExportRequest {
  documentId: string;
  config: LayoutConfig;
  scope: ExportScope;
  fileName?: string;
}

export interface LayoutTemplate {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  config: LayoutConfig;
}
