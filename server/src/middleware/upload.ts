import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '../config/env.js';
import { badRequest } from './errors.js';

/**
 * Files stay in memory long enough to be written into the dedicated temp folder, so no
 * upload path ever comes from the request body.
 */
export const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, done) => {
    const looksLikePdf =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'application/octet-stream' ||
      /\.pdf$/i.test(file.originalname ?? '');
    if (!looksLikePdf) {
      done(badRequest('Only PDF files can be uploaded.'));
      return;
    }
    done(null, true);
  },
});
