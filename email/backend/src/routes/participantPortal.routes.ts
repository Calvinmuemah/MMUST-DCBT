import { Router } from 'express';
import {
  accessByEmailController,
  checkParticipantSubmissionController,
  getParticipantOverviewController,
  getParticipantProgressController,
  submitParticipantConsentController
} from '../controllers/participantPortal.controller.js';
import {
  createEmailLookupRateLimiter,
  createParticipantRateLimiter
} from '../middleware/rateLimiter.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import {
  participantConsentSchema,
  participantEmailAccessSchema,
  participantTokenParamSchema
} from '../schemas/integration.schema.js';

export function createParticipantPortalRouter(): Router {
  const router = Router();
  router.use(createParticipantRateLimiter());

  router.post(
    '/access-by-email',
    createEmailLookupRateLimiter(),
    validateBody(participantEmailAccessSchema),
    accessByEmailController
  );

  router.get(
    '/:token',
    validateParams(participantTokenParamSchema),
    getParticipantOverviewController
  );

  router.get(
    '/:token/progress',
    validateParams(participantTokenParamSchema),
    getParticipantProgressController
  );

  router.post(
    '/:token/consent',
    validateParams(participantTokenParamSchema),
    validateBody(participantConsentSchema),
    submitParticipantConsentController
  );

  router.post(
    '/:token/check-submission',
    validateParams(participantTokenParamSchema),
    checkParticipantSubmissionController
  );

  return router;
}
