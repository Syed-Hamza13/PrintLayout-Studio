import type { Request, Response } from 'express';
import type { LayoutConfig } from '@printlayout/shared';
import { badRequest, notFound } from '../middleware/errors.js';
import { createTemplate, deleteTemplate, listTemplates, updateTemplate } from '../services/templates/template-store.js';
import { createTemplateSchema, updateTemplateSchema } from '../validators/schemas.js';

export function getTemplates(_req: Request, res: Response): void {
  res.json({ templates: listTemplates() });
}

export function postTemplate(req: Request, res: Response): void {
  const parsed = createTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw badRequest(first ? first.message : 'Invalid template payload.');
  }
  const template = createTemplate(parsed.data.name, parsed.data.config as LayoutConfig);
  res.status(201).json({ template });
}

export function putTemplate(req: Request, res: Response): void {
  const parsed = updateTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw badRequest(first ? first.message : 'Invalid template update payload.');
  }
  const updated = updateTemplate(req.params.templateId, {
    name: parsed.data.name,
    config: parsed.data.config as LayoutConfig | undefined,
  });
  if (!updated) throw notFound('That template no longer exists.');
  res.json({ template: updated });
}

export function removeTemplate(req: Request, res: Response): void {
  const removed = deleteTemplate(req.params.templateId);
  if (!removed) throw notFound('That template was already deleted.');
  res.json({ deleted: true });
}
