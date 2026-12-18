import { autoGrid, slotToCell } from './grid.js';
import { describeOrientation, resolveSheetSize } from './paper-sizes.js';
import { parsePageRange } from './page-range.js';
import {
  bookletGrid,
  bookletPositionsPerSheet,
  buildBookletSheets,
  buildNupSheets,
  isFoldedBooklet,
  resolveSignatureSize,
  type SheetSlots,
  type Slot,
} from './sequence.js';
import type {
  CutLine,
  DocumentInfo,
  DocumentPageInfo,
  ImpositionPlan,
  LayoutConfig,
  PageRotation,
  PlanWarning,
  PlacedPage,
  RectPt,
  SheetSide,
  SidePlan,
  SizePt,
} from './types.js';
import { roundPoints, toPoints } from './units.js';

const MIN_READABLE_CELL_PT = 36;
const EPSILON = 0.5;

interface SpacingPt {
  top: number;
  bottom: number;
  left: number;
  right: number;
  gutterH: number;
  gutterV: number;
  innerGutter: number;
  outerGutter: number;
  bindingAllowance: number;
  creep: number;
}

/** Booklet back sides are the mirror of the front, so their spine compensation flips. */
function convertSpacing(config: LayoutConfig): SpacingPt {
  const u = config.unit;
  const s = config.spacing;
  return {
    top: toPoints(s.marginTop, u),
    bottom: toPoints(s.marginBottom, u),
    left: toPoints(s.marginLeft, u),
    right: toPoints(s.marginRight, u),
    gutterH: toPoints(s.gutterH, u),
    gutterV: toPoints(s.gutterV, u),
    innerGutter: toPoints(s.innerGutter, u),
    outerGutter: toPoints(s.outerGutter, u),
    bindingAllowance: toPoints(s.bindingAllowance, u),
    creep: toPoints(s.creep, u),
  };
}

/** Source page size as it appears on paper, with the PDF's own /Rotate already applied. */
export function effectivePageSize(page: DocumentPageInfo): SizePt {
  const rotated = Math.abs(((page.rotation % 360) + 360) % 360) % 180 === 90;
  return rotated ? { width: page.height, height: page.width } : { width: page.width, height: page.height };
}

export function resolveSelectedPages(document: DocumentInfo, config: LayoutConfig): number[] {
  const { strategy, range } = config.pageSelection;
  const token = strategy === 'custom' ? range : strategy === 'all' ? 'all' : strategy;
  return parsePageRange(token || 'all', document.pageCount);
}

function rotationFor(
  config: LayoutConfig,
  page: DocumentPageInfo | null,
  cell: SizePt,
): { rotation: PageRotation; autoRotated: boolean } {
  if (page === null) return { rotation: 0, autoRotated: false };

  const override = config.rotation.perPage[String(page.number)];
  if (override !== undefined) return { rotation: override, autoRotated: false };
  if (config.rotation.fixedRotation !== 0) return { rotation: config.rotation.fixedRotation, autoRotated: false };

  if (config.rotation.autoDetectOrientation && config.rotation.autoRotateLandscape) {
    const size = effectivePageSize(page);
    const pageIsLandscape = size.width > size.height;
    const cellIsPortrait = cell.height > cell.width;
    if (pageIsLandscape && cellIsPortrait) return { rotation: 90, autoRotated: true };
    if (!pageIsLandscape && !cellIsPortrait) return { rotation: 90, autoRotated: true };
  }

  return { rotation: 0, autoRotated: false };
}

