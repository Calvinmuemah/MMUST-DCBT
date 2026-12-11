import React, { useEffect, useState } from 'react';
import { Save, Shield, UserPlus } from 'lucide-react';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { ErrorState } from '../../components/common/StateCards';
import { useToast } from '../../components/common/ToastContext';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest } from '../../lib/apiClient';
import type { AdminRecord, AdminRole, PortalSettingsRecord } from '../../types/api';

export function SettingsPage() {
  const { admin } = useAuth();
  const { addToast } = useToast();

  const [settings, setSettings] = useState<PortalSettingsRecord | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'research_admin' as AdminRole
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await apiRequest<PortalSettingsRecord>('/admin/settings');
      setSettings(s);
      if (admin?.role === 'super_admin') {
        const users = await apiRequest<AdminRecord[]>('/admin/users');
        setAdminUsers(users);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [admin?.role]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await apiRequest<PortalSettingsRecord>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          portalTitle: settings.portal_title,
          welcomeMessage: settings.welcome_message,
          estimatedTotalMinutes: Number(settings.estimated_total_minutes),
          consentVersion: settings.consent_version,
          consentTitle: settings.consent_title,
          consentText: settings.consent_text,
          privacyNotice: settings.privacy_notice,
          researchInstitution: settings.research_institution,
          researchContactName: settings.research_contact_name,
          researchContactEmail: settings.research_contact_email,
          researchContactPhone: settings.research_contact_phone,
          completionMessage: settings.completion_message,
          completionNextSteps: settings.completion_next_steps,
          withdrawalInstructions: settings.withdrawal_instructions,
          dataRetentionDays: Number(settings.data_retention_days)
        })
      });
      setSettings(updated);
      addToast('success', 'Portal settings and consent wording updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser)
      });
      addToast('success', 'Admin account created.');
      setNewUser({ fullName: '', email: '', password: '', role: 'research_admin' });
      const users = await apiRequest<AdminRecord[]>('/admin/users');
      setAdminUsers(users);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to create admin user');
    }
  };

  const canModify = admin?.role === 'super_admin' || admin?.role === 'research_admin';

  if (loading) {
    return (
      <AdminLayout>
        <LoadingSpinner label="Loading portal settings..." />
      </AdminLayout>
    );
  }

  if (error || !settings) {
    return (
      <AdminLayout>
        <ErrorState message={error ?? 'Settings unavailable'} onRetry={() => void loadData()} />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Portal Settings, Consent & Security</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure IRB-approved informed consent text, research contact information, completion wording, and data retention policy.
          </p>
        </div>

        <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Portal Title</label>
              <input
                disabled={!canModify}
                value={settings.portal_title}
                onChange={(e) => setSettings({ ...settings, portal_title: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Research Institution</label>
              <input
                disabled={!canModify}
                value={settings.research_institution}
                onChange={(e) => setSettings({ ...settings, research_institution: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Estimated Total Time (Minutes)
              </label>
              <input
                type="number"
                disabled={!canModify}
                value={settings.estimated_total_minutes}
                onChange={(e) =>
                  setSettings({ ...settings, estimated_total_minutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Data Retention Period (Days)
              </label>
              <input
                type="number"
                disabled={!canModify}
                value={settings.data_retention_days}
                onChange={(e) =>
                  setSettings({ ...settings, data_retention_days: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Welcome Message</label>
            <textarea
              rows={3}
              disabled={!canModify}
              value={settings.welcome_message}
              onChange={(e) => setSettings({ ...settings, welcome_message: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Consent Heading</label>
              <input
                disabled={!canModify}
                value={settings.consent_title}
                onChange={(e) => setSettings({ ...settings, consent_title: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Consent Version Tag</label>
              <input
                disabled={!canModify}
                value={settings.consent_version}
                onChange={(e) => setSettings({ ...settings, consent_version: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Approved Informed Consent Text (Replace placeholder with IRB-approved wording)
            </label>
            <textarea
              rows={5}
              disabled={!canModify}
              value={settings.consent_text}
              onChange={(e) => setSettings({ ...settings, consent_text: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Privacy Notice</label>
            <textarea
              rows={3}
              disabled={!canModify}
              value={settings.privacy_notice}
              onChange={(e) => setSettings({ ...settings, privacy_notice: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Research Contact Name</label>
              <input
                disabled={!canModify}
                value={settings.research_contact_name}
                onChange={(e) => setSettings({ ...settings, research_contact_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Research Contact Email</label>
              <input
                type="email"
                disabled={!canModify}
                value={settings.research_contact_email}
                onChange={(e) => setSettings({ ...settings, research_contact_email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Research Contact Phone</label>
              <input
                disabled={!canModify}
                value={settings.research_contact_phone}
                onChange={(e) => setSettings({ ...settings, research_contact_phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Completion Message</label>
            <input
              disabled={!canModify}
              value={settings.completion_message}
              onChange={(e) => setSettings({ ...settings, completion_message: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Approved Next Steps (Do not promise intervention eligibility unless independently determined)
            </label>
            <textarea
              rows={2}
              disabled={!canModify}
              value={settings.completion_next_steps}
              onChange={(e) => setSettings({ ...settings, completion_next_steps: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Withdrawal Instructions</label>
            <textarea
              rows={2}
              disabled={!canModify}
              value={settings.withdrawal_instructions}
              onChange={(e) => setSettings({ ...settings, withdrawal_instructions: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          {canModify && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}
        </form>

        {/* Admin User Management (Super Admin only) */}
        {admin?.role === 'super_admin' && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-brand-700" />
              <h2 className="text-lg font-bold text-slate-900">Research Team Access Control</h2>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">#</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {adminUsers.map((u, idx) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-medium">{u.full_name}</td>
                      <td className="px-4 py-2.5">{u.email}</td>
                      <td className="px-4 py-2.5 uppercase">{u.role.replace('_', ' ')}</td>
                      <td className="px-4 py-2.5">{u.is_active ? 'Active' : 'Disabled'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={(e) => void handleCreateAdmin(e)} className="grid gap-3 sm:grid-cols-5 text-xs">
              <input
                required
                placeholder="Full Name"
                value={newUser.fullName}
                onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                type="password"
                required
                minLength={12}
                placeholder="Password (12+ chars)"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value as AdminRole })}
                className="rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="research_admin">Research Admin</option>
                <option value="analyst">Analyst (De-identified only)</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 font-semibold text-white hover:bg-slate-900"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add User
              </button>
            </form>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
