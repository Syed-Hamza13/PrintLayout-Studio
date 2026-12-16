import { existsSync } from 'node:fs';
import cors from 'cors';
import express, { type Express } from 'express';
import { ENV } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { pdfRouter } from './routes/pdf.routes.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  // Vite talks to this API from another port while developing.
  app.use(
    cors({
      origin: (origin, done) => {
        if (!origin) return done(null, true);
        const allowed = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
        return done(null, allowed.test(origin));
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', tmpDir: ENV.tmpDir, clientBuilt: existsSync(ENV.clientDist) });
  });
  app.use('/api', pdfRouter);
  app.use('/api', notFoundHandler);

  // Production: one process serves the built UI as well, so `npm start` is enough.
  // Check `client/public` first so dropping an updated logo there works even without rebuilding.
  if (existsSync(ENV.clientPublic) && ENV.clientPublic !== ENV.clientDist) {
    app.use(express.static(ENV.clientPublic, { maxAge: 0 }));
  }
  if (existsSync(ENV.clientDist)) {
    app.use(
      express.static(ENV.clientDist, {
        index: 'index.html',
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(`${ENV.clientDist}/index.html`);
    });
  }

  app.use(errorHandler);
  return app;
}