function placeInCell(
  config: LayoutConfig,
  cell: RectPt,
  natural: SizePt,
  warnings: PlanWarning[],
): { box: RectPt; scale: number; crop?: PlacedPage['crop']; overflow: boolean } {
  const { mode, customPercent, allowCrop } = config.scaling;
  let scale: number;

  if (mode === 'fit') scale = Math.min(cell.width / natural.width, cell.height / natural.height);
  else if (mode === 'original') scale = 1;
  else if (mode === 'custom') scale = Math.max(0.01, customPercent / 100);
  else scale = Math.max(cell.width / natural.width, cell.height / natural.height);

  if (mode === 'fill') {
    const coversBoth =
      scale * natural.width >= cell.width - EPSILON && scale * natural.height >= cell.height - EPSILON;
    if (!coversBoth) scale = Math.min(cell.width / natural.width, cell.height / natural.height);
  }

  const drawn = { width: natural.width * scale, height: natural.height * scale };
  const overflow = drawn.width > cell.width + EPSILON || drawn.height > cell.height + EPSILON;

  if (mode === 'fill' && overflow) {
    if (!allowCrop) {
      scale = Math.min(cell.width / natural.width, cell.height / natural.height);
      warnings.push({
        level: 'info',
        message: 'A page was larger than its cell, so "fill" fell back to fitting. Enable cropping to trim instead.',
      });
      return { box: centerIn(cell, natural.width * scale, natural.height * scale), scale, overflow: false };
    }
    const drawnWidth = natural.width * scale;
    const drawnHeight = natural.height * scale;
    const extraX = Math.max(0, drawnWidth - cell.width);
    const extraY = Math.max(0, drawnHeight - cell.height);
    return {
      box: { ...cell },
      scale,
      overflow: false,
      crop: {
        x: roundPoints(extraX / 2 / drawnWidth),
        y: roundPoints(extraY / 2 / drawnHeight),
        w: roundPoints(1 - extraX / drawnWidth),
        h: roundPoints(1 - extraY / drawnHeight),
      },
    };
  }

  if (overflow) {
    warnings.push({
      level: 'warning',
      message: `Pages at ${Math.round(scale * 100)}% are larger than their cell and will overlap the neighbours.`,
    });
  }

  return { box: positionInCell(config, cell, drawn.width, drawn.height), scale, overflow };
}

function centerIn(cell: RectPt, width: number, height: number): RectPt {
  return {
    x: roundPoints(cell.x + (cell.width - width) / 2),
    y: roundPoints(cell.y + (cell.height - height) / 2),
    width: roundPoints(width),
    height: roundPoints(height),
  };
}

function positionInCell(config: LayoutConfig, cell: RectPt, width: number, height: number): RectPt {
  const { horizontal, vertical, centerH, centerV } = config.alignment;
  const h = centerH ? 'center' : horizontal;
  const v = centerV ? 'center' : vertical;

  let x = cell.x;
  if (h === 'center') x = cell.x + (cell.width - width) / 2;
  else if (h === 'right') x = cell.x + cell.width - width;

  let y = cell.y;
  if (v === 'center') y = cell.y + (cell.height - height) / 2;
  else if (v === 'bottom') y = cell.y + cell.height - height;

  return { x: roundPoints(x), y: roundPoints(y), width: roundPoints(width), height: roundPoints(height) };
}

/** Rotating a whole side 180 degrees is how short-edge duplex backs stay readable. */
function rotateSideContent180(pages: PlacedPage[], sheet: SizePt): void {
  for (const page of pages) {
    page.cell = {
      ...page.cell,
      x: roundPoints(sheet.width - page.cell.x - page.cell.width),
      y: roundPoints(sheet.height - page.cell.y - page.cell.height),
    };
    page.box = {
      ...page.box,
      x: roundPoints(sheet.width - page.box.x - page.box.width),
      y: roundPoints(sheet.height - page.box.y - page.box.height),
    };
    page.rotation = (((page.rotation + 180) % 360) as PageRotation);
  }
}

export function needsBackSideRotation(config: LayoutConfig, sheetSize: SizePt): boolean {
  if (config.duplex.backSideRotation === 'none') return false;
  if (config.duplex.backSideRotation === '180') return true;
  const isPortrait = describeOrientation(sheetSize) === 'portrait';
  return isPortrait !== (config.duplex.flip === 'long-edge');
}

