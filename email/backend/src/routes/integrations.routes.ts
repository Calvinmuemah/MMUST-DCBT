import { Router } from 'express';
import { googleFormSubmissionWebhookController } from '../controllers/googleFormsWebhook.controller.js';
import { verifyGoogleWebhookSignature } from '../integrations/googleForms/webhookAuth.js';
import { createWebhookRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import { googleFormSubmissionWebhookSchema } from '../schemas/integration.schema.js';

export function createIntegrationsRouter(): Router {
  const router = Router();

  router.post(
    '/google-forms/submission',
    createWebhookRateLimiter(),
    verifyGoogleWebhookSignature,
    validateBody(googleFormSubmissionWebhookSchema),
    googleFormSubmissionWebhookController
  );

  return router;
}
