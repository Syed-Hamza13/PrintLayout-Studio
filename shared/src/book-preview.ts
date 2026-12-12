import { isOctavoFoldBooklet, isQuartoFoldBooklet, normalizePagesPerSide } from './sequence.js';
import type { ImpositionPlan, LayoutConfig, PageRotation, PlacedPage, SheetSide } from './types.js';

export interface BookPageEntry {
  /** 1-based page position in the finished folded book. */
  bookPage: number;
  /** 1-based source PDF page number, or `null` if blank. */
  sourcePage: number | null;
  blank: boolean;
  /** Visual rotation of this page in the finished upright book (excluding fold-only 180° flips). */
  rotation: PageRotation;
  /** 1-based physical sheet number this page is printed on. */
  sheetNumber: number;
  side: SheetSide;
  signature: number;
  /** Aspect ratio (width / height) of the printed page box after user rotation. */
  aspect: number;
  crop?: PlacedPage['crop'];
}

export interface BookLeaf {
  /** 0-based leaf index (leaf 0 has book pages 1 & 2). */
  index: number;
  /** Front side of the leaf (odd book page: 1, 3, 5…). */
  recto: BookPageEntry;
  /** Back side of the leaf (even book page: 2, 4, 6…). */
  verso: BookPageEntry;
}

function uncompensateBackRotation(page: PlacedPage, backSideRotation: 0 | 180): PageRotation {
  return (((page.rotation - backSideRotation) % 360 + 360) % 360) as PageRotation;
}

function toEntry(
  page: PlacedPage | null,
  bookPage: number,
  sheetNumber: number,
  side: SheetSide,
  signature: number,
  backSideRotation: 0 | 180,
  undoFold180: boolean,
  fallbackAspect: number,
): BookPageEntry {
  if (!page) {
    return {
      bookPage,
      sourcePage: null,
      blank: true,
      rotation: 0,
      sheetNumber,
      side,
      signature,
      aspect: fallbackAspect,
    };
  }

  let rotation = side === 'back' ? uncompensateBackRotation(page, backSideRotation) : page.rotation;
  if (undoFold180) {
    rotation = (((rotation - 180) % 360 + 360) % 360) as PageRotation;
  }

  const aspect =
    page.box.height > 0 && page.box.width > 0 ? page.box.width / page.box.height : fallbackAspect;

  return {
    bookPage,
    sourcePage: page.sourcePage,
    blank: page.blank || page.sourcePage === null,
    rotation,
    sheetNumber,
    side,
    signature,
    aspect,
    ...(page.crop ? { crop: page.crop } : {}),
  };
}

/**
 * Simulates folding (and cutting/nesting where applicable) on the imposed sheets of a
 * booklet plan so the 3D book preview displays pages in the exact physical order they
 * land after printing and folding.
 */
