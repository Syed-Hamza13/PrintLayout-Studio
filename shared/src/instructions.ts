import { isFoldedBooklet, isOctavoFoldBooklet } from './sequence.js';
import { formatSize } from './units.js';
import type { ImpositionPlan, LayoutConfig } from './types.js';

export interface InstructionStep {
  title: string;
  detail: string;
}

export interface PrintInstructions {
  headline: string;
  steps: InstructionStep[];
  folding: string[];
}

/**
 * Plain-language print steps for the chosen configuration. Printer drivers differ, so the
 * wording tells the user which driver option to look for instead of assuming one.
 */
export function buildPrintInstructions(config: LayoutConfig, plan: ImpositionPlan): PrintInstructions {
  const isBooklet = config.mode === 'booklet';
  const sheet = formatSize(plan.sheetSize.width, plan.sheetSize.height, config.unit);
  const steps: InstructionStep[] = [];
  const copies = Math.max(1, config.copiesPerSheet || 1);
  const spreadRows = isBooklet ? Math.max(1, (config.booklet.pagesPerSide || 2) / 2) : 1;
  const foldedBooklet = isBooklet && isFoldedBooklet(config.booklet);
  const octavoFold = isBooklet && isOctavoFoldBooklet(config.booklet);
  const cutAndNest = isBooklet && spreadRows > 1 && !foldedBooklet;

  steps.push({
    title: '1. Load the paper',
    detail: `Load ${sheet} paper. Keep the printed stack in the order the PDF pages appear - page 1 of the file is the first sheet.`,
  });

  const manual = config.duplex.enabled && config.duplex.manual;

  if (isBooklet) {
    steps.push(
      manual
        ? {
            title: '2. Print one side at a time',
            detail:
              'Manual duplex means the printer never turns the sheet. Print the "fronts only" file with two-sided printing turned OFF, then re-insert the same stack and print the "backs only" file.',
          }
        : {
            title: '2. Open the duplex (two-sided) setting',
            detail: `In the print dialog choose "Print on both sides". For this booklet the sheet should be turned on the ${config.duplex.flip === 'long-edge' ? 'long edge' : 'short edge'}. If the backs come out upside down, switch the flip option or set the back-side rotation to the other value.`,
          },
    );
    steps.push({
      title: '3. Print at 100% / actual size',
      detail: 'Turn off "fit to page" and any "shrink oversized pages" option, otherwise the imposition geometry and the fold position move.',
    });
    steps.push({
      title: '4. Fold and staple',
      detail: octavoFold
        ? 'The top row is printed upside down (180°). Fold each sheet horizontally (top behind bottom, page 1 facing out), fold vertically in half, then fold vertically once more at the spine (3 folds total). Stack folded 16-page sections in order and slit the closed top/fore-edge folds.'
        : foldedBooklet
          ? 'The top row is printed upside down (180°). Fold each sheet in half horizontally first (top half behind bottom half, keeping page 1 facing out), then fold in half vertically along the spine. Stack or nest the folded 8-page sections in order, staple/bind the spine, and slit or trim the top fold.'
          : 'Put the sheets in order, fold every sheet in half along the vertical centre line, then nest the folds together. Page 1 should be on top of the cover.',
    });
    if (cutAndNest) {
      steps.push({
        title: '5. Cut the sections and nest them',
        detail: `Every face carries ${spreadRows} stacked spreads. Cut along the dashed section lines, then put the strips inside each other — the strip holding page 1 wraps around the rest — before folding the spine and stapling.`,
      });
    }
  } else if (config.duplex.enabled) {
    steps.push(
      manual
        ? {
            title: '2. Print one side at a time',
            detail:
              'Manual duplex: print the "fronts only" file with two-sided printing turned OFF, then put the same stack back into the tray the way it came out and print the "backs only" file.',
          }
        : {
            title: '2. Choose the flip edge',
            detail: config.duplex.flip === 'long-edge'
              ? 'Select "Flip on long edge" (book-style turning). This is the normal choice for portrait sheets.'
              : 'Select "Flip on short edge" (calendar-style turning). Use this when the backs must line up with a top-edge turn.',
          },
    );
    steps.push({
      title: '3. Print at 100% / actual size',
      detail: 'Disable "fit to page" so the pages keep the exact positions shown in the preview.',
    });
  } else {
    steps.push({
      title: '2. Print single-sided',
      detail: 'Leave two-sided printing off. Each PDF page becomes one physical sheet.',
    });
  }

  if (manual) {
    steps.push({
      title: 'Manual duplex',
      detail: 'Print the "fronts only" file first. Without turning the stack over, re-insert it exactly as it came out of the printer, then print the "backs only" file'
        + (config.duplex.reverseBackOrder ? ' (the back file is printed in reverse sheet order, which suits printers that return the stack face up).' : '.'),
    });
  }

  if (copies > 1) {
    steps.push({
      title: `Cut apart the ${copies} copies`,
      detail: `Each sheet carries ${copies} identical forms with a dashed cut line between them. Cut on those lines first — every piece is then a complete set that folds and staples on its own.`,
    });
  }

  if (config.marks.crop) {
    steps.push({
      title: 'Trim',
      detail: 'Crop marks show the trim line for each page position. Cut along the marks after printing.',
    });
  }

  const folding = isBooklet
    ? [
        'Booklet sheets are already in folded order: sheet 1 front and back become the cover spread and the innermost spread of that signature.',
        'A signature must contain a multiple of 4 pages, which is why blank positions may appear.',
        'For booklets longer than one signature, staple each signature on its fold and bind the signatures together.',
        ...(octavoFold
          ? [
              'At 8 pages per side in folded octavo mode (4×2), the top row prints upside down (180°) so 3 folds (horizontal, vertical, vertical) produce a complete 16-page signature per sheet.',
            ]
          : foldedBooklet
            ? [
                'At 4 pages per side in folded quarto mode (2×2), the top row prints upside down (180°) so folding horizontally then vertically makes every page upright in 1 → N order without cutting first.',
              ]
            : cutAndNest
              ? [
                  `At ${spreadRows * 2} pages per face the spreads are nested by cutting, not by folding the sheet in thirds: cut on the section lines and stack the strips outermost-first.`,
                ]
              : []),
        ...(copies > 1 ? [`The ${copies} copies on a sheet are separate booklets once cut apart.`] : []),
      ]
    : ['N-up sheets are read in the order configured in the layout settings; no folding is required.'];

  const formNote = copies > 1 ? ` · ${copies} copies per sheet` : '';
  const sideNote = isBooklet && spreadRows > 1 ? ` · ${spreadRows * 2} pages per side` : '';

  return {
    headline: isBooklet
      ? `Booklet on ${sheet} sheets - ${plan.sheets.length} physical sheet(s), ${plan.outputPageCount} printed side(s)${sideNote}${formNote}.`
      : `${config.nup.columns} x ${config.nup.rows} up on ${sheet} sheets - ${plan.sheets.length} sheet(s)${formNote}.`,
    steps,
    folding,
  };
}
