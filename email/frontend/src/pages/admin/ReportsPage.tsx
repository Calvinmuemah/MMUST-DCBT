import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest, getApiBaseUrl } from '../../lib/apiClient';
import type { DashboardSummary, TrackingReportRow } from '../../types/api';

export function ReportsPage() {
  const { admin } = useAuth();

  const [school, setSchool] = useState('');
  const [programme, setProgramme] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [gender, setGender] = useState('');
  const [invitationStatus, setInvitationStatus] = useState('');
  const [completionStatus, setCompletionStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [rows, setRows] = useState<TrackingReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const buildFilterParams = useCallback(() => {
    const p = new URLSearchParams();
    if (school) p.set('school', school);
    if (programme) p.set('programme', programme);
    if (yearOfStudy) p.set('yearOfStudy', yearOfStudy);
    if (gender) p.set('gender', gender);
    if (invitationStatus) p.set('invitationStatus', invitationStatus);
    if (completionStatus) p.set('completionStatus', completionStatus);
    if (dateFrom) p.set('dateFrom', dateFrom);
    if (dateTo) p.set('dateTo', dateTo);
    return p;
  }, [school, programme, yearOfStudy, gender, invitationStatus, completionStatus, dateFrom, dateTo]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildFilterParams().toString();
      const [sumRes, partRes] = await Promise.all([
        apiRequest<DashboardSummary>(`/admin/reports/summary?${qs}`),
        apiRequest<{ items: TrackingReportRow[] }>(`/admin/reports/participants?${qs}&pageSize=100`)
      ]);
      setSummary(sumRes);
      setRows(partRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const makeExportUrl = (reportType: 'tracking' | 'contacts', format: 'csv' | 'xlsx') => {
    const p = buildFilterParams();
    p.set('reportType', reportType);
    p.set('format', format);
    return `${getApiBaseUrl()}/admin/reports/export?${p.toString()}`;
  };

  const canExportContacts = admin?.role === 'super_admin' || admin?.role === 'research_admin';

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Participation Reports & Exports</h1>
            <p className="mt-1 text-sm text-slate-500">
              All counts reflect verified Google Forms submissions. Questionnaire answers are never included in progress exports.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={makeExportUrl('tracking', 'csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Tracking CSV
            </a>
            <a
              href={makeExportUrl('tracking', 'xlsx')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Tracking Excel (.xlsx)
            </a>
            {canExportContacts && (
              <>
                <a
                  href={makeExportUrl('contacts', 'csv')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Contacts CSV
                </a>
                <a
                  href={makeExportUrl('contacts', 'xlsx')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Contacts Excel (.xlsx)
                </a>
              </>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <input
            value={school}
            onChange={(e) => setSchool(e.target.value)}
            placeholder="Filter by School..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            value={programme}
            onChange={(e) => setProgramme(e.target.value)}
            placeholder="Filter by Programme..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            value={yearOfStudy}
            onChange={(e) => setYearOfStudy(e.target.value)}
            placeholder="Year of Study..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            placeholder="Gender (if applicable)..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={invitationStatus}
            onChange={(e) => setInvitationStatus(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">All Invitation States</option>
            <option value="not_invited">Not Invited</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="pending">Pending</option>
          </select>
          <select
            value={completionStatus}
            onChange={(e) => setCompletionStatus(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">All Completion States</option>
            <option value="not_started">Not Started</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed All</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Date from"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Date to"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        {loading ? (
          <LoadingSpinner label="Calculating report summary..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadReports()} />
        ) : summary && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-xs text-slate-500">Sampled</span>
                <p className="mt-1 text-xl font-bold">{summary.totalSampled}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-xs text-slate-500">Invited</span>
                <p className="mt-1 text-xl font-bold">{summary.invitationsSent}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-xs text-slate-500">Opened Link</span>
                <p className="mt-1 text-xl font-bold">{summary.participantsOpened}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-xs text-slate-500">Started</span>
                <p className="mt-1 text-xl font-bold">{summary.participantsStarted}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-xs text-slate-500">Completed All</span>
                <p className="mt-1 text-xl font-bold text-emerald-700">{summary.completedAll}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-xs text-slate-500">Email Failures</span>
                <p className="mt-1 text-xl font-bold text-red-700">{summary.emailsFailed}</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">
                <span>De-identified Participant Tracking Report Preview</span>
                <span className="text-xs font-medium text-slate-500">
                  {rows.length.toLocaleString()} records shown
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Ref Code</th>
                      <th className="px-4 py-2.5">School</th>
                      <th className="px-4 py-2.5">Programme</th>
                      <th className="px-4 py-2.5">Year</th>
                      <th className="px-4 py-2.5">Invitation</th>
                      <th className="px-4 py-2.5">Consent</th>
                      <th className="px-4 py-2.5">Q1</th>
                      <th className="px-4 py-2.5">Q2</th>
                      <th className="px-4 py-2.5">Q3</th>
                      <th className="px-4 py-2.5">Q4</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r, idx) => (
                      <tr key={r.participant_code}>
                        <td className="px-4 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">{r.participant_code}</td>
                        <td className="px-4 py-2.5">{r.school}</td>
                        <td className="px-4 py-2.5">{r.programme}</td>
                        <td className="px-4 py-2.5">{r.year_of_study}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={r.invitation_status} />
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={r.consent_status} />
                        </td>
                        <td className="px-4 py-2.5">{r.q1_completed_at ? '✓' : '—'}</td>
                        <td className="px-4 py-2.5">{r.q2_completed_at ? '✓' : '—'}</td>
                        <td className="px-4 py-2.5">{r.q3_completed_at ? '✓' : '—'}</td>
                        <td className="px-4 py-2.5">{r.q4_completed_at ? '✓' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
