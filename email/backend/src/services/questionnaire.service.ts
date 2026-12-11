import {
  countDataCollectionActivity,
  findQuestionnaireById,
  insertQuestionnaire,
  listQuestionnaires,
  QuestionnaireRow,
  updateQuestionnaireById
} from '../queries/questionnaires.queries.js';
import type {
  CreateQuestionnaireInput,
  UpdateQuestionnaireInput
} from '../schemas/questionnaire.schema.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { buildGoogleFormLinks } from '../utils/googleFormUrl.js';
import { recordAudit } from './audit.service.js';

export async function getAllQuestionnaires(): Promise<{
  items: QuestionnaireRow[];
  dataCollectionActive: boolean;
  activity: { invitationsSent: number; submissionsCount: number };
}> {
  const [items, activity] = await Promise.all([
    listQuestionnaires(false),
    countDataCollectionActivity()
  ]);

  return {
    items,
    dataCollectionActive: activity.invitationsSent > 0 || activity.submissionsCount > 0,
    activity
  };
}

export async function createQuestionnaire(
  input: CreateQuestionnaireInput,
  adminId: string,
  ipAddress?: string
): Promise<QuestionnaireRow> {
  const activity = await countDataCollectionActivity();
  const dataCollectionActive = activity.invitationsSent > 0 || activity.submissionsCount > 0;
  if (dataCollectionActive && !input.confirmImpact) {
    throw new ConflictError(
      'Data collection has already started. Adding a questionnaire requires explicit confirmation.',
      'CONFIRMATION_REQUIRED'
    );
  }

  const created = await insertQuestionnaire(input);
  await recordAudit({
    adminId,
    action: 'QUESTIONNAIRE_CREATED',
    entityType: 'questionnaire',
    entityId: created.id,
    metadata: { sequenceNumber: created.sequence_number, title: created.title },
    ipAddress: ipAddress ?? null
  });

  return created;
}

export async function updateQuestionnaire(
  id: string,
  input: UpdateQuestionnaireInput,
  adminId: string,
  ipAddress?: string
): Promise<QuestionnaireRow> {
  const existing = await findQuestionnaireById(id);
  if (!existing) {
    throw new NotFoundError('Questionnaire not found');
  }

  const activity = await countDataCollectionActivity();
  const dataCollectionActive = activity.invitationsSent > 0 || activity.submissionsCount > 0;

  const isOrderOrActiveChange =
    (input.sequenceNumber !== undefined && input.sequenceNumber !== existing.sequence_number) ||
    (input.isActive !== undefined && input.isActive !== existing.is_active) ||
    (input.googleFormUrl !== undefined && input.googleFormUrl !== existing.google_form_url);

  if (dataCollectionActive && isOrderOrActiveChange && !input.confirmImpact) {
    throw new ConflictError(
      'Invitations have already been sent or submissions recorded. Modifying sequence order, active status, or form URL requires explicit confirmation.',
      'CONFIRMATION_REQUIRED'
    );
  }

  if (
    activity.submissionsCount > 0 &&
    input.sequenceNumber !== undefined &&
    input.sequenceNumber !== existing.sequence_number
  ) {
    throw new BadRequestError(
      'Questionnaire sequence order cannot be changed after submissions have been recorded.',
      'SEQUENCE_LOCKED'
    );
  }

  const updated = await updateQuestionnaireById(id, input);
  if (!updated) {
    throw new NotFoundError('Questionnaire not found');
  }

  await recordAudit({
    adminId,
    action: 'QUESTIONNAIRE_UPDATED',
    entityType: 'questionnaire',
    entityId: updated.id,
    metadata: {
      sequenceNumber: updated.sequence_number,
      title: updated.title,
      confirmedImpact: input.confirmImpact
    },
    ipAddress: ipAddress ?? null
  });

  return updated;
}

export async function testQuestionnaireConfiguration(id: string): Promise<{
  questionnaireId: string;
  sequenceNumber: number;
  title: string;
  configured: boolean;
  reachable: boolean | null;
  httpStatus: number | null;
  samplePrefillUrl: string | null;
  message: string;
}> {
  const q = await findQuestionnaireById(id);
  if (!q) {
    throw new NotFoundError('Questionnaire not found');
  }

  if (!q.google_form_url.trim()) {
    return {
      questionnaireId: q.id,
      sequenceNumber: q.sequence_number,
      title: q.title,
      configured: false,
      reachable: false,
      httpStatus: null,
      samplePrefillUrl: null,
      message: 'Google Form URL has not been configured yet.'
    };
  }

  const links = buildGoogleFormLinks(
    q.google_form_url,
    q.participant_code_entry_id,
    'MMUST-TEST01',
    q.allow_embed
  );

  if (!links.directUrl) {
    return {
      questionnaireId: q.id,
      sequenceNumber: q.sequence_number,
      title: q.title,
      configured: false,
      reachable: false,
      httpStatus: null,
      samplePrefillUrl: null,
      message: 'Configured Google Form URL is invalid.'
    };
  }

  let reachable: boolean | null = null;
  let httpStatus: number | null = null;
  let message = 'URL syntax and prefill format are valid.';

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(links.directUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal
    });
    clearTimeout(timeout);
    httpStatus = resp.status;
    reachable = resp.status >= 200 && resp.status < 400;
    message = reachable
      ? `Form URL responded with HTTP ${resp.status}.`
      : `Form URL returned HTTP ${resp.status}. Verify form sharing settings ("Anyone with the link" or organization access).`;
  } catch {
    reachable = null;
    message =
      'URL syntax is valid, but live network check could not reach the URL from this server environment.';
  }

  return {
    questionnaireId: q.id,
    sequenceNumber: q.sequence_number,
    title: q.title,
    configured: true,
    reachable,
    httpStatus,
    samplePrefillUrl: links.directUrl,
    message
  };
}
