import { withTransaction } from '../db/pool.js';
import { rotateParticipantTokenHash } from '../queries/participants.queries.js';
import { listQuestionnaires } from '../queries/questionnaires.queries.js';
import { getPortalSettingsRow } from '../queries/settings.queries.js';
import {
  findParticipantByEmail,
  findParticipantByTokenHash,
  listSubmissionsForParticipant,
  ParticipantPortalRecord,
  touchParticipantActivity,
  touchParticipantOpened,
  updateParticipantConsent
} from '../queries/submissions.queries.js';
import { generateAccessToken, hashAccessToken } from '../utils/crypto.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildGoogleFormLinks } from '../utils/googleFormUrl.js';

export interface ParticipantQuestionnaireView {
  sequenceNumber: number;
  title: string;
  description: string;
  instructions: string;
  estimatedMinutes: number;
  allowEmbed: boolean;
  status: 'completed' | 'current' | 'locked';
  verifiedAt: string | null;
  formLinks: {
    directUrl: string | null;
    embedUrl: string | null;
  } | null;
  participantCodeQuestion: string | null;
}

export interface ParticipantProgressView {
  totalCount: number;
  completedCount: number;
  percentage: number;
  isAllCompleted: boolean;
  currentQuestionnaireNumber: number | null;
  questionnaires: ParticipantQuestionnaireView[];
}

async function resolveActiveParticipant(rawToken: string): Promise<ParticipantPortalRecord> {
  const tokenHash = hashAccessToken(rawToken);
  const participant = await findParticipantByTokenHash(tokenHash);
  if (!participant) {
    throw new NotFoundError('Invalid or unrecognized participant invitation link', 'INVALID_TOKEN');
  }
  if (!participant.is_active || participant.consent_status === 'withdrawn') {
    throw new ForbiddenError(
      'This invitation link is no longer active. Please contact the research team for assistance.',
      'PARTICIPANT_INACTIVE'
    );
  }
  return participant;
}

export async function accessParticipantPortalByEmail(email: string): Promise<{
  token: string;
  participantCode: string;
}> {
  const participant = await findParticipantByEmail(email);
  if (!participant) {
    throw new NotFoundError(
      'No participant record was found for that email address. Please enter the exact email address where your invitation was sent.',
      'EMAIL_NOT_FOUND'
    );
  }
  if (!participant.is_active || participant.consent_status === 'withdrawn') {
    throw new ForbiddenError(
      'This participant record is no longer active. Please contact the research team for assistance.',
      'PARTICIPANT_INACTIVE'
    );
  }

  const rawToken = generateAccessToken();
  const tokenHash = hashAccessToken(rawToken);

  await withTransaction(async (client) => {
    await rotateParticipantTokenHash(client, participant.id, tokenHash);
  });
  await touchParticipantOpened(participant.id);

  return {
    token: rawToken,
    participantCode: participant.participant_code
  };
}

async function buildProgressView(
  participant: ParticipantPortalRecord
): Promise<ParticipantProgressView> {
  const [questionnaires, submissions] = await Promise.all([
    listQuestionnaires(true),
    listSubmissionsForParticipant(participant.id)
  ]);

  const submissionMap = new Map(submissions.map((s) => [s.questionnaire_id, s]));
  const totalCount = questionnaires.length;
  let completedCount = 0;
  let foundCurrent = false;
  let currentQuestionnaireNumber: number | null = null;

  const items: ParticipantQuestionnaireView[] = questionnaires.map((q) => {
    const sub = submissionMap.get(q.id);
    if (sub) {
      completedCount += 1;
      return {
        sequenceNumber: q.sequence_number,
        title: q.title,
        description: q.description,
        instructions: q.instructions,
        estimatedMinutes: q.estimated_minutes,
        allowEmbed: q.allow_embed,
        status: 'completed',
        verifiedAt: sub.verified_at.toISOString(),
        formLinks: null,
        participantCodeQuestion: null
      };
    }

    if (participant.consent_status === 'consented' && !foundCurrent) {
      foundCurrent = true;
      currentQuestionnaireNumber = q.sequence_number;
      const formLinks = buildGoogleFormLinks(
        q.google_form_url,
        q.participant_code_entry_id,
        participant.participant_code,
        q.allow_embed
      );
      return {
        sequenceNumber: q.sequence_number,
        title: q.title,
        description: q.description,
        instructions: q.instructions,
        estimatedMinutes: q.estimated_minutes,
        allowEmbed: q.allow_embed,
        status: 'current',
        verifiedAt: null,
        formLinks,
        participantCodeQuestion: q.participant_code_question
      };
    }

    return {
      sequenceNumber: q.sequence_number,
      title: q.title,
      description: q.description,
      instructions: q.instructions,
      estimatedMinutes: q.estimated_minutes,
      allowEmbed: q.allow_embed,
      status: 'locked',
      verifiedAt: null,
      formLinks: null,
      participantCodeQuestion: null
    };
  });

  const percentage =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    totalCount,
    completedCount,
    percentage,
    isAllCompleted: totalCount > 0 && completedCount === totalCount,
    currentQuestionnaireNumber,
    questionnaires: items
  };
}

