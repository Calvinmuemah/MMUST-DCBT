import { PoolClient } from 'pg';
import { query } from '../db/pool.js';
import type {
  CreateQuestionnaireInput,
  UpdateQuestionnaireInput
} from '../schemas/questionnaire.schema.js';

export interface QuestionnaireRow {
  id: string;
  sequence_number: number;
  title: string;
  google_form_id: string;
  google_form_url: string;
  participant_code_entry_id: string;
  participant_code_question: string;
  description: string;
  instructions: string;
  estimated_minutes: number;
  allow_embed: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export async function listQuestionnaires(activeOnly = false): Promise<QuestionnaireRow[]> {
  const sql = activeOnly
    ? 'SELECT * FROM questionnaires WHERE is_active = TRUE ORDER BY sequence_number ASC'
    : 'SELECT * FROM questionnaires ORDER BY sequence_number ASC';
  const res = await query<QuestionnaireRow>(sql);
  return res.rows;
}

export async function findQuestionnaireById(id: string): Promise<QuestionnaireRow | null> {
  const res = await query<QuestionnaireRow>('SELECT * FROM questionnaires WHERE id = $1', [id]);
  return res.rows[0] ?? null;
}

export async function findActiveQuestionnaireBySequence(
  sequenceNumber: number,
  client?: PoolClient
): Promise<QuestionnaireRow | null> {
  const sql = 'SELECT * FROM questionnaires WHERE sequence_number = $1 AND is_active = TRUE';
  const res = client
    ? await client.query<QuestionnaireRow>(sql, [sequenceNumber])
    : await query<QuestionnaireRow>(sql, [sequenceNumber]);
  return res.rows[0] ?? null;
}

export async function countDataCollectionActivity(): Promise<{
  invitationsSent: number;
  submissionsCount: number;
}> {
  const [invRes, subRes] = await Promise.all([
    query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM email_logs WHERE status = 'sent'`
    ),
    query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM questionnaire_submissions`)
  ]);
  return {
    invitationsSent: invRes.rows[0]?.count ?? 0,
    submissionsCount: subRes.rows[0]?.count ?? 0
  };
}

export async function insertQuestionnaire(
  input: CreateQuestionnaireInput
): Promise<QuestionnaireRow> {
  const res = await query<QuestionnaireRow>(
    `INSERT INTO questionnaires (
       sequence_number, title, google_form_id, google_form_url,
       participant_code_entry_id, participant_code_question,
       description, instructions, estimated_minutes, allow_embed, is_active
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      input.sequenceNumber,
      input.title,
      input.googleFormId,
      input.googleFormUrl,
      input.participantCodeEntryId,
      input.participantCodeQuestion,
      input.description,
      input.instructions,
      input.estimatedMinutes,
      input.allowEmbed,
      input.isActive
    ]
  );
  return res.rows[0]!;
}

export async function updateQuestionnaireById(
  id: string,
  input: UpdateQuestionnaireInput
): Promise<QuestionnaireRow | null> {
  const res = await query<QuestionnaireRow>(
    `UPDATE questionnaires
     SET sequence_number = COALESCE($2, sequence_number),
         title = COALESCE($3, title),
         google_form_id = COALESCE($4, google_form_id),
         google_form_url = COALESCE($5, google_form_url),
         participant_code_entry_id = COALESCE($6, participant_code_entry_id),
         participant_code_question = COALESCE($7, participant_code_question),
         description = COALESCE($8, description),
         instructions = COALESCE($9, instructions),
         estimated_minutes = COALESCE($10, estimated_minutes),
         allow_embed = COALESCE($11, allow_embed),
         is_active = COALESCE($12, is_active),
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      id,
      input.sequenceNumber ?? null,
      input.title ?? null,
      input.googleFormId ?? null,
      input.googleFormUrl ?? null,
      input.participantCodeEntryId ?? null,
      input.participantCodeQuestion ?? null,
      input.description ?? null,
      input.instructions ?? null,
      input.estimatedMinutes ?? null,
      input.allowEmbed ?? null,
      input.isActive ?? null
    ]
  );
  return res.rows[0] ?? null;
}