export function buildFoldedBookLeaves(plan: ImpositionPlan, config: LayoutConfig): BookLeaf[] {
  if (plan.mode !== 'booklet' || plan.sheets.length === 0) return [];

  const columns = Math.max(1, plan.grid.columns);
  const rows = Math.max(1, plan.grid.rows);
  const slotsPerForm = columns * rows;
  const fallbackAspect =
    plan.grid.cellSize.height > 0 && plan.grid.cellSize.width > 0
      ? plan.grid.cellSize.width / plan.grid.cellSize.height
      : 0.707;

  const rtl = config.booklet.binding === 'right';
  const quarto = isQuartoFoldBooklet(config.booklet);
  const octavo = isOctavoFoldBooklet(config.booklet);
  const pagesPerSide = normalizePagesPerSide(config.booklet.pagesPerSide);
  const spreadsPerSide = pagesPerSide / 2;

  // Group physical sheets by signature so each signature folds independently and joins sequentially.
  const bySignature = new Map<number, ImpositionPlan['sheets']>();
  for (const sheet of plan.sheets) {
    const list = bySignature.get(sheet.signature) ?? [];
    list.push(sheet);
    bySignature.set(sheet.signature, list);
  }

  interface RawHalfLeaf {
    recto: PlacedPage | null;
    rectoSheet: number;
    rectoSide: SheetSide;
    rectoFold180: boolean;
    verso: PlacedPage | null;
    versoSheet: number;
    versoSide: SheetSide;
    versoBackRot: 0 | 180;
    versoFold180: boolean;
    signature: number;
  }

  const orderedRaw: RawHalfLeaf[] = [];

  for (const [signature, sigSheets] of bySignature) {
    const frontHalf: RawHalfLeaf[] = [];
    const backHalf: RawHalfLeaf[] = [];

    if (quarto) {
      for (const sheet of sigSheets) {
        const f = sheet.front.pages.slice(0, slotsPerForm);
        const b = sheet.back ? sheet.back.pages.slice(0, slotsPerForm) : [];
        const bRot = sheet.back?.rotation ?? 0;

        const [fTL, fTR, fBL, fBR] = rtl ? [f[1] ?? null, f[0] ?? null, f[3] ?? null, f[2] ?? null] : [f[0] ?? null, f[1] ?? null, f[2] ?? null, f[3] ?? null];
        const [bTL, bTR, bBL, bBR] = rtl ? [b[1] ?? null, b[0] ?? null, b[3] ?? null, b[2] ?? null] : [b[0] ?? null, b[1] ?? null, b[2] ?? null, b[3] ?? null];

        frontHalf.push(
          {
            recto: fBR,
            rectoSheet: sheet.number,
            rectoSide: 'front',
            rectoFold180: false,
            verso: bBL,
            versoSheet: sheet.number,
            versoSide: 'back',
            versoBackRot: bRot,
            versoFold180: false,
            signature,
          },
          {
            recto: bTL,
            rectoSheet: sheet.number,
            rectoSide: 'back',
            rectoFold180: true,
            verso: fTR,
            versoSheet: sheet.number,
            versoSide: 'front',
            versoBackRot: 0,
            versoFold180: true,
            signature,
          },
        );

        backHalf.unshift(
          {
            recto: fTL,
            rectoSheet: sheet.number,
            rectoSide: 'front',
            rectoFold180: true,
            verso: bTR,
            versoSheet: sheet.number,
            versoSide: 'back',
            versoBackRot: bRot,
            versoFold180: true,
            signature,
          },
          {
            recto: bBR,
            rectoSheet: sheet.number,
            rectoSide: 'back',
            rectoFold180: false,
            verso: fBL,
            versoSheet: sheet.number,
            versoSide: 'front',
            versoBackRot: 0,
            versoFold180: false,
            signature,
          },
        );
      }
    } else if (octavo) {
      for (const sheet of sigSheets) {
        const f = sheet.front.pages.slice(0, slotsPerForm);
        const b = sheet.back ? sheet.back.pages.slice(0, slotsPerForm) : [];
        const bRot = sheet.back?.rotation ?? 0;

        const fTop = [f[0] ?? null, f[1] ?? null, f[2] ?? null, f[3] ?? null];
        const fBot = [f[4] ?? null, f[5] ?? null, f[6] ?? null, f[7] ?? null];
        const bTop = [b[0] ?? null, b[1] ?? null, b[2] ?? null, b[3] ?? null];
        const bBot = [b[4] ?? null, b[5] ?? null, b[6] ?? null, b[7] ?? null];
        if (rtl) {
          fTop.reverse();
          fBot.reverse();
          bTop.reverse();
          bBot.reverse();
        }

        frontHalf.push(
          { recto: fBot[3], rectoSheet: sheet.number, rectoSide: 'front', rectoFold180: false, verso: bBot[0], versoSheet: sheet.number, versoSide: 'back', versoBackRot: bRot, versoFold180: false, signature },
          { recto: bTop[0], rectoSheet: sheet.number, rectoSide: 'back', rectoFold180: true, verso: fTop[3], versoSheet: sheet.number, versoSide: 'front', versoBackRot: 0, versoFold180: true, signature },
          { recto: fTop[0], rectoSheet: sheet.number, rectoSide: 'front', rectoFold180: true, verso: bTop[3], versoSheet: sheet.number, versoSide: 'back', versoBackRot: bRot, versoFold180: true, signature },
          { recto: bBot[3], rectoSheet: sheet.number, rectoSide: 'back', rectoFold180: false, verso: fBot[0], versoSheet: sheet.number, versoSide: 'front', versoBackRot: 0, versoFold180: false, signature },
        );

        backHalf.unshift(
          { recto: fBot[1], rectoSheet: sheet.number, rectoSide: 'front', rectoFold180: false, verso: bBot[2], versoSheet: sheet.number, versoSide: 'back', versoBackRot: bRot, versoFold180: false, signature },
          { recto: bTop[2], rectoSheet: sheet.number, rectoSide: 'back', rectoFold180: true, verso: fTop[1], versoSheet: sheet.number, versoSide: 'front', versoBackRot: 0, versoFold180: true, signature },
          { recto: fTop[2], rectoSheet: sheet.number, rectoSide: 'front', rectoFold180: true, verso: bTop[1], versoSheet: sheet.number, versoSide: 'back', versoBackRot: bRot, versoFold180: true, signature },
          { recto: bBot[1], rectoSheet: sheet.number, rectoSide: 'back', rectoFold180: false, verso: fBot[2], versoSheet: sheet.number, versoSide: 'front', versoBackRot: 0, versoFold180: false, signature },
        );
      }
    } else {
      // 2-per-side or cut-and-nest: each spread row behaves like one virtual 2-column sheet.
      for (const sheet of sigSheets) {
        const f = sheet.front.pages.slice(0, slotsPerForm);
        const b = sheet.back ? sheet.back.pages.slice(0, slotsPerForm) : [];
        const bRot = sheet.back?.rotation ?? 0;

        for (let row = 0; row < spreadsPerSide; row += 1) {
          const i0 = row * 2;
          const i1 = row * 2 + 1;
          const fLeft = f[i0] ?? null;
          const fRight = f[i1] ?? null;
          const bLeft = b[i0] ?? null;
          const bRight = b[i1] ?? null;

          const frontInner = rtl ? fLeft : fRight;
          const frontOuter = rtl ? fRight : fLeft;
          const backOuter = rtl ? bRight : bLeft;
          const backInner = rtl ? bLeft : bRight;

          frontHalf.push({
            recto: frontInner,
            rectoSheet: sheet.number,
            rectoSide: 'front',
            rectoFold180: false,
            verso: backOuter,
            versoSheet: sheet.number,
            versoSide: 'back',
            versoBackRot: bRot,
            versoFold180: false,
            signature,
          });

          backHalf.unshift({
            recto: backInner,
            rectoSheet: sheet.number,
            rectoSide: 'back',
            rectoFold180: false,
            verso: frontOuter,
            versoSheet: sheet.number,
            versoSide: 'front',
            versoBackRot: 0,
            versoFold180: false,
            signature,
          });
        }
      }
    }

    orderedRaw.push(...frontHalf, ...backHalf);
  }

  return orderedRaw.map((leaf, index) => {
    const rectoPageNumber = index * 2 + 1;
    const versoPageNumber = index * 2 + 2;
    const rectoBackRot: 0 | 180 = leaf.rectoSide === 'back' ? (plan.sheets[leaf.rectoSheet - 1]?.back?.rotation ?? 0) : 0;

    return {
      index,
      recto: toEntry(
        leaf.recto,
        rectoPageNumber,
        leaf.rectoSheet,
        leaf.rectoSide,
        leaf.signature,
        rectoBackRot,
        leaf.rectoFold180,
        fallbackAspect,
      ),
      verso: toEntry(
        leaf.verso,
        versoPageNumber,
        leaf.versoSheet,
        leaf.versoSide,
        leaf.signature,
        leaf.versoBackRot,
        leaf.versoFold180,
        fallbackAspect,
      ),
    };
  });
}
