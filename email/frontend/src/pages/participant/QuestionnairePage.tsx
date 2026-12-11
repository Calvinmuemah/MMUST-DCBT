import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  RefreshCw
} from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { ParticipantLayout } from '../../components/layouts/ParticipantLayout';
import { apiRequest } from '../../lib/apiClient';
import type {
  CheckSubmissionResponse,
  ParticipantOverviewResponse
} from '../../types/api';

export function QuestionnairePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<ParticipantOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadState = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest<ParticipantOverviewResponse>(
        `/participant/${encodeURIComponent(token)}`
      );
      setOverview(data);
      if (data.participant.consentStatus !== 'consented') {
        navigate(`/participant/${encodeURIComponent(token)}`, { replace: true });
        return;
      }
      if (data.progress.isAllCompleted) {
        navigate(`/participant/${encodeURIComponent(token)}/completed`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load questionnaire.');
    } finally {
      setLoading(false);
    }
  }, [token, navigate]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (!token || !overview || overview.progress.isAllCompleted) return;
    const interval = setInterval(async () => {
      try {
        const res = await apiRequest<{
          participant: ParticipantOverviewResponse['participant'];
          progress: ParticipantOverviewResponse['progress'];
        }>(`/participant/${encodeURIComponent(token)}/progress`);

        setOverview((prev) =>
          prev
            ? {
                ...prev,
                participant: { ...prev.participant, ...res.participant },
                progress: res.progress
              }
            : prev
        );

        if (res.progress.isAllCompleted) {
          navigate(`/participant/${encodeURIComponent(token)}/completed`, { replace: true });
        }
      } catch {
        // Silent background poll; manual check button remains available
      }
    }, 8000);

    return () => clearInterval(interval);
  }, [token, overview?.progress.isAllCompleted, navigate]);

  const currentQuestionnaire = overview?.progress.questionnaires.find(
    (q) => q.status === 'current'
  );

  const handleManualCheck = async () => {
    if (!token) return;
    setChecking(true);
    setStatusMessage(null);
    try {
      const res = await apiRequest<CheckSubmissionResponse>(
        `/participant/${encodeURIComponent(token)}/check-submission`,
        {
          method: 'POST',
          body: JSON.stringify({
            questionnaireNumber: currentQuestionnaire?.sequenceNumber
          })
        }
      );

      setOverview((prev) =>
        prev
          ? {
              ...prev,
              participant: { ...prev.participant, ...res.participant },
              progress: res.progress
            }
          : prev
      );

      setStatusMessage(res.statusMessage);
      if (res.progress.isAllCompleted) {
        navigate(`/participant/${encodeURIComponent(token)}/completed`, { replace: true });
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Could not check submission status right now.'
      );
    } finally {
      setChecking(false);
    }
  };

  const handleCopyCode = async () => {
    if (!overview) return;
    try {
      await navigator.clipboard.writeText(overview.participant.participantCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (loading) {
    return (
      <ParticipantLayout>
        <LoadingSpinner label="Loading your current questionnaire..." />
      </ParticipantLayout>
    );
  }

  if (error || !overview) {
    return (
      <ParticipantLayout>
        <ErrorState
          title="Unable to Load Questionnaire"
          message={error ?? 'Could not load your questionnaire progress.'}
          onRetry={() => void loadState()}
        />
      </ParticipantLayout>
    );
  }

  const { portal, participant, progress } = overview;
  const displayStepNumber = Math.min(progress.completedCount + 1, progress.totalCount);

  return (
    <ParticipantLayout
      portalTitle={portal?.portalTitle ?? 'MMUST DCBT Research Portal'}
      institution={portal?.researchInstitution}
      participantCode={participant.participantCode}
    >
      <div className="space-y-4">
        {/* Compact Progress Bar */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Questionnaire {displayStepNumber} of {progress.totalCount}
            </span>
            <span className="text-sm font-bold text-brand-800">{progress.percentage}%</span>
          </div>

          <div
            className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={progress.percentage}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-brand-700 transition-all duration-300"
              style={{ width: `${Math.max(4, progress.percentage)}%` }}
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {progress.questionnaires.map((q) => (
              <div
                key={q.sequenceNumber}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                  q.status === 'completed'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : q.status === 'current'
                      ? 'border-brand-300 bg-brand-50 font-semibold text-brand-900'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                {q.status === 'completed' && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
                {q.status === 'current' && (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[10px] font-bold text-white">
                    {q.sequenceNumber}
                  </span>
                )}
                {q.status === 'locked' && <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                <span className="truncate">{q.title}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Active Questionnaire */}
        {currentQuestionnaire && (
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                  {currentQuestionnaire.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Step {currentQuestionnaire.sequenceNumber} of {progress.totalCount} · Please keep
                  your pre-filled Reference Code unchanged when submitting.
                </p>
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-900 hover:bg-brand-100 sm:w-auto"
                  title="Copy your Participant Reference Code"
                >
                  <span className="font-mono">{participant.participantCode}</span>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                </button>

                {currentQuestionnaire.formLinks?.directUrl && (
                  <a
                    href={currentQuestionnaire.formLinks.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800 sm:w-auto"
                  >
                    Open in New Tab
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Embedded Google Form */}
            <div className="mt-4">
              {currentQuestionnaire.formLinks?.embedUrl ? (
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <iframe
                    key={currentQuestionnaire.sequenceNumber}
                    title={currentQuestionnaire.title}
                    src={currentQuestionnaire.formLinks.embedUrl}
                    className="h-[560px] w-full border-0 sm:h-[680px] lg:h-[740px]"
                  />
                </div>
              ) : currentQuestionnaire.formLinks?.directUrl ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center">
                  <p className="text-sm text-slate-700">
                    Click below to open this questionnaire in a new tab, then return here after
                    submitting.
                  </p>
                  <a
                    href={currentQuestionnaire.formLinks.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
                  >
                    Open {currentQuestionnaire.title}
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  This questionnaire link has not been configured yet. Please contact the research
                  team.
                </div>
              )}
            </div>

            {/* Compact Submission Check Bar */}
            <div className="mt-4 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-600">
                After you click <strong>Submit</strong> inside the Google Form above, the next
                questionnaire will unlock automatically (or click the button to check now).
              </p>
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleManualCheck()}
                className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-brand-700 bg-white px-4 py-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50 sm:w-auto"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                {checking ? 'Checking...' : 'Check submission status'}
              </button>
            </div>

            {statusMessage && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{statusMessage}</span>
              </div>
            )}
          </section>
        )}
      </div>
    </ParticipantLayout>
  );
}
