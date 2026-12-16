import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Layers, LoaderCircle, X } from 'lucide-react';
import {
  buildFoldedBookLeaves,
  isOctavoFoldBooklet,
  isQuartoFoldBooklet,
  type ImpositionPlan,
  type LayoutConfig,
} from '@printlayout/shared';
import type { HiResPageController } from '../../hooks/use-hires-pages';
import { Badge, IconButton } from '../common/ui';
import { FlipBookViewer } from './FlipBookViewer';
import { SheetFoldStage, type FoldMotionMode, type FoldSpeed } from './SheetFoldStage';

type PreviewPhase = 'folding' | 'flipbook';

const MOTION_STORAGE_KEY = 'printlayout.fold.motion.v1';

function readStoredMotionMode(): FoldMotionMode {
  try {
    const raw = window.localStorage.getItem(MOTION_STORAGE_KEY);
    return raw === 'lite' ? 'lite' : '3d';
  } catch {
    return '3d';
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
  plan: ImpositionPlan;
  config: LayoutConfig;
  hiRes: HiResPageController;
  onPriorityPagesChange?: (pages: number[]) => void;
  onAnimatingChange?: (animating: boolean) => void;
}

/**
 * Near-fullscreen interactive Booklet Preview:
 * Mounts one active GPU stage at a time (3D/Lite Folding OR FlipBook) and shares the
 * app-wide 2400px hi-res page cache so text stays crisp at every zoom level.
 */
export function BookletPreviewModal({
  open,
  onClose,
  plan,
  config,
  hiRes,
  onPriorityPagesChange,
  onAnimatingChange,
}: Props) {
  const [phase, setPhase] = useState<PreviewPhase>('folding');
  const [sheetIndex, setSheetIndex] = useState(0);
  const [activeLeaf, setActiveLeaf] = useState(0);
  const [flipSeed, setFlipSeed] = useState(0);
  const [foldSeed, setFoldSeed] = useState(0);
  const [foldAutoStart, setFoldAutoStart] = useState(true);
  const [foldSpeed, setFoldSpeed] = useState<FoldSpeed>('normal');
  const [motionMode, setMotionMode] = useState<FoldMotionMode>(readStoredMotionMode);

  const handleMotionModeChange = useCallback((mode: FoldMotionMode) => {
    setMotionMode(mode);
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  useEffect(() => {
    if (open) {
      setPhase('folding');
      setSheetIndex(0);
      setActiveLeaf(0);
      setFoldAutoStart(true);
      setFoldSeed((n) => n + 1);
      setFlipSeed((n) => n + 1);
    } else {
      onAnimatingChange?.(false);
    }
  }, [onAnimatingChange, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const leaves = useMemo(() => buildFoldedBookLeaves(plan, config), [plan, config]);

  // Prioritize hi-res rendering for the currently folding sheet or open spread + neighbours.
  const priorityPages = useMemo(() => {
    if (!open) return [];
    const wanted: number[] = [];

    if (phase === 'folding') {
      const sheet = plan.sheets[Math.min(sheetIndex, Math.max(0, plan.sheets.length - 1))];
      if (sheet) {
        for (const p of sheet.front.pages) if (p.sourcePage) wanted.push(p.sourcePage);
        for (const p of sheet.back?.pages ?? []) if (p.sourcePage) wanted.push(p.sourcePage);
      }
    } else {
      for (let offset = 0; offset <= 4; offset += 1) {
        for (const idx of [activeLeaf + offset, activeLeaf - offset]) {
          const leaf = leaves[idx];
          if (!leaf) continue;
          if (leaf.recto.sourcePage) wanted.push(leaf.recto.sourcePage);
          if (leaf.verso.sourcePage) wanted.push(leaf.verso.sourcePage);
        }
      }
    }

    for (const p of plan.requestedSourcePages) wanted.push(p);
    return wanted;
  }, [open, phase, plan, sheetIndex, activeLeaf, leaves]);

  useEffect(() => {
    if (!open) return;
    onPriorityPagesChange?.(priorityPages);
  }, [onPriorityPagesChange, open, priorityPages]);

  const handleCompleteToBook = useCallback(
    (foldedSheetIdx: number) => {
      const targetSheetNumber = foldedSheetIdx + 1;
      const firstLeafOfSheet = leaves.findIndex((leaf) => leaf.recto.sheetNumber === targetSheetNumber);
      setActiveLeaf(firstLeafOfSheet >= 0 ? firstLeafOfSheet : 0);
      setFlipSeed((n) => n + 1);
      setPhase('flipbook');
    },
    [leaves],
  );

  const handleReplayFold = useCallback((targetSheetIdx: number) => {
    setSheetIndex(targetSheetIdx);
    setFoldAutoStart(false);
    setFoldSeed((n) => n + 1);
    setPhase('folding');
  }, []);

  if (!open) return null;

  const modeLabel = isOctavoFoldBooklet(config.booklet)
    ? '3-fold Octavo (8/side)'
    : isQuartoFoldBooklet(config.booklet)
      ? '2-fold Quarto (4/side)'
      : config.booklet.pagesPerSide === 2
        ? 'Saddle-stitch (2/side)'
        : `Cut & nest (${config.booklet.pagesPerSide}/side)`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-1.5 sm:p-2.5"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Interactive Booklet Preview"
        className="flex h-[96vh] w-[98vw] flex-col overflow-hidden rounded-2xl border border-ink-200 bg-ink-50 shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {/* Compact Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 bg-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <BookOpen size={16} />
            </span>
            <h2 className="text-sm font-bold text-ink-900">Booklet Fold &amp; Flip Preview</h2>
            <Badge tone="info">{modeLabel}</Badge>
            <Badge>{plan.sheets.length} sheet(s)</Badge>
            <Badge>{leaves.length * 2} book pages</Badge>
            {hiRes.loadingCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-700">
                <LoaderCircle size={12} className="animate-spin" />
                Sharpening HD pages…
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-[11px] text-ink-500 md:inline-flex">
              <Layers size={13} className="text-brand-600" />
              {phase === 'folding'
                ? 'Folding physical sheet into book format…'
                : 'Flip through the finished book sequence'}
            </span>
            <IconButton label="Close book preview" onClick={onClose}>
              <X size={18} />
            </IconButton>
          </div>
        </div>

        {/* Single-Stage Mount: avoids double 3D GPU trees for crispness & low-end smoothness */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          {phase === 'folding' ? (
            <SheetFoldStage
              key={`fold-${foldSeed}`}
              plan={plan}
              config={config}
              pages={hiRes}
              sheetIndex={sheetIndex}
              onSheetChange={setSheetIndex}
              onCompleteToBook={handleCompleteToBook}
              autoStart={foldAutoStart}
              autoAdvanceToBook={foldAutoStart}
              active
              speed={foldSpeed}
              onSpeedChange={setFoldSpeed}
              motionMode={motionMode}
              onMotionModeChange={handleMotionModeChange}
              onAnimatingChange={onAnimatingChange}
            />
          ) : (
            <FlipBookViewer
              key={`flip-${flipSeed}-${plan.sheets.length}`}
              leaves={leaves}
              binding={config.booklet.binding}
              pages={hiRes}
              initialLeaf={activeLeaf}
              onActiveLeafChange={setActiveLeaf}
              onReplayFold={handleReplayFold}
              active
              motionMode={motionMode}
              onMotionModeChange={handleMotionModeChange}
              onAnimatingChange={onAnimatingChange}
            />
          )}
        </div>
      </div>
    </div>
  );
}
