import {
  getPortalSettingsRow,
  PortalSettingsRow,
  updatePortalSettingsRow
} from '../queries/settings.queries.js';
import type { UpdateSettingsInput } from '../schemas/settings.schema.js';
import { NotFoundError } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';

export async function getPortalSettings(): Promise<PortalSettingsRow> {
  const settings = await getPortalSettingsRow();
  if (!settings) {
    throw new NotFoundError('Portal settings not initialized. Run database seed.');
  }
  return settings;
}

export async function updatePortalSettings(
  input: UpdateSettingsInput,
  adminId: string,
  ipAddress?: string
): Promise<PortalSettingsRow> {
  const updated = await updatePortalSettingsRow(input, adminId);

  await recordAudit({
    adminId,
    action: 'PORTAL_SETTINGS_UPDATED',
    entityType: 'portal_settings',
    entityId: '1',
    metadata: {
      consentVersion: input.consentVersion,
      estimatedTotalMinutes: input.estimatedTotalMinutes,
      dataRetentionDays: input.dataRetentionDays
    },
    ipAddress: ipAddress ?? null
  });

  return updated;
}
