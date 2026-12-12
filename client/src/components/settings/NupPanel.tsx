import {
  PAGES_PER_SHEET_OPTIONS,
  READING_ORDERS,
  type LayoutConfig,
  type NupConfig,
  type ReadingOrder,
} from '@printlayout/shared';
import { CheckboxRow, Field, NumberField, Segmented } from '../common/ui';

interface Props {
  config: LayoutConfig;
  setNup: (partial: Partial<NupConfig>) => void;
}

export function NupPanel({ config, setNup }: Props) {
  const nup = config.nup;
  const isCustomCount = !PAGES_PER_SHEET_OPTIONS.includes(nup.pagesPerSheet);
  const capacity = Math.max(1, nup.columns * nup.rows);

  return (
    <div className="space-y-3.5">
      <Segmented<number | 'custom'>
        label="Pages per sheet"
        value={isCustomCount ? 'custom' : nup.pagesPerSheet}
        onChange={(value) => {
          if (value === 'custom') setNup({ pagesPerSheet: Math.max(1, capacity) });
          else setNup({ pagesPerSheet: value });
        }}
        options={[...PAGES_PER_SHEET_OPTIONS.map((count) => ({ value: count, label: String(count) })), { value: 'custom', label: 'Other' }]}
        hint="Choose how many PDF pages should be printed on one physical sheet."
      />

      {isCustomCount && (
        <NumberField
          label="Pages per sheet (custom)"
          value={nup.pagesPerSheet}
          min={1}
          max={100}
          onChange={(pagesPerSheet) => setNup({ pagesPerSheet: Math.max(1, Math.round(pagesPerSheet)) })}
          hint="Any whole number. The grid below is worked out from it."
        />
      )}

      <CheckboxRow
        label="Work out the grid automatically"
        checked={nup.autoGrid}
        onChange={(autoGrid) => setNup({ autoGrid })}
        hint="Picks the columns and rows that best match the shape of your PDF pages."
      />

      {!nup.autoGrid && (
        <div className="grid grid-cols-2 gap-2.5">
          <NumberField label="Columns" value={nup.columns} min={1} max={20} onChange={(columns) => setNup({ columns: Math.max(1, Math.round(columns)) })} />
          <NumberField label="Rows" value={nup.rows} min={1} max={20} onChange={(rows) => setNup({ rows: Math.max(1, Math.round(rows)) })} />
        </div>
      )}

      {nup.autoGrid && !isCustomCount && (
        <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
          Automatic grid for {nup.pagesPerSheet} page(s): the preview shows the columns and rows that were chosen.
        </p>
      )}

      <Field label="Reading order" hint="Which way the pages walk across the sheet.">
        <select
          className="input-base"
          value={nup.order}
          onChange={(event) => setNup({ order: event.target.value as ReadingOrder })}
        >
          {READING_ORDERS.map((order) => (
            <option key={order.id} value={order.id}>
              {order.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-ink-500">{READING_ORDERS.find((order) => order.id === nup.order)?.hint}</p>
      </Field>

      <CheckboxRow
        label="Keep blank cells on the last sheet"
        checked={nup.includeBlankPages}
        onChange={(includeBlankPages) => setNup({ includeBlankPages })}
        hint="Off means the final sheet only prints the pages that exist."
      />
    </div>
  );
}