export function buildPlan(document: DocumentInfo, config: LayoutConfig): ImpositionPlan {
  const warnings: PlanWarning[] = [];
  const sheetSize = resolveSheetSize(config.sheet, config.unit);
  const spacing = convertSpacing(config);

  if (sheetSize.width <= 0 || sheetSize.height <= 0) {
    warnings.push({ level: 'warning', message: 'Enter a custom sheet width and height greater than zero.' });
  }

  const selected = resolveSelectedPages(document, config);
  const isBooklet = config.mode === 'booklet';
  const gridPair = isBooklet
    ? bookletGrid(config.booklet.pagesPerSide, config.booklet.sheetStyle)
    : config.nup.autoGrid
      ? autoGrid(
          Math.max(1, config.nup.pagesPerSheet),
          {
            width: Math.max(1, sheetSize.width - spacing.left - spacing.right),
            height: Math.max(1, sheetSize.height - spacing.top - spacing.bottom),
          },
          averageAspect(document, selected),
        )
      : { columns: Math.max(1, config.nup.columns), rows: Math.max(1, config.nup.rows) };

  const columns = gridPair.columns;
  const rows = gridPair.rows;
  const capacity = columns * rows;
  if (!isBooklet && selected.length % capacity !== 0) {
    warnings.push({
      level: 'info',
      message: `The last sheet is only partially full (${selected.length % capacity} of ${capacity} cells).`,
    });
  }

  if (isBooklet) {
    const signature = resolveSignatureSize(selected.length, config.booklet);
    const step = bookletPositionsPerSheet(config.booklet.pagesPerSide);
    const padding = (step - (selected.length % step)) % step;
    if (padding !== 0) {
      warnings.push({
        level: 'info',
        message: `${padding} blank page(s) were inserted so the booklet folds into signatures of ${signature}.`,
      });
    }
  }

  const bookletSheets = isBooklet ? buildBookletSheets(selected, config.booklet) : [];
  const slotSheets: SheetSlots[] = isBooklet ? bookletSheets : buildNupSheets(selected, { ...config.nup, columns, rows });

  let printableSheets = slotSheets;
  if (isBooklet && !config.booklet.includeBlankPages) {
    printableSheets = trimTrailingBlankFaces(slotSheets);
    const dropped = countFaces(slotSheets) - countFaces(printableSheets);
    if (dropped > 0) {
      warnings.push({
        level: 'info',
        message: `${dropped} empty face(s) at the end of the booklet were left out of the output.`,
      });
    }
  }

  const alignMode = config.booklet.pageAlignment ?? 'center';
  const foldedBooklet = isBooklet && isFoldedBooklet(config.booklet);
  const joinH = isBooklet && (alignMode === 'horizontal' || alignMode === 'both' || alignMode === 'spine');
  const joinV = isBooklet && (alignMode === 'vertical' || alignMode === 'both' || alignMode === 'spine');

  const centerGap = isBooklet
    ? (joinH ? 0 : spacing.gutterH) + spacing.bindingAllowance + spacing.innerGutter
    : spacing.gutterH;
  const rowGap = joinV && foldedBooklet ? 0 : spacing.gutterV;
  const outerPad = isBooklet ? spacing.outerGutter : 0;
  const bindPad = isBooklet ? 0 : spacing.bindingAllowance;

  const marginLeft = spacing.left + outerPad + bindPad;
  const marginRight = spacing.right + outerPad;
  const contentWidth = sheetSize.width - marginLeft - marginRight;
  const contentHeight = sheetSize.height - spacing.top - spacing.bottom;

  if (contentWidth <= 0 || contentHeight <= 0) {
    warnings.push({
      level: 'warning',
      message: 'The margins and gutters leave no printable area. Reduce the margins or pick a larger sheet.',
    });
  }

  const copies = normalizeCopies(config.copiesPerSheet);
  const tile = copies === 1 ? { columns: 1, rows: 1 } : copies === 4 ? { columns: 2, rows: 2 } : { columns: 2, rows: 1 };
  const cutGap = Math.min(spacing.gutterH, contentWidth * 0.05);
  const blockWidth = (contentWidth - (tile.columns - 1) * cutGap) / tile.columns;
  const blockHeight = (contentHeight - (tile.rows - 1) * cutGap) / tile.rows;

  const forms: RectPt[] = [];
  for (let row = 0; row < tile.rows; row += 1) {
    for (let col = 0; col < tile.columns; col += 1) {
      forms.push({
        x: roundPoints(marginLeft + col * (blockWidth + cutGap)),
        y: roundPoints(spacing.top + row * (blockHeight + cutGap)),
        width: roundPoints(blockWidth),
        height: roundPoints(blockHeight),
      });
    }
  }

  const cellWidth = Math.max(0.1, (blockWidth - (columns - 1) * centerGap) / columns);
  const cellHeight = Math.max(0.1, (blockHeight - (rows - 1) * rowGap) / rows);

  const formCells = forms.map((form) =>
    Array.from({ length: capacity }, (_, index) => {
      const position = isBooklet
        ? { columns: index % columns, rows: Math.floor(index / columns) }
        : slotToCell(index, columns, rows, config.nup.order);
      return {
        column: position.columns,
        cell: {
          x: roundPoints(form.x + position.columns * (cellWidth + centerGap)),
          y: roundPoints(form.y + position.rows * (cellHeight + rowGap)),
          width: roundPoints(cellWidth),
          height: roundPoints(cellHeight),
        },
      };
    }),
  );

  const cutLines = buildCutLines({
    forms,
    tile,
    cutGap,
    blockWidth,
    blockHeight,
    marginLeft,
    marginTop: spacing.top,
    contentWidth,
    contentHeight,
    cellHeight,
    gutterV: rowGap,
    sectionStacking: isBooklet && rows > 1 && !foldedBooklet,
    sectionRows: rows,
  });

  if (Math.min(cellWidth, cellHeight) < MIN_READABLE_CELL_PT) {
    warnings.push({
      level: 'warning',
      message: `Each cell is only ${Math.round(cellWidth)} x ${Math.round(cellHeight)} pt, which prints very small.`,
    });
  }

  if (copies > 1) {
    warnings.push({
      level: 'info',
      message: `${copies} identical copies of the form sit on every sheet, separated by the dashed cut lines.`,
    });
  }

  const sheetCountInSignature = new Map<number, number>();
  for (const sheet of printableSheets) {
    sheetCountInSignature.set(sheet.signature, (sheetCountInSignature.get(sheet.signature) ?? 0) + 1);
  }
  const seenSignature = new Map<number, number>();

  const rawSides: { pages: PlacedPage[]; signature: number; sheetIndex: number; side: SheetSide }[] = [];

  printableSheets.forEach((sheetSlots, sheetIndex) => {
    const signatureSheets = sheetCountInSignature.get(sheetSlots.signature) ?? 1;
    const positionInSignature = seenSignature.get(sheetSlots.signature) ?? 0;
    seenSignature.set(sheetSlots.signature, positionInSignature + 1);
    const creepIndex = Math.min(positionInSignature, signatureSheets - 1 - positionInSignature);

    const buildSide = (slots: Slot[]): PlacedPage[] => {
      const placed: PlacedPage[] = [];
      for (const placements of formCells) {
        slots.forEach((slot, index) => {
          const { cell, column } = placements[index];

          const pageInfo = slot === null ? null : document.pages[slot - 1] ?? null;
          if (slot !== null && pageInfo === null) {
            warnings.push({ level: 'warning', message: `Page ${slot} is missing from the uploaded document.` });
          }

          const natural = pageInfo ? effectivePageSize(pageInfo) : cell;
          const { rotation: baseRotation, autoRotated } = rotationFor(config, pageInfo, cell);
          // In folded quarto/octavo, the top row prints upside down (180°) so folding horizontally turns it upright.
          const slotRotation: PageRotation = foldedBooklet && Math.floor(index / columns) === 0 ? 180 : 0;
          const rotation = (((baseRotation + slotRotation) % 360) as PageRotation);
          const rotatedNatural =
            rotation === 90 || rotation === 270 ? { width: natural.height, height: natural.width } : natural;
          const { box, scale, crop, overflow } = placeInCell(
            config,
            cell,
            isBooklet && pageInfo === null ? { width: cellWidth, height: cellHeight } : rotatedNatural,
            warnings,
          );
          if (slotRotation === 180) {
            box.x = roundPoints(cell.x + (cell.x + cell.width - (box.x + box.width)));
            box.y = roundPoints(cell.y + (cell.y + cell.height - (box.y + box.height)));
          }

          if (isBooklet) {
            const rowIndex = Math.floor(index / columns);
            if (joinH && box.width <= cell.width) {
              // Even columns (0, 2) sit left of a spine fold and hug right; odd columns (1, 3) sit right and hug left.
              box.x = roundPoints(column % 2 === 0 ? cell.x + cell.width - box.width : cell.x);
            }
            if (joinV && foldedBooklet && rows === 2 && box.height <= cell.height) {
              // In 2-row folded quarto/octavo, row 0 (180°) and row 1 (0°) meet along the horizontal head fold.
              box.y = roundPoints(rowIndex === 0 ? cell.y + cell.height - box.height : cell.y);
            }
          }

          let creepOffset = 0;
          if (isBooklet && spacing.creep > 0) {
            creepOffset = slotIndexSign(column, columns) * spacing.creep * creepIndex;
            box.x = roundPoints(box.x + creepOffset);
          }

          placed.push({
            sourcePage: slot,
            blank: slot === null,
            slot: index,
            cell,
            box,
            naturalSize: natural,
            scale: roundPoints(scale),
            rotation,
            autoRotated,
            ...(crop ? { crop } : {}),
            overflow,
            creepOffset: roundPoints(creepOffset),
            label: slot === null ? 'blank' : `P${slot}`,
          });
        });
      }
      return placed;
    };

    rawSides.push({
      pages: buildSide(sheetSlots.front),
      signature: sheetSlots.signature,
      sheetIndex,
      side: 'front',
    });
    if (isBooklet && sheetSlots.back) {
      rawSides.push({
        pages: buildSide(sheetSlots.back),
        signature: sheetSlots.signature,
        sheetIndex,
        side: 'back',
      });
    } else if (config.duplex.enabled && sheetSlots.back && sheetSlots.back.length > 0) {
      rawSides.push({
        pages: buildSide(sheetSlots.back),
        signature: sheetSlots.signature,
        sheetIndex,
        side: 'back',
      });
    }
  });

  if (!isBooklet && !config.duplex.enabled && config.marks.fold) {
    warnings.push({
      level: 'info',
      message: 'Fold marks are only meaningful when a sheet is folded, such as in booklet mode.',
    });
  }

  const rotateBacks = config.duplex.enabled || isBooklet;
  const backRotation = rotateBacks && needsBackSideRotation(config, sheetSize);
  const manualSplit = !config.duplex.enabled && isBooklet;
  if (manualSplit) {
    warnings.push({
      level: 'info',
      message:
        'Double-sided printing is off, so this booklet needs the fronts printed first and the sheet stack re-inserted for the backs.',
    });
  }

  const sides: SidePlan[] = [];
  const sheets: ImpositionPlan['sheets'] = [];

  if (isBooklet || config.duplex.enabled) {
    let outputIndex = 0;
    const pairs: typeof rawSides[] = [];
    for (let i = 0; i < rawSides.length; i += 2) pairs.push(rawSides.slice(i, i + 2));

    pairs.forEach((pair, sheetIndex) => {
      const [frontSide, backSide] = pair;
      const front: SidePlan = {
        side: 'front',
        outputPageIndex: outputIndex++,
        sheetIndex,
        signature: frontSide.signature,
        pages: frontSide.pages,
        rotation: 0,
        isVirtual: false,
      };
      sides.push(front);

      let back: SidePlan | null = null;
      if (backSide) {
        const pages = backSide.pages;
        if (backRotation) {
          rotateSideContent180(pages, sheetSize);
        }
        back = {
          side: 'back',
          outputPageIndex: outputIndex++,
          sheetIndex,
          signature: backSide.signature,
          pages,
          rotation: backRotation ? 180 : 0,
          isVirtual: pages.length === 0,
        };
        sides.push(back);
      } else if (config.duplex.enabled) {
        back = {
          side: 'back',
          outputPageIndex: outputIndex++,
          sheetIndex,
          signature: frontSide.signature,
          pages: [],
          rotation: backRotation ? 180 : 0,
          isVirtual: true,
        };
        sides.push(back);
      }

      sheets.push({ index: sheetIndex, number: sheetIndex + 1, signature: frontSide.signature, front, back });
    });
  } else {
    rawSides.forEach((entry, sheetIndex) => {
      const front: SidePlan = {
        side: 'front',
        outputPageIndex: sheetIndex,
        sheetIndex,
        signature: entry.signature,
        pages: entry.pages,
        rotation: 0,
        isVirtual: false,
      };
      sides.push(front);
      sheets.push({
        index: sheetIndex,
        number: sheetIndex + 1,
        signature: entry.signature,
        front,
        back: null,
      });
    });
  }

  const usedPages = new Set<number>();
  let blankCount = 0;
  for (const side of sides) {
    for (const page of side.pages) {
      if (page.blank) blankCount += 1;
      else if (page.sourcePage !== null) usedPages.add(page.sourcePage);
    }
  }

  return {
    mode: config.mode,
    unit: config.unit,
    sheetSize,
    grid: {
      columns,
      rows,
      contentArea: {
        x: roundPoints(marginLeft),
        y: roundPoints(spacing.top),
        width: roundPoints(contentWidth),
        height: roundPoints(contentHeight),
      },
      cellSize: { width: roundPoints(cellWidth), height: roundPoints(cellHeight) },
      cells: formCells.flatMap((placements) => placements.map((placement) => placement.cell)),
      forms,
      cutLines,
    },
    sheets,
    sides,
    requestedSourcePages: selected,
    outputPageCount: sides.length,
    usedPageCount: usedPages.size,
    blankPageCount: blankCount,
    warnings,
  };
}

