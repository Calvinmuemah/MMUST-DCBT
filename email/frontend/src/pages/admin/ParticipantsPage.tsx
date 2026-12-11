import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Plus, Search, Upload } from 'lucide-react';
import { ImportParticipantsModal } from '../../components/admin/ImportParticipantsModal';
import { ParticipantDetailModal } from '../../components/admin/ParticipantDetailModal';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState, ErrorState } from '../../components/common/StateCards';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastContext';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest, getApiBaseUrl } from '../../lib/apiClient';
import type { ParticipantListItem } from '../../types/api';

interface ParticipantsPageResponse {
  items: ParticipantListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  filterOptions: {
    schools: string[];
    programmes: string[];
    yearsOfStudy: string[];
  };
  contactsVisible: boolean;
}

export function ParticipantsPage() {
  const { admin } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState<ParticipantsPageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [school, setSchool] = useState('');
  const [programme, setProgramme] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [invitationStatus, setInvitationStatus] = useState('');
  const [completionStatus, setCompletionStatus] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [showImport, setShowImport] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [newForm, setNewForm] = useState({
    studentNumber: '',
    fullName: '',
    email: '',
    phoneNumber: '',
    school: '',
    programme: '',
    yearOfStudy: '1',
    gender: ''
  });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadParticipants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search,
        school,
        programme,
        yearOfStudy,
        invitationStatus,
        completionStatus,
        sortBy,
        sortOrder,
        page: String(page),
        pageSize: '25'
      });
      const res = await apiRequest<ParticipantsPageResponse>(
        `/admin/participants?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load participants');
    } finally {
      setLoading(false);
    }
  }, [search, school, programme, yearOfStudy, invitationStatus, completionStatus, sortBy, sortOrder, page]);

  useEffect(() => {
    void loadParticipants();
  }, [loadParticipants]);

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const res = await apiRequest<{ id: string; participantCode: string }>('/admin/participants', {
        method: 'POST',
        body: JSON.stringify({
          ...newForm,
          phoneNumber: newForm.phoneNumber || null,
          gender: newForm.gender || null
        })
      });
      addToast('success', `Participant created with reference code ${res.participantCode}`);
      setShowAddModal(false);
      setNewForm({
        studentNumber: '',
        fullName: '',
        email: '',
        phoneNumber: '',
        school: '',
        programme: '',
        yearOfStudy: '1',
        gender: ''
      });
      void loadParticipants();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create participant';
      setCreateError(msg);
      addToast('error', msg);
    } finally {
      setCreating(false);
    }
  };

  const canModify = admin?.role === 'super_admin' || admin?.role === 'research_admin';

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">Participant Management</h1>
              {data && (
                <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-0.5 text-xs font-semibold text-brand-800">
                  {data.pagination.total.toLocaleString()} Records
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Manage sampled students, pseudonymous reference codes, invitations, and verified progression.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`${getApiBaseUrl()}/admin/reports/export?reportType=tracking&format=csv`}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </a>
            {canModify && (
              <>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" />
                  Add Participant
                </button>
                <button
                  type="button"
                  onClick={() => setShowImport(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  <Upload className="h-4 w-4" />
                  Import CSV / Excel
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-7">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search code, student #, name, email..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <select
            value={school}
            onChange={(e) => {
              setSchool(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Schools</option>
            {data?.filterOptions.schools.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={programme}
            onChange={(e) => {
              setProgramme(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Programmes</option>
            {data?.filterOptions.programmes.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select
            value={yearOfStudy}
            onChange={(e) => {
              setYearOfStudy(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Years</option>
            {data?.filterOptions.yearsOfStudy.map((y) => (
              <option key={y} value={y}>Year {y}</option>
            ))}
          </select>

          <select
            value={invitationStatus}
            onChange={(e) => {
              setInvitationStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Invitation States</option>
            <option value="not_invited">Not Invited</option>
            <option value="sent">Sent</option>
            <option value="pending">Queued</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={completionStatus}
            onChange={(e) => {
              setCompletionStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Completion States</option>
            <option value="not_started">Not Started</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed All</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </div>

        {/* Table */}
        {loading ? (
          <LoadingSpinner label="Loading participants..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadParticipants()} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="No participants found"
            description="Import your student sample CSV/Excel file or adjust your active filters."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">#</th>
                    <th className="px-4 py-3 font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setSortBy('participant_code');
                          setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
                        }}
                      >
                        Ref Code
                      </button>
                    </th>
                    {data.contactsVisible && (
                      <>
                        <th className="px-4 py-3 font-semibold">Student #</th>
                        <th className="px-4 py-3 font-semibold">Name</th>
                        <th className="px-4 py-3 font-semibold">Email</th>
                      </>
                    )}
                    <th className="px-4 py-3 font-semibold">School / Programme</th>
                    <th className="px-4 py-3 font-semibold">Year</th>
                    <th className="px-4 py-3 font-semibold">Invitation</th>
                    <th className="px-4 py-3 font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setSortBy('completed_count');
                          setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
                        }}
                      >
                        Progress
                      </button>
                    </th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Last Activity</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((p, idx) => {
                    const rowNum = (data.pagination.page - 1) * data.pagination.pageSize + idx + 1;
                    const completionState =
                      p.consent_status === 'withdrawn'
                        ? 'withdrawn'
                        : p.completed_at
                          ? 'completed'
                          : p.completed_count > 0
                            ? 'in_progress'
                            : 'not_started';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-slate-500">{rowNum}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          {p.participant_code}
                        </td>
                        {data.contactsVisible && (
                          <>
                            <td className="px-4 py-3 text-slate-700">{p.student_number ?? '—'}</td>
                            <td className="px-4 py-3 font-medium text-slate-900">{p.full_name ?? '—'}</td>
                            <td className="px-4 py-3 text-slate-600">{p.email ?? '—'}</td>
                          </>
                        )}
                        <td className="px-4 py-3">
                          <span className="block font-medium text-slate-800">{p.school}</span>
                          <span className="text-slate-500">{p.programme}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.year_of_study}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={p.invitation_status} />
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {p.completed_count} / {p.total_active_questionnaires}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={completionState} />
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {p.last_activity_at
                            ? new Date(p.last_activity_at).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>
                Showing page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total.toLocaleString()} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-slate-300 px-3 py-1 font-medium disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-slate-300 px-3 py-1 font-medium disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add Single Participant Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Add Participant</h2>
            <form onSubmit={(e) => void handleCreateSingle(e)} className="mt-4 space-y-3 text-sm">
              {createError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {createError}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Student Number</label>
                  <input
                    required
                    value={newForm.studentNumber}
                    onChange={(e) => setNewForm({ ...newForm, studentNumber: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name</label>
                  <input
                    required
                    value={newForm.fullName}
                    onChange={(e) => setNewForm({ ...newForm, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    required
                    value={newForm.email}
                    onChange={(e) => setNewForm({ ...newForm, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Phone (Optional)</label>
                  <input
                    value={newForm.phoneNumber}
                    onChange={(e) => setNewForm({ ...newForm, phoneNumber: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">School</label>
                  <input
                    required
                    value={newForm.school}
                    onChange={(e) => setNewForm({ ...newForm, school: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Programme</label>
                  <input
                    required
                    value={newForm.programme}
                    onChange={(e) => setNewForm({ ...newForm, programme: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Year of Study</label>
                  <input
                    required
                    value={newForm.yearOfStudy}
                    onChange={(e) => setNewForm({ ...newForm, yearOfStudy: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Gender (Optional)</label>
                  <input
                    value={newForm.gender}
                    onChange={(e) => setNewForm({ ...newForm, gender: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Participant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImportParticipantsModal
        open={showImport}
        onClose={() => setShowImport(false)}
        onImported={() => void loadParticipants()}
      />

      <ParticipantDetailModal
        participantId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdated={() => void loadParticipants()}
      />
    </AdminLayout>
  );
}
