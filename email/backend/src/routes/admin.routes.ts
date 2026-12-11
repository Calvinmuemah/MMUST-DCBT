import { Router } from 'express';
import multer from 'multer';
import {
  createCampaignController,
  deleteCampaignController,
  getCampaignLogsController,
  listCampaignsController,
  pauseCampaignController,
  previewCampaignController,
  resumeCampaignController,
  retryCampaignController,
  startCampaignController,
  updateCampaignController,
  testCampaignController
} from '../controllers/adminCampaigns.controller.js';
import { getAdminDashboardController } from '../controllers/adminDashboard.controller.js';
import {
  commitParticipantsImportController,
  createSingleParticipantController,
  getParticipantDetailController,
  listParticipantsController,
  previewParticipantsImportController,
  redactParticipantContactController,
  resendParticipantInvitationController,
  withdrawParticipantController
} from '../controllers/adminParticipants.controller.js';
import {
  createQuestionnaireController,
  listQuestionnairesController,
  testQuestionnaireController,
  updateQuestionnaireController
} from '../controllers/adminQuestionnaires.controller.js';
import {
  exportReportsController,
  getReportsParticipantsController,
  getReportsSummaryController
} from '../controllers/adminReports.controller.js';
import {
  createAdminUserController,
  listAdminUsersController,
  listAuditLogsController,
  getSettingsController,
  updateAdminUserController,
  updateSettingsController
} from '../controllers/adminSettings.controller.js';
import { requireAdminAuth, requireRole } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import { createAdminSchema, updateAdminSchema } from '../schemas/auth.schema.js';
import {
  campaignIdParamSchema,
  campaignLogsQuerySchema,
  createCampaignSchema,
  retryFailedCampaignSchema,
  startCampaignSchema,
  updateCampaignSchema,
  testEmailSchema
} from '../schemas/campaign.schema.js';
import {
  createSingleParticipantSchema,
  importCommitSchema,
  participantIdParamSchema,
  participantListQuerySchema,
  withdrawParticipantSchema
} from '../schemas/participant.schema.js';
import {
  createQuestionnaireSchema,
  questionnaireIdParamSchema,
  updateQuestionnaireSchema
} from '../schemas/questionnaire.schema.js';
import { reportExportQuerySchema, reportsFilterSchema } from '../schemas/reports.schema.js';
import { updateSettingsSchema } from '../schemas/settings.schema.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10 MB max CSV/XLSX import
  }
});

export function createAdminRouter(): Router {
  const router = Router();

  // All admin routes require authentication & CSRF verification on state changes
  router.use(requireAdminAuth);
  router.use(requireCsrf);

  // Dashboard
  router.get('/dashboard', getAdminDashboardController);

  // Participants
  router.get(
    '/participants',
    validateQuery(participantListQuerySchema),
    listParticipantsController
  );
  router.post(
    '/participants',
    requireRole('super_admin', 'research_admin'),
    validateBody(createSingleParticipantSchema),
    createSingleParticipantController
  );
  router.post(
    '/participants/import/preview',
    requireRole('super_admin', 'research_admin'),
    upload.single('file'),
    previewParticipantsImportController
  );
  router.post(
    '/participants/import',
    requireRole('super_admin', 'research_admin'),
    validateBody(importCommitSchema),
    commitParticipantsImportController
  );
  router.get(
    '/participants/:id',
    validateParams(participantIdParamSchema),
    getParticipantDetailController
  );
  router.post(
    '/participants/:id/resend-invitation',
    requireRole('super_admin', 'research_admin'),
    validateParams(participantIdParamSchema),
    resendParticipantInvitationController
  );
  router.post(
    '/participants/:id/withdraw',
    requireRole('super_admin', 'research_admin'),
    validateParams(participantIdParamSchema),
    validateBody(withdrawParticipantSchema),
    withdrawParticipantController
  );
  router.post(
    '/participants/:id/redact-contacts',
    requireRole('super_admin'),
    validateParams(participantIdParamSchema),
    redactParticipantContactController
  );

  // Questionnaires
  router.get('/questionnaires', listQuestionnairesController);
  router.post(
    '/questionnaires',
    requireRole('super_admin', 'research_admin'),
    validateBody(createQuestionnaireSchema),
    createQuestionnaireController
  );
  router.patch(
    '/questionnaires/:id',
    requireRole('super_admin', 'research_admin'),
    validateParams(questionnaireIdParamSchema),
    validateBody(updateQuestionnaireSchema),
    updateQuestionnaireController
  );
  router.post(
    '/questionnaires/:id/test',
    requireRole('super_admin', 'research_admin'),
    validateParams(questionnaireIdParamSchema),
    testQuestionnaireController
  );

  // Email campaigns
  router.get(
    '/email-campaigns',
    requireRole('super_admin', 'research_admin'),
    listCampaignsController
  );
  router.post(
    '/email-campaigns',
    requireRole('super_admin', 'research_admin'),
    validateBody(createCampaignSchema),
    createCampaignController
  );
  router.patch(
    '/email-campaigns/:id',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    validateBody(updateCampaignSchema),
    updateCampaignController
  );
  router.delete(
    '/email-campaigns/:id',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    deleteCampaignController
  );
  router.get(
    '/email-campaigns/:id/preview',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    previewCampaignController
  );
  router.post(
    '/email-campaigns/:id/test',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    validateBody(testEmailSchema),
    testCampaignController
  );
  router.post(
    '/email-campaigns/:id/start',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    validateBody(startCampaignSchema),
    startCampaignController
  );
  router.post(
    '/email-campaigns/:id/pause',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    pauseCampaignController
  );
  router.post(
    '/email-campaigns/:id/resume',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    resumeCampaignController
  );
  router.post(
    '/email-campaigns/:id/retry-failed',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    validateBody(retryFailedCampaignSchema),
    retryCampaignController
  );
  router.get(
    '/email-campaigns/:id/logs',
    requireRole('super_admin', 'research_admin'),
    validateParams(campaignIdParamSchema),
    validateQuery(campaignLogsQuerySchema),
    getCampaignLogsController
  );

  // Reports
  router.get(
    '/reports/summary',
    validateQuery(reportsFilterSchema),
    getReportsSummaryController
  );
  router.get(
    '/reports/participants',
    validateQuery(reportsFilterSchema),
    getReportsParticipantsController
  );
  router.get(
    '/reports/export',
    validateQuery(reportExportQuerySchema),
    exportReportsController
  );

  // Settings & Admin Management
  router.get('/settings', getSettingsController);
  router.put(
    '/settings',
    requireRole('super_admin', 'research_admin'),
    validateBody(updateSettingsSchema),
    updateSettingsController
  );
  router.get('/users', requireRole('super_admin'), listAdminUsersController);
  router.post(
    '/users',
    requireRole('super_admin'),
    validateBody(createAdminSchema),
    createAdminUserController
  );
  router.patch(
    '/users/:id',
    requireRole('super_admin'),
    validateParams(participantIdParamSchema),
    validateBody(updateAdminSchema),
    updateAdminUserController
  );
  router.get('/audit-logs', requireRole('super_admin', 'research_admin'), listAuditLogsController);

  return router;
}
