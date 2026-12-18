import type { Request, Response } from 'express';
import { applyUpdate, checkForUpdates } from '../services/updater/updater.js';

export async function getUpdateStatus(_req: Request, res: Response): Promise<void> {
  const { status } = await checkForUpdates();
  res.json({ update: status });
}

export async function postApplyUpdate(_req: Request, res: Response): Promise<void> {
  const result = await applyUpdate();
  res.json(result);
}
