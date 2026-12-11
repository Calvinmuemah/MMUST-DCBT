import { withTransaction } from '../db/pool.js';
import type { AdminRole } from '../middleware/auth.js';
import {
  findExistingContactsSet,
  getFilterOptions,
  getParticipantDetailById,
  insertParticipantWithContact,
  listParticipants,
  purgeParticipantContactById,
  withdrawParticipantById
} from '../queries/participants.queries.js';
import type {
  CreateSingleParticipantInput,
  ParticipantListQuery
} from '../schemas/participant.schema.js';
import {
  generateAccessToken,
  generateParticipantCode,
  hashAccessToken
} from '../utils/crypto.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';

function canViewContacts(role: AdminRole): boolean {
  return role === 'super_admin' || role === 'research_admin';
}

export async function getParticipantsPage(
  filters: ParticipantListQuery,
  role: AdminRole
) {
  const includeContacts = canViewContacts(role);
  const { items, total } = await listParticipants(filters, includeContacts);
  const filterOptions = await getFilterOptions();

  return {
    items,
    pagination: {
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.pageSize))
    },
    filterOptions,
    contactsVisible: includeContacts
  };
}

export async function getParticipantDetail(id: string, role: AdminRole) {
  const includeContacts = canViewContacts(role);
  const detail = await getParticipantDetailById(id, includeContacts);
  if (!detail) {
    throw new NotFoundError('Participant not found');
  }
  return {
    ...detail,
    contactsVisible: includeContacts
  };
}

export async function createSingleParticipant(
  input: CreateSingleParticipantInput,
  adminId: string,
  ipAddress?: string
): Promise<{ id: string; participantCode: string }> {
  const existing = await findExistingContactsSet();
  const normStudent = input.studentNumber.trim().toUpperCase();
  const normEmail = input.email.trim().toLowerCase();

  if (existing.studentNumbers.has(normStudent)) {
    throw new ConflictError(`Student number ${normStudent} already exists`);
  }
  if (existing.emails.has(normEmail)) {
    throw new ConflictError(`Email ${normEmail} already exists`);
  }

  let code = generateParticipantCode('MMUST', 6);
  while (existing.participantCodes.has(code)) {
    code = generateParticipantCode('MMUST', 6);
  }

  const tokenHash = hashAccessToken(generateAccessToken());

  const id = await withTransaction(async (client) => {
    const newId = await insertParticipantWithContact(client, {
      participantCode: code,
      accessTokenHash: tokenHash,
      studentNumber: normStudent,
      fullName: input.fullName,
      email: normEmail,
      phoneNumber: input.phoneNumber ?? null,
      school: input.school,
      programme: input.programme,
      yearOfStudy: input.yearOfStudy,
      gender: input.gender ?? null
    });

    await recordAudit(
      {
        adminId,
        action: 'PARTICIPANT_CREATED',
        entityType: 'participant',
        entityId: newId,
        metadata: { participantCode: code },
        ipAddress: ipAddress ?? null
      },
      client
    );
    return newId;
  });

  return { id, participantCode: code };
}

export async function withdrawParticipant(
  participantId: string,
  reason: string,
  adminId: string,
  ipAddress?: string
): Promise<void> {
  const updated = await withdrawParticipantById(participantId, reason);
  if (!updated) {
    throw new NotFoundError('Participant not found');
  }

  await recordAudit({
    adminId,
    action: 'PARTICIPANT_WITHDRAWN',
    entityType: 'participant',
    entityId: participantId,
    metadata: { reason },
    ipAddress: ipAddress ?? null
  });
}

export async function redactParticipantContacts(
  participantId: string,
  adminId: string,
  ipAddress?: string
): Promise<void> {
  await withTransaction(async (client) => {
    const deleted = await purgeParticipantContactById(client, participantId);
    if (!deleted) {
      throw new NotFoundError('Participant contact record not found or already redacted');
    }
    await recordAudit(
      {
        adminId,
        action: 'PARTICIPANT_CONTACT_REDACTED',
        entityType: 'participant',
        entityId: participantId,
        ipAddress: ipAddress ?? null
      },
      client
    );
  });
}
