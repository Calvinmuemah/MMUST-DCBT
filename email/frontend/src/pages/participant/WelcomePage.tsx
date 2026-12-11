import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Mail, Phone } from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { ParticipantLayout } from '../../components/layouts/ParticipantLayout';
import { apiRequest } from '../../lib/apiClient';
import type { ParticipantOverviewResponse } from '../../types/api';

export function WelcomePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<ParticipantOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadOverview = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ParticipantOverviewResponse>(
        `/participant/${encodeURIComponent(token)}`
      );
      setData(res);
      if (res.progress.isAllCompleted) {
        navigate(`/participant/${encodeURIComponent(token)}/completed`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [token]);

  const handleStart = async () => {
    if (!token || !data) return;
    if (data.participant.consentStatus === 'consented') {
      navigate(`/participant/${encodeURIComponent(token)}/questionnaire`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/participant/${encodeURIComponent(token)}/consent`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'consented' })
      });
      navigate(`/participant/${encodeURIComponent(token)}/questionnaire`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to continue.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ParticipantLayout>
        <LoadingSpinner label="Loading your portal..." />
      </ParticipantLayout>
    );
  }

  if (error || !data) {
    return (
      <ParticipantLayout>
        <ErrorState
          title="Portal Unavailable"
          message={error ?? 'Unable to load your participant session.'}
          onRetry={() => void loadOverview()}
        />
      </ParticipantLayout>
    );
  }

  const { portal, participant, progress } = data;
  const alreadyConsented = participant.consentStatus === 'consented';

  return (
    <ParticipantLayout
      portalTitle={portal?.portalTitle ?? 'MMUST DCBT Research Portal'}
      institution={portal?.researchInstitution}
      participantCode={participant.participantCode}
    >
      <div className="space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 sm:text-2xl">
              Welcome to the {portal?.portalTitle ?? 'MMUST DCBT Research Portal'}
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
              <Clock className="h-3.5 w-3.5" />
              ~{portal?.estimatedTotalMinutes ?? 35} min total
            </span>
          </div>

          {portal?.welcomeMessage && (
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              {portal.welcomeMessage}
            </p>
          )}

          {/* 4 Questionnaires Checklist */}
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {progress.questionnaires.map((q) => (
              <div
                key={q.sequenceNumber}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 ${
                  q.status === 'completed'
                    ? 'border-emerald-200 bg-emerald-50/60'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    q.status === 'completed'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-brand-800 text-white'
                  }`}
                >
                  {q.status === 'completed' ? '✓' : q.sequenceNumber}
                </span>
                <p className="truncate text-xs font-semibold text-slate-800" title={q.title}>
                  {q.title}
                </p>
              </div>
            ))}
          </div>

          {/* Consent & Start */}
          <div className="mt-6 border-t border-slate-200 pt-5">
            {!alreadyConsented ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {portal?.consentTitle ?? 'Informed Consent & Privacy'}
                  </h3>
                  <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 whitespace-pre-line sm:text-sm">
                    {portal?.consentText}
                    {portal?.privacyNotice ? `\n\n${portal.privacyNotice}` : ''}
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                  />
                  <span className="text-sm text-slate-800">
                    I have read the information above and voluntarily agree to proceed with the questionnaires.
                  </span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!consentChecked || submitting}
                    onClick={() => void handleStart()}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    {submitting ? 'Starting...' : 'Start Questionnaires'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  Progress saved: {progress.completedCount} of {progress.totalCount} completed ({progress.percentage}%).
                </div>
                <button
                  type="button"
                  onClick={() => void handleStart()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  {progress.completedCount > 0 ? 'Resume Questionnaires' : 'Continue to Questionnaires'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Compact Research Contact Bar */}
        {portal && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <span className="font-medium text-slate-800">
              Need help? {portal.researchContactName}
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href={`mailto:${portal.researchContactEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-brand-800 hover:underline"
              >
                <Mail className="h-3.5 w-3.5 text-brand-700" />
                {portal.researchContactEmail}
              </a>
              <a
                href={`tel:${portal.researchContactPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 hover:text-brand-800 hover:underline"
              >
                <Phone className="h-3.5 w-3.5 text-brand-700" />
                Contact via phone: {portal.researchContactPhone}
              </a>
            </div>
          </div>
        )}
      </div>
    </ParticipantLayout>
  );
}