/** Copies are tiled as 1x1, 2x1 or 2x2 blocks, so only those three counts are honoured. */
function normalizeCopies(copies: number): number {
  return copies === 4 ? 4 : copies === 2 ? 2 : 1;
}

interface CutLineInput {
  forms: RectPt[];
  tile: { columns: number; rows: number };
  cutGap: number;
  blockWidth: number;
  blockHeight: number;
  marginLeft: number;
  marginTop: number;
  contentWidth: number;
  contentHeight: number;
  cellHeight: number;
  gutterV: number;
  sectionStacking: boolean;
  sectionRows: number;
}

/** Copy separators always need a cut line; booklet sections do too, because they are nested. */
function buildCutLines(input: CutLineInput): CutLine[] {
  const lines: CutLine[] = [];
  const { forms, tile, cutGap, blockWidth, blockHeight, marginLeft, marginTop, contentWidth, contentHeight } = input;

  for (let column = 1; column < tile.columns; column += 1) {
    const x = roundPoints(marginLeft + column * blockWidth + (column - 0.5) * cutGap);
    lines.push({ x1: x, y1: roundPoints(marginTop), x2: x, y2: roundPoints(marginTop + contentHeight) });
  }
  for (let row = 1; row < tile.rows; row += 1) {
    const y = roundPoints(marginTop + row * blockHeight + (row - 0.5) * cutGap);
    lines.push({ x1: roundPoints(marginLeft), y1: y, x2: roundPoints(marginLeft + contentWidth), y2: y });
  }

  if (input.sectionStacking) {
    for (const form of forms) {
      for (let row = 1; row < input.sectionRows; row += 1) {
        const y = roundPoints(form.y + row * input.cellHeight + (row - 0.5) * input.gutterV);
        lines.push({ x1: roundPoints(form.x), y1: y, x2: roundPoints(form.x + form.width), y2: y });
      }
    }
  }

  return lines;
}

