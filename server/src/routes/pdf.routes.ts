import { Router, type NextFunction, type Request, type Response } from 'express';
import * as ctrl from '../controllers/pdf.controller.js';
import * as tplCtrl from '../controllers/template.controller.js';
import * as updCtrl from '../controllers/update.controller.js';
import { pdfUpload } from '../middleware/upload.js';

type AsyncHandler = (req: Request, res: Response) => Promise<unknown>;

/** Express 4 does not catch rejected promises, so every async route is wrapped. */
const wrap = (fn: AsyncHandler) => (req: Request, res: Response, next: NextFunction) => {
  void fn(req, res).catch(next);
};

export const pdfRouter = Router();

pdfRouter.post('/pdf/upload', pdfUpload.single('file'), wrap(ctrl.uploadPdf));
pdfRouter.get('/pdf/:documentId/info', wrap(ctrl.documentInfo));
pdfRouter.get('/pdf/:documentId/file', wrap(ctrl.documentFile));
pdfRouter.delete('/pdf/:documentId', wrap(ctrl.deleteDocument));
pdfRouter.post('/pdf/preview', wrap(ctrl.previewPlan));
pdfRouter.post('/pdf/export', wrap(ctrl.exportPdf));
pdfRouter.get('/pdf/download/:jobId', wrap(ctrl.downloadPdf));
pdfRouter.post('/imposition/nup', wrap(ctrl.impositionNup));
pdfRouter.post('/imposition/booklet', wrap(ctrl.impositionBooklet));
pdfRouter.get('/templates', tplCtrl.getTemplates);
pdfRouter.post('/templates', tplCtrl.postTemplate);
pdfRouter.put('/templates/:templateId', tplCtrl.putTemplate);
pdfRouter.delete('/templates/:templateId', tplCtrl.removeTemplate);
pdfRouter.get('/update/status', wrap(updCtrl.getUpdateStatus));
pdfRouter.post('/update/apply', wrap(updCtrl.postApplyUpdate));
pdfRouter.get('/meta', ctrl.meta);
