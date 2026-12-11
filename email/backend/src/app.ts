import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { isAllowedOrigin } from './config/origins.js';
import type { RequestWithRawBody } from './integrations/googleForms/webhookAuth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiRouter } from './routes/index.js';
import { ForbiddenError } from './utils/errors.js';

export function createApp(): Express {
  const env = getEnv();
  const app = express();

  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          frameAncestors: ["'self'"]
        }
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || isAllowedOrigin(origin, env)) {
          callback(null, true);
          return;
        }
        callback(new ForbiddenError('CORS origin not allowed', 'CORS_ORIGIN_NOT_ALLOWED'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Requested-With']
    })
  );

  app.use(cookieParser());
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as RequestWithRawBody).rawBody = buf.toString('utf8');
      }
    })
  );
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use('/api', createApiRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
