import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { HIRES_MAX_SIDE, openPdf, renderThumbnail, type ThumbnailMap } from '../services/thumbnails';

const MAX_HIRES_CACHE = 28;

interface CachedHiResEntry {
  canvas: HTMLCanvasElement;
  blobUrl: string | null;
}

export interface HiResPageController {
  getCanvas: (pageNumber: number | null) => HTMLCanvasElement | null;
  getPageUrl: (pageNumber: number | null) => string | null;
  isHiRes: (pageNumber: number | null) => boolean;
  loadingCount: number;
}

export interface UseHiResOptions {
  file: File | null;
  priorityPages: number[];
  enabled: boolean;
  /** Only generate PNG blob URLs when HTML <img> views (like 3D Fold / FlipBook) need them. */
  encodeUrls: boolean;
  /** Pause background PDF rasterization while animations are actively moving so low-end CPUs stay at 60fps. */
  paused?: boolean;
  fallbackThumbs: ThumbnailMap;
}

/**
 * Shared LRU high-resolution PDF page renderer (2400px longest edge).
 * Powers crisp zoomed sheets in PreviewWorkspace AND sharp text in 3D Fold & FlipBook.
 */
export function useHiResPages({
  file,
  priorityPages,
  enabled,
  encodeUrls,
  paused = false,
  fallbackThumbs,
}: UseHiResOptions): HiResPageController {
  const [version, setVersion] = useState(0);
  const [loadingCount, setLoadingCount] = useState(0);

  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const cacheRef = useRef<Map<number, CachedHiResEntry>>(new Map());
  const queueRef = useRef<number[]>([]);
  const runningRef = useRef(false);
  const pausedRef = useRef(paused);
  const encodeUrlsRef = useRef(encodeUrls);
  const enabledRef = useRef(enabled);
  const sessionRef = useRef(0);
  const fallbackCacheRef = useRef<WeakMap<HTMLCanvasElement, string>>(new WeakMap());

  pausedRef.current = paused;
  encodeUrlsRef.current = encodeUrls;
  enabledRef.current = enabled;

  const disposeEntry = useCallback((entry: CachedHiResEntry) => {
    if (entry.blobUrl && entry.blobUrl.startsWith('blob:')) {
      URL.revokeObjectURL(entry.blobUrl);
    }
    entry.canvas.width = 0;
    entry.canvas.height = 0;
  }, []);

  const touchAndSet = useCallback(
    (pageNumber: number, entry: CachedHiResEntry, protectedPages: Set<number>) => {
      const cache = cacheRef.current;
      if (cache.has(pageNumber)) {
        cache.delete(pageNumber);
      }
      cache.set(pageNumber, entry);

      // Evict oldest non-priority entries when exceeding LRU capacity so large PDFs stay safe on low-RAM PCs.
      if (cache.size > MAX_HIRES_CACHE) {
        for (const [key, old] of cache.entries()) {
          if (cache.size <= MAX_HIRES_CACHE) break;
          if (key === pageNumber || protectedPages.has(key)) continue;
          cache.delete(key);
          disposeEntry(old);
        }
        // Fallback if protected set exceeded MAX_HIRES_CACHE.
        while (cache.size > MAX_HIRES_CACHE + 6) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey === undefined || oldestKey === pageNumber) break;
          const oldest = cache.get(oldestKey);
          cache.delete(oldestKey);
          if (oldest) disposeEntry(oldest);
        }
      }
    },
    [disposeEntry],
  );

  // Reset entire cache when the uploaded file changes.
  useEffect(() => {
    sessionRef.current += 1;
    for (const entry of cacheRef.current.values()) {
      disposeEntry(entry);
    }
    cacheRef.current = new Map();
    queueRef.current = [];
    runningRef.current = false;
    setVersion((v) => v + 1);
    setLoadingCount(0);

    if (pdfRef.current) {
      pdfRef.current.destroy();
      pdfRef.current = null;
    }

    return () => {
      sessionRef.current += 1;
      for (const entry of cacheRef.current.values()) {
        disposeEntry(entry);
      }
      cacheRef.current = new Map();
      if (pdfRef.current) {
        pdfRef.current.destroy();
        pdfRef.current = null;
      }
    };
  }, [disposeEntry, file]);

  const protectedSetRef = useRef<Set<number>>(new Set());
  protectedSetRef.current = useMemo(() => new Set(priorityPages.slice(0, 18)), [priorityPages]);

  const runQueue = useCallback(async () => {
    if (runningRef.current || !enabledRef.current || pausedRef.current || !file) return;
    runningRef.current = true;
    const session = sessionRef.current;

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

      while (
        session === sessionRef.current &&
        enabledRef.current &&
        !pausedRef.current &&
        queueRef.current.length > 0
      ) {
        const next = queueRef.current.shift();
        if (next === undefined || next < 1 || next > pdf.numPages) continue;

        const existing = cacheRef.current.get(next);
        if (existing) {
          if (encodeUrlsRef.current && !existing.blobUrl) {
            setLoadingCount((c) => c + 1);
            try {
              const url = await canvasToBlobUrl(existing.canvas);
              if (session === sessionRef.current && cacheRef.current.get(next) === existing) {
                existing.blobUrl = url;
                setVersion((v) => v + 1);
              } else if (url.startsWith('blob:')) {
                URL.revokeObjectURL(url);
              }
            } finally {
              if (session === sessionRef.current) setLoadingCount((c) => Math.max(0, c - 1));
            }
          }
          await nextFrame();
          continue;
        }

        setLoadingCount((count) => count + 1);
        try {
          const canvas = await renderThumbnail(pdf, next, HIRES_MAX_SIDE);
          if (session !== sessionRef.current) {
            canvas.width = 0;
            canvas.height = 0;
            break;
          }
          let blobUrl: string | null = null;
          if (encodeUrlsRef.current) {
            blobUrl = await canvasToBlobUrl(canvas);
            if (session !== sessionRef.current) {
              if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
              canvas.width = 0;
              canvas.height = 0;
              break;
            }
          }
          touchAndSet(next, { canvas, blobUrl }, protectedSetRef.current);
          setVersion((v) => v + 1);
        } catch {
          // Keep thumbnail fallback if a high-res page fails to rasterize.
        } finally {
          if (session === sessionRef.current) setLoadingCount((count) => Math.max(0, count - 1));
        }

        // Yield cleanly to browser paint/compositor so animations and buttons stay responsive.
        await nextFrame();
      }
    } finally {
      if (session === sessionRef.current) {
        runningRef.current = false;
        if (enabledRef.current && !pausedRef.current && queueRef.current.length > 0) {
          queueMicrotask(() => {
            if (session === sessionRef.current) void runQueue();
          });
        }
      }
    }
  }, [file, touchAndSet]);

  useEffect(() => {
    if (!enabled || !file) return;

    const needed = Array.from(
      new Set(
        priorityPages.filter((n) => {
          if (n < 1) return false;
          const cached = cacheRef.current.get(n);
          if (!cached) return true;
          return encodeUrls && !cached.blobUrl;
        }),
      ),
    );

    if (needed.length > 0) {
      const remaining = queueRef.current.filter((n) => !needed.includes(n));
      queueRef.current = [...needed, ...remaining];
    }

    if (!paused && queueRef.current.length > 0) {
      void runQueue();
    }
  }, [enabled, encodeUrls, file, paused, priorityPages, runQueue]);

  return useMemo(() => {
    void version;
    return {
      getCanvas: (pageNumber: number | null) => {
        if (pageNumber === null) return null;
        return cacheRef.current.get(pageNumber)?.canvas ?? null;
      },
      getPageUrl: (pageNumber: number | null) => {
        if (pageNumber === null) return null;
        const entry = cacheRef.current.get(pageNumber);
        if (entry?.blobUrl) return entry.blobUrl;

        const thumb = fallbackThumbs.get(pageNumber);
        if (!thumb) return null;
        let cached = fallbackCacheRef.current.get(thumb);
        if (!cached) {
          cached = thumb.toDataURL('image/png');
          fallbackCacheRef.current.set(thumb, cached);
        }
        return cached;
      },
      isHiRes: (pageNumber: number | null) => pageNumber !== null && cacheRef.current.has(pageNumber),
      loadingCount,
    };
  }, [fallbackThumbs, loadingCount, version]);
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

function canvasToBlobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL('image/png'));
        }
      },
      'image/png',
    );
  });
}
