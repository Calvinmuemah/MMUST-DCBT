export type AdminRole = 'super_admin' | 'research_admin' | 'analyst';

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
}

export interface AdminRecord {
  id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface PortalInfo {
  portalTitle: string;
  welcomeMessage: string;
  estimatedTotalMinutes: number;
  consentVersion: string;
  consentTitle: string;
  consentText: string;
  privacyNotice: string;
  researchInstitution: string;
  researchContactName: string;
  researchContactEmail: string;
  researchContactPhone: string;
  completionMessage: string;
  completionNextSteps: string;
  withdrawalInstructions: string;
}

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

export interface ParticipantOverviewResponse {
  portal: PortalInfo | null;
  participant: {
    participantCode: string;
    consentStatus: 'pending' | 'consented' | 'declined' | 'withdrawn';
    consentRecordedAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
  };
  progress: ParticipantProgressView;
}

export interface CheckSubmissionResponse {
  verified: boolean;
  statusMessage: string;
  participant: {
    participantCode: string;
    consentStatus: 'pending' | 'consented' | 'declined' | 'withdrawn';
    completedAt: string | null;
  };
  progress: ParticipantProgressView;
}

export interface DashboardSummary {
  totalSampled: number;
  invitationsSent: number;
  invitationsPending: number;
  emailsFailed: number;
  participantsOpened: number;
  participantsStarted: number;
  completedAll: number;
  incompleteParticipants: number;
  questionnaireCompletions: Array<{
    sequenceNumber: number;
    title: string;
    completedCount: number;
  }>;
  progressDistribution: Array<{
    label: string;
    completedCount: number;
    participantCount: number;
  }>;
  emailDeliveryBreakdown: {
    sent: number;
    failed: number;
    pending: number;
    notInvited: number;
  };
}

export interface AuditLogItem {
  id: string;
  admin_email: string | null;
  admin_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ParticipantListItem {
  id: string;
  participant_code: string;
  student_number: string | null;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
  school: string;
  programme: string;
  year_of_study: string;
  gender: string | null;
  consent_status: 'pending' | 'consented' | 'declined' | 'withdrawn';
  is_active: boolean;
  opened_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  last_activity_at: string | null;
  created_at: string;
  completed_count: number;
  total_active_questionnaires: number;
  invitation_status: string;
  date_invited: string | null;
}

export interface ParticipantDetailResponse {
  participant: ParticipantListItem & {
    consent_recorded_at: string | null;
    consent_version: string | null;
    withdrawn_at: string | null;
    withdrawal_reason: string | null;
  };
  submissions: Array<{
    questionnaire_id: string;
    sequence_number: number;
    title: string;
    google_response_id: string;
    submitted_at: string;
    verified_at: string;
  }>;
  emailLogs: Array<{
    id: string;
    campaign_id: string | null;
    campaign_name: string | null;
    recipient: string;
    status: string;
    attempt_count: number;
    provider_message_id: string | null;
    error_message: string | null;
    sent_at: string | null;
    created_at: string;
  }>;
  contactsVisible: boolean;
}

export interface ImportRowCandidate {
  studentNumber: string;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  school: string;
  programme: string;
  batchNumber?: number | null;
  yearOfStudy: string;
  gender?: string | null;
}

export interface ImportPreviewResponse {
  summary: {
    recordsFound: number;
    validRecords: number;
    invalidRecords: number;
    duplicateRecords: number;
    readyForImport: number;
  };
  validRows: ImportRowCandidate[];
  invalidRows: Array<{
    rowNumber: number;
    rawData: Record<string, string>;
    errors: string[];
  }>;
  duplicateRows: Array<{
    rowNumber: number;
    rawData: Record<string, string>;
    reason: string;
  }>;
}

export interface QuestionnaireConfig {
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
  updated_at: string;
}

export interface EmailCampaign {
  id: string;
  name: string;
  subject: string;
  body_template: string;
  target_filter: {
    school?: string;
    programme?: string;
    yearOfStudy?: string;
    batchNumber?: number;
    batchNumbers?: number[];
    progressStatus?: 'all' | 'not_started' | 'opened' | 'started' | 'completed' | 'incomplete';
    messageType?: 'invitation' | 'opened' | 'reminder' | 'thanks' | 'custom';
    onlyUninvited?: boolean;
    onlyIncomplete?: boolean;
  };
  status: 'draft' | 'sending' | 'paused' | 'completed' | 'failed';
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  total_recipients?: number;
  sent_count?: number;
  failed_count?: number;
  pending_count?: number;
}

export interface ParticipantCollection {
  batch_number: number;
  participant_count: number;
}

export interface EmailProviderStatus {
  provider: string;
  configured: boolean;
  message: string;
  dailyLimit: number;
  sentLast24h: number;
  batchSize: number;
}

export interface EmailLogItem {
  id: string;
  participant_code: string;
  full_name: string;
  recipient: string;
  batch_number: number | null;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  attempt_count: number;
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface PortalSettingsRecord {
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
  updated_at: string;
}

export interface TrackingReportRow {
  participant_code: string;
  school: string;
  programme: string;
  year_of_study: string;
  gender: string | null;
  consent_status: string;
  opened_at: string | null;
  started_at: string | null;
  completed_count: number;
  q1_completed_at: string | null;
  q2_completed_at: string | null;
  q3_completed_at: string | null;
  q4_completed_at: string | null;
  completed_at: string | null;
  last_activity_at: string | null;
  invitation_status: string;
}
