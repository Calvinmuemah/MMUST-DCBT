import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/common/ToastContext';
import { AuthProvider } from '../contexts/AuthContext';
import { EmailCampaignsPage } from '../pages/admin/EmailCampaignsPage';
import { ParticipantsPage } from '../pages/admin/ParticipantsPage';

function makeFetchResponse(data: unknown, ok = true) {
  return Promise.resolve(
    new Response(JSON.stringify({ success: ok, data }), {
      status: ok ? 200 : 401,
      headers: { 'Content-Type': 'application/json' }
    })
  );
}

describe('Admin Navigation, Participant Table, and Email Campaign Controls', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders admin sidebar navigation and participant table', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) {
        return makeFetchResponse({
          admin: { id: 'a1', email: 'admin@mustdisability.com', fullName: 'PI Admin', role: 'super_admin' },
          csrfToken: 'csrf-123'
        });
      }
      if (url.includes('/admin/participants')) {
        return makeFetchResponse({
          items: [
            {
              id: 'p1',
              participant_code: 'MMUST-7KQ9P2',
              student_number: 'SYN-001',
              full_name: 'Synthetic Student',
              email: 'syn1@example.com',
              phone_number: null,
              school: 'SCI',
              programme: 'BSc CS',
              year_of_study: '2',
              gender: 'Female',
              consent_status: 'consented',
              is_active: true,
              opened_at: null,
              started_at: null,
              completed_at: null,
              last_activity_at: null,
              created_at: '2026-12-05T10:00:00Z',
              completed_count: 2,
              total_active_questionnaires: 4,
              invitation_status: 'sent',
              date_invited: '2026-12-05T09:00:00Z'
            }
          ],
          pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
          filterOptions: { schools: ['SCI'], programmes: ['BSc CS'], yearsOfStudy: ['2'] },
          contactsVisible: true
        });
      }
      return makeFetchResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/admin/participants']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/admin/participants" element={<ParticipantsPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('MMUST-7KQ9P2')).toBeInTheDocument();
    expect(screen.getByText('Synthetic Student')).toBeInTheDocument();
    expect(screen.getByText('2 / 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Email Campaigns/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Questionnaires/i })).toBeInTheDocument();
  });

  it('opens failed email logs from the Review Failed campaign action', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) {
        return makeFetchResponse({
          admin: { id: 'a1', email: 'admin@mustdisability.com', fullName: 'PI Admin', role: 'super_admin' },
          csrfToken: 'csrf-123'
        });
      }
      if (url.includes('/logs')) {
        return makeFetchResponse({ items: [] });
      }
      if (url.includes('/admin/email-campaigns')) {
        return makeFetchResponse({
          providerStatus: {
            provider: 'smtp',
            configured: true,
            message: 'SMTP ready',
            dailyLimit: 400,
            sentLast24h: 12,
            batchSize: 25
          },
          campaigns: [
            {
              id: 'c1',
              name: 'Wave 1 Invitations',
              subject: 'MMUST DCBT Invitation',
              body_template: 'Hello {{full_name}}',
              target_filter: {},
              status: 'paused',
              started_at: '2026-12-05T10:00:00Z',
              completed_at: null,
              created_at: '2026-12-05T09:50:00Z',
              total_recipients: 100,
              sent_count: 95,
              failed_count: 5,
              pending_count: 0
            }
          ]
        });
      }
      return makeFetchResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/admin/email-campaigns']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/admin/email-campaigns" element={<EmailCampaignsPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Wave 1 Invitations')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Preview/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Test Email/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resume/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Review Failed/i }));
    expect(await screen.findByText('Campaign Email Logs')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('failed');
  });
});
