import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Mail, Phone } from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { ParticipantLayout } from '../../components/layouts/ParticipantLayout';
import { apiRequest } from '../../lib/apiClient';
import type { ParticipantOverviewResponse } from '../../types/api';

export function CompletedPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<ParticipantOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiRequest<ParticipantOverviewResponse>(`/participant/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!res.progress.isAllCompleted) {
          navigate(`/participant/${encodeURIComponent(token)}`, { replace: true });
          return;
        }
        setData(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to verify completion status.');
      })
      .finally(() => setLoading(false));
  }, [token, navigate]);

  if (loading) {
    return (
      <ParticipantLayout>
        <LoadingSpinner label="Confirming your completion status..." />
      </ParticipantLayout>
    );
  }

  if (error || !data) {
    return (
      <ParticipantLayout>
        <ErrorState
          title="Unable to Load Confirmation"
          message={error ?? 'Completion status could not be loaded.'}
        />
      </ParticipantLayout>
    );
  }

  const { portal, participant, progress } = data;
  const completedDate = participant.completedAt
    ? new Date(participant.completedAt).toLocaleString()
    : new Date().toLocaleString();

  return (
    <ParticipantLayout
      portalTitle={portal?.portalTitle ?? 'MMUST DCBT Research Portal'}
      institution={portal?.researchInstitution}
      participantCode={participant.participantCode}
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-emerald-200 bg-white p-5 text-center shadow-sm sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-4 text-2xl font-bold text-slate-900">
            {portal?.completionMessage ??
              'Thank you for participating in the MMUST DCBT research questionnaire process.'}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            All {progress.totalCount} questionnaires have been verified as completed (100%).
          </p>

          <div className="mt-6 grid w-full grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 text-left sm:inline-grid sm:w-auto sm:grid-cols-3 sm:px-6">
            <div>
              <span className="block text-xs text-slate-500">Completion Status</span>
              <span className="text-sm font-semibold text-emerald-700">All Questionnaires Verified</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Date Completed</span>
              <span className="text-sm font-semibold text-slate-900">{completedDate}</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500">Reference Code</span>
              <span className="font-mono text-sm font-semibold text-slate-900">
                {participant.participantCode}
              </span>
            </div>
          </div>

          {portal?.completionNextSteps && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm text-slate-700">
              <h3 className="font-semibold text-slate-900">Next Steps</h3>
              <p className="mt-1 whitespace-pre-line">{portal.completionNextSteps}</p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Research Contact & Withdrawal Inquiries
          </h3>
          <p className="mt-2 text-sm text-slate-600">{portal?.withdrawalInstructions}</p>
          <div className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
            <div>
              <span className="block text-xs text-slate-500">Contact Person</span>
              <span className="font-medium text-slate-900">{portal?.researchContactName}</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-brand-700 shrink-0" />
              <a href={`mailto:${portal?.researchContactEmail ?? ''}`} className="hover:underline">
                {portal?.researchContactEmail}
              </a>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-brand-700 shrink-0" />
              <a
                href={`tel:${(portal?.researchContactPhone ?? '').replace(/\s+/g, '')}`}
                className="hover:underline"
              >
                Contact via phone: {portal?.researchContactPhone}
              </a>
            </div>
          </div>
        </section>
      </div>
    </ParticipantLayout>
  );
}
