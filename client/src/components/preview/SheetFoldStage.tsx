import { useEffect, useMemo, useState } from 'react';
import { BookOpen, FlipHorizontal2, Pause, Play, RotateCcw, Scissors } from 'lucide-react';
import {
  isOctavoFoldBooklet,
  isQuartoFoldBooklet,
  normalizePagesPerSide,
  type ImpositionPlan,
  type LayoutConfig,
  type PageRotation,
  type PlacedPage,
} from '@printlayout/shared';
import type { HiResPageController } from '../../hooks/use-hires-pages';
import { Badge, Button, IconButton } from '../common/ui';
import { BookPageGraphic } from './BookPageGraphic';

interface Props {
  plan: ImpositionPlan;
  config: LayoutConfig;
  pages: HiResPageController;
  sheetIndex: number;
  onSheetChange: (index: number) => void;
  onCompleteToBook: (sheetIndex: number) => void;
  autoStart?: boolean;
  active?: boolean;
}

interface CellPair {
  front: PlacedPage | null;
  back: PlacedPage | null;
  backRot: PageRotation;
}

function uncompensate(page: PlacedPage | null, backSideRot: 0 | 180): PageRotation {
  if (!page) return 0;
  return (((page.rotation - backSideRot) % 360 + 360) % 360) as PageRotation;
}

/**
 * Interactive 3D folding animation stage. Plays automatically when opened and transitions
 * smoothly into the interactive FlipBook as soon as the final spine fold completes.
 */
