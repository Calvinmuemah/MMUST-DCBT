import React, { useEffect, useState } from 'react';
import {
  Eye,
  Mail,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  X
} from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState, ErrorState } from '../../components/common/StateCards';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastContext';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { apiRequest } from '../../lib/apiClient';
import type { EmailCampaign, EmailLogItem, EmailProviderStatus } from '../../types/api';

const DEFAULT_TEMPLATE = `Dear {{full_name}},

You are invited to take part in a research study at {{research_institution}}. The study uses four questionnaires. Taking part is voluntary. Please read the study information and consent page before deciding whether to participate.

To begin, open the participant portal:
{{invitation_link}}

When asked, enter the same email address where you received this invitation. If you choose to participate, the portal will guide you through the questionnaires in order. After submitting each one, return to the portal to continue when the next questionnaire is unlocked. Your progress is saved as submissions are verified.

Your Participant Reference Code is {{participant_code}}. Keep it available for the questionnaires and enter it as shown.

If you have questions about the study, contact the research team at {{research_contact_email}}.

Kind regards,
MMUST DCBT Research Team`;

export function EmailCampaignsPage() {
  const { addToast } = useToast();
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    subject: 'Invitation to Participate — MMUST DCBT Research Study',
    bodyTemplate: DEFAULT_TEMPLATE,
    school: '',
    programme: '',
    yearOfStudy: '',
    batchNumber: '',
    onlyUninvited: true,
    onlyIncomplete: false
  });
  const [creating, setCreating] = useState(false);

  const [previewData, setPreviewData] = useState<{ subject: string; html: string } | null>(null);
  const [testTargetCampaignId, setTestTargetCampaignId] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState('');
  const [logsCampaignId, setLogsCampaignId] = useState<string | null>(null);
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadCampaigns = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        campaigns: EmailCampaign[];
        providerStatus: EmailProviderStatus;
      }>('/admin/email-campaigns');
      setCampaigns(res.campaigns);
      setProviderStatus(res.providerStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load email campaigns');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCampaigns();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/admin/email-campaigns', {
        method: 'POST',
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
            onlyIncomplete: createForm.onlyIncomplete
          }
        })
      });
      addToast('success', 'Email campaign created.');
      setShowCreate(false);
      setCreateForm({ ...createForm, name: '' });
      void loadCampaigns();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to create campaign');
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (
    id: string,
    action: 'start' | 'pause' | 'resume' | 'retry-failed'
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

  const openLogs = async (id: string) => {
    setLogsCampaignId(id);
    setLoadingLogs(true);
    try {
      const res = await apiRequest<{ items: EmailLogItem[] }>(
        `/admin/email-campaigns/${id}/logs?pageSize=100`
      );
      setLogs(res.items);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to load logs');
    } finally {
      setLoadingLogs(false);
    }
  };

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
              onClick={() => setShowCreate(true)}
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
            {campaigns.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-base font-bold text-slate-900">{c.name}</h2>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">Subject: {c.subject}</p>
                    <p className="mt-1 text-xs font-medium text-brand-800">
                      Collection: {c.target_filter.batchNumber ? `Batch ${c.target_filter.batchNumber}` : 'All batches'}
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
                        onClick={() => void handleAction(c.id, 'start')}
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
                        onClick={() => void handleAction(c.id, 'retry-failed')}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry Failed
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
              <h2 className="text-lg font-bold text-slate-900">Create Invitation Campaign</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="mt-4 space-y-4 text-sm">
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
                  {[1, 2, 3, 4, 5].map((batch) => (
                    <option key={batch} value={batch}>
                      Batch {batch}
                    </option>
                  ))}
                </select>
              </div>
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
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={createForm.onlyIncomplete}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, onlyIncomplete: e.target.checked })
                    }
                  />
                  Only incomplete participants
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Campaign'}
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
              <h3 className="text-base font-bold text-slate-900">Campaign Email Logs</h3>
              <button type="button" onClick={() => setLogsCampaignId(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {loadingLogs ? (
              <LoadingSpinner label="Loading email logs..." />
            ) : logs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No emails have been queued in this campaign yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Recipient</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Attempts</th>
                      <th className="px-3 py-2">Provider ID / Error</th>
                      <th className="px-3 py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l, idx) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2 font-mono text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-mono">{l.participant_code}</td>
                        <td className="px-3 py-2">{l.recipient}</td>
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
