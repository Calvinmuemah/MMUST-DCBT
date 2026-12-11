import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Mail,
  PlayCircle,
  Send,
  Users
} from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { apiRequest } from '../../lib/apiClient';
import type { AuditLogItem, DashboardSummary } from '../../types/api';

interface DashboardPayload {
  summary: DashboardSummary;
  recentAudit: AuditLogItem[];
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardPayload>('/admin/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  if (loading) {
    return (
      <AdminLayout>
        <LoadingSpinner label="Loading research dashboard metrics..." />
      </AdminLayout>
    );
  }

  if (error || !data) {
    return (
      <AdminLayout>
        <ErrorState message={error ?? 'Unable to load dashboard'} onRetry={() => void loadDashboard()} />
      </AdminLayout>
    );
  }

  const { summary, recentAudit } = data;
  const overallRate =
    summary.totalSampled > 0
      ? Math.round((summary.completedAll / summary.totalSampled) * 100)
      : 0;

  const summaryCards = [
    { label: 'Total Sampled Participants', value: summary.totalSampled, icon: Users, accent: 'text-slate-700 bg-slate-100' },
    { label: 'Invitations Sent', value: summary.invitationsSent, icon: Send, accent: 'text-brand-700 bg-brand-50' },
    { label: 'Invitations Pending', value: summary.invitationsPending, icon: Clock, accent: 'text-amber-700 bg-amber-50' },
    { label: 'Emails Failed', value: summary.emailsFailed, icon: AlertCircle, accent: 'text-red-700 bg-red-50' },
    { label: 'Participants Started', value: summary.participantsStarted, icon: PlayCircle, accent: 'text-blue-700 bg-blue-50' },
    { label: 'Completed All Four', value: summary.completedAll, icon: CheckCircle2, accent: 'text-emerald-700 bg-emerald-50' }
  ];

  const maxQCount = Math.max(
    1,
    summary.totalSampled,
    ...summary.questionnaireCompletions.map((q) => q.completedCount)
  );
  const maxDistCount = Math.max(
    1,
    ...summary.progressDistribution.map((d) => d.participantCount)
  );
  const emailTotal = Math.max(
    1,
    summary.emailDeliveryBreakdown.sent +
      summary.emailDeliveryBreakdown.failed +
      summary.emailDeliveryBreakdown.pending +
      summary.emailDeliveryBreakdown.notInvited
  );

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Research Dashboard Overview</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live verified participation metrics from PostgreSQL and Google Forms submissions.
          </p>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-500">{card.label}</span>
                  <div className={`rounded-lg p-2 ${card.accent}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900">{card.value.toLocaleString()}</p>
              </div>
            );
          })}
        </div>

        {/* Questionnaire Completion Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summary.questionnaireCompletions.map((q) => (
            <div key={q.sequenceNumber} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                Questionnaire {q.sequenceNumber}
              </span>
              <p className="mt-1 truncate text-sm font-medium text-slate-800" title={q.title}>
                {q.title}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {q.completedCount.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500">
                {summary.totalSampled > 0
                  ? `${Math.round((q.completedCount / summary.totalSampled) * 100)}% of sampled`
                  : '0% of sampled'}
              </p>
            </div>
          ))}
        </div>

        {/* Charts Grid */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Chart 1: Completion by Questionnaire */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Completion by Questionnaire</h2>
            <p className="text-xs text-slate-500">Verified submissions per step</p>
            <div className="mt-5 space-y-4">
              {summary.questionnaireCompletions.map((q) => {
                const widthPct = Math.round((q.completedCount / maxQCount) * 100);
                return (
                  <div key={q.sequenceNumber}>
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span className="truncate pr-2">
                        Q{q.sequenceNumber}: {q.title}
                      </span>
                      <span>{q.completedCount.toLocaleString()}</span>
                    </div>
                    <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-700"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 2: Overall Completion Rate & Email Delivery */}
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Overall Completion Rate</h2>
                  <p className="text-xs text-slate-500">
                    {summary.completedAll} of {summary.totalSampled} participants completed all questionnaires
                  </p>
                </div>
                <span className="text-3xl font-bold text-brand-700">{overallRate}%</span>
              </div>
              <div className="mt-4 h-4 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${overallRate}%` }} />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-brand-700" />
                <h2 className="text-base font-semibold text-slate-900">Email Delivery Status</h2>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div className="rounded-lg bg-emerald-50 p-3">
                  <span className="block text-xs text-emerald-700">Sent</span>
                  <span className="text-lg font-bold text-emerald-900">
                    {summary.emailDeliveryBreakdown.sent}
                  </span>
                  <span className="block text-[11px] text-emerald-700">
                    {Math.round((summary.emailDeliveryBreakdown.sent / emailTotal) * 100)}%
                  </span>
                </div>
                <div className="rounded-lg bg-red-50 p-3">
                  <span className="block text-xs text-red-700">Failed</span>
                  <span className="text-lg font-bold text-red-900">
                    {summary.emailDeliveryBreakdown.failed}
                  </span>
                  <span className="block text-[11px] text-red-700">
                    {Math.round((summary.emailDeliveryBreakdown.failed / emailTotal) * 100)}%
                  </span>
                </div>
                <div className="rounded-lg bg-amber-50 p-3">
                  <span className="block text-xs text-amber-700">Queued</span>
                  <span className="text-lg font-bold text-amber-900">
                    {summary.emailDeliveryBreakdown.pending}
                  </span>
                  <span className="block text-[11px] text-amber-700">
                    {Math.round((summary.emailDeliveryBreakdown.pending / emailTotal) * 100)}%
                  </span>
                </div>
                <div className="rounded-lg bg-slate-100 p-3">
                  <span className="block text-xs text-slate-600">Not Invited</span>
                  <span className="text-lg font-bold text-slate-900">
                    {summary.emailDeliveryBreakdown.notInvited}
                  </span>
                  <span className="block text-[11px] text-slate-600">
                    {Math.round((summary.emailDeliveryBreakdown.notInvited / emailTotal) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Distribution + Audit Activity */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Participant Progress Distribution
            </h2>
            <div className="mt-4 space-y-3">
              {summary.progressDistribution.map((bucket) => {
                const pct = Math.round((bucket.participantCount / maxDistCount) * 100);
                return (
                  <div key={bucket.completedCount}>
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{bucket.label}</span>
                      <span>{bucket.participantCount.toLocaleString()}</span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-slate-700" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Recent Audit Activity</h2>
            <div className="mt-4 space-y-3">
              {recentAudit.length === 0 ? (
                <p className="text-sm text-slate-500">No audit entries recorded yet.</p>
              ) : (
                recentAudit.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5 text-xs last:border-b-0"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{item.action}</span>
                      <span className="block text-slate-500">
                        {item.admin_email ?? 'System'} · {item.entity_type}
                      </span>
                    </div>
                    <span className="shrink-0 text-slate-400">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
