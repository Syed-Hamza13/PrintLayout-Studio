import {
  BOOKLET_PAGES_PER_SIDE_OPTIONS,
  STANDARD_SIGNATURE_SIZES,
  blankPagesNeeded,
  bookletPositionsPerSheet,
  isFoldedBooklet,
  isOctavoFoldBooklet,
  resolveSignatureSize,
  type BookletConfig,
  type BookletPageAlignment,
  type BookletSheetStyle,
  type LayoutConfig,
} from '@printlayout/shared';
import { CheckboxRow, NumberField, Segmented, SelectField } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setBooklet: (partial: Partial<BookletConfig>) => void;
  setCreep: (creep: number) => void;
  selectedPageCount: number;
}

export function BookletPanel({ config, setBooklet, setCreep, selectedPageCount }: Props) {
  const booklet = config.booklet;
  const pagesPerSide = booklet.pagesPerSide || 2;
  const positionsPerSheet = bookletPositionsPerSheet(pagesPerSide);
  const signature = resolveSignatureSize(selectedPageCount, booklet);
  const blanks = blankPagesNeeded(selectedPageCount, positionsPerSheet);
  const sheets = Math.ceil((selectedPageCount + blanks) / positionsPerSheet);
  const signatures = Math.ceil((selectedPageCount + blanks) / signature) || 1;
  const spreadRows = pagesPerSide / 2;
  const foldedBooklet = isFoldedBooklet(booklet);
  const octavoFold = isOctavoFoldBooklet(booklet);
  const supportsFoldStyle = pagesPerSide === 4 || pagesPerSide === 8;

  return (
    <div className="space-y-3.5">
      <div className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2.5 text-xs leading-relaxed text-ink-700">
        {selectedPageCount} page(s) → <strong>{sheets}</strong> sheet(s), {signatures} signature(s) of {signature},{' '}
        {blanks === 0 ? 'no blanks needed' : `${blanks} blank page(s) added`}. {pagesPerSide} page(s) print on every
        face ({positionsPerSheet} per sheet)
        {octavoFold
          ? ' in a 4×2 folded octavo grid — top row prints upside down (180°) for 3-fold 16-page signatures.'
          : foldedBooklet
            ? ' in a 2×2 folded quarto grid — top row prints upside down (180°) so folding horizontally then vertically keeps every page upright.'
            : spreadRows > 1
              ? ` as ${spreadRows} stacked spread row(s) — cut along the section lines, then nest the strips outermost-first.`
              : ' side by side on every sheet, front and back.'}
      </div>

      <Segmented<number>
        label="Pages per side"
        value={pagesPerSide}
        onChange={(value) => setBooklet({ pagesPerSide: value })}
        options={BOOKLET_PAGES_PER_SIDE_OPTIONS.map((value) => ({
          value,
          label: String(value),
          title: `${value} pages on each face = ${value * 2} pages per physical sheet.`,
        }))}
        hint={
          octavoFold
            ? '3-fold octavo: 16 pages per sheet (4×2), folded into 16-page sections.'
            : foldedBooklet
              ? '2-fold quarto: 8 pages per sheet (2×2), folded horizontally then vertically into 8-page sections.'
              : spreadRows > 1
                ? 'Press-style nesting: the spreads stay upright, so you cut the sheet on the section lines and put the strips inside each other before stapling.'
                : 'The classic saddle-stitch sheet: one spread per face, folded in half along the spine.'
        }
      />

      {supportsFoldStyle && (
        <Segmented<BookletSheetStyle>
          label={`${pagesPerSide}-per-side layout`}
          value={booklet.sheetStyle ?? 'fold'}
          onChange={(sheetStyle) => setBooklet({ sheetStyle })}
          options={[
            {
              value: 'fold',
              label: pagesPerSide === 8 ? 'Fold (Octavo)' : 'Fold (Quarto)',
              title: 'Top row prints upside down (180°). Fold directly into a book without cutting first.',
            },
            {
              value: 'cut-nest',
              label: 'Cut & nest',
              title: 'All spreads stay upright. Cut on the dashed section lines and nest the strips.',
            },
          ]}
          hint={
            foldedBooklet
              ? `Top row prints upside down (180°) so each sheet folds directly into a ${positionsPerSheet}-page section in reading order.`
              : 'Spreads stay upright — cut along the dashed horizontal lines and nest the strips outermost-first.'
          }
        />
      )}

      <CheckboxRow
        label="Calculate the signature size automatically"
        checked={booklet.autoSignature}
        onChange={(autoSignature) => setBooklet({ autoSignature })}
        hint={`A signature must fill every sheet of the nest, so its length divides by ${positionsPerSheet}.`}
      />

      {!booklet.autoSignature && (
        <SelectField<string>
          label="Signature size"
          value={String(signature)}
          onChange={(value) => setBooklet({ signatureSize: Number(value) })}
          options={STANDARD_SIGNATURE_SIZES.filter((size) => size % positionsPerSheet === 0).map((size) => ({
            value: String(size),
            label: `${size} pages`,
          }))}
          hint="Long documents repeat this size, so several signatures are produced."
        />
      )}

      <Segmented<BookletConfig['binding']>
        label="Binding edge"
        value={booklet.binding}
        onChange={(binding) => setBooklet({ binding })}
        options={[
          { value: 'left', label: 'Left bound', title: 'Western books: staple down the left edge.' },
          { value: 'right', label: 'Right bound', title: 'Right-to-left books: the mirrored layout.' },
        ]}
        hint="Right binding mirrors the spread, which is what Arabic or Hebrew booklets need."
      />

      <Segmented<BookletPageAlignment>
        label="Page alignment on fold"
        value={booklet.pageAlignment === 'spine' ? 'both' : (booklet.pageAlignment ?? 'center')}
        onChange={(pageAlignment) => setBooklet({ pageAlignment })}
        options={[
          {
            value: 'center',
            label: 'Center',
            title: 'Centers each page in its grid box with Horizontal/Vertical gaps.',
          },
          {
            value: 'horizontal',
            label: 'Horizontal',
            title: 'Joins left and right pages horizontally along the center vertical spine line (0 horizontal gap).',
          },
          {
            value: 'vertical',
            label: 'Vertical',
            title: 'Joins top and bottom rows vertically along the center horizontal fold line (0 vertical gap).',
          },
          {
            value: 'both',
            label: 'Both',
            title: 'Joins pages both horizontally and vertically right at the center fold lines.',
          },
        ]}
        hint={(() => {
          const mode = booklet.pageAlignment === 'spine' ? 'both' : (booklet.pageAlignment ?? 'center');
          if (mode === 'horizontal') {
            return 'Facing left & right pages stick together horizontally across the center fold (zero horizontal gap).';
          }
          if (mode === 'vertical') {
            return 'Top & bottom rows stick together vertically across the horizontal fold (zero vertical gap).';
          }
          if (mode === 'both') {
            return 'Pages stick together both horizontally and vertically right at the center fold lines with zero gap.';
          }
          return 'Pages stay centered inside each cell. Choose Horizontal, Vertical, or Both to join pages tightly at the fold.';
        })()}
      />

      <NumberField
        label="Creep compensation"
        value={config.spacing.creep}
        min={0}
        step={config.unit === 'in' ? 0.02 : 0.2}
        suffix={config.unit}
        onChange={setCreep}
        hint="Multi-sheet folded booklets push outer pages sideways. This shifts each sheet away from the fold so the margins stay even."
      />

      <div className="space-y-2.5 rounded-lg bg-ink-50 p-3">
        <p className="field-label">Manual blanks</p>
        <CheckboxRow
          label="Add a blank page at the start"
          checked={booklet.leadingBlank}
          onChange={(leadingBlank) => setBooklet({ leadingBlank })}
        />
        <CheckboxRow
          label="Add a blank page at the end"
          checked={booklet.trailingBlank}
          onChange={(trailingBlank) => setBooklet({ trailingBlank })}
        />
        <CheckboxRow
          label="Print the empty final face"
          checked={booklet.includeBlankPages}
          onChange={(includeBlankPages) => setBooklet({ includeBlankPages })}
          hint="Off skips only the blank faces at the very end of the booklet. Earlier blanks stay, because removing one would print the rest of the sheets on the wrong side of the paper."
        />
      </div>
    </div>
  );
}
