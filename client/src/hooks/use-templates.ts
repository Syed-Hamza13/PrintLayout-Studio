import { useCallback, useEffect, useState } from 'react';
import type { LayoutConfig, LayoutTemplate } from '@printlayout/shared';
import {
  deleteTemplateRequest,
  fetchTemplates,
  saveTemplate,
  updateTemplateRequest,
} from '../services/api';

const SESSION_TEMPLATE_KEY = 'printlayout.session.activeTemplate.v1';

export interface TemplatesController {
  templates: LayoutTemplate[];
  activeTemplateId: string | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  setActiveTemplateId: (id: string | null) => void;
  create: (name: string, config: LayoutConfig) => Promise<LayoutTemplate | null>;
  overwrite: (id: string, config: LayoutConfig) => Promise<LayoutTemplate | null>;
  remove: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useTemplates(): TemplatesController {
  const [templates, setTemplates] = useState<LayoutTemplate[]>([]);
  const [activeTemplateId, setActiveTemplateIdState] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_TEMPLATE_KEY);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setActiveTemplateId = useCallback((id: string | null) => {
    setActiveTemplateIdState(id);
    try {
      if (id) window.sessionStorage.setItem(SESSION_TEMPLATE_KEY, id);
      else window.sessionStorage.removeItem(SESSION_TEMPLATE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchTemplates();
      setTemplates(list);
      setActiveTemplateIdState((prev) => (prev && list.some((item) => item.id === prev) ? prev : null));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load saved templates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const create = useCallback(
    async (name: string, config: LayoutConfig): Promise<LayoutTemplate | null> => {
      setBusy(true);
      setError(null);
      try {
        const created = await saveTemplate(name, config);
        setTemplates((prev) => [created, ...prev]);
        setActiveTemplateId(created.id);
        return created;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not save template.');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [setActiveTemplateId],
  );

  const overwrite = useCallback(async (id: string, config: LayoutConfig): Promise<LayoutTemplate | null> => {
    setBusy(true);
    setError(null);
    try {
      const updated = await updateTemplateRequest(id, { config });
      setTemplates((prev) => [updated, ...prev.filter((item) => item.id !== id)]);
      return updated;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update template.');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const remove = useCallback(
    async (id: string) => {
      setBusy(true);
      setError(null);
      try {
        await deleteTemplateRequest(id);
        setTemplates((prev) => prev.filter((item) => item.id !== id));
        if (activeTemplateId === id) setActiveTemplateId(null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not delete template.');
      } finally {
        setBusy(false);
      }
    },
    [activeTemplateId, setActiveTemplateId],
  );

  return {
    templates,
    activeTemplateId,
    loading,
    busy,
    error,
    setActiveTemplateId,
    create,
    overwrite,
    remove,
    refresh,
  };
}
