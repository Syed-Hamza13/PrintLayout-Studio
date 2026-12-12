import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentInfo } from '@printlayout/shared';
import { deleteDocument, fetchDocumentFile, fetchDocumentInfo, fetchMeta, uploadPdf } from '../services/api';

const SESSION_DOC_KEY = 'printlayout.session.document.v1';

interface SavedSessionDoc {
  documentId: string;
  fileName: string;
}

function readSavedDoc(): SavedSessionDoc | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_DOC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSessionDoc>;
    if (typeof parsed.documentId === 'string' && typeof parsed.fileName === 'string') {
      return { documentId: parsed.documentId, fileName: parsed.fileName };
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedDoc(entry: SavedSessionDoc | null): void {
  try {
    if (entry) {
      window.sessionStorage.setItem(SESSION_DOC_KEY, JSON.stringify(entry));
    } else {
      window.sessionStorage.removeItem(SESSION_DOC_KEY);
    }
  } catch {
    // Ignore storage failures.
  }
}

export interface LoadedDocument {
  info: DocumentInfo;
  file: File;
}

export interface DocumentController {
  document: LoadedDocument | null;
  uploading: boolean;
  error: string | null;
  maxUploadMb: number;
  upload: (file: File) => Promise<void>;
  remove: () => Promise<void>;
  notify: (message: string) => void;
  dismissError: () => void;
}

export function useDocument(): DocumentController {
  const [document, setDocument] = useState<LoadedDocument | null>(null);
  const current = useRef<LoadedDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [maxUploadMb, setMaxUploadMb] = useState(60);

  useEffect(() => {
    let active = true;
    fetchMeta()
      .then((meta) => active && setMaxUploadMb(meta.maxUploadMb))
      .catch(() => {
        // The limits stay at their defaults if the server is still starting.
      });

    // Restore the PDF uploaded in this tab across page reloads until the tab closes or Remove is clicked.
    const saved = readSavedDoc();
    if (saved) {
      setUploading(true);
      Promise.all([fetchDocumentInfo(saved.documentId), fetchDocumentFile(saved.documentId, saved.fileName)])
        .then(([info, file]) => {
          if (!active) return;
          // If the user already uploaded a new file before restore finished, keep the new one.
          if (current.current) return;
          current.current = { info, file };
          setDocument(current.current);
        })
        .catch(() => {
          if (active) writeSavedDoc(null);
        })
        .finally(() => {
          if (active) setUploading(false);
        });
    }

    return () => {
      active = false;
    };
  }, []);

  const upload = useCallback(
    async (file: File) => {
      setError(null);
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (!isPdf) {
        setError(`"${file.name}" is not a PDF. Choose a file that ends in .pdf.`);
        return;
      }
      if (file.size === 0) {
        setError('That file is empty, so it cannot be a PDF.');
        return;
      }
      if (file.size > maxUploadMb * 1024 * 1024) {
        setError(`That PDF is larger than the ${maxUploadMb} MB limit. Split it or raise the limit in server/src/config/env.ts.`);
        return;
      }

      setUploading(true);
      try {
        const info = await uploadPdf(file);
        const previous = current.current;
        current.current = { info, file };
        setDocument(current.current);
        writeSavedDoc({ documentId: info.documentId, fileName: info.fileName });
        if (previous) void deleteDocument(previous.info.documentId);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'The upload failed for an unknown reason.');
      } finally {
        setUploading(false);
      }
    },
    [maxUploadMb],
  );

  const remove = useCallback(async () => {
    const previous = current.current;
    current.current = null;
    setDocument(null);
    setError(null);
    writeSavedDoc(null);
    if (previous) void deleteDocument(previous.info.documentId);
  }, []);

  const dismissError = useCallback(() => setError(null), []);
  const notify = useCallback((message: string) => setError(message), []);

  return { document, uploading, error, maxUploadMb, upload, remove, notify, dismissError };
}
