import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Layers, LoaderCircle, X } from 'lucide-react';
import {
  buildFoldedBookLeaves,
  isOctavoFoldBooklet,
  isQuartoFoldBooklet,
  type ImpositionPlan,
  type LayoutConfig,
} from '@printlayout/shared';
import { useHiResPages } from '../../hooks/use-hires-pages';
import type { ThumbnailMap } from '../../services/thumbnails';
import { Badge, IconButton } from '../common/ui';
import { FlipBookViewer } from './FlipBookViewer';
import { SheetFoldStage, type FoldSpeed } from './SheetFoldStage';

type PreviewPhase = 'folding' | 'flipbook';

interface Props {
  open: boolean;
  onClose: () => void;
  file: File | null;
  plan: ImpositionPlan;
  config: LayoutConfig;
  thumbs: ThumbnailMap;
}

/**
 * Near-fullscreen interactive Booklet Preview:
 * Opens directly into the 3D sheet folding animation and seamlessly transitions into the
 * high-resolution 3D page-flipping book reader once the fold completes.
 */
export function BookletPreviewModal({ open, onClose, file, plan, config, thumbs }: Props) {
  const [phase, setPhase] = useState<PreviewPhase>('folding');
  const [sheetIndex, setSheetIndex] = useState(0);
  const [activeLeaf, setActiveLeaf] = useState(0);
  const [flipSeed, setFlipSeed] = useState(0);
  const [foldSeed, setFoldSeed] = useState(0);
  const [foldAutoStart, setFoldAutoStart] = useState(true);
  const [foldSpeed, setFoldSpeed] = useState<FoldSpeed>('normal');

  useEffect(() => {
    if (open) {
      setPhase('folding');
      setSheetIndex(0);
      setActiveLeaf(0);
      setFoldAutoStart(true);
      setFoldSeed((n) => n + 1);
      setFlipSeed((n) => n + 1);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const leaves = useMemo(() => buildFoldedBookLeaves(plan, config), [plan, config]);

  // Prioritize hi-res rendering for the currently folding sheet / open spread + immediate neighbours.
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

  const hiRes = useHiResPages(file, priorityPages, open, thumbs);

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
    // Start replay paused at Flat Sheet so the user can step through one fold at a time or hit Auto Play.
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/75 p-1.5 backdrop-blur-sm sm:p-2.5"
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
                Sharpening pages…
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

        {/* Seamless Stage: both views stay mounted in the same frame so the fold dissolves smoothly into the book */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            className={`absolute inset-0 transition-opacity duration-500 ease-out ${
              phase === 'flipbook' ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            <FlipBookViewer
              key={`flip-${flipSeed}-${plan.sheets.length}`}
              leaves={leaves}
              binding={config.booklet.binding}
              pages={hiRes}
              initialLeaf={activeLeaf}
              onActiveLeafChange={setActiveLeaf}
              onReplayFold={handleReplayFold}
              active={phase === 'flipbook'}
            />
          </div>

          <div
            className={`absolute inset-0 transition-opacity duration-500 ease-out ${
              phase === 'folding' ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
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
              active={phase === 'folding'}
              speed={foldSpeed}
              onSpeedChange={setFoldSpeed}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
