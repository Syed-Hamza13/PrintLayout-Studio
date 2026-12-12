import { useEffect, useRef } from 'react';
import { formatPageList, type ImpositionPlan, type LayoutConfig } from '@printlayout/shared';
import { drawSheet } from '../../services/sheet-renderer';
import type { ThumbnailMap } from '../../services/thumbnails';
import { cn } from '../../utils/cn';

interface Props {
  plan: ImpositionPlan;
  config: LayoutConfig;
  thumbs: ThumbnailMap;
  currentSheet: number;
  onSelect: (index: number) => void;
}

const THUMB_HEIGHT_PT = 74;
/** Rendering a thumbnail per sheet costs a canvas, so very long documents show a window of them. */
const MAX_THUMBS = 80;

export function SheetStrip({ plan, config, thumbs, currentSheet, onSelect }: Props) {
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [currentSheet]);

  const shown = plan.sheets.slice(0, MAX_THUMBS);
  const hidden = plan.sheets.length - shown.length;

  return (
    <div className="scroll-thin flex gap-2 overflow-x-auto border-t border-ink-200 bg-white px-3 py-2">
      {shown.map((sheet, index) => (
        <StripThumb
          key={sheet.index}
          buttonRef={index === currentSheet ? activeRef : undefined}
          plan={plan}
          config={config}
          thumbs={thumbs}
          index={index}
          number={sheet.number}
          active={index === currentSheet}
          pages={pageSummary(sheet.front.pages.map((page) => page.label))}
          onSelect={onSelect}
        />
      ))}
      {hidden > 0 && (
        <span className="flex shrink-0 items-center px-2 text-[11px] text-ink-500">
          +{hidden} more sheet(s) — use the sheet number box above to jump.
        </span>
      )}
    </div>
  );
}

interface ThumbProps {
  buttonRef?: React.Ref<HTMLButtonElement>;
  plan: ImpositionPlan;
  config: LayoutConfig;
  thumbs: ThumbnailMap;
  index: number;
  number: number;
  active: boolean;
  pages: string;
  onSelect: (index: number) => void;
}

function StripThumb({ buttonRef, plan, config, thumbs, index, number, active, pages, onSelect }: ThumbProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = plan.sheets[index];

  useEffect(() => {
    const node = canvas.current;
    if (!node || !sheet) return;
    drawSheet({
      canvas: node,
      plan,
      side: sheet.front,
      config,
      pxPerPt: THUMB_HEIGHT_PT / plan.sheetSize.height,
      thumbs,
      guides: { showMargins: false, showCells: false, showPageLabels: false },
    });
  }, [config, plan, sheet, thumbs]);

  if (!sheet) return null;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => onSelect(index)}
      aria-current={active ? 'true' : undefined}
      title={`Sheet ${number} · ${pages}`}
      className={cn(
        'group shrink-0 rounded-lg border p-1.5 text-left transition',
        active ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white hover:border-ink-300',
      )}
    >
      <canvas ref={canvas} className="block rounded-[2px] ring-1 ring-ink-200" />
      <span className={cn('mt-1 block text-[10px] font-semibold', active ? 'text-brand-700' : 'text-ink-500')}>
        {number}
      </span>
    </button>
  );
}

function pageSummary(labels: string[]): string {
  const pages = labels.filter((label) => label !== 'blank').map((label) => Number(label.slice(1)));
  return pages.length === 0 ? 'blank sheet' : formatPageList(pages);
}
