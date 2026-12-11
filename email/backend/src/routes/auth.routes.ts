import { Router } from 'express';
import {
  loginController,
  logoutController,
  meController
} from '../controllers/auth.controller.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { createLoginRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema } from '../schemas/auth.schema.js';

export function createAuthRouter(): Router {
  const router = Router();

  router.post(
    '/login',
    createLoginRateLimiter(),
    validateBody(loginSchema),
    loginController
  );

  router.post('/logout', requireAdminAuth, requireCsrf, logoutController);
  router.get('/me', requireAdminAuth, meController);

  return router;
}
