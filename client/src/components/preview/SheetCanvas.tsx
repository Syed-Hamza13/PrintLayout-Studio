import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ImpositionPlan, LayoutConfig, SidePlan } from '@printlayout/shared';
import { drawSheet, type GuideOptions } from '../../services/sheet-renderer';
import type { ThumbnailMap } from '../../services/thumbnails';

interface Props {
  plan: ImpositionPlan;
  side: SidePlan;
  config: LayoutConfig;
  thumbs: ThumbnailMap;
  getHiResCanvas?: (pageNumber: number | null) => HTMLCanvasElement | null;
  guides: GuideOptions;
  /** 1 means the sheet exactly fills the available box. */
  zoom: number;
  onFitChange?: (pxPerPt: number) => void;
}

const PADDING = 28;

export function SheetCanvas({ plan, side, config, thumbs, getHiResCanvas, guides, zoom, onFitChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [available, setAvailable] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    // ResizeObserver only reports on a painted frame, so take the current size now.
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) setAvailable({ width: rect.width, height: rect.height });
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setAvailable({ width: rect.width, height: rect.height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fitScale =
    available.width > 0 && available.height > 0
      ? Math.min((available.width - PADDING) / plan.sheetSize.width, (available.height - PADDING) / plan.sheetSize.height)
      : 0;

  useEffect(() => {
    const node = canvas.current;
    if (!node || fitScale <= 0) return;
    drawSheet({
      canvas: node,
      plan,
      side,
      config,
      pxPerPt: fitScale * zoom,
      thumbs,
      getHiResCanvas,
      guides,
    });
    onFitChange?.(fitScale * zoom);
  }, [canvas, config, fitScale, getHiResCanvas, guides, onFitChange, plan, side, thumbs, zoom]);

  return (
    <div ref={box} className="scroll-thin flex h-full w-full items-center justify-center overflow-auto bg-ink-100/70 p-3">
      <canvas
        ref={canvas}
        className="shrink-0 rounded-[3px] shadow-sheet ring-1 ring-ink-300/60"
        aria-label={`Sheet ${side.sheetIndex + 1} ${side.side} side preview`}
      />
    </div>
  );
}
