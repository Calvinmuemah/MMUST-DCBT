import React, { useEffect, useState } from 'react';
import {
  Eye,
  Mail,
  Pencil,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X
} from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState, ErrorState } from '../../components/common/StateCards';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastContext';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { apiRequest } from '../../lib/apiClient';
import type {
  EmailCampaign,
  EmailLogItem,
  EmailProviderStatus,
  ParticipantCollection
} from '../../types/api';

const DEFAULT_TEMPLATE = `Dear {{full_name}},

You are invited to take part in a research study at {{research_institution}}. The study uses four questionnaires. Taking part is voluntary. Please read the study information and consent page before deciding whether to participate.

To begin, open the participant portal:
{{invitation_link}}

When asked, enter the same email address where you received this invitation. If you choose to participate, the portal will guide you through the questionnaires in order. After submitting each one, return to the portal to continue when the next questionnaire is unlocked. Your progress is saved as submissions are verified.

Your Participant Reference Code is {{participant_code}}. Keep it available for the questionnaires and enter it as shown.

If you have questions about the study, contact the research team at {{research_contact_email}}.

Kind regards,
MMUST DCBT Research Team`;

type ProgressStatus = NonNullable<EmailCampaign['target_filter']['progressStatus']>;
type MessageType = NonNullable<EmailCampaign['target_filter']['messageType']>;

const MESSAGE_TEMPLATES: Record<Exclude<MessageType, 'custom'>, {
  label: string; subject: string; body: string; status: ProgressStatus;
}> = {
  invitation: {
    label: 'Initial invitation',
    subject: 'Invitation to Participate — MMUST DCBT Research Study',
    body: DEFAULT_TEMPLATE,
    status: 'not_started'
  },
  opened: {
    label: 'Opened portal, not started',
    subject: 'MMUST DCBT Study — Invitation to Continue',
    body: `Dear {{full_name}},

Thank you for visiting the MMUST DCBT study portal. If you would like to participate, please return to the portal to read the study information and decide whether to consent. Participation is voluntary.

Open the portal here:
{{invitation_link}}

Enter the email address where you received this message. Your Participant Reference Code is {{participant_code}}.

For questions, contact {{research_contact_email}}.

Kind regards,
MMUST DCBT Research Team`,
    status: 'opened'
  },
  reminder: {
    label: 'Started, not completed',
    subject: 'Reminder to Continue — MMUST DCBT Research Study',
    body: `Dear {{full_name}},

Thank you for starting the MMUST DCBT research questionnaires. If you would like to continue, please return to the participant portal to complete the remaining questionnaires. Your verified submissions are saved.

Continue here:
{{invitation_link}}

Enter the same email address where you received this message. Your Participant Reference Code is {{participant_code}}.

Participation remains voluntary. If you have questions or need help, contact {{research_contact_email}}.

Kind regards,
MMUST DCBT Research Team`,
    status: 'started'
  },
  thanks: {
    label: 'Completed — thank you',
    subject: 'Thank You — MMUST DCBT Research Study',
    body: `Dear {{full_name}},

Thank you for completing the MMUST DCBT research questionnaires. We appreciate the time and effort you contributed to this study.

If there are any study updates we are able to share, the research team will be in touch. For questions, please contact {{research_contact_email}}.

Kind regards,
MMUST DCBT Research Team`,
    status: 'completed'
  }
};

const PROGRESS_OPTIONS: Array<{ value: Exclude<ProgressStatus, 'all'>; label: string }> = [
  { value: 'not_started', label: 'Not yet opened the portal' },
  { value: 'opened', label: 'Opened the portal but did not start' },
  { value: 'started', label: 'Started but not completed' },
  { value: 'completed', label: 'Completed all questionnaires' },
  { value: 'incomplete', label: 'All incomplete participants' }
];

interface CampaignForm {
  name: string;
  subject: string;
  bodyTemplate: string;
  school: string;
  programme: string;
  yearOfStudy: string;
  batchNumber: string;
  onlyUninvited: boolean;
  progressStatus: ProgressStatus;
  messageType: MessageType;
}

