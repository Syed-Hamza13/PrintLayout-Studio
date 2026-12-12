import { useMemo } from 'react';
import { buildPlan, type DocumentInfo, type ImpositionPlan, type LayoutConfig } from '@printlayout/shared';

export interface PlanResult {
  plan: ImpositionPlan | null;
  error: string | null;
}

/** The preview uses the same pure engine as the exporter, so what is drawn is what is printed. */
export function usePlan(info: DocumentInfo | null, config: LayoutConfig): PlanResult {
  return useMemo(() => {
    if (!info) return { plan: null, error: null };
    try {
      return { plan: buildPlan(info, config), error: null };
    } catch (cause) {
      return { plan: null, error: cause instanceof Error ? cause.message : 'The layout could not be calculated.' };
    }
  }, [info, config]);
}
