import { query } from '../db/pool.js';
import type { UpdateSettingsInput } from '../schemas/settings.schema.js';

export interface PortalSettingsRow {
  id: number;
  portal_title: string;
  welcome_message: string;
  estimated_total_minutes: number;
  consent_version: string;
  consent_title: string;
  consent_text: string;
  privacy_notice: string;
  research_institution: string;
  research_contact_name: string;
  research_contact_email: string;
  research_contact_phone: string;
  completion_message: string;
  completion_next_steps: string;
  withdrawal_instructions: string;
  data_retention_days: number;
  updated_by: string | null;
  updated_at: Date;
}

export async function getPortalSettingsRow(): Promise<PortalSettingsRow | null> {
  const res = await query<PortalSettingsRow>('SELECT * FROM portal_settings WHERE id = 1');
  return res.rows[0] ?? null;
}

export async function updatePortalSettingsRow(
  input: UpdateSettingsInput,
  adminId: string
): Promise<PortalSettingsRow> {
  const res = await query<PortalSettingsRow>(
    `UPDATE portal_settings
     SET portal_title = $1,
         welcome_message = $2,
         estimated_total_minutes = $3,
         consent_version = $4,
         consent_title = $5,
         consent_text = $6,
         privacy_notice = $7,
         research_institution = $8,
         research_contact_name = $9,
         research_contact_email = $10,
         research_contact_phone = $11,
         completion_message = $12,
         completion_next_steps = $13,
         withdrawal_instructions = $14,
         data_retention_days = $15,
         updated_by = $16,
         updated_at = NOW()
     WHERE id = 1
     RETURNING *`,
    [
      input.portalTitle,
      input.welcomeMessage,
      input.estimatedTotalMinutes,
      input.consentVersion,
      input.consentTitle,
      input.consentText,
      input.privacyNotice,
      input.researchInstitution,
      input.researchContactName,
      input.researchContactEmail,
      input.researchContactPhone,
      input.completionMessage,
      input.completionNextSteps,
      input.withdrawalInstructions,
      input.dataRetentionDays,
      adminId
    ]
  );
  return res.rows[0]!;
}