export async function getParticipantPortalOverview(rawToken: string) {
  const participant = await resolveActiveParticipant(rawToken);
  await touchParticipantOpened(participant.id);

  const [settings, progress] = await Promise.all([
    getPortalSettingsRow(),
    buildProgressView(participant)
  ]);

  return {
    portal: settings
      ? {
          portalTitle: settings.portal_title,
          welcomeMessage: settings.welcome_message,
          estimatedTotalMinutes: settings.estimated_total_minutes,
          consentVersion: settings.consent_version,
          consentTitle: settings.consent_title,
          consentText: settings.consent_text,
          privacyNotice: settings.privacy_notice,
          researchInstitution: settings.research_institution,
          researchContactName: settings.research_contact_name,
          researchContactEmail: settings.research_contact_email,
          researchContactPhone: settings.research_contact_phone,
          completionMessage: settings.completion_message,
          completionNextSteps: settings.completion_next_steps,
          withdrawalInstructions: settings.withdrawal_instructions
        }
      : null,
    participant: {
      participantCode: participant.participant_code,
      consentStatus: participant.consent_status,
      consentRecordedAt: participant.consent_recorded_at?.toISOString() ?? null,
      startedAt: participant.started_at?.toISOString() ?? null,
      completedAt: participant.completed_at?.toISOString() ?? null
    },
    progress
  };
}

export async function getParticipantProgress(rawToken: string) {
  const participant = await resolveActiveParticipant(rawToken);
  const progress = await buildProgressView(participant);

  return {
    participant: {
      participantCode: participant.participant_code,
      consentStatus: participant.consent_status,
      completedAt: participant.completed_at?.toISOString() ?? null
    },
    progress
  };
}

export async function recordParticipantConsent(
  rawToken: string,
  decision: 'consented' | 'declined'
) {
  const participant = await resolveActiveParticipant(rawToken);
  const settings = await getPortalSettingsRow();
  const consentVersion = settings?.consent_version ?? 'v1';

  const updated = await updateParticipantConsent(
    participant.id,
    decision,
    consentVersion
  );
  const progress = await buildProgressView(updated);

  return {
    participant: {
      participantCode: updated.participant_code,
      consentStatus: updated.consent_status,
      consentRecordedAt: updated.consent_recorded_at?.toISOString() ?? null,
      startedAt: updated.started_at?.toISOString() ?? null,
      completedAt: updated.completed_at?.toISOString() ?? null
    },
    progress
  };
}

export async function checkParticipantSubmissionStatus(
  rawToken: string,
  expectedSequenceNumber?: number
) {
  const participant = await resolveActiveParticipant(rawToken);
  await touchParticipantActivity(participant.id);
  const progress = await buildProgressView(participant);

  let verified = false;
  if (expectedSequenceNumber !== undefined) {
    const target = progress.questionnaires.find(
      (q) => q.sequenceNumber === expectedSequenceNumber
    );
    verified = target?.status === 'completed';
  }

  const statusMessage = progress.isAllCompleted
    ? 'All questionnaires have been verified as completed.'
    : verified
      ? `Questionnaire ${expectedSequenceNumber} has been verified. The next questionnaire is now unlocked.`
      : 'Verification is still pending. Google Forms submissions typically take a few seconds to synchronize. Please ensure you submitted the form with your Participant Reference Code and try checking again.';

  return {
    verified,
    statusMessage,
    participant: {
      participantCode: participant.participant_code,
      consentStatus: participant.consent_status,
      completedAt: participant.completed_at?.toISOString() ?? null
    },
    progress
  };
}
