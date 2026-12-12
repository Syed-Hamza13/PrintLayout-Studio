import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf, renderThumbnail, type ThumbnailMap } from '../services/thumbnails';

const HIRES_MAX_SIDE = 1600;

export interface HiResPageController {
  getPageUrl: (pageNumber: number | null) => string | null;
  isHiRes: (pageNumber: number | null) => boolean;
  loadingCount: number;
}

/**
 * Renders crisp high-resolution images on demand for the interactive 3D book preview so small
 * body text stays readable, while falling back immediately to the existing preview thumbnails.
 */
export function useHiResPages(
  file: File | null,
  priorityPages: number[],
  enabled: boolean,
  fallbackThumbs: ThumbnailMap,
): HiResPageController {
  const [hiResUrls, setHiResUrls] = useState<ReadonlyMap<number, string>>(new Map());
  const [loadingCount, setLoadingCount] = useState(0);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const cacheRef = useRef<Map<number, string>>(new Map());
  const queueRef = useRef<number[]>([]);
  const runningRef = useRef(false);
  const sessionRef = useRef(0);
  const fallbackCacheRef = useRef<WeakMap<HTMLCanvasElement, string>>(new WeakMap());

  useEffect(() => {
    sessionRef.current += 1;
    for (const url of cacheRef.current.values()) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
    cacheRef.current = new Map();
    queueRef.current = [];
    runningRef.current = false;
    setHiResUrls(new Map());
    setLoadingCount(0);

    if (pdfRef.current) {
      pdfRef.current.destroy();
      pdfRef.current = null;
    }

    return () => {
      sessionRef.current += 1;
      for (const url of cacheRef.current.values()) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      }
      cacheRef.current = new Map();
      if (pdfRef.current) {
        pdfRef.current.destroy();
        pdfRef.current = null;
      }
    };
  }, [file]);

  useEffect(() => {
    if (!enabled || !file) return;
    const session = sessionRef.current;

    const processQueue = async () => {
      if (runningRef.current) return;
      runningRef.current = true;
      try {
        if (!pdfRef.current) {
          const opened = await openPdf(file);
          if (session !== sessionRef.current) {
            opened.destroy();
            return;
          }
          pdfRef.current = opened;
        }
        const pdf = pdfRef.current;
        if (!pdf) return;

        while (session === sessionRef.current && queueRef.current.length > 0) {
          const next = queueRef.current.shift();
          if (next === undefined || cacheRef.current.has(next)) continue;
          if (next < 1 || next > pdf.numPages) continue;

          setLoadingCount((count) => count + 1);
          try {
            const canvas = await renderThumbnail(pdf, next, HIRES_MAX_SIDE);
            if (session !== sessionRef.current) break;
            const url = await canvasToBlobUrl(canvas);
            if (session !== sessionRef.current) {
              if (url.startsWith('blob:')) URL.revokeObjectURL(url);
              break;
            }
            cacheRef.current.set(next, url);
            setHiResUrls(new Map(cacheRef.current));
          } catch {
            // Keep fallback thumbnail if a high-res render fails.
          } finally {
            if (session === sessionRef.current) setLoadingCount((count) => Math.max(0, count - 1));
          }
        }
      } finally {
        if (session === sessionRef.current) runningRef.current = false;
      }
    };

    const unique = Array.from(new Set(priorityPages.filter((n) => n >= 1 && !cacheRef.current.has(n))));
    if (unique.length > 0) {
      const existing = queueRef.current.filter((n) => !unique.includes(n));
      queueRef.current = [...unique, ...existing];
      void processQueue();
    }
  }, [enabled, file, priorityPages]);

  return useMemo(
    () => ({
      getPageUrl: (pageNumber: number | null) => {
        if (pageNumber === null) return null;
        const hiRes = hiResUrls.get(pageNumber);
        if (hiRes) return hiRes;
        const thumb = fallbackThumbs.get(pageNumber);
        if (!thumb) return null;
        let cached = fallbackCacheRef.current.get(thumb);
        if (!cached) {
          cached = thumb.toDataURL('image/png');
          fallbackCacheRef.current.set(thumb, cached);
        }
        return cached;
      },
      isHiRes: (pageNumber: number | null) => pageNumber !== null && hiResUrls.has(pageNumber),
      loadingCount,
    }),
    [fallbackThumbs, hiResUrls, loadingCount],
  );
}

function canvasToBlobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(URL.createObjectURL(blob));
      } else {
        resolve(canvas.toDataURL('image/png'));
      }
    }, 'image/png');
  });
}
