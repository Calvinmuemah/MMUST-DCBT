import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, TestTube2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { useToast } from '../../components/common/ToastContext';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest, ApiError } from '../../lib/apiClient';
import type { QuestionnaireConfig } from '../../types/api';

interface QuestionnairesPayload {
  items: QuestionnaireConfig[];
  dataCollectionActive: boolean;
  activity: { invitationsSent: number; submissionsCount: number };
}

export function QuestionnairesPage() {
  const { admin } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState<QuestionnairesPayload | null>(null);
  const [edits, setEdits] = useState<Record<string, QuestionnaireConfig>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [pendingConfirmId, setPendingConfirmId] = useState<string | null>(null);

  const loadQuestionnaires = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<QuestionnairesPayload>('/admin/questionnaires');
      setData(res);
      const map: Record<string, QuestionnaireConfig> = {};
      for (const item of res.items) {
        map[item.id] = { ...item };
      }
      setEdits(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load questionnaires');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQuestionnaires();
  }, []);

  const updateField = <K extends keyof QuestionnaireConfig>(
    id: string,
    field: K,
    value: QuestionnaireConfig[K]
  ) => {
    setEdits((prev) => ({
      ...prev,
      [id]: { ...prev[id]!, [field]: value }
    }));
  };

  const saveQuestionnaire = async (id: string, confirmImpact = false) => {
    const q = edits[id];
    if (!q) return;
    setSavingId(id);
    try {
      await apiRequest(`/admin/questionnaires/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          sequenceNumber: q.sequence_number,
          title: q.title,
          googleFormId: q.google_form_id,
          googleFormUrl: q.google_form_url,
          participantCodeEntryId: q.participant_code_entry_id,
          participantCodeQuestion: q.participant_code_question,
          description: q.description,
          instructions: q.instructions,
          estimatedMinutes: q.estimated_minutes,
          allowEmbed: q.allow_embed,
          isActive: q.is_active,
          confirmImpact
        })
      });
      addToast('success', `Saved "${q.title}" configuration.`);
      setPendingConfirmId(null);
      await loadQuestionnaires();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFIRMATION_REQUIRED') {
        setPendingConfirmId(id);
      } else {
        addToast('error', err instanceof Error ? err.message : 'Failed to save questionnaire');
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await apiRequest<{
        configured: boolean;
        reachable: boolean | null;
        message: string;
        samplePrefillUrl: string | null;
      }>(`/admin/questionnaires/${id}/test`, { method: 'POST' });
      addToast(res.configured ? 'info' : 'error', res.message);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTestingId(null);
    }
  };

  const canModify = admin?.role === 'super_admin' || admin?.role === 'research_admin';

  if (loading) {
    return (
      <AdminLayout>
        <LoadingSpinner label="Loading questionnaire configurations..." />
      </AdminLayout>
    );
  }

  if (error || !data) {
    return (
      <AdminLayout>
        <ErrorState
          message={error ?? 'Unable to load questionnaires'}
          onRetry={() => void loadQuestionnaires()}
        />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Questionnaire Configuration</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure the four sequential Google Forms, prefill entry IDs, and participant reference code question titles.
          </p>
        </div>

        {data.dataCollectionActive && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Data Collection Is Active</p>
              <p className="text-xs">
                {data.activity.invitationsSent} invitation(s) sent and{' '}
                {data.activity.submissionsCount} verified submission(s) recorded. Order changes are
                locked once submissions exist, and structural changes require confirmation.
              </p>
            </div>
          </div>
        )}

        <div className="space-y-5">
          {data.items.map((original) => {
            const q = edits[original.id] ?? original;
            const isConfigured = Boolean(q.google_form_url.trim());
            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-800 text-xs font-bold text-white">
                      {q.sequence_number}
                    </span>
                    <h2 className="text-base font-bold text-slate-900">{q.title}</h2>
                    {isConfigured ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        URL Configured
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        Needs Google Form URL
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={testingId === q.id}
                      onClick={() => void handleTest(q.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <TestTube2 className="h-3.5 w-3.5" />
                      {testingId === q.id ? 'Testing...' : 'Test URL'}
                    </button>
                    {canModify && (
                      <button
                        type="button"
                        disabled={savingId === q.id}
                        onClick={() => void saveQuestionnaire(q.id, false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingId === q.id ? 'Saving...' : 'Save Changes'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Title</label>
                    <input
                      disabled={!canModify}
                      value={q.title}
                      onChange={(e) => updateField(q.id, 'title', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Google Form ID</label>
                    <input
                      disabled={!canModify}
                      value={q.google_form_id}
                      onChange={(e) => updateField(q.id, 'google_form_id', e.target.value)}
                      placeholder="Paste Google Form ID (edit URL ID)"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Estimated Minutes
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      disabled={!canModify}
                      value={q.estimated_minutes}
                      onChange={(e) =>
                        updateField(q.id, 'estimated_minutes', Number(e.target.value) || 10)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Google Form Respondent URL (https://docs.google.com/forms/d/e/.../viewform)
                    </label>
                    <input
                      disabled={!canModify}
                      value={q.google_form_url}
                      onChange={(e) => updateField(q.id, 'google_form_url', e.target.value)}
                      placeholder="https://docs.google.com/forms/d/e/..."
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Prefill Entry ID (Optional, e.g., entry.123456789)
                    </label>
                    <input
                      disabled={!canModify}
                      value={q.participant_code_entry_id}
                      onChange={(e) =>
                        updateField(q.id, 'participant_code_entry_id', e.target.value)
                      }
                      placeholder="entry.123456789"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Reference Code Question Title (in Form)
                    </label>
                    <input
                      disabled={!canModify}
                      value={q.participant_code_question}
                      onChange={(e) =>
                        updateField(q.id, 'participant_code_question', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">Description</label>
                    <input
                      disabled={!canModify}
                      value={q.description}
                      onChange={(e) => updateField(q.id, 'description', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">Instructions</label>
                    <input
                      disabled={!canModify}
                      value={q.instructions}
                      onChange={(e) => updateField(q.id, 'instructions', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-6 text-xs text-slate-700 pt-1">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!canModify}
                      checked={q.allow_embed}
                      onChange={(e) => updateField(q.id, 'allow_embed', e.target.checked)}
                    />
                    Allow iframe embedding (with New Tab fallback)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!canModify}
                      checked={q.is_active}
                      onChange={(e) => updateField(q.id, 'is_active', e.target.checked)}
                    />
                    Questionnaire Active
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmDialog
        open={pendingConfirmId !== null}
        title="Confirm Configuration Change During Active Data Collection"
        message="Invitations have already been sent or submissions recorded. Changing a questionnaire URL or active status may affect ongoing participants. Are you sure you want to apply this update?"
        confirmLabel="Yes, Apply Change"
        onConfirm={() => pendingConfirmId && void saveQuestionnaire(pendingConfirmId, true)}
        onCancel={() => setPendingConfirmId(null)}
      />
    </AdminLayout>
  );
}