export function EmailCampaignsPage() {
  const { addToast } = useToast();
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [collections, setCollections] = useState<ParticipantCollection[]>([]);
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState<CampaignForm>({
    name: '',
    subject: 'Invitation to Participate — MMUST DCBT Research Study',
    bodyTemplate: DEFAULT_TEMPLATE,
    school: '',
    programme: '',
    yearOfStudy: '',
    batchNumber: '',
    onlyUninvited: true,
    progressStatus: 'not_started',
    messageType: 'invitation'
  });
  const [creating, setCreating] = useState(false);
  const [startTargetCampaign, setStartTargetCampaign] = useState<EmailCampaign | null>(null);
  const [selectedBatchNumbers, setSelectedBatchNumbers] = useState<number[]>([]);
  const [sendToAllCollections, setSendToAllCollections] = useState(false);
  const [startingCampaign, setStartingCampaign] = useState(false);

  const [previewData, setPreviewData] = useState<{ subject: string; html: string } | null>(null);
  const [testTargetCampaignId, setTestTargetCampaignId] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState('');
  const [logsCampaignId, setLogsCampaignId] = useState<string | null>(null);
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [logsStatusFilter, setLogsStatusFilter] = useState('');
  const [logsBatchFilter, setLogsBatchFilter] = useState('');
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [retryingLogs, setRetryingLogs] = useState(false);

  const loadCampaigns = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        campaigns: EmailCampaign[];
        providerStatus: EmailProviderStatus;
        collections?: ParticipantCollection[];
      }>('/admin/email-campaigns');
      setCampaigns(res.campaigns);
      setProviderStatus(res.providerStatus);
      setCollections(res.collections ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load email campaigns');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCampaigns();
  }, []);

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest(
        editingCampaignId
          ? `/admin/email-campaigns/${editingCampaignId}`
          : '/admin/email-campaigns',
        {
        method: editingCampaignId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: createForm.name,
          subject: createForm.subject,
          bodyTemplate: createForm.bodyTemplate,
          targetFilter: {
            school: createForm.school,
            programme: createForm.programme,
            yearOfStudy: createForm.yearOfStudy,
            batchNumber: createForm.batchNumber ? Number(createForm.batchNumber) : undefined,
            onlyUninvited: createForm.onlyUninvited,
            progressStatus: createForm.progressStatus,
            messageType: createForm.messageType
          }
        })
      });
      addToast('success', editingCampaignId ? 'Email campaign updated.' : 'Email campaign created.');
      setShowCreate(false);
      setEditingCampaignId(null);
      setCreateForm({ ...createForm, name: '' });
      void loadCampaigns();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to create campaign');
    } finally {
      setCreating(false);
    }
  };

  const selectMessageType = (messageType: MessageType) => {
    if (messageType === 'custom') {
      setCreateForm({ ...createForm, messageType });
      return;
    }
    const next = MESSAGE_TEMPLATES[messageType];
    const previous = createForm.messageType === 'custom'
      ? null : MESSAGE_TEMPLATES[createForm.messageType];
    if ((!previous || createForm.subject !== previous.subject || createForm.bodyTemplate !== previous.body) &&
        !window.confirm('Replace the current subject and message with this template?')) return;
    setCreateForm({
      ...createForm,
      messageType,
      subject: next.subject,
      bodyTemplate: next.body,
      progressStatus: next.status,
      onlyUninvited: messageType === 'invitation'
    });
  };

  const selectProgress = (status: ProgressStatus) => {
    setCreateForm({
      ...createForm,
      progressStatus: status,
      onlyUninvited: status === 'not_started' ? createForm.onlyUninvited : false
    });
  };

  const openEditCampaign = (campaign: EmailCampaign) => {
    setEditingCampaignId(campaign.id);
    setCreateForm({
      name: campaign.name,
      subject: campaign.subject,
      bodyTemplate: campaign.body_template,
      school: campaign.target_filter.school ?? '',
      programme: campaign.target_filter.programme ?? '',
      yearOfStudy: campaign.target_filter.yearOfStudy ?? '',
      batchNumber: String(campaign.target_filter.batchNumber ?? ''),
      onlyUninvited: campaign.target_filter.onlyUninvited ?? true,
      progressStatus: campaign.target_filter.progressStatus ??
        (campaign.target_filter.onlyIncomplete ? 'incomplete' : 'all'),
      messageType: campaign.target_filter.messageType ?? 'custom'
    });
    setShowCreate(true);
  };

  const handleDeleteCampaign = async (campaign: EmailCampaign) => {
    if (!window.confirm(`Delete draft campaign “${campaign.name}”?`)) return;
    try {
      await apiRequest(`/admin/email-campaigns/${campaign.id}`, { method: 'DELETE' });
      addToast('success', 'Draft campaign deleted.');
      void loadCampaigns();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete campaign');
    }
  };

  const openStartCampaign = (campaign: EmailCampaign) => {
    const existingBatches = campaign.target_filter.batchNumbers ??
      (campaign.target_filter.batchNumber ? [campaign.target_filter.batchNumber] : []);
    setSelectedBatchNumbers(existingBatches);
    setSendToAllCollections(false);
    setStartTargetCampaign(campaign);
  };

  const handleStartCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTargetCampaign) return;
    setStartingCampaign(true);
    try {
      await apiRequest(`/admin/email-campaigns/${startTargetCampaign.id}/start`, {
        method: 'POST',
        body: JSON.stringify(sendToAllCollections
          ? { allCollections: true }
          : { batchNumbers: selectedBatchNumbers })
      });
      addToast('success', 'Campaign started.');
      setStartTargetCampaign(null);
      void loadCampaigns();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Campaign could not be started');
    } finally {
      setStartingCampaign(false);
    }
  };

  const handleAction = async (
    id: string,
    action: 'pause' | 'resume'
  ) => {
    try {
      await apiRequest(`/admin/email-campaigns/${id}/${action}`, { method: 'POST' });
      addToast('success', `Campaign ${action.replace('-', ' ')} executed.`);
      void loadCampaigns();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Campaign action failed');
    }
  };

  const handlePreview = async (id: string) => {
    try {
      const res = await apiRequest<{ subject: string; html: string }>(
        `/admin/email-campaigns/${id}/preview`
      );
      setPreviewData(res);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Preview failed');
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTargetCampaignId) return;
    try {
      await apiRequest(`/admin/email-campaigns/${testTargetCampaignId}/test`, {
        method: 'POST',
        body: JSON.stringify({ recipientEmail: testEmail })
      });
      addToast('success', `Test email sent to ${testEmail}`);
      setTestTargetCampaignId(null);
      setTestEmail('');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Test email failed');
    }
  };

  const fetchCampaignLogs = async (id: string, status: string, batchNumber: string) => {
    setLoadingLogs(true);
    try {
      const params = new URLSearchParams({ pageSize: '100' });
      if (status) params.set('status', status);
      if (batchNumber) params.set('batchNumber', batchNumber);
      const res = await apiRequest<{ items: EmailLogItem[] }>(
        `/admin/email-campaigns/${id}/logs?${params.toString()}`
      );
      setLogs(res.items);
      setSelectedLogIds([]);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to load logs');
    } finally {
      setLoadingLogs(false);
    }
  };

  const openLogs = async (id: string, status = '') => {
    setLogsCampaignId(id);
    setLogsStatusFilter(status);
    setLogsBatchFilter('');
    setSelectedLogIds([]);
    await fetchCampaignLogs(id, status, '');
  };

  const retryFailedLogs = async (selection: { batchNumbers?: number[]; logIds?: string[] }) => {
    if (!logsCampaignId) return;
    const scope = selection.logIds
      ? `${selection.logIds.length} selected failed email(s)`
      : selection.batchNumbers?.length
        ? `failed emails in Batch ${selection.batchNumbers.join(', Batch ')}`
        : 'all failed emails in this campaign';
    if (!window.confirm(`Retry ${scope}?`)) return;
    setRetryingLogs(true);
    try {
      const result = await apiRequest<{ resetCount: number }>(
        `/admin/email-campaigns/${logsCampaignId}/retry-failed`,
        { method: 'POST', body: JSON.stringify(selection) }
      );
      addToast('success', `${result.resetCount} failed email(s) queued for retry.`);
      setSelectedLogIds([]);
      await Promise.all([
        loadCampaigns(),
        fetchCampaignLogs(logsCampaignId, logsStatusFilter, logsBatchFilter)
      ]);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed emails could not be retried');
    } finally {
      setRetryingLogs(false);
    }
  };

  const visibleFailedLogIds = logs.filter((log) => log.status === 'failed').map((log) => log.id);
  const allVisibleFailedSelected = visibleFailedLogIds.length > 0 &&
    visibleFailedLogIds.every((id) => selectedLogIds.includes(id));

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Email Invitation Campaigns</h1>
            <p className="mt-1 text-sm text-slate-500">
              Send individual unique invitation links with batching, daily quota protection, and failure retries.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadCampaigns()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCampaignId(null);
                setCreateForm({
                  name: '',
                  subject: 'Invitation to Participate — MMUST DCBT Research Study',
                  bodyTemplate: DEFAULT_TEMPLATE,
                  school: '',
                  programme: '',
                  yearOfStudy: '',
                  batchNumber: '',
                  onlyUninvited: true,
                  progressStatus: 'not_started',
                  messageType: 'invitation'
                });
                setShowCreate(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" />
              New Campaign
            </button>
          </div>
        </div>

        {/* Provider Status */}
        {providerStatus && (
          <div
            className={`rounded-xl border p-4 text-sm ${
              providerStatus.configured
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold uppercase">
                  Provider: {providerStatus.provider}
                </span>
                <span className="mx-2">·</span>
                <span>{providerStatus.message}</span>
              </div>
              <div className="text-xs font-medium">
                24h Quota: {providerStatus.sentLast24h} / {providerStatus.dailyLimit} · Batch Size:{' '}
                {providerStatus.batchSize}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <LoadingSpinner label="Loading campaigns..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadCampaigns()} />
        ) : campaigns.length === 0 ? (
          <EmptyState
            title="No email campaigns created"
            description="Create an invitation campaign to send personalized participant links."
          />
        ) : (
          <div className="space-y-4">
            {campaigns.map((c, index) => (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                        Campaign {index + 1}
                      </span>
                      <h2 className="text-base font-bold text-slate-900">{c.name}</h2>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">Subject: {c.subject}</p>
                    <p className="mt-1 text-xs font-medium text-brand-800">
                      Collection: {c.target_filter.batchNumbers?.length
                        ? c.target_filter.batchNumbers.map((batch) => `Batch ${batch}`).join(', ')
                        : c.target_filter.batchNumber
                          ? `Batch ${c.target_filter.batchNumber}`
                          : c.status === 'draft'
                            ? 'Choose when starting'
                            : 'All collections'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Recipients: {c.total_recipients ?? 0} · Sent: {c.sent_count ?? 0} · Failed:{' '}
                      {c.failed_count ?? 0} · Pending: {c.pending_count ?? 0}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePreview(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    {c.status === 'draft' && (c.total_recipients ?? 0) === 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditCampaign(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCampaign(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setTestTargetCampaignId(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Test Email
                    </button>
                    {c.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => openStartCampaign(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start Sending
                      </button>
                    )}
                    {c.status === 'sending' && (
                      <button
                        type="button"
                        onClick={() => void handleAction(c.id, 'pause')}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </button>
                    )}
                    {(c.status === 'paused' || c.status === 'failed') && (
                      <button
                        type="button"
                        onClick={() => void handleAction(c.id, 'resume')}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    )}
                    {(c.failed_count ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => void openLogs(c.id, 'failed')}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Review Failed
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void openLogs(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Logs
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Campaign Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingCampaignId ? 'Edit Invitation Campaign' : 'Create Invitation Campaign'}
              </h2>
              <button type="button" onClick={() => { setShowCreate(false); setEditingCampaignId(null); }}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveCampaign(e)} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700">Campaign Name</label>
                <input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="e.g., Wave 1 Initial Invitations"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="campaign-message-type" className="block text-xs font-medium text-slate-700">
                  Message template
                </label>
                <select
                  id="campaign-message-type"
                  value={createForm.messageType}
                  onChange={(e) => selectMessageType(e.target.value as MessageType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {Object.entries(MESSAGE_TEMPLATES).map(([key, template]) => (
                    <option key={key} value={key}>{template.label}</option>
                  ))}
                  <option value="custom">Custom message</option>
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  Choosing a template fills in the subject, message and matching recipient status. You can edit the message below.
                </p>
                {createForm.messageType === 'thanks' && (
                  <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">
                    Thank-you campaigns automatically skip participants who already received or have a queued thank-you email.
                    Participants whose earlier thank-you failed can be included again.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email Subject</label>
                <input
                  required
                  value={createForm.subject}
                  onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Message Template (Placeholders: {'{{full_name}}'}, {'{{invitation_link}}'},{' '}
                  {'{{participant_code}}'}, {'{{research_contact_email}}'})
                </label>
                <textarea
                  required
                  rows={8}
                  value={createForm.bodyTemplate}
                  onChange={(e) => setCreateForm({ ...createForm, bodyTemplate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  value={createForm.school}
                  onChange={(e) => setCreateForm({ ...createForm, school: e.target.value })}
                  placeholder="Filter School (optional)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  value={createForm.programme}
                  onChange={(e) => setCreateForm({ ...createForm, programme: e.target.value })}
                  placeholder="Filter Programme (optional)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  value={createForm.yearOfStudy}
                  onChange={(e) => setCreateForm({ ...createForm, yearOfStudy: e.target.value })}
                  placeholder="Filter Year (optional)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <select
                  value={createForm.batchNumber}
                  onChange={(e) => setCreateForm({ ...createForm, batchNumber: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  aria-label="Filter by participant batch"
                >
                  <option value="">All batches</option>
                  {collections.map((collection) => (
                    <option key={collection.batch_number} value={collection.batch_number}>
                      Batch {collection.batch_number}
                    </option>
                  ))}
                </select>
              </div>
              <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs">
                <legend className="px-1 font-semibold text-slate-700">Recipient progress</legend>
                <p className="text-slate-500">Choose one status. Clear the selection to include all statuses.</p>
                {PROGRESS_OPTIONS.map((option) => (
                  <label key={option.value} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={createForm.progressStatus === option.value}
                      onChange={(e) => selectProgress(e.target.checked ? option.value : 'all')}
                    />
                    {option.label}
                  </label>
                ))}
                <p className="text-slate-500">
                  Portal visits are recorded after email entry. Started means consent was given. Declined and withdrawn participants are excluded from status-specific sends.
                </p>
                {createForm.messageType !== 'custom' &&
                  createForm.progressStatus !== MESSAGE_TEMPLATES[createForm.messageType].status && (
                    <p className="text-amber-700">The selected status differs from the message template. Check the wording before sending.</p>
                  )}
              </fieldset>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={createForm.onlyUninvited}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, onlyUninvited: e.target.checked })
                    }
                  />
                  Only participants not previously sent an email
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => { setShowCreate(false); setEditingCampaignId(null); }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                >
                  {creating ? 'Saving...' : editingCampaignId ? 'Save Changes' : 'Create Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Choose participant collections before sending */}
      {startTargetCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Choose collections to email</h2>
                <p className="mt-1 text-sm text-slate-600">{startTargetCampaign.name}</p>
              </div>
              <button type="button" onClick={() => setStartTargetCampaign(null)} aria-label="Close">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={(e) => void handleStartCampaign(e)} className="mt-4 space-y-4">
              <p className="text-sm text-slate-600">
                Select one or more batches for this send. Other campaign filters will still apply.
              </p>
              <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                <input
                  type="checkbox"
                  checked={sendToAllCollections}
                  onChange={(e) => {
                    setSendToAllCollections(e.target.checked);
                    if (e.target.checked) setSelectedBatchNumbers([]);
                  }}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-semibold text-slate-800">All collections</span>
                  <span className="text-xs text-slate-500">Includes participants without a batch assignment.</span>
                </span>
              </label>
              {!sendToAllCollections && (
                <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
                  {collections.length === 0 ? (
                    <p className="text-sm text-slate-500">No numbered collections are available.</p>
                  ) : collections.map((collection) => (
                    <label key={collection.batch_number} className="flex items-center justify-between gap-3 py-1 text-sm">
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedBatchNumbers.includes(collection.batch_number)}
                          onChange={(e) => {
                            setSendToAllCollections(false);
                            setSelectedBatchNumbers((current) => e.target.checked
                              ? [...current, collection.batch_number].sort((a, b) => a - b)
                              : current.filter((batch) => batch !== collection.batch_number))
                          }}
                        />
                        Batch {collection.batch_number}
                      </span>
                      <span className="text-xs text-slate-500">{collection.participant_count} participants</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setStartTargetCampaign(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={startingCampaign || (!sendToAllCollections && selectedBatchNumbers.length === 0)}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  {startingCampaign ? 'Starting...' : 'Start Sending'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Email Preview: {previewData.subject}
              </h3>
              <button type="button" onClick={() => setPreviewData(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <iframe
              title="Email Preview"
              sandbox=""
              srcDoc={previewData.html}
              className="mt-4 h-[460px] w-full rounded-lg border border-slate-200"
            />
          </div>
        </div>
      )}

      {/* Test Email Modal */}
      {testTargetCampaignId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Send Test Email</h3>
            <form onSubmit={(e) => void handleSendTest(e)} className="mt-4 space-y-4">
              <input
                type="email"
                required
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="Enter recipient email address"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTestTargetCampaignId(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  Send Test
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Logs Modal */}
      {logsCampaignId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Campaign Email Logs</h3>
                <p className="mt-1 text-xs text-slate-500">Failed emails can be retried individually or by batch.</p>
              </div>
              <button type="button" onClick={() => setLogsCampaignId(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <label className="text-xs font-medium text-slate-600">
                  Status
                  <select
                    value={logsStatusFilter}
                    onChange={(e) => {
                      const status = e.target.value;
                      setLogsStatusFilter(status);
                      if (logsCampaignId) void fetchCampaignLogs(logsCampaignId, status, logsBatchFilter);
                    }}
                    className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                  >
                    <option value="">All statuses</option>
                    <option value="failed">Failed</option>
                    <option value="pending">Pending</option>
                    <option value="sent">Sent</option>
                    <option value="skipped">Skipped</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-600">
                  Batch
                  <select
                    value={logsBatchFilter}
                    onChange={(e) => {
                      const batch = e.target.value;
                      setLogsBatchFilter(batch);
                      if (logsCampaignId) void fetchCampaignLogs(logsCampaignId, logsStatusFilter, batch);
                    }}
                    className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                  >
                    <option value="">All batches</option>
                    {collections.map((collection) => (
                      <option key={collection.batch_number} value={collection.batch_number}>
                        Batch {collection.batch_number}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedLogIds.length > 0 && (
                  <button
                    type="button"
                    disabled={retryingLogs}
                    onClick={() => void retryFailedLogs({ logIds: selectedLogIds })}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry selected ({selectedLogIds.length})
                  </button>
                )}
                {logsStatusFilter === 'failed' && (
                  <button
                    type="button"
                    disabled={retryingLogs || logs.length === 0}
                    onClick={() => void retryFailedLogs({
                      ...(logsBatchFilter ? { batchNumbers: [Number(logsBatchFilter)] } : {})
                    })}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {logsBatchFilter ? `Retry all failed in Batch ${logsBatchFilter}` : 'Retry all failed'}
                  </button>
                )}
              </div>
            </div>
            {loadingLogs ? (
              <LoadingSpinner label="Loading email logs..." />
            ) : logs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No emails match these filters.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label="Select all visible failed emails"
                          checked={allVisibleFailedSelected}
                          disabled={visibleFailedLogIds.length === 0}
                          onChange={(e) => setSelectedLogIds((current) => {
                            if (e.target.checked) {
                              return [...new Set([...current, ...visibleFailedLogIds])];
                            }
                            return current.filter((id) => !visibleFailedLogIds.includes(id));
                          })}
                        />
                      </th>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Recipient</th>
                      <th className="px-3 py-2">Batch</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Attempts</th>
                      <th className="px-3 py-2">Provider ID / Error</th>
                      <th className="px-3 py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l, idx) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2">
                          {l.status === 'failed' && (
                            <input
                              type="checkbox"
                              checked={selectedLogIds.includes(l.id)}
                              aria-label={`Select failed email for ${l.participant_code}`}
                              onChange={(e) => setSelectedLogIds((current) => e.target.checked
                                ? [...current, l.id]
                                : current.filter((id) => id !== l.id))}
                            />
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-mono">{l.participant_code}</td>
                        <td className="px-3 py-2">{l.recipient}</td>
                        <td className="px-3 py-2">{l.batch_number ? `Batch ${l.batch_number}` : '—'}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={l.status} />
                        </td>
                        <td className="px-3 py-2">{l.attempt_count}</td>
                        <td className="px-3 py-2 text-slate-600">
                          {l.error_message ?? l.provider_message_id ?? '—'}
                        </td>
                        <td className="px-3 py-2">
                          {new Date(l.sent_at ?? l.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
