import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { LayoutConfig, LayoutTemplate } from '@printlayout/shared';
import { ENV } from '../../config/env.js';

function defaultTemplatesPath(): string {
  return join(ENV.dataDir, 'templates.json');
}

function readStore(filePath: string): LayoutTemplate[] {
  if (!existsSync(filePath)) return [];
  try {
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LayoutTemplate =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as LayoutTemplate).id === 'string' &&
        typeof (item as LayoutTemplate).name === 'string' &&
        typeof (item as LayoutTemplate).config === 'object',
    );
  } catch {
    return [];
  }
}

function writeStore(filePath: string, templates: LayoutTemplate[]): void {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const temp = `${filePath}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(templates, null, 2)}\n`, 'utf8');
  renameSync(temp, filePath);
}

export function listTemplates(filePath = defaultTemplatesPath()): LayoutTemplate[] {
  return readStore(filePath).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function createTemplate(
  name: string,
  config: LayoutConfig,
  filePath = defaultTemplatesPath(),
): LayoutTemplate {
  const now = new Date().toISOString();
  const entry: LayoutTemplate = {
    id: randomUUID(),
    name: name.trim(),
    createdAt: now,
    updatedAt: now,
    config,
  };
  const existing = readStore(filePath);
  existing.unshift(entry);
  writeStore(filePath, existing);
  return entry;
}

export function updateTemplate(
  id: string,
  patch: { name?: string; config?: LayoutConfig },
  filePath = defaultTemplatesPath(),
): LayoutTemplate | null {
  const existing = readStore(filePath);
  const index = existing.findIndex((item) => item.id === id);
  if (index < 0) return null;

  const current = existing[index];
  const updated: LayoutTemplate = {
    ...current,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.config !== undefined ? { config: patch.config } : {}),
    updatedAt: new Date().toISOString(),
  };
  existing[index] = updated;
  writeStore(filePath, existing);
  return updated;
}

export function deleteTemplate(id: string, filePath = defaultTemplatesPath()): boolean {
  const existing = readStore(filePath);
  const next = existing.filter((item) => item.id !== id);
  if (next.length === existing.length) return false;
  writeStore(filePath, next);
  return true;
}
