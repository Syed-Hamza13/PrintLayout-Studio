import { useMemo } from 'react';
import { formatPageList, parsePageRange, validatePageRange, type LayoutConfig } from '@printlayout/shared';
import { Hint, Segmented, TextField } from '../common/ui';

interface Props {
  config: LayoutConfig;
  pageCount: number;
  setPageSelection: (partial: Partial<LayoutConfig['pageSelection']>) => void;
}

const STRATEGIES: { value: LayoutConfig['pageSelection']['strategy']; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'odd', label: 'Odd' },
  { value: 'even', label: 'Even' },
  { value: 'custom', label: 'Custom' },
];

export function PageRangePanel({ config, pageCount, setPageSelection }: Props) {
  const { strategy, range } = config.pageSelection;

  const resolved = useMemo(() => {
    try {
      const pages = parsePageRange(strategy === 'custom' ? range || 'all' : strategy, pageCount);
      return { pages, error: null as string | null };
    } catch (cause) {
      return { pages: [] as number[], error: cause instanceof Error ? cause.message : 'Invalid page range.' };
    }
  }, [range, strategy, pageCount]);

  const typedError = strategy === 'custom' ? validatePageRange(range, pageCount) : null;
  const error = typedError ?? resolved.error;

  return (
    <div className="space-y-3.5">
      <Segmented
        label="Which pages to print"
        value={strategy}
        onChange={(next) => setPageSelection({ strategy: next })}
        options={STRATEGIES}
        hint="Booklets need every page in order, so odd/even selection is mainly for single-sided N-up runs."
      />

      {strategy === 'custom' && (
        <TextField
          fieldId="pageSelection.range"
          label="Page range"
          value={range}
          placeholder="for example 1-10, 15, 22-26"
          onChange={(next) => setPageSelection({ range: next })}
          error={error}
          hint="Comma separated. Single pages, ranges with a dash, and the words all, odd or even are accepted."
        />
      )}

      {!error && (
        <Hint
          text={`${resolved.pages.length} of ${pageCount} page(s) selected · ${formatPageList(resolved.pages)}`}
        />
      )}
    </div>
  );
}
