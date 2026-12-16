import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { HIRES_MAX_SIDE, openPdf, renderThumbnail, type ThumbnailMap } from '../services/thumbnails';

const MAX_HIRES_CACHE = 40;
const DIRECT_HIRES_THRESHOLD = 1350;

interface CachedHiResEntry {
  canvas: HTMLCanvasElement;
  ownedCanvas: boolean;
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
  /** Pre-encode WebP/PNG blob URLs when <img> views (3D Fold & FlipBook) use them. */
  encodeUrls: boolean;
  /** Pause background work only while animations are actively moving so low-end CPUs stay smooth. */
  paused?: boolean;
  fallbackThumbs: ThumbnailMap;
}

/**
 * Shared LRU high-resolution page controller (1600px longest edge).
 * Reuses already-HD canvases from useThumbnails without double PDF rendering and
 * encodes fast WebP blob URLs upfront so 3D Fold & FlipBook open ready to read.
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
  const thumbsRef = useRef(fallbackThumbs);
  const sessionRef = useRef(0);
  const fallbackCacheRef = useRef<WeakMap<HTMLCanvasElement, string>>(new WeakMap());

  pausedRef.current = paused;
  encodeUrlsRef.current = encodeUrls;
  enabledRef.current = enabled;
  thumbsRef.current = fallbackThumbs;

  const disposeEntry = useCallback((entry: CachedHiResEntry) => {
    if (entry.blobUrl && entry.blobUrl.startsWith('blob:')) {
      URL.revokeObjectURL(entry.blobUrl);
    }
    if (entry.ownedCanvas) {
      entry.canvas.width = 0;
      entry.canvas.height = 0;
    }
  }, []);

  const touchAndSet = useCallback(
    (pageNumber: number, entry: CachedHiResEntry, protectedPages: Set<number>) => {
      const cache = cacheRef.current;
      if (cache.has(pageNumber)) {
        cache.delete(pageNumber);
      }
      cache.set(pageNumber, entry);

      if (cache.size > MAX_HIRES_CACHE) {
        for (const [key, old] of cache.entries()) {
          if (cache.size <= MAX_HIRES_CACHE) break;
          if (key === pageNumber || protectedPages.has(key)) continue;
          cache.delete(key);
          disposeEntry(old);
        }
        while (cache.size > MAX_HIRES_CACHE + 8) {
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
  protectedSetRef.current = useMemo(() => new Set(priorityPages.slice(0, 24)), [priorityPages]);

  const runQueue = useCallback(async () => {
    if (runningRef.current || !enabledRef.current || pausedRef.current || !file) return;
    runningRef.current = true;
    const session = sessionRef.current;

    try {
      while (
        session === sessionRef.current &&
        enabledRef.current &&
        !pausedRef.current &&
        queueRef.current.length > 0
      ) {
        const next = queueRef.current.shift();
        if (next === undefined || next < 1) continue;

        const existing = cacheRef.current.get(next);
        if (existing) {
          if (encodeUrlsRef.current && !existing.blobUrl) {
            try {
              const url = await canvasToFastBlobUrl(existing.canvas);
              if (session === sessionRef.current && cacheRef.current.get(next) === existing) {
                existing.blobUrl = url;
                setVersion((v) => v + 1);
              } else if (url.startsWith('blob:')) {
                URL.revokeObjectURL(url);
              }
            } catch {
              // Keep thumbnail fallback.
            }
          }
          continue;
        }

        // Fast path: reuse already-HD canvas rendered by useThumbnails without opening PDF twice.
        const sharedThumb = thumbsRef.current.get(next);
        if (sharedThumb && Math.max(sharedThumb.width, sharedThumb.height) >= DIRECT_HIRES_THRESHOLD) {
          let blobUrl: string | null = null;
          if (encodeUrlsRef.current) {
            try {
              blobUrl = await canvasToFastBlobUrl(sharedThumb);
            } catch {
              blobUrl = null;
            }
            if (session !== sessionRef.current) {
              if (blobUrl?.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
              break;
            }
          }
          touchAndSet(next, { canvas: sharedThumb, ownedCanvas: false, blobUrl }, protectedSetRef.current);
          setVersion((v) => v + 1);
          continue;
        }

        // Large-PDF on-demand path (> 36 pages): render 1600px HD for visible sheet/spread.
        setLoadingCount((count) => count + 1);
        try {
          if (!pdfRef.current) {
            const opened = await openPdf(file);
            if (session !== sessionRef.current) {
              opened.destroy();
              break;
            }
            pdfRef.current = opened;
          }
          const pdf = pdfRef.current;
          if (!pdf || next > pdf.numPages) continue;

          const canvas = await renderThumbnail(pdf, next, HIRES_MAX_SIDE);
          if (session !== sessionRef.current) {
            canvas.width = 0;
            canvas.height = 0;
            break;
          }
          let blobUrl: string | null = null;
          if (encodeUrlsRef.current) {
            blobUrl = await canvasToFastBlobUrl(canvas);
            if (session !== sessionRef.current) {
              if (blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl);
              canvas.width = 0;
              canvas.height = 0;
              break;
            }
          }
          touchAndSet(next, { canvas, ownedCanvas: true, blobUrl }, protectedSetRef.current);
          setVersion((v) => v + 1);
        } catch {
          // Keep thumbnail fallback if a page fails to rasterize.
        } finally {
          if (session === sessionRef.current) setLoadingCount((count) => Math.max(0, count - 1));
        }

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
  }, [enabled, encodeUrls, fallbackThumbs, file, paused, priorityPages, runQueue]);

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
          cached = thumb.toDataURL('image/webp', 0.94);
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

function canvasToFastBlobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          canvas.toBlob((pngBlob) => {
            resolve(pngBlob ? URL.createObjectURL(pngBlob) : canvas.toDataURL('image/png'));
          }, 'image/png');
        }
      },
      'image/webp',
      0.94,
    );
  });
}
