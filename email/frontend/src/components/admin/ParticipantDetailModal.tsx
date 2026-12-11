import { useEffect, useState } from 'react';
import { Ban, Mail, Trash2, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest } from '../../lib/apiClient';
import type { ParticipantDetailResponse } from '../../types/api';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { StatusBadge } from '../common/StatusBadge';
import { useToast } from '../common/ToastContext';

export function ParticipantDetailModal({
  participantId,
  onClose,
  onUpdated
}: {
  participantId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { admin } = useAuth();
  const { addToast } = useToast();
  const [detail, setDetail] = useState<ParticipantDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);
  const [confirmRedact, setConfirmRedact] = useState(false);

  const loadDetail = async (id: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<ParticipantDetailResponse>(`/admin/participants/${id}`);
      setDetail(res);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to load participant');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (participantId) {
      void loadDetail(participantId);
    } else {
      setDetail(null);
    }
  }, [participantId]);

  if (!participantId) return null;

  const handleResend = async () => {
    setResending(true);
    try {
      const res = await apiRequest<{ status: string; error?: string }>(
        `/admin/participants/${participantId}/resend-invitation`,
        { method: 'POST' }
      );
      if (res.status === 'sent') {
        addToast('success', 'Invitation email resent with a fresh secure link.');
      } else {
        addToast('error', `Email failed: ${res.error ?? 'Unknown error'}`);
      }
      await loadDetail(participantId);
      onUpdated();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to resend invitation');
    } finally {
      setResending(false);
    }
  };

  const handleWithdraw = async () => {
    if (withdrawReason.trim().length < 3) {
      addToast('error', 'Please enter a withdrawal reason (at least 3 characters).');
      return;
    }
    try {
      await apiRequest(`/admin/participants/${participantId}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({ reason: withdrawReason })
      });
      addToast('success', 'Participant withdrawn and access tokens deactivated.');
      setShowWithdrawForm(false);
      setWithdrawReason('');
      await loadDetail(participantId);
      onUpdated();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to withdraw participant');
    }
  };

  const handleRedactContacts = async () => {
    try {
      await apiRequest(`/admin/participants/${participantId}/redact-contacts`, {
        method: 'POST'
      });
      addToast('success', 'Personal contact details redacted.');
      setConfirmRedact(false);
      await loadDetail(participantId);
      onUpdated();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Redaction failed');
    }
  };

  const canModify = admin?.role === 'super_admin' || admin?.role === 'research_admin';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h2 className="text-lg font-bold text-slate-900">Participant Details</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading || !detail ? (
          <LoadingSpinner label="Loading participant details..." />
        ) : (
          <div className="mt-5 space-y-6">
            {/* Metadata */}
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 text-sm">
              <div>
                <span className="text-xs text-slate-500">Reference Code</span>
                <p className="font-mono font-bold text-slate-900">{detail.participant.participant_code}</p>
              </div>
              <div>
                <span className="text-xs text-slate-500">School / Programme</span>
                <p className="font-medium text-slate-900">
                  {detail.participant.school} · {detail.participant.programme}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500">Year / Consent</span>
                <div className="mt-0.5 flex items-center gap-2">
                  <span>Year {detail.participant.year_of_study}</span>
                  <StatusBadge status={detail.participant.consent_status} />
                </div>
              </div>

              {detail.contactsVisible && (
                <>
                  <div>
                    <span className="text-xs text-slate-500">Student Number</span>
                    <p className="font-medium text-slate-900">
                      {detail.participant.student_number ?? '[Redacted]'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Full Name</span>
                    <p className="font-medium text-slate-900">
                      {detail.participant.full_name ?? '[Redacted]'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Email</span>
                    <p className="font-medium text-slate-900">
                      {detail.participant.email ?? '[Redacted]'}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Verified Submissions */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Verified Questionnaire Submissions ({detail.submissions.length})
              </h3>
              {detail.submissions.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No verified submissions recorded yet.</p>
              ) : (
                <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Questionnaire</th>
                        <th className="px-3 py-2">Google Response ID</th>
                        <th className="px-3 py-2">Verified At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.submissions.map((s) => (
                        <tr key={s.questionnaire_id}>
                          <td className="px-3 py-2 font-semibold">{s.sequence_number}</td>
                          <td className="px-3 py-2">{s.title}</td>
                          <td className="px-3 py-2 font-mono text-slate-600">{s.google_response_id}</td>
                          <td className="px-3 py-2">{new Date(s.verified_at).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Email Logs */}
            {detail.contactsVisible && (
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Email Delivery History</h3>
                {detail.emailLogs.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No invitation emails sent yet.</p>
                ) : (
                  <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Campaign</th>
                          <th className="px-3 py-2">Timestamp</th>
                          <th className="px-3 py-2">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.emailLogs.map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2">
                              <StatusBadge status={l.status} />
                            </td>
                            <td className="px-3 py-2">{l.campaign_name ?? 'Individual Resend'}</td>
                            <td className="px-3 py-2">
                              {new Date(l.sent_at ?? l.created_at).toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-slate-500">
                              {l.error_message ?? l.provider_message_id ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            {canModify && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap gap-2">
                  {detail.participant.is_active && detail.participant.email && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResend()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {resending ? 'Sending...' : 'Resend Invitation'}
                    </button>
                  )}

                  {detail.participant.consent_status !== 'withdrawn' && (
                    <button
                      type="button"
                      onClick={() => setShowWithdrawForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Record Withdrawal
                    </button>
                  )}
                </div>

                {admin?.role === 'super_admin' && detail.participant.email && (
                  <button
                    type="button"
                    onClick={() => setConfirmRedact(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Redact Contact PII
                  </button>
                )}
              </div>
            )}

            {showWithdrawForm && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                <p className="text-xs font-medium text-amber-900">
                  Withdraw participant from future study invitations and deactivate their invitation link.
                  Note: De-identified research records follow the approved IRB/ethics protocol.
                </p>
                <input
                  type="text"
                  value={withdrawReason}
                  onChange={(e) => setWithdrawReason(e.target.value)}
                  placeholder="Enter documented withdrawal reason..."
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWithdrawForm(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleWithdraw()}
                    className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Confirm Withdrawal
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <ConfirmDialog
          open={confirmRedact}
          title="Redact Personal Contact Information?"
          message="This permanently removes the student number, name, email, and phone number for this participant and revokes all invitation links, while preserving anonymized progress counts. This action cannot be undone."
          confirmLabel="Redact Contacts"
          danger
          onConfirm={() => void handleRedactContacts()}
          onCancel={() => setConfirmRedact(false)}
        />
      </div>
    </div>
  );
}