function slotIndexSign(index: number, columns: number): number {
  if (columns < 2) return 0;
  return index < columns / 2 ? -1 : 1;
}

function isBlankSide(slots: Slot[]): boolean {
  return slots.every((slot) => slot === null);
}

function countFaces(sheets: SheetSlots[]): number {
  return sheets.reduce((total, sheet) => total + 1 + (sheet.back ? 1 : 0), 0);
}

/**
 * Booklets must keep every face until the content runs out, because dropping an earlier blank
 * would print the remaining sheets on the wrong side. Only the very last faces can be skipped.
 */
function trimTrailingBlankFaces(sheets: SheetSlots[]): SheetSlots[] {
  const out = sheets.map((sheet) => ({ ...sheet }));

  while (out.length > 1) {
    const tail = out[out.length - 1];
    const backIsEmpty = !tail.back || isBlankSide(tail.back);
    if (!isBlankSide(tail.front) || !backIsEmpty) break;
    out.pop();
  }

  const last = out[out.length - 1];
  if (last?.back && isBlankSide(last.back) && !isBlankSide(last.front)) last.back = null;
  return out;
}

function averageAspect(document: DocumentInfo, selected: number[]): number | undefined {
  let total = 0;
  let count = 0;
  for (const pageNumber of selected) {
    const page = document.pages[pageNumber - 1];
    if (!page) continue;
    const size = effectivePageSize(page);
    if (size.height > 0) {
      total += size.width / size.height;
      count += 1;
    }
  }
  return count === 0 ? undefined : total / count;
}
