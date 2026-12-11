import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/common/ToastContext';
import { AuthProvider } from '../contexts/AuthContext';
import { CompletedPage } from '../pages/participant/CompletedPage';
import { ParticipantAccessPage } from '../pages/participant/ParticipantAccessPage';
import { QuestionnairePage } from '../pages/participant/QuestionnairePage';
import { WelcomePage } from '../pages/participant/WelcomePage';

const samplePortal = {
  portalTitle: 'MMUST DCBT Research Portal',
  welcomeMessage: 'Welcome to the study.',
  estimatedTotalMinutes: 35,
  consentVersion: 'v1',
  consentTitle: 'Approved Informed Consent',
  consentText: 'Detailed IRB consent wording.',
  privacyNotice: 'Pseudonymous code notice.',
  researchInstitution: 'Masinde Muliro University of Science and Technology (MMUST), Kenya',
  researchContactName: 'Study Coordinator',
  researchContactEmail: 'study@example.com',
  researchContactPhone: '+254700000000',
  completionMessage: 'Thank you for participating in the MMUST DCBT research questionnaire process.',
  completionNextSteps: 'Follow-up details if applicable.',
  withdrawalInstructions: 'Contact study coordinator.'
};

function makeFetchResponse(data: unknown, ok = true) {
  return Promise.resolve(
    new Response(JSON.stringify({ success: ok, data }), {
      status: ok ? 200 : 400,
      headers: { 'Content-Type': 'application/json' }
    })
  );
}

