import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Layers,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BookLeaf } from '@printlayout/shared';
import type { HiResPageController } from '../../hooks/use-hires-pages';
import { Badge, Button, IconButton } from '../common/ui';
import { BookPageGraphic } from './BookPageGraphic';

interface Props {
  leaves: BookLeaf[];
  binding: 'left' | 'right';
  pages: HiResPageController;
  initialLeaf?: number;
  onActiveLeafChange?: (leafIndex: number) => void;
  onReplayFold?: (sheetIndex: number) => void;
  active?: boolean;
}

const FLIP_MS = 620;

/**
 * Interactive 3D realistic page-flip book viewer. Pages turn around the center spine with
 * front/back paper faces, spine shading, keyboard arrows, click-to-flip, and zoom.
 */
export function FlipBookViewer({
  leaves,
  binding,
  pages,
  initialLeaf = 0,
  onActiveLeafChange,
  onReplayFold,
  active = true,
}: Props) {
  const totalLeaves = leaves.length;
  const rtl = binding === 'right';
  const [currentLeaf, setCurrentLeaf] = useState(() => Math.min(Math.max(0, initialLeaf), totalLeaves));
  const [turningLeaf, setTurningLeaf] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [autoFlip, setAutoFlip] = useState(false);
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setCurrentLeaf((prev) => Math.min(prev, totalLeaves));
  }, [totalLeaves]);

  useEffect(() => {
    onActiveLeafChange?.(currentLeaf);
  }, [currentLeaf, onActiveLeafChange]);

  const goToLeaf = useCallback(
    (target: number) => {
      const clamped = Math.min(Math.max(0, target), totalLeaves);
      if (clamped === currentLeaf) return;

      const moving = clamped > currentLeaf ? currentLeaf : clamped;
      setTurningLeaf(moving);
      setCurrentLeaf(clamped);

      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setTurningLeaf(null);
      }, FLIP_MS + 40);
    },
    [currentLeaf, totalLeaves],
  );

  const flipNext = useCallback(() => goToLeaf(currentLeaf + 1), [currentLeaf, goToLeaf]);
  const flipPrev = useCallback(() => goToLeaf(currentLeaf - 1), [currentLeaf, goToLeaf]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Auto-flip playback
  useEffect(() => {
    if (!autoFlip) return;
    if (currentLeaf >= totalLeaves) {
      setAutoFlip(false);
      return;
    }
    const id = window.setTimeout(() => {
      goToLeaf(currentLeaf + 1);
    }, 1700);
    return () => window.clearTimeout(id);
  }, [autoFlip, currentLeaf, totalLeaves, goToLeaf]);

  // Keyboard navigation when active
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (rtl) flipPrev();
        else flipNext();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (rtl) flipNext();
        else flipPrev();
      } else if (event.key === 'Home') {
        event.preventDefault();
        goToLeaf(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        goToLeaf(totalLeaves);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, flipNext, flipPrev, goToLeaf, rtl, totalLeaves]);

  const pageAspect = leaves[0]?.recto.aspect ?? 0.707;
  const totalBookPages = totalLeaves * 2;

  const spreadSummary = useMemo(() => {
    if (totalLeaves === 0) return 'No pages';
    if (currentLeaf === 0) {
      const cover = leaves[0].recto;
      return `Front Cover · Book page 1 of ${totalBookPages} (${cover.blank ? 'Blank' : `PDF P${cover.sourcePage}`}) · Sheet ${cover.sheetNumber}`;
    }
    if (currentLeaf === totalLeaves) {
      const back = leaves[totalLeaves - 1].verso;
      return `Back Cover · Book page ${totalBookPages} of ${totalBookPages} (${back.blank ? 'Blank' : `PDF P${back.sourcePage}`}) · Sheet ${back.sheetNumber}`;
    }
    const leftEntry = rtl ? leaves[currentLeaf].recto : leaves[currentLeaf - 1].verso;
    const rightEntry = rtl ? leaves[currentLeaf - 1].verso : leaves[currentLeaf].recto;
    const leftLabel = leftEntry.blank ? 'Blank' : `P${leftEntry.sourcePage}`;
    const rightLabel = rightEntry.blank ? 'Blank' : `P${rightEntry.sourcePage}`;
    return `Spread · Book pages ${leftEntry.bookPage}–${rightEntry.bookPage} of ${totalBookPages} (PDF ${leftLabel} | ${rightLabel}) · Sheet ${leaves[currentLeaf].recto.sheetNumber}`;
  }, [currentLeaf, leaves, rtl, totalBookPages, totalLeaves]);

  // Group sheet start leaves for quick sheet jumps.
  const sheetMarkers = useMemo(() => {
    const seen = new Map<number, number>();
    leaves.forEach((leaf, idx) => {
      if (!seen.has(leaf.recto.sheetNumber)) seen.set(leaf.recto.sheetNumber, idx);
    });
    return Array.from(seen.entries());
  }, [leaves]);

  // Render a tight window around currentLeaf for 60fps performance even on 200-page PDFs.
  const visibleLeaves = useMemo(() => {
    const min = Math.max(0, currentLeaf - 4);
    const max = Math.min(totalLeaves - 1, currentLeaf + 4);
    const slice: BookLeaf[] = [];
    for (let i = min; i <= max; i += 1) slice.push(leaves[i]);
    return slice;
  }, [currentLeaf, leaves, totalLeaves]);

  // Center the closed cover nicely, and expand smoothly to two-page spread when open.
  const closedShiftPct =
    currentLeaf === 0 ? (rtl ? 25 : -25) : currentLeaf === totalLeaves ? (rtl ? -25 : 25) : 0;

  const currentSheetNumber = useMemo(() => {
    if (totalLeaves === 0) return 1;
    const clamped = Math.min(currentLeaf, totalLeaves - 1);
    return leaves[clamped]?.recto.sheetNumber ?? 1;
  }, [currentLeaf, leaves, totalLeaves]);

  if (totalLeaves === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-ink-500">
        Upload a PDF in Booklet mode to preview the book.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-between gap-2.5 overflow-hidden px-3 py-2.5">
      {/* Top status bar */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">{rtl ? 'Right-to-Left Book' : 'Left-to-Right Book'}</Badge>
          <span className="text-xs font-medium text-ink-700">{spreadSummary}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {onReplayFold && (
            <Button
              size="sm"
              onClick={() => {
                setAutoFlip(false);
                onReplayFold(currentSheetNumber - 1);
              }}
              title={`Watch Sheet ${currentSheetNumber} fold into the book again`}
            >
              <Layers size={14} className="text-brand-600" />
              Replay Sheet {currentSheetNumber} Fold
            </Button>
          )}
          <IconButton
            label="Toggle page number badges"
            onClick={() => setShowPageNumbers((v) => !v)}
            className={showPageNumbers ? 'bg-brand-50 text-brand-700' : 'text-ink-400'}
          >
            <span className="px-1 text-[11px] font-bold">P#</span>
          </IconButton>

          <div className="flex items-center gap-0.5 rounded-lg border border-ink-200 px-1 py-0.5">
            <IconButton label="Zoom out" onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}>
              <ZoomOut size={14} />
            </IconButton>
            <span className="w-11 text-center text-xs font-semibold text-ink-700">{Math.round(zoom * 100)}%</span>
            <IconButton label="Zoom in" onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}>
              <ZoomIn size={14} />
            </IconButton>
          </div>
        </div>
      </div>

      {/* Desk stage with 3D book */}
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-auto rounded-2xl bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-4 shadow-inner">
        {/* Left/Right hover click navigation arrows */}
        <button
          type="button"
          onClick={rtl ? flipNext : flipPrev}
          disabled={rtl ? currentLeaf >= totalLeaves : currentLeaf <= 0}
          aria-label="Turn page left"
          className="absolute left-3 top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white shadow-lg backdrop-blur-sm transition hover:bg-white/30 disabled:pointer-events-none disabled:opacity-20"
        >
          <ChevronLeft size={24} />
        </button>

        <button
          type="button"
          onClick={rtl ? flipPrev : flipNext}
          disabled={rtl ? currentLeaf <= 0 : currentLeaf >= totalLeaves}
          aria-label="Turn page right"
          className="absolute right-3 top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white shadow-lg backdrop-blur-sm transition hover:bg-white/30 disabled:pointer-events-none disabled:opacity-20"
        >
          <ChevronRight size={24} />
        </button>

        {/* 3D Book container scaled to fill nearly the whole preview stage */}
        <div
          className="relative transition-transform duration-500 ease-out"
          style={{
            width: `min(calc(${Math.round(73 * zoom)}vh * ${pageAspect * 2}), ${Math.round(88 * zoom)}vw)`,
            aspectRatio: String(pageAspect * 2),
            perspective: '2800px',
            transformStyle: 'preserve-3d',
            transform: `translateX(${closedShiftPct}%)`,
          }}
        >
          {/* Underlying paper stack edges on left & right when open */}
          {currentLeaf > 0 && (
            <div
              className={`pointer-events-none absolute top-[2px] bottom-[2px] w-1/2 rounded-sm bg-slate-200 shadow-2xl ${
                rtl ? 'right-0' : 'left-0'
              }`}
              style={{
                boxShadow: rtl
                  ? '6px 8px 24px rgba(0,0,0,0.45), inset -4px 0 6px rgba(0,0,0,0.08)'
                  : '-6px 8px 24px rgba(0,0,0,0.45), inset 4px 0 6px rgba(0,0,0,0.08)',
              }}
            />
          )}
          {currentLeaf < totalLeaves && (
            <div
              className={`pointer-events-none absolute top-[2px] bottom-[2px] w-1/2 rounded-sm bg-slate-200 shadow-2xl ${
                rtl ? 'left-0' : 'right-0'
              }`}
              style={{
                boxShadow: rtl
                  ? '-6px 8px 24px rgba(0,0,0,0.45), inset 4px 0 6px rgba(0,0,0,0.08)'
                  : '6px 8px 24px rgba(0,0,0,0.45), inset -4px 0 6px rgba(0,0,0,0.08)',
              }}
            />
          )}

          {/* Individual turning leaves */}
          {visibleLeaves.map((leaf) => {
            const turned = leaf.index < currentLeaf;
            const isTurning = turningLeaf === leaf.index;
            const zIndex = isTurning ? totalLeaves + 10 : turned ? leaf.index + 1 : totalLeaves - leaf.index;
            const rotateY = turned ? (rtl ? 180 : -180) : 0;

            return (
              <div
                key={leaf.index}
                className={`absolute top-0 bottom-0 w-1/2 select-none ${rtl ? 'left-0' : 'right-0'}`}
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: rtl ? 'right center' : 'left center',
                  transform: `rotateY(${rotateY}deg)`,
                  transition: `transform ${FLIP_MS}ms cubic-bezier(0.645, 0.045, 0.355, 1)`,
                  zIndex,
                }}
              >
                {/* Front (Recto) face */}
                <div
                  role="button"
                  tabIndex={-1}
                  onClick={() => {
                    if (!turned) flipNext();
                  }}
                  className="absolute inset-0 cursor-pointer overflow-hidden border border-slate-300/70 bg-white"
                  style={{
                    backfaceVisibility: 'hidden',
                    borderRadius: rtl ? '4px 0 0 4px' : '0 4px 4px 0',
                    boxShadow: isTurning
                      ? '0 12px 32px rgba(0,0,0,0.35)'
                      : '0 4px 14px rgba(0,0,0,0.22)',
                  }}
                >
                  <BookPageGraphic
                    url={pages.getPageUrl(leaf.recto.sourcePage)}
                    sourcePage={leaf.recto.sourcePage}
                    blank={leaf.recto.blank}
                    rotation={leaf.recto.rotation}
                    crop={leaf.recto.crop}
                    label={`Book ${leaf.recto.bookPage}${leaf.recto.sourcePage ? ` · P${leaf.recto.sourcePage}` : ''}`}
                    showBadge={showPageNumbers}
                  />
                  {/* Subtle inner-spine shading for realistic paper curve */}
                  <div
                    className={`pointer-events-none absolute inset-y-0 w-7 ${rtl ? 'right-0' : 'left-0'}`}
                    style={{
                      background: rtl
                        ? 'linear-gradient(to left, rgba(15,23,42,0.16), rgba(15,23,42,0.04) 45%, transparent)'
                        : 'linear-gradient(to right, rgba(15,23,42,0.16), rgba(15,23,42,0.04) 45%, transparent)',
                    }}
                  />
                </div>

                {/* Back (Verso) face */}
                <div
                  role="button"
                  tabIndex={-1}
                  onClick={() => {
                    if (turned) flipPrev();
                  }}
                  className="absolute inset-0 cursor-pointer overflow-hidden border border-slate-300/70 bg-white"
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    borderRadius: rtl ? '0 4px 4px 0' : '4px 0 0 4px',
                    boxShadow: isTurning
                      ? '0 12px 32px rgba(0,0,0,0.35)'
                      : '0 4px 14px rgba(0,0,0,0.22)',
                  }}
                >
                  <BookPageGraphic
                    url={pages.getPageUrl(leaf.verso.sourcePage)}
                    sourcePage={leaf.verso.sourcePage}
                    blank={leaf.verso.blank}
                    rotation={leaf.verso.rotation}
                    crop={leaf.verso.crop}
                    label={`Book ${leaf.verso.bookPage}${leaf.verso.sourcePage ? ` · P${leaf.verso.sourcePage}` : ''}`}
                    showBadge={showPageNumbers}
                  />
                  {/* Subtle inner-spine shading */}
                  <div
                    className={`pointer-events-none absolute inset-y-0 w-7 ${rtl ? 'left-0' : 'right-0'}`}
                    style={{
                      background: rtl
                        ? 'linear-gradient(to right, rgba(15,23,42,0.16), rgba(15,23,42,0.04) 45%, transparent)'
                        : 'linear-gradient(to left, rgba(15,23,42,0.16), rgba(15,23,42,0.04) 45%, transparent)',
                    }}
                  />
                </div>
              </div>
            );
          })}

          {/* Center spine line when open */}
          {currentLeaf > 0 && currentLeaf < totalLeaves && (
            <div
              className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-slate-900/25"
              style={{ zIndex: totalLeaves + 20 }}
            />
          )}
        </div>
      </div>

      {/* Bottom flip controls + quick sheet jump */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex items-center gap-1">
          <IconButton label="Front cover" onClick={() => goToLeaf(0)} disabled={currentLeaf === 0}>
            <ChevronsLeft size={16} />
          </IconButton>
          <Button size="sm" onClick={flipPrev} disabled={currentLeaf === 0}>
            <ChevronLeft size={14} />
            Prev Page
          </Button>
          <Button variant="primary" size="sm" onClick={flipNext} disabled={currentLeaf >= totalLeaves}>
            Next Page
            <ChevronRight size={14} />
          </Button>
          <IconButton label="Back cover" onClick={() => goToLeaf(totalLeaves)} disabled={currentLeaf >= totalLeaves}>
            <ChevronsRight size={16} />
          </IconButton>

          <Button size="sm" onClick={() => setAutoFlip((v) => !v)} className="ml-1">
            {autoFlip ? <Pause size={13} /> : <Play size={13} />}
            {autoFlip ? 'Pause' : 'Auto Flip'}
          </Button>
        </div>

        {/* Scrubber & sheet jump pills */}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {sheetMarkers.length > 1 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] font-semibold text-ink-500">Jump Sheet:</span>
              {sheetMarkers.map(([sheetNum, leafIdx]) => (
                <button
                  key={sheetNum}
                  type="button"
                  onClick={() => {
                    setAutoFlip(false);
                    goToLeaf(leafIdx);
                  }}
                  className="rounded bg-ink-100 px-1.5 py-0.5 text-[11px] font-semibold text-ink-700 hover:bg-brand-100 hover:text-brand-800"
                >
                  S{sheetNum}
                </button>
              ))}
            </div>
          )}
          <input
            type="range"
            min={0}
            max={totalLeaves}
            value={currentLeaf}
            aria-label="Book page progress"
            onChange={(event) => {
              setAutoFlip(false);
              goToLeaf(Number(event.target.value));
            }}
            className="w-32 accent-brand-600"
          />
          <span className="text-[11px] text-ink-500">Click any page or use ← / → keys</span>
        </div>
      </div>
    </div>
  );
}
