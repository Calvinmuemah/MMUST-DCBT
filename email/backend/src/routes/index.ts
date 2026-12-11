import { Router } from 'express';
import { query } from '../db/pool.js';
import { createAdminRouter } from './admin.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createIntegrationsRouter } from './integrations.routes.js';
import { createParticipantPortalRouter } from './participantPortal.routes.js';

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.status(200).json({
        success: true,
        data: { status: 'ok', database: 'connected', timestamp: new Date().toISOString() }
      });
    } catch {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database connection unavailable' }
      });
    }
  });

  router.use('/auth', createAuthRouter());
  router.use('/participant', createParticipantPortalRouter());
  router.use('/admin', createAdminRouter());
  router.use('/integrations', createIntegrationsRouter());

  return router;
}