export function SheetFoldStage({
  plan,
  config,
  pages,
  sheetIndex,
  onSheetChange,
  onCompleteToBook,
  autoStart = true,
  active = true,
}: Props) {
  const quarto = isQuartoFoldBooklet(config.booklet);
  const octavo = isOctavoFoldBooklet(config.booklet);
  const pagesPerSide = normalizePagesPerSide(config.booklet.pagesPerSide);
  const cutNest = pagesPerSide > 2 && !quarto && !octavo;
  const rtl = config.booklet.binding === 'right';

  const maxStep = octavo ? 3 : quarto || cutNest ? 2 : 1;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(autoStart);
  const [showBack, setShowBack] = useState(false);
  const [showLabels, setShowLabels] = useState(true);

  const safeSheetIndex = Math.min(sheetIndex, Math.max(0, plan.sheets.length - 1));
  const sheet = plan.sheets[safeSheetIndex];
  const slotsPerForm = Math.max(1, plan.grid.columns * plan.grid.rows);
  const frontSlots = useMemo(() => sheet?.front.pages.slice(0, slotsPerForm) ?? [], [sheet, slotsPerForm]);
  const backSlots = useMemo(() => sheet?.back?.pages.slice(0, slotsPerForm) ?? [], [sheet, slotsPerForm]);
  const backRot = sheet?.back?.rotation ?? 0;

  // Start automatic fold sequence whenever the active sheet or autoStart resets.
  useEffect(() => {
    setStep(0);
    setShowBack(false);
    setPlaying(autoStart);
  }, [safeSheetIndex, autoStart, quarto, octavo, cutNest]);

  // Step-by-step progression; once maxStep finishes settling, smoothly hand off to FlipBook.
  useEffect(() => {
    if (!playing) return;

    if (step === 0) {
      const startDelay = window.setTimeout(() => setStep(1), 520);
      return () => window.clearTimeout(startDelay);
    }

    if (step < maxStep) {
      const foldDelay = window.setTimeout(() => {
        setStep((prev) => Math.min(maxStep, prev + 1));
      }, 950);
      return () => window.clearTimeout(foldDelay);
    }

    // Brief settle on the folded cover before morphing into the interactive FlipBook.
    const finishDelay = window.setTimeout(() => {
      setPlaying(false);
      onCompleteToBook(safeSheetIndex);
    }, 800);
    return () => window.clearTimeout(finishDelay);
  }, [playing, step, maxStep, onCompleteToBook, safeSheetIndex]);

  // Allow pressing Right arrow / Enter to jump right into the FlipBook while active.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault();
        setPlaying(false);
        onCompleteToBook(safeSheetIndex);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onCompleteToBook, safeSheetIndex]);

  const replay = () => {
    setShowBack(false);
    setStep(0);
    setPlaying(true);
  };

  const stepLabels = useMemo(() => {
    if (octavo) return ['Flat 4×2 Sheet', '1. Horizontal Fold', '2. Half Vertical Fold', '3. Spine Fold'];
    if (quarto) return ['Flat 2×2 Sheet', '1. Horizontal Fold', '2. Vertical Spine Fold'];
    if (cutNest) return ['Flat Sheet', '1. Cut Sections', '2. Nest & Fold Spine'];
    return ['Flat Spread Sheet', '1. Fold Spine'];
  }, [octavo, quarto, cutNest]);

  if (!sheet) return null;

  const sheetAspect =
    plan.sheetSize.height > 0 && plan.sheetSize.width > 0 ? plan.sheetSize.width / plan.sheetSize.height : 0.707;
  const stageWidth = octavo
    ? `min(calc(58vh * ${sheetAspect}), 86vw)`
    : `min(calc(64vh * ${sheetAspect}), 84vw)`;

  const pairAt = (row: number, col: number): CellPair => {
    const cols = plan.grid.columns;
    const f = frontSlots[row * cols + col] ?? null;
    const b = backSlots[row * cols + (cols - 1 - col)] ?? null;
    return { front: f, back: b, backRot: uncompensate(b, backRot) };
  };

  const renderFace = (
    placed: PlacedPage | null,
    rot: PageRotation,
    backTransform: string,
    keySuffix: string,
    isBackFace: boolean,
  ) => (
    <div
      key={keySuffix}
      className="absolute inset-0 overflow-hidden border border-slate-300/80 bg-white shadow-inner"
      style={{
        backfaceVisibility: 'hidden',
        transform: isBackFace ? backTransform : undefined,
      }}
    >
      <BookPageGraphic
        url={pages.getPageUrl(placed?.sourcePage ?? null)}
        sourcePage={placed?.sourcePage ?? null}
        blank={!placed || placed.blank || placed.sourcePage === null}
        rotation={rot}
        crop={placed?.crop}
        label={placed?.label}
        showBadge={showLabels}
      />
    </div>
  );

  const renderCell = (pair: CellPair, backAxis: 'X' | 'Y', id: string) => {
    const backPageRot: PageRotation =
      backAxis === 'X' ? (((pair.backRot - 180) % 360 + 360) % 360 as PageRotation) : pair.backRot;
    const backTransform = backAxis === 'X' ? 'rotateX(180deg)' : 'rotateY(180deg)';

    return (
      <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
        {renderFace(pair.front, pair.front?.rotation ?? 0, backTransform, `${id}-f`, false)}
        {renderFace(pair.back, backPageRot, backTransform, `${id}-b`, true)}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col items-center justify-between gap-2.5 overflow-hidden px-3 py-2.5">
      {/* Top bar */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">Folding Sheet {sheet.number} → Book</Badge>
          {plan.sheets.length > 1 && (
            <div className="flex items-center gap-1">
              <span className="text-xs font-semibold text-ink-500">Sheet:</span>
              {plan.sheets.map((entry, idx) => (
                <button
                  key={entry.number}
                  type="button"
                  onClick={() => onSheetChange(idx)}
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${
                    idx === safeSheetIndex
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                  }`}
                >
                  {entry.number}
                </button>
              ))}
            </div>
          )}
          <span className="text-xs text-ink-600">
            {quarto
              ? 'Folding top row behind bottom, then folding spine into book…'
              : octavo
                ? 'Folding 3 times into a 16-page book section…'
                : cutNest
                  ? 'Cutting dashed sections, nesting strips, and folding spine…'
                  : 'Folding spread along center spine…'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <IconButton
            label="Toggle page number badges"
            onClick={() => setShowLabels((v) => !v)}
            className={showLabels ? 'bg-brand-50 text-brand-700' : 'text-ink-400'}
          >
            <span className="px-1 text-[11px] font-bold">P#</span>
          </IconButton>
          <Button
            size="sm"
            onClick={() => {
              setPlaying(false);
              setShowBack((v) => !v);
            }}
            disabled={step > 0}
            title={step > 0 ? 'Reset to flat sheet to inspect the back' : 'Flip flat sheet to inspect the back side'}
          >
            <FlipHorizontal2 size={14} />
            {showBack ? 'Showing Back' : 'Peek Back'}
          </Button>
          <Button variant="primary" size="sm" onClick={() => onCompleteToBook(safeSheetIndex)}>
            <BookOpen size={14} />
            Flip Book Now →
          </Button>
        </div>
      </div>

      {/* 3D Folding Stage (shares dark-slate studio background with FlipBook for seamless handoff) */}
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-6 shadow-inner">
        <div
          className="relative transition-transform duration-700 ease-in-out"
          style={{
            width: stageWidth,
            aspectRatio: String(sheetAspect),
            perspective: '2200px',
            transformStyle: 'preserve-3d',
            transform: (() => {
              const flipY = showBack && step === 0 ? 180 : 0;
              if (octavo) {
                const shiftX = step >= 3 ? (rtl ? 37.5 : -37.5) : step === 2 ? (rtl ? 25 : -25) : 0;
                const shiftY = step >= 1 ? -25 : 0;
                return `translate(${shiftX}%, ${shiftY}%) rotateY(${flipY}deg)`;
              }
              if (quarto) {
                const shiftX = step >= 2 ? (rtl ? 25 : -25) : 0;
                const shiftY = step >= 1 ? -25 : 0;
                return `translate(${shiftX}%, ${shiftY}%) rotateY(${flipY}deg)`;
              }
              if (!cutNest) {
                const shiftX = step >= 1 ? (rtl ? 25 : -25) : 0;
                return `translate(${shiftX}%, 0%) rotateY(${flipY}deg)`;
              }
              return `rotateY(${flipY}deg)`;
            })(),
          }}
        >
          {/* 2-PER-SIDE (2x1) */}
          {pagesPerSide === 2 && (
            <div className="relative flex h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
              <div
                className="relative h-full w-1/2 transition-transform duration-700 ease-in-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'right center',
                  transform:
                    step >= 1 && !rtl ? 'translateZ(-2px) rotateY(-180deg)' : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {renderCell(pairAt(0, 0), 'Y', 's2-left')}
              </div>
              <div
                className="relative h-full w-1/2 transition-transform duration-700 ease-in-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'left center',
                  transform:
                    step >= 1 && rtl ? 'translateZ(-2px) rotateY(180deg)' : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {renderCell(pairAt(0, 1), 'Y', 's2-right')}
              </div>
              {step === 0 && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 border-l-2 border-dashed border-sky-400/80" />
              )}
            </div>
          )}

          {/* QUARTO 4-PER-SIDE (2x2) */}
          {quarto && (
            <div className="relative flex h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
              <div
                className="relative flex h-full w-1/2 flex-col transition-transform duration-700 ease-in-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'right center',
                  transform:
                    step >= 2 && !rtl ? 'translateZ(-4px) rotateY(-180deg)' : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                <div
                  className="relative h-1/2 w-full transition-transform duration-700 ease-in-out"
                  style={{
                    transformStyle: 'preserve-3d',
                    transformOrigin: 'bottom center',
                    transform: step >= 1 ? 'translateZ(-1px) rotateX(180deg)' : 'translateZ(0px) rotateX(0deg)',
                  }}
                >
                  {renderCell(pairAt(0, 0), 'X', 'q-tl')}
                </div>
                <div className="relative h-1/2 w-full" style={{ transformStyle: 'preserve-3d' }}>
                  {renderCell(pairAt(1, 0), 'Y', 'q-bl')}
                </div>
              </div>

              <div
                className="relative flex h-full w-1/2 flex-col transition-transform duration-700 ease-in-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'left center',
                  transform:
                    step >= 2 && rtl ? 'translateZ(-4px) rotateY(180deg)' : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                <div
                  className="relative h-1/2 w-full transition-transform duration-700 ease-in-out"
                  style={{
                    transformStyle: 'preserve-3d',
                    transformOrigin: 'bottom center',
                    transform: step >= 1 ? 'translateZ(-1px) rotateX(180deg)' : 'translateZ(0px) rotateX(0deg)',
                  }}
                >
                  {renderCell(pairAt(0, 1), 'X', 'q-tr')}
                </div>
                <div className="relative h-1/2 w-full" style={{ transformStyle: 'preserve-3d' }}>
                  {renderCell(pairAt(1, 1), 'Y', 'q-br')}
                </div>
              </div>

              {step === 0 && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t-2 border-dashed border-amber-400/90" />
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l-2 border-dashed border-sky-400/90" />
                </>
              )}
            </div>
          )}

          {/* OCTAVO 8-PER-SIDE (4x2) */}
          {octavo && (
            <div className="relative flex h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
              <div
                className="relative flex h-full w-1/2 transition-transform duration-700 ease-in-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'right center',
                  transform:
                    step >= 2 && !rtl ? 'translateZ(-6px) rotateY(-180deg)' : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {[0, 1].map((col) => (
                  <div
                    key={col}
                    className="relative flex h-full w-1/2 flex-col transition-transform duration-700 ease-in-out"
                    style={{
                      transformStyle: 'preserve-3d',
                      transformOrigin: col === 1 ? 'left center' : undefined,
                      transform: step >= 3 && col === 1 ? 'translateZ(-3px) rotateY(180deg)' : undefined,
                    }}
                  >
                    <div
                      className="relative h-1/2 w-full transition-transform duration-700 ease-in-out"
                      style={{
                        transformStyle: 'preserve-3d',
                        transformOrigin: 'bottom center',
                        transform: step >= 1 ? 'translateZ(-1px) rotateX(180deg)' : 'translateZ(0px) rotateX(0deg)',
                      }}
                    >
                      {renderCell(pairAt(0, col), 'X', `o-t${col}`)}
                    </div>
                    <div className="relative h-1/2 w-full" style={{ transformStyle: 'preserve-3d' }}>
                      {renderCell(pairAt(1, col), 'Y', `o-b${col}`)}
                    </div>
                  </div>
                ))}
              </div>

              <div
                className="relative flex h-full w-1/2 transition-transform duration-700 ease-in-out"
                style={{
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'left center',
                  transform:
                    step >= 2 && rtl ? 'translateZ(-6px) rotateY(180deg)' : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {[2, 3].map((col) => (
                  <div
                    key={col}
                    className="relative flex h-full w-1/2 flex-col transition-transform duration-700 ease-in-out"
                    style={{
                      transformStyle: 'preserve-3d',
                      transformOrigin: col === 2 ? 'right center' : undefined,
                      transform: step >= 3 && col === 2 ? 'translateZ(-3px) rotateY(-180deg)' : undefined,
                    }}
                  >
                    <div
                      className="relative h-1/2 w-full transition-transform duration-700 ease-in-out"
                      style={{
                        transformStyle: 'preserve-3d',
                        transformOrigin: 'bottom center',
                        transform: step >= 1 ? 'translateZ(-1px) rotateX(180deg)' : 'translateZ(0px) rotateX(0deg)',
                      }}
                    >
                      {renderCell(pairAt(0, col), 'X', `o-t${col}`)}
                    </div>
                    <div className="relative h-1/2 w-full" style={{ transformStyle: 'preserve-3d' }}>
                      {renderCell(pairAt(1, col), 'Y', `o-b${col}`)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CUT & NEST */}
          {cutNest && (
            <div className="relative flex h-full w-full flex-col" style={{ transformStyle: 'preserve-3d' }}>
              {Array.from({ length: plan.grid.rows }, (_, row) => {
                const offsetPct = step === 1 ? (row - (plan.grid.rows - 1) / 2) * 14 : step >= 2 ? -row * 100 : 0;
                return (
                  <div
                    key={row}
                    className="relative flex w-full transition-transform duration-700 ease-in-out"
                    style={{
                      height: `${100 / plan.grid.rows}%`,
                      transformStyle: 'preserve-3d',
                      transform: `translateY(${offsetPct}%) translateZ(${step >= 2 ? -row * 3 : 0}px)`,
                    }}
                  >
                    <div
                      className="relative h-full w-1/2 transition-transform duration-700 ease-in-out"
                      style={{
                        transformStyle: 'preserve-3d',
                        transformOrigin: 'right center',
                        transform: step >= 2 && !rtl ? 'rotateY(-180deg)' : 'rotateY(0deg)',
                      }}
                    >
                      {renderCell(pairAt(row, 0), 'Y', `cn-${row}-0`)}
                    </div>
                    <div
                      className="relative h-full w-1/2 transition-transform duration-700 ease-in-out"
                      style={{
                        transformStyle: 'preserve-3d',
                        transformOrigin: 'left center',
                        transform: step >= 2 && rtl ? 'rotateY(180deg)' : 'rotateY(0deg)',
                      }}
                    >
                      {renderCell(pairAt(row, 1), 'Y', `cn-${row}-1`)}
                    </div>
                    {step === 0 && row > 0 && (
                      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center border-t-2 border-dashed border-rose-500">
                        <span className="-mt-2.5 inline-flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                          <Scissors size={10} /> Cut here
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom controls */}
      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            onClick={() => {
              if (playing) setPlaying(false);
              else if (step >= maxStep) replay();
              else setPlaying(true);
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? 'Pause' : step >= maxStep ? 'Replay' : 'Play'}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setPlaying(false);
              setStep(0);
            }}
            disabled={step === 0}
          >
            <RotateCcw size={14} />
            Reset
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {stepLabels.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setPlaying(false);
                setShowBack(false);
                setStep(idx);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                step === idx
                  ? 'bg-brand-600 text-white shadow-xs'
                  : idx < step
                    ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                    : 'bg-ink-100 text-ink-600 hover:bg-ink-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <Button variant="primary" size="sm" onClick={() => onCompleteToBook(safeSheetIndex)}>
          <BookOpen size={14} />
          Skip to Book →
        </Button>
      </div>
    </div>
  );
}
