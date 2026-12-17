import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from './errors.js';

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({
      error: {
        code: error.code.toLowerCase(),
        message: tooLarge
          ? 'That PDF is larger than the upload limit. Set MAX_UPLOAD_MB to a bigger number and restart the server if you need to.'
          : `The upload failed: ${error.message}.`,
      },
    });
    return;
  }

  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  res.status(500).json({ error: { code: 'server_error', message } });
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'not_found', message: 'That API route does not exist.' } });
}
