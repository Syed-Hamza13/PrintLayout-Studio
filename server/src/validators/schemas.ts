import { z } from 'zod';
import { UNITS } from '@printlayout/shared';

const unit = z.enum(UNITS as [string, ...string[]]);
const length = z.number().finite().min(0).max(2000);
const positiveLength = z.number().finite().min(0.1).max(4000);

export const sheetSelectionSchema = z.object({
  presetId: z.string().min(1).max(40),
  orientation: z.enum(['portrait', 'landscape']),
  customWidth: positiveLength.optional(),
  customHeight: positiveLength.optional(),
});

export const layoutConfigSchema = z.object({
  mode: z.enum(['nup', 'booklet']),
  unit,
  sheet: sheetSelectionSchema,
  copiesPerSheet: z.number().int().refine((value) => [1, 2, 4].includes(value)),
  nup: z.object({
    pagesPerSheet: z.number().int().min(1).max(100),
    autoGrid: z.boolean(),
    columns: z.number().int().min(1).max(20),
    rows: z.number().int().min(1).max(20),
    order: z.enum(['across_lr', 'across_rl', 'down_tb', 'down_bt', 'down_bt_rl']),
    includeBlankPages: z.boolean(),
  }),
  booklet: z.object({
    signatureSize: z.number().int().min(0).max(200),
    autoSignature: z.boolean(),
    pagesPerSide: z.number().int().refine((value) => [2, 4, 8, 16].includes(value)),
    sheetStyle: z.enum(['fold', 'cut-nest']).default('fold'),
    binding: z.enum(['left', 'right']),
    includeBlankPages: z.boolean(),
    leadingBlank: z.boolean(),
    trailingBlank: z.boolean(),
  }),
  spacing: z.object({
    marginTop: length,
    marginBottom: length,
    marginLeft: length,
    marginRight: length,
    gutterH: length,
    gutterV: length,
    innerGutter: length,
    outerGutter: length,
    bindingAllowance: length,
    creep: length,
  }),
  alignment: z.object({
    horizontal: z.enum(['left', 'center', 'right']),
    vertical: z.enum(['top', 'center', 'bottom']),
    centerH: z.boolean(),
    centerV: z.boolean(),
  }),
  scaling: z.object({
    mode: z.enum(['fit', 'fill', 'original', 'custom']),
    customPercent: z.number().min(1).max(1000),
    allowCrop: z.boolean(),
  }),
  rotation: z.object({
    autoDetectOrientation: z.boolean(),
    autoRotateLandscape: z.boolean(),
    fixedRotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    perPage: z.record(z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])),
  }),
  duplex: z.object({
    enabled: z.boolean(),
    flip: z.enum(['long-edge', 'short-edge']),
    manual: z.boolean(),
    reverseBackOrder: z.boolean(),
    backSideRotation: z.enum(['auto', 'none', '180']),
  }),
  marks: z.object({
    crop: z.boolean(),
    fold: z.boolean(),
    registration: z.boolean(),
    center: z.boolean(),
    bleedGuides: z.boolean(),
    sheetLabels: z.boolean(),
    pageLabels: z.boolean(),
    size: length,
    offset: length,
    thickness: z.number().min(0.05).max(20),
    color: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
  }),
  bleed: length,
  pageSelection: z.object({
    strategy: z.enum(['all', 'odd', 'even', 'custom']),
    range: z.string().max(4000),
  }),
});

export const uploadMetaSchema = z.object({
  fileName: z.string().min(1).max(255).optional(),
});

export const exportRequestSchema = z.object({
  documentId: z.string().min(8).max(64),
  config: layoutConfigSchema,
  scope: z.enum(['combined', 'front-only', 'back-only']),
  fileName: z.string().min(1).max(255).optional(),
});

export const documentIdSchema = z.object({
  documentId: z.string().min(8).max(64),
});

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1, 'Enter a template name.').max(80, 'Template name must be 80 characters or less.'),
  config: layoutConfigSchema,
});

export const updateTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a template name.')
    .max(80, 'Template name must be 80 characters or less.')
    .optional(),
  config: layoutConfigSchema.optional(),
});
