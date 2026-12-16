import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  FlipHorizontal2,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Zap,
} from 'lucide-react';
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

export type FoldSpeed = 'slow' | 'normal' | 'fast';
export type FoldMotionMode = '3d' | 'lite';

const FOLD_TIMINGS: Record<
  FoldSpeed,
  { label: string; cssMs: number; liteMs: number; startMs: number; stepMs: number; settleMs: number }
> = {
  slow: { label: 'Slow', cssMs: 1200, liteMs: 560, startMs: 850, stepMs: 1550, settleMs: 1050 },
  normal: { label: 'Normal', cssMs: 620, liteMs: 320, startMs: 580, stepMs: 920, settleMs: 750 },
  fast: { label: 'Fast', cssMs: 320, liteMs: 180, startMs: 340, stepMs: 460, settleMs: 400 },
};

const FOLD_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

interface Props {
  plan: ImpositionPlan;
  config: LayoutConfig;
  pages: HiResPageController;
  sheetIndex: number;
  onSheetChange: (index: number) => void;
  onCompleteToBook: (sheetIndex: number) => void;
  autoStart?: boolean;
  autoAdvanceToBook?: boolean;
  active?: boolean;
  speed: FoldSpeed;
  onSpeedChange: (speed: FoldSpeed) => void;
  motionMode: FoldMotionMode;
  onMotionModeChange: (mode: FoldMotionMode) => void;
  onAnimatingChange?: (animating: boolean) => void;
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
 * Interactive sheet folding stage:
 * - 3D mode runs smooth GPU 3D folds and places a crisp native 2D surface when resting at flat/cover steps.
 * - Lite mode runs ultra-lightweight 2D GPU folds for locked 60fps on low-end PCs.
 */
export function SheetFoldStage({
  plan,
  config,
  pages,
  sheetIndex,
  onSheetChange,
  onCompleteToBook,
  autoStart = true,
  autoAdvanceToBook = false,
  active = true,
  speed,
  onSpeedChange,
  motionMode,
  onMotionModeChange,
  onAnimatingChange,
}: Props) {
  const quarto = isQuartoFoldBooklet(config.booklet);
  const octavo = isOctavoFoldBooklet(config.booklet);
  const pagesPerSide = normalizePagesPerSide(config.booklet.pagesPerSide);
  const cutNest = pagesPerSide > 2 && !quarto && !octavo;
  const rtl = config.booklet.binding === 'right';
  const isLite = motionMode === 'lite';

  const maxStep = octavo ? 3 : quarto || cutNest ? 2 : 1;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(autoStart);
  const [autoAdvance, setAutoAdvance] = useState(autoAdvanceToBook);
  const [showBack, setShowBack] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [isAnimating, setIsAnimating] = useState(false);
  const waitForUnfoldRef = useRef(false);
  const animTimerRef = useRef<number | null>(null);

  const timing = FOLD_TIMINGS[speed];
  const durationMs = isLite ? timing.liteMs : timing.cssMs;
  const transitionStyle = {
    transitionProperty: isLite ? 'transform, opacity' : 'transform',
    transitionDuration: `${durationMs}ms`,
    transitionTimingFunction: FOLD_EASE,
  };

  const triggerAnimationWindow = useCallback(() => {
    setIsAnimating(true);
    onAnimatingChange?.(true);
    if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
    animTimerRef.current = window.setTimeout(() => {
      setIsAnimating(false);
      onAnimatingChange?.(false);
    }, durationMs + 50);
  }, [durationMs, onAnimatingChange]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
      onAnimatingChange?.(false);
    };
  }, [onAnimatingChange]);

  const applyStep = useCallback(
    (next: number | ((prev: number) => number)) => {
      triggerAnimationWindow();
      setStep(next);
    },
    [triggerAnimationWindow],
  );

  const safeSheetIndex = Math.min(sheetIndex, Math.max(0, plan.sheets.length - 1));
  const sheet = plan.sheets[safeSheetIndex];
  const slotsPerForm = Math.max(1, plan.grid.columns * plan.grid.rows);
  const frontSlots = useMemo(() => sheet?.front.pages.slice(0, slotsPerForm) ?? [], [sheet, slotsPerForm]);
  const backSlots = useMemo(() => sheet?.back?.pages.slice(0, slotsPerForm) ?? [], [sheet, slotsPerForm]);
  const backRot = sheet?.back?.rotation ?? 0;

  useEffect(() => {
    waitForUnfoldRef.current = false;
    setStep(0);
    setShowBack(false);
    setIsAnimating(false);
    setPlaying(autoStart);
    setAutoAdvance(autoAdvanceToBook);
  }, [safeSheetIndex, autoStart, autoAdvanceToBook, quarto, octavo, cutNest]);

  useEffect(() => {
    if (!playing) return;

    if (step === 0) {
      const delay = waitForUnfoldRef.current ? durationMs + timing.startMs : timing.startMs;
      const startDelay = window.setTimeout(() => {
        waitForUnfoldRef.current = false;
        applyStep(1);
      }, delay);
      return () => window.clearTimeout(startDelay);
    }

    if (step < maxStep) {
      const foldDelay = window.setTimeout(() => {
        applyStep((prev) => Math.min(maxStep, prev + 1));
      }, isLite ? Math.round(timing.stepMs * 0.72) : timing.stepMs);
      return () => window.clearTimeout(foldDelay);
    }

    if (autoAdvance) {
      const finishDelay = window.setTimeout(() => {
        setPlaying(false);
        setAutoAdvance(false);
        onCompleteToBook(safeSheetIndex);
      }, timing.settleMs);
      return () => window.clearTimeout(finishDelay);
    }

    setPlaying(false);
  }, [playing, step, maxStep, timing, durationMs, isLite, autoAdvance, applyStep, onCompleteToBook, safeSheetIndex]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setPlaying(false);
        setAutoAdvance(false);
        setShowBack(false);
        applyStep((prev) => Math.min(maxStep, prev + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setPlaying(false);
        setAutoAdvance(false);
        setShowBack(false);
        applyStep((prev) => Math.max(0, prev - 1));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        setPlaying(false);
        setAutoAdvance(false);
        onCompleteToBook(safeSheetIndex);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, applyStep, maxStep, onCompleteToBook, safeSheetIndex]);

  const replay = () => {
    setShowBack(false);
    setAutoAdvance(false);
    waitForUnfoldRef.current = step > 0;
    if (step > 0) applyStep(0);
    setPlaying(true);
  };

  const prevStep = () => {
    setPlaying(false);
    setAutoAdvance(false);
    setShowBack(false);
    if (step > 0) applyStep((prev) => Math.max(0, prev - 1));
  };

  const nextStep = () => {
    setPlaying(false);
    setAutoAdvance(false);
    setShowBack(false);
    if (step < maxStep) applyStep((prev) => Math.min(maxStep, prev + 1));
  };

  const stepsInfo = useMemo(() => {
    if (octavo) {
      return [
        { label: 'Flat 4×2 Sheet', guide: 'Printed sheet lying flat — top row is rotated 180°.' },
        { label: '1. Horizontal Fold', guide: 'Top row folds behind bottom row, turning its pages upright.' },
        { label: '2. Half Vertical Fold', guide: 'Outer half folds behind inner half along the center.' },
        { label: '3. Spine Fold', guide: 'Final spine fold complete — ready to open and flip.' },
      ];
    }
    if (quarto) {
      return [
        { label: 'Flat 2×2 Sheet', guide: 'Printed sheet lying flat — top row is rotated 180° upside down.' },
        { label: '1. Horizontal Fold', guide: 'Top row folds behind bottom row along the amber line and turns upright.' },
        { label: '2. Vertical Spine Fold', guide: 'Outer half folds behind cover along the blue spine — ready to flip!' },
      ];
    }
    if (cutNest) {
      return [
        { label: 'Flat Sheet', guide: 'All spreads are upright — cut along the dashed red section lines.' },
        { label: '1. Cut Sections', guide: 'Sections separated along cut guides so strips can nest.' },
        { label: '2. Nest & Fold Spine', guide: 'Strips nested outermost-first and folded along the center spine.' },
      ];
    }
    return [
      { label: 'Flat Spread Sheet', guide: 'One spread per face — ready to fold along the center spine.' },
      { label: '1. Fold Spine', guide: 'Center spine folded — front cover faces forward.' },
    ];
  }, [octavo, quarto, cutNest]);

  if (!sheet) return null;

  const sheetAspect =
    plan.sheetSize.height > 0 && plan.sheetSize.width > 0 ? plan.sheetSize.width / plan.sheetSize.height : 0.707;
  const stageWidth = octavo
    ? `min(calc(62vh * ${sheetAspect}), 86vw)`
    : `min(calc(68vh * ${sheetAspect}), 84vw)`;

  const pairAt = (row: number, col: number): CellPair => {
    const cols = plan.grid.columns;
    const f = frontSlots[row * cols + col] ?? null;
    const b = backSlots[row * cols + (cols - 1 - col)] ?? null;
    return { front: f, back: b, backRot: uncompensate(b, backRot) };
  };

  const renderGraphic = (placed: PlacedPage | null, rot: PageRotation, keySuffix: string) => (
    <div key={keySuffix} className="absolute inset-0 overflow-hidden border border-slate-300/80 bg-white">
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

  const renderFace = (
    placed: PlacedPage | null,
    rot: PageRotation,
    backTransform: string,
    keySuffix: string,
    isBackFace: boolean,
  ) => (
    <div
      key={keySuffix}
      className="absolute inset-0 overflow-hidden border border-slate-300/80 bg-white"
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
    if (isLite) {
      if (showBack && step === 0) {
        return renderGraphic(pair.back, pair.backRot, `${id}-lite-b`);
      }
      return renderGraphic(pair.front, pair.front?.rotation ?? 0, `${id}-lite-f`);
    }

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

  const cellPairForLiteOr3D = (row: number, col: number) => {
    if (isLite && showBack && step === 0) {
      const cols = plan.grid.columns;
      return pairAt(row, cols - 1 - col);
    }
    return pairAt(row, col);
  };

  // In 3D mode, when resting at Flat Sheet (step 0) or Finished Folded Cover (step === maxStep),
  // overlay a crisp native 2D surface with zero preserve-3d texture blur while keeping the 3D tree ready for transitions.
  const settledCoverOverlay = !isLite && !isAnimating && !showBack && step === maxStep;
  const settledFlatOverlay = !isLite && !isAnimating && !showBack && step === 0;
  const coverPair = pairAt(cutNest ? 0 : plan.grid.rows - 1, rtl ? 0 : plan.grid.columns - 1);
  const coverAspect = sheetAspect * (plan.grid.rows / Math.max(1, plan.grid.columns));

  const currentGuide = stepsInfo[step]?.guide ?? '';

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden px-3 py-2.5">
      {/* Unified Top Control Bar */}
      <div className="flex w-full flex-col gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              onClick={() => {
                setAutoAdvance(false);
                if (playing) setPlaying(false);
                else if (step >= maxStep) replay();
                else {
                  setShowBack(false);
                  setPlaying(true);
                }
              }}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              {playing ? 'Pause' : step >= maxStep ? 'Replay' : 'Auto Play'}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setPlaying(false);
                setAutoAdvance(false);
                if (step > 0) applyStep(0);
              }}
              disabled={step === 0}
              title="Reset back to flat sheet"
            >
              <RotateCcw size={14} />
            </Button>

            <div
              className="flex items-center gap-0.5 rounded-lg border border-ink-200 bg-ink-50 p-0.5"
              title="Fold animation speed"
            >
              <Gauge size={13} className="mx-1 text-ink-500" />
              {(['slow', 'normal', 'fast'] as FoldSpeed[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setAutoAdvance(false);
                    onSpeedChange(opt);
                  }}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                    speed === opt
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-ink-600 hover:bg-white hover:text-ink-900'
                  }`}
                >
                  {FOLD_TIMINGS[opt].label}
                </button>
              ))}
            </div>

            <div
              className="flex items-center gap-0.5 rounded-lg border border-ink-200 bg-ink-50 p-0.5"
              title="Switch between 3D folding and Lite 2D animation for low-end PCs"
            >
              <button
                type="button"
                onClick={() => onMotionModeChange('3d')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  motionMode === '3d'
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'text-ink-600 hover:bg-white hover:text-ink-900'
                }`}
              >
                <Box size={12} />
                3D
              </button>
              <button
                type="button"
                onClick={() => onMotionModeChange('lite')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  motionMode === 'lite'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-ink-600 hover:bg-white hover:text-ink-900'
                }`}
              >
                <Zap size={12} />
                Lite
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-ink-200 bg-ink-50/80 p-1">
              <IconButton
                label="Previous fold step"
                onClick={prevStep}
                disabled={step === 0}
                className="h-7 w-7 rounded-lg bg-white shadow-xs disabled:opacity-40"
              >
                <ChevronLeft size={15} />
              </IconButton>

              {stepsInfo.map((info, idx) => (
                <div key={info.label} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-[11px] text-ink-300">→</span>}
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setAutoAdvance(false);
                      setShowBack(false);
                      if (idx !== step) applyStep(idx);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      step === idx
                        ? 'bg-brand-600 text-white shadow-xs'
                        : idx < step
                          ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                          : 'bg-white text-ink-600 hover:bg-ink-100'
                    }`}
                  >
                    {info.label}
                  </button>
                </div>
              ))}

              <IconButton
                label="Next fold step"
                onClick={nextStep}
                disabled={step >= maxStep}
                className="h-7 w-7 rounded-lg bg-brand-600 text-white shadow-xs hover:bg-brand-700 hover:text-white disabled:opacity-40"
              >
                <ChevronRight size={15} />
              </IconButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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
                setAutoAdvance(false);
                triggerAnimationWindow();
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
              {step >= maxStep ? 'Open Flip Book →' : 'Skip to Book →'}
            </Button>
          </div>
        </div>

        {/* Guided Step Hint & Sheet Selector */}
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 pt-1.5">
          <Badge tone="info">
            Sheet {sheet.number} · Step {step + 1} / {stepsInfo.length}
          </Badge>
          {isLite && <Badge tone="good">Lite 2D · Low-End Smooth Mode</Badge>}
          {plan.sheets.length > 1 && (
            <div className="flex items-center gap-1 rounded-lg bg-ink-50 px-1.5 py-0.5">
              <span className="text-[11px] font-semibold text-ink-500">Sheet:</span>
              {plan.sheets.map((entry, idx) => (
                <button
                  key={entry.number}
                  type="button"
                  onClick={() => onSheetChange(idx)}
                  className={`rounded px-1.5 py-0.5 text-xs font-semibold transition ${
                    idx === safeSheetIndex
                      ? 'bg-brand-600 text-white shadow-xs'
                      : 'text-ink-700 hover:bg-white'
                  }`}
                >
                  {entry.number}
                </button>
              ))}
            </div>
          )}
          <span className="text-xs font-medium text-ink-600">{currentGuide}</span>
        </div>
      </div>

      {/* Full-Height Folding Stage */}
      <div
        className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-2xl bg-slate-900 p-6"
        style={!isLite ? { perspective: '2200px' } : undefined}
      >
        {/* 3D / Lite Interactive Sheet */}
        <div
          className={`relative transition-transform ${settledFlatOverlay || settledCoverOverlay ? 'invisible pointer-events-none' : ''}`}
          style={{
            ...transitionStyle,
            willChange: isAnimating ? 'transform' : 'auto',
            width: stageWidth,
            aspectRatio: String(sheetAspect),
            transformStyle: isLite ? undefined : 'preserve-3d',
            transform: (() => {
              const flipY = !isLite && showBack && step === 0 ? 180 : 0;
              if (octavo) {
                const shiftX = step >= 3 ? (rtl ? 37.5 : -37.5) : step === 2 ? (rtl ? 25 : -25) : 0;
                const shiftY = step >= 1 ? -25 : 0;
                return isLite
                  ? `translate(${shiftX}%, ${shiftY}%)`
                  : `translate(${shiftX}%, ${shiftY}%) rotateY(${flipY}deg)`;
              }
              if (quarto) {
                const shiftX = step >= 2 ? (rtl ? 25 : -25) : 0;
                const shiftY = step >= 1 ? -25 : 0;
                return isLite
                  ? `translate(${shiftX}%, ${shiftY}%)`
                  : `translate(${shiftX}%, ${shiftY}%) rotateY(${flipY}deg)`;
              }
              if (!cutNest) {
                const shiftX = step >= 1 ? (rtl ? 25 : -25) : 0;
                return isLite ? `translateX(${shiftX}%)` : `translate(${shiftX}%, 0%) rotateY(${flipY}deg)`;
              }
              return flipY ? `rotateY(${flipY}deg)` : 'none';
            })(),
          }}
        >
          {/* 2-PER-SIDE (2x1) */}
          {pagesPerSide === 2 && (
            <div className="relative flex h-full w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
              <div
                className="relative h-full w-1/2 transition-transform"
                style={{
                  ...transitionStyle,
                  willChange: isAnimating ? 'transform' : 'auto',
                  transformStyle: isLite ? undefined : 'preserve-3d',
                  transformOrigin: 'right center',
                  opacity: isLite && step >= 1 && !rtl ? 0 : 1,
                  transform:
                    step >= 1 && !rtl
                      ? isLite
                        ? 'scaleX(0.02)'
                        : 'translateZ(-2px) rotateY(-180deg)'
                      : isLite
                        ? 'scaleX(1)'
                        : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {renderCell(cellPairForLiteOr3D(0, 0), 'Y', 's2-left')}
              </div>
              <div
                className="relative h-full w-1/2 transition-transform"
                style={{
                  ...transitionStyle,
                  willChange: isAnimating ? 'transform' : 'auto',
                  transformStyle: isLite ? undefined : 'preserve-3d',
                  transformOrigin: 'left center',
                  opacity: isLite && step >= 1 && rtl ? 0 : 1,
                  transform:
                    step >= 1 && rtl
                      ? isLite
                        ? 'scaleX(0.02)'
                        : 'translateZ(-2px) rotateY(180deg)'
                      : isLite
                        ? 'scaleX(1)'
                        : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {renderCell(cellPairForLiteOr3D(0, 1), 'Y', 's2-right')}
              </div>
              {step === 0 && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 border-l-2 border-dashed border-sky-400/80" />
              )}
            </div>
          )}

          {/* QUARTO 4-PER-SIDE (2x2) */}
          {quarto && (
            <div className="relative flex h-full w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
              <div
                className="relative flex h-full w-1/2 flex-col transition-transform"
                style={{
                  ...transitionStyle,
                  willChange: isAnimating ? 'transform' : 'auto',
                  transformStyle: isLite ? undefined : 'preserve-3d',
                  transformOrigin: 'right center',
                  opacity: isLite && step >= 2 && !rtl ? 0 : 1,
                  transform:
                    step >= 2 && !rtl
                      ? isLite
                        ? 'scaleX(0.02)'
                        : 'translateZ(-4px) rotateY(-180deg)'
                      : isLite
                        ? 'scaleX(1)'
                        : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                <div
                  className="relative h-1/2 w-full transition-transform"
                  style={{
                    ...transitionStyle,
                    willChange: isAnimating ? 'transform' : 'auto',
                    transformStyle: isLite ? undefined : 'preserve-3d',
                    transformOrigin: 'bottom center',
                    opacity: isLite && step >= 1 ? 0 : 1,
                    transform:
                      step >= 1
                        ? isLite
                          ? 'scaleY(0.02)'
                          : 'translateZ(-1px) rotateX(180deg)'
                        : isLite
                          ? 'scaleY(1)'
                          : 'translateZ(0px) rotateX(0deg)',
                  }}
                >
                  {renderCell(cellPairForLiteOr3D(0, 0), 'X', 'q-tl')}
                </div>
                <div className="relative h-1/2 w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
                  {renderCell(cellPairForLiteOr3D(1, 0), 'Y', 'q-bl')}
                </div>
              </div>

              <div
                className="relative flex h-full w-1/2 flex-col transition-transform"
                style={{
                  ...transitionStyle,
                  willChange: isAnimating ? 'transform' : 'auto',
                  transformStyle: isLite ? undefined : 'preserve-3d',
                  transformOrigin: 'left center',
                  opacity: isLite && step >= 2 && rtl ? 0 : 1,
                  transform:
                    step >= 2 && rtl
                      ? isLite
                        ? 'scaleX(0.02)'
                        : 'translateZ(-4px) rotateY(180deg)'
                      : isLite
                        ? 'scaleX(1)'
                        : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                <div
                  className="relative h-1/2 w-full transition-transform"
                  style={{
                    ...transitionStyle,
                    willChange: isAnimating ? 'transform' : 'auto',
                    transformStyle: isLite ? undefined : 'preserve-3d',
                    transformOrigin: 'bottom center',
                    opacity: isLite && step >= 1 ? 0 : 1,
                    transform:
                      step >= 1
                        ? isLite
                          ? 'scaleY(0.02)'
                          : 'translateZ(-1px) rotateX(180deg)'
                        : isLite
                          ? 'scaleY(1)'
                          : 'translateZ(0px) rotateX(0deg)',
                  }}
                >
                  {renderCell(cellPairForLiteOr3D(0, 1), 'X', 'q-tr')}
                </div>
                <div className="relative h-1/2 w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
                  {renderCell(cellPairForLiteOr3D(1, 1), 'Y', 'q-br')}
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
            <div className="relative flex h-full w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
              <div
                className="relative flex h-full w-1/2 transition-transform"
                style={{
                  ...transitionStyle,
                  willChange: isAnimating ? 'transform' : 'auto',
                  transformStyle: isLite ? undefined : 'preserve-3d',
                  transformOrigin: 'right center',
                  opacity: isLite && step >= 2 && !rtl ? 0 : 1,
                  transform:
                    step >= 2 && !rtl
                      ? isLite
                        ? 'scaleX(0.02)'
                        : 'translateZ(-6px) rotateY(-180deg)'
                      : isLite
                        ? 'scaleX(1)'
                        : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {[0, 1].map((col) => (
                  <div
                    key={col}
                    className="relative flex h-full w-1/2 flex-col transition-transform"
                    style={{
                      ...transitionStyle,
                      willChange: isAnimating && col === 1 ? 'transform' : 'auto',
                      transformStyle: isLite ? undefined : 'preserve-3d',
                      transformOrigin: col === 1 ? 'left center' : undefined,
                      opacity: isLite && step >= 3 && col === 1 ? 0 : 1,
                      transform:
                        step >= 3 && col === 1
                          ? isLite
                            ? 'scaleX(0.02)'
                            : 'translateZ(-3px) rotateY(180deg)'
                          : undefined,
                    }}
                  >
                    <div
                      className="relative h-1/2 w-full transition-transform"
                      style={{
                        ...transitionStyle,
                        willChange: isAnimating ? 'transform' : 'auto',
                        transformStyle: isLite ? undefined : 'preserve-3d',
                        transformOrigin: 'bottom center',
                        opacity: isLite && step >= 1 ? 0 : 1,
                        transform:
                          step >= 1
                            ? isLite
                              ? 'scaleY(0.02)'
                              : 'translateZ(-1px) rotateX(180deg)'
                            : isLite
                              ? 'scaleY(1)'
                              : 'translateZ(0px) rotateX(0deg)',
                      }}
                    >
                      {renderCell(cellPairForLiteOr3D(0, col), 'X', `o-t${col}`)}
                    </div>
                    <div className="relative h-1/2 w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
                      {renderCell(cellPairForLiteOr3D(1, col), 'Y', `o-b${col}`)}
                    </div>
                  </div>
                ))}
              </div>

              <div
                className="relative flex h-full w-1/2 transition-transform"
                style={{
                  ...transitionStyle,
                  willChange: isAnimating ? 'transform' : 'auto',
                  transformStyle: isLite ? undefined : 'preserve-3d',
                  transformOrigin: 'left center',
                  opacity: isLite && step >= 2 && rtl ? 0 : 1,
                  transform:
                    step >= 2 && rtl
                      ? isLite
                        ? 'scaleX(0.02)'
                        : 'translateZ(-6px) rotateY(180deg)'
                      : isLite
                        ? 'scaleX(1)'
                        : 'translateZ(0px) rotateY(0deg)',
                }}
              >
                {[2, 3].map((col) => (
                  <div
                    key={col}
                    className="relative flex h-full w-1/2 flex-col transition-transform"
                    style={{
                      ...transitionStyle,
                      willChange: isAnimating && col === 2 ? 'transform' : 'auto',
                      transformStyle: isLite ? undefined : 'preserve-3d',
                      transformOrigin: col === 2 ? 'right center' : undefined,
                      opacity: isLite && step >= 3 && col === 2 ? 0 : 1,
                      transform:
                        step >= 3 && col === 2
                          ? isLite
                            ? 'scaleX(0.02)'
                            : 'translateZ(-3px) rotateY(-180deg)'
                          : undefined,
                    }}
                  >
                    <div
                      className="relative h-1/2 w-full transition-transform"
                      style={{
                        ...transitionStyle,
                        willChange: isAnimating ? 'transform' : 'auto',
                        transformStyle: isLite ? undefined : 'preserve-3d',
                        transformOrigin: 'bottom center',
                        opacity: isLite && step >= 1 ? 0 : 1,
                        transform:
                          step >= 1
                            ? isLite
                              ? 'scaleY(0.02)'
                              : 'translateZ(-1px) rotateX(180deg)'
                            : isLite
                              ? 'scaleY(1)'
                              : 'translateZ(0px) rotateX(0deg)',
                      }}
                    >
                      {renderCell(cellPairForLiteOr3D(0, col), 'X', `o-t${col}`)}
                    </div>
                    <div className="relative h-1/2 w-full" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
                      {renderCell(cellPairForLiteOr3D(1, col), 'Y', `o-b${col}`)}
                    </div>
                  </div>
                ))}
              </div>

              {step === 0 && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t-2 border-dashed border-amber-400/90" />
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l-2 border-dashed border-sky-400/90" />
                  <div className="pointer-events-none absolute inset-y-0 left-1/4 border-l border-dashed border-emerald-400/75" />
                  <div className="pointer-events-none absolute inset-y-0 left-3/4 border-l border-dashed border-emerald-400/75" />
                </>
              )}
            </div>
          )}

          {/* CUT & NEST */}
          {cutNest && (
            <div className="relative flex h-full w-full flex-col" style={isLite ? undefined : { transformStyle: 'preserve-3d' }}>
              {Array.from({ length: plan.grid.rows }, (_, row) => {
                const offsetPct = step === 1 ? (row - (plan.grid.rows - 1) / 2) * 14 : step >= 2 ? -row * 100 : 0;
                return (
                  <div
                    key={row}
                    className="relative flex w-full transition-transform"
                    style={{
                      ...transitionStyle,
                      willChange: isAnimating ? 'transform' : 'auto',
                      height: `${100 / plan.grid.rows}%`,
                      transformStyle: isLite ? undefined : 'preserve-3d',
                      opacity: isLite && step >= 2 && row > 0 ? 0 : 1,
                      transform: isLite
                        ? `translateY(${offsetPct}%)`
                        : `translateY(${offsetPct}%) translateZ(${step >= 2 ? -row * 3 : 0}px)`,
                    }}
                  >
                    <div
                      className="relative h-full w-1/2 transition-transform"
                      style={{
                        ...transitionStyle,
                        transformStyle: isLite ? undefined : 'preserve-3d',
                        transformOrigin: 'right center',
                        opacity: isLite && step >= 2 && !rtl ? 0 : 1,
                        transform:
                          step >= 2 && !rtl
                            ? isLite
                              ? 'scaleX(0.02)'
                              : 'rotateY(-180deg)'
                            : isLite
                              ? 'scaleX(1)'
                              : 'rotateY(0deg)',
                      }}
                    >
                      {renderCell(cellPairForLiteOr3D(row, 0), 'Y', `cn-${row}-0`)}
                    </div>
                    <div
                      className="relative h-full w-1/2 transition-transform"
                      style={{
                        ...transitionStyle,
                        transformStyle: isLite ? undefined : 'preserve-3d',
                        transformOrigin: 'left center',
                        opacity: isLite && step >= 2 && rtl ? 0 : 1,
                        transform:
                          step >= 2 && rtl
                            ? isLite
                              ? 'scaleX(0.02)'
                              : 'rotateY(180deg)'
                            : isLite
                              ? 'scaleX(1)'
                              : 'rotateY(0deg)',
                      }}
                    >
                      {renderCell(cellPairForLiteOr3D(row, 1), 'Y', `cn-${row}-1`)}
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

        {/* Razor-sharp 2D resting overlays in 3D mode (eliminates preserve-3d texture blur when stationary) */}
        {settledFlatOverlay && (
          <div
            className="absolute flex flex-col"
            style={{ width: stageWidth, aspectRatio: String(sheetAspect) }}
          >
            {Array.from({ length: plan.grid.rows }, (_, row) => (
              <div key={row} className="flex flex-1">
                {Array.from({ length: plan.grid.columns }, (__, col) => {
                  const placed = pairAt(row, col).front;
                  return (
                    <div key={col} className="relative flex-1 overflow-hidden border border-slate-300/80 bg-white">
                      <BookPageGraphic
                        url={pages.getPageUrl(placed?.sourcePage ?? null)}
                        sourcePage={placed?.sourcePage ?? null}
                        blank={!placed || placed.blank || placed.sourcePage === null}
                        rotation={placed?.rotation ?? 0}
                        crop={placed?.crop}
                        label={placed?.label}
                        showBadge={showLabels}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
            {pagesPerSide === 2 && (
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 border-l-2 border-dashed border-sky-400/80" />
            )}
            {quarto && (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t-2 border-dashed border-amber-400/90" />
                <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l-2 border-dashed border-sky-400/90" />
              </>
            )}
            {octavo && (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t-2 border-dashed border-amber-400/90" />
                <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l-2 border-dashed border-sky-400/90" />
                <div className="pointer-events-none absolute inset-y-0 left-1/4 border-l border-dashed border-emerald-400/75" />
                <div className="pointer-events-none absolute inset-y-0 left-3/4 border-l border-dashed border-emerald-400/75" />
              </>
            )}
            {cutNest &&
              Array.from({ length: plan.grid.rows }, (_, r) =>
                r > 0 ? (
                  <div
                    key={r}
                    className="pointer-events-none absolute inset-x-0 flex items-center justify-center border-t-2 border-dashed border-rose-500"
                    style={{ top: `${(r * 100) / plan.grid.rows}%` }}
                  >
                    <span className="-mt-2.5 inline-flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                      <Scissors size={10} /> Cut here
                    </span>
                  </div>
                ) : null,
              )}
          </div>
        )}

        {settledCoverOverlay && (
          <div
            className="absolute overflow-hidden border border-slate-300/80 bg-white shadow-2xl"
            style={{
              width: `calc(${stageWidth} / ${Math.max(1, plan.grid.columns)})`,
              aspectRatio: String(coverAspect),
            }}
          >
            <BookPageGraphic
              url={pages.getPageUrl(coverPair.front?.sourcePage ?? null)}
              sourcePage={coverPair.front?.sourcePage ?? null}
              blank={!coverPair.front || coverPair.front.blank || coverPair.front.sourcePage === null}
              rotation={coverPair.front?.rotation ?? 0}
              crop={coverPair.front?.crop}
              label={coverPair.front?.label}
              showBadge={showLabels}
            />
          </div>
        )}
      </div>
    </div>
  );
}
