import { withTransaction } from '../db/pool.js';
import { findActiveQuestionnaireBySequence } from '../queries/questionnaires.queries.js';
import {
  countIncompletePriorQuestionnaires,
  findSubmissionByGoogleResponseId,
  findSubmissionByParticipantAndQuestionnaire,
  insertSubmission,
  lockParticipantByCode,
  updateParticipantProgressAfterSubmission
} from '../queries/submissions.queries.js';
import type { GoogleFormSubmissionWebhookInput } from '../schemas/integration.schema.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface SubmissionProcessResult {
  status: 'recorded' | 'already_recorded';
  participantCode: string;
  questionnaireNumber: number;
  allCompleted: boolean;
  verifiedAt: string;
}

/**
 * Processes a verified Google Apps Script submission notification idempotently and
 * transactionally while enforcing strict sequential progression rules.
 */
export async function processGoogleFormSubmission(
  payload: GoogleFormSubmissionWebhookInput
): Promise<SubmissionProcessResult> {
  return withTransaction(async (client) => {
    const participant = await lockParticipantByCode(client, payload.participantCode);
    if (!participant) {
      throw new NotFoundError(
        `Participant reference code ${payload.participantCode} not found`,
        'PARTICIPANT_NOT_FOUND'
      );
    }

    if (!participant.is_active || participant.consent_status === 'withdrawn') {
      throw new ForbiddenError(
        'Participant is inactive or has withdrawn from the study',
        'PARTICIPANT_INACTIVE'
      );
    }

    if (participant.consent_status !== 'consented') {
      throw new ConflictError(
        'Participant has not recorded informed consent before submitting questionnaire',
        'CONSENT_REQUIRED'
      );
    }

    const questionnaire = await findActiveQuestionnaireBySequence(
      payload.questionnaireNumber,
      client
    );
    if (!questionnaire) {
      throw new NotFoundError(
        `Active questionnaire #${payload.questionnaireNumber} is not configured`,
        'QUESTIONNAIRE_NOT_FOUND'
      );
    }

    // 1. Check idempotency by Google response ID
    const existingByResponse = await findSubmissionByGoogleResponseId(
      client,
      payload.googleResponseId
    );
    if (existingByResponse) {
      if (
        existingByResponse.participant_id === participant.id &&
        existingByResponse.questionnaire_id === questionnaire.id
      ) {
        logger.info('Idempotent webhook replay ignored', {
          participantCode: participant.participant_code,
          questionnaireNumber: payload.questionnaireNumber,
          googleResponseId: payload.googleResponseId
        });
        return {
          status: 'already_recorded',
          participantCode: participant.participant_code,
          questionnaireNumber: payload.questionnaireNumber,
          allCompleted: participant.completed_at !== null,
          verifiedAt: existingByResponse.verified_at.toISOString()
        };
      }
      throw new ConflictError(
        'Google response ID has already been linked to another submission',
        'DUPLICATE_RESPONSE_ID'
      );
    }

    // 2. Check idempotency by (participant, questionnaire)
    const existingForPair = await findSubmissionByParticipantAndQuestionnaire(
      client,
      participant.id,
      questionnaire.id
    );
    if (existingForPair) {
      logger.info('Questionnaire already verified for participant', {
        participantCode: participant.participant_code,
        questionnaireNumber: payload.questionnaireNumber
      });
      return {
        status: 'already_recorded',
        participantCode: participant.participant_code,
        questionnaireNumber: payload.questionnaireNumber,
        allCompleted: participant.completed_at !== null,
        verifiedAt: existingForPair.verified_at.toISOString()
      };
    }

    // 3. Enforce strict sequential order
    const missingPrior = await countIncompletePriorQuestionnaires(
      client,
      participant.id,
      questionnaire.sequence_number
    );
    if (missingPrior > 0) {
      throw new ConflictError(
        `Cannot record Questionnaire ${questionnaire.sequence_number} before completing prior questionnaire(s)`,
        'SEQUENCE_VIOLATION'
      );
    }

    // 4. Insert verified submission and update participant progress
    const inserted = await insertSubmission(client, {
      participantId: participant.id,
      questionnaireId: questionnaire.id,
      googleResponseId: payload.googleResponseId,
      submittedAt: payload.submittedAt
    });

    const allCompleted = await updateParticipantProgressAfterSubmission(client, participant.id);

    logger.info('Verified Google Form submission recorded', {
      participantCode: participant.participant_code,
      questionnaireNumber: payload.questionnaireNumber,
      allCompleted
    });

    return {
      status: 'recorded',
      participantCode: participant.participant_code,
      questionnaireNumber: payload.questionnaireNumber,
      allCompleted,
      verifiedAt: inserted.verified_at.toISOString()
    };
  });
}