describe('Participant Portal UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('prompts for email on shared entry page and enters main participant page', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return makeFetchResponse(null, false);
      if (url.includes('/participant/access-by-email')) {
        return makeFetchResponse({ token: 'tok-from-email-123456', participantCode: 'MMUST-7KQ9P2' });
      }
      if (url.includes('/participant/tok-from-email-123456')) {
        return makeFetchResponse({
          portal: samplePortal,
          participant: {
            participantCode: 'MMUST-7KQ9P2',
            consentStatus: 'pending',
            consentRecordedAt: null,
            startedAt: null,
            completedAt: null
          },
          progress: {
            totalCount: 4,
            completedCount: 0,
            percentage: 0,
            isAllCompleted: false,
            currentQuestionnaireNumber: null,
            questionnaires: []
          }
        });
      }
      return makeFetchResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<ParticipantAccessPage />} />
              <Route path="/participant/:token" element={<WelcomePage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const emailInput = screen.getByLabelText(/Email Address/i);
    await userEvent.type(emailInput, 'student@example.com');
    await userEvent.click(screen.getByRole('button', { name: /Enter Portal/i }));

    expect(await screen.findByText(/Welcome to the MMUST DCBT Research Portal/i)).toBeInTheDocument();
  });

  it('renders welcome page with consent requirement before starting', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return makeFetchResponse(null, false);
      if (url.includes('/participant/test-tok')) {
        return makeFetchResponse({
          portal: samplePortal,
          participant: {
            participantCode: 'MMUST-7KQ9P2',
            consentStatus: 'pending',
            consentRecordedAt: null,
            startedAt: null,
            completedAt: null
          },
          progress: {
            totalCount: 4,
            completedCount: 0,
            percentage: 0,
            isAllCompleted: false,
            currentQuestionnaireNumber: null,
            questionnaires: [
              { sequenceNumber: 1, title: 'Baseline Questionnaire', description: '', instructions: '', estimatedMinutes: 10, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 2, title: 'Anxiety and Depression Questionnaire', description: '', instructions: '', estimatedMinutes: 10, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 3, title: 'Questionnaire 3', description: '', instructions: '', estimatedMinutes: 8, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 4, title: 'Questionnaire 4', description: '', instructions: '', estimatedMinutes: 7, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null }
            ]
          }
        });
      }
      return makeFetchResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/participant/test-tok']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/participant/:token" element={<WelcomePage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Welcome to the MMUST DCBT Research Portal/i)).toBeInTheDocument();
    expect(screen.getByText('MMUST-7KQ9P2')).toBeInTheDocument();
    expect(screen.getByText(/~35 min total/i)).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: /Start Questionnaires/i });
    expect(startBtn).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox'));
    expect(startBtn).toBeEnabled();
    void fetchMock;
  });

  it('displays progress bar, current questionnaire, locked states, and check submission button', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return makeFetchResponse(null, false);
      if (url.includes('/check-submission')) {
        return makeFetchResponse({
          verified: false,
          statusMessage: 'Verification is still pending.',
          participant: { participantCode: 'MMUST-7KQ9P2', consentStatus: 'consented', completedAt: null },
          progress: {
            totalCount: 4,
            completedCount: 1,
            percentage: 25,
            isAllCompleted: false,
            currentQuestionnaireNumber: 2,
            questionnaires: [
              { sequenceNumber: 1, title: 'Baseline Questionnaire', description: '', instructions: '', estimatedMinutes: 10, allowEmbed: true, status: 'completed', verifiedAt: '2026-12-05T10:00:00Z', formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 2, title: 'Anxiety and Depression Questionnaire', description: 'Screening', instructions: 'Submit form.', estimatedMinutes: 10, allowEmbed: false, status: 'current', verifiedAt: null, formLinks: { directUrl: 'https://docs.google.com/forms/d/e/test/viewform', embedUrl: null }, participantCodeQuestion: 'Participant Reference Code' },
              { sequenceNumber: 3, title: 'Questionnaire 3', description: '', instructions: '', estimatedMinutes: 8, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 4, title: 'Questionnaire 4', description: '', instructions: '', estimatedMinutes: 7, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null }
            ]
          }
        });
      }
      if (url.includes('/participant/test-tok')) {
        return makeFetchResponse({
          portal: samplePortal,
          participant: {
            participantCode: 'MMUST-7KQ9P2',
            consentStatus: 'consented',
            consentRecordedAt: '2026-12-05T09:50:00Z',
            startedAt: '2026-12-05T09:50:00Z',
            completedAt: null
          },
          progress: {
            totalCount: 4,
            completedCount: 1,
            percentage: 25,
            isAllCompleted: false,
            currentQuestionnaireNumber: 2,
            questionnaires: [
              { sequenceNumber: 1, title: 'Baseline Questionnaire', description: '', instructions: '', estimatedMinutes: 10, allowEmbed: true, status: 'completed', verifiedAt: '2026-12-05T10:00:00Z', formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 2, title: 'Anxiety and Depression Questionnaire', description: 'Screening', instructions: 'Submit form.', estimatedMinutes: 10, allowEmbed: false, status: 'current', verifiedAt: null, formLinks: { directUrl: 'https://docs.google.com/forms/d/e/test/viewform', embedUrl: null }, participantCodeQuestion: 'Participant Reference Code' },
              { sequenceNumber: 3, title: 'Questionnaire 3', description: '', instructions: '', estimatedMinutes: 8, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null },
              { sequenceNumber: 4, title: 'Questionnaire 4', description: '', instructions: '', estimatedMinutes: 7, allowEmbed: true, status: 'locked', verifiedAt: null, formLinks: null, participantCodeQuestion: null }
            ]
          }
        });
      }
      return makeFetchResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/participant/test-tok/questionnaire']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/participant/:token/questionnaire" element={<QuestionnairePage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Questionnaire 2 of 4')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Anxiety and Depression Questionnaire' })).toBeInTheDocument();

    const checkBtn = screen.getByRole('button', { name: /Check submission status/i });
    await userEvent.click(checkBtn);
    await waitFor(() => {
      expect(screen.getByText(/Verification is still pending/i)).toBeInTheDocument();
    });
  });

  it('displays completion screen when all 4 questionnaires are verified', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/auth/me')) return makeFetchResponse(null, false);
      return makeFetchResponse({
        portal: samplePortal,
        participant: {
          participantCode: 'MMUST-7KQ9P2',
          consentStatus: 'consented',
          consentRecordedAt: '2026-12-05T09:50:00Z',
          startedAt: '2026-12-05T09:50:00Z',
          completedAt: '2026-12-05T10:30:00Z'
        },
        progress: {
          totalCount: 4,
          completedCount: 4,
          percentage: 100,
          isAllCompleted: true,
          currentQuestionnaireNumber: null,
          questionnaires: []
        }
      });
    });

    render(
      <MemoryRouter initialEntries={['/participant/test-tok/completed']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/participant/:token/completed" element={<CompletedPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Thank you for participating in the MMUST DCBT research questionnaire process/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/All Questionnaires Verified/i)).toBeInTheDocument();
  });
});
