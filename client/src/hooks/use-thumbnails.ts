import { useEffect, useState } from 'react';
import { HIRES_MAX_SIDE, openPdf, renderThumbnail, THUMBNAIL_MAX_SIDE, type ThumbnailMap } from '../services/thumbnails';

export type ThumbnailStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ThumbnailController {
  thumbs: ThumbnailMap;
  status: ThumbnailStatus;
  progress: { done: number; total: number };
  error: string | null;
}

const DIRECT_HIRES_PAGE_LIMIT = 36;

/**
 * Renders page images directly at crisp HD (1600px) upfront for PDFs up to 36 pages,
 * or fast base thumbnails (680px) for huge PDFs so initial preview never lags.
 */
export function useThumbnails(file: File | null): ThumbnailController {
  const [thumbs, setThumbs] = useState<ThumbnailMap>(new Map());
  const [status, setStatus] = useState<ThumbnailStatus>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setThumbs(new Map());
      setStatus('idle');
      setProgress({ done: 0, total: 0 });
      setError(null);
      return;
    }

    let cancelled = false;
    const collected = new Map<number, HTMLCanvasElement>();
    setStatus('loading');
    setError(null);
    setThumbs(new Map());

    const publish = (done: number, total: number) => {
      if (cancelled) return;
      setProgress({ done, total });
      if (done === 1 || done % 2 === 0 || done === total) setThumbs(new Map(collected));
    };

    void (async () => {
      let pdf = null;
      try {
        pdf = await openPdf(file);
        if (cancelled) return;
        const maxSide = pdf.numPages <= DIRECT_HIRES_PAGE_LIMIT ? HIRES_MAX_SIDE : THUMBNAIL_MAX_SIDE;
        setProgress({ done: 0, total: pdf.numPages });
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) break;
          try {
            collected.set(pageNumber, await renderThumbnail(pdf!, pageNumber, maxSide));
          } catch {
            // Unreadable pages stay as placeholders in the preview.
          }
          publish(pageNumber, pdf.numPages);
        }
        if (!cancelled) {
          setThumbs(new Map(collected));
          setStatus('ready');
        }
      } catch (cause) {
        if (!cancelled) {
          setStatus('error');
          setError(
            cause instanceof Error
              ? `The browser could not open this PDF for preview: ${cause.message}`
              : 'The browser could not open this PDF for preview.',
          );
        }
      } finally {
        if (!cancelled && pdf) pdf.destroy();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file]);

  return { thumbs, status, progress, error };
}
