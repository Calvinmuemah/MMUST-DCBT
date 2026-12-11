import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { ToastProvider } from './components/common/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DashboardPage } from './pages/admin/DashboardPage';
import { EmailCampaignsPage } from './pages/admin/EmailCampaignsPage';
import { LoginPage } from './pages/admin/LoginPage';
import { ParticipantsPage } from './pages/admin/ParticipantsPage';
import { QuestionnairesPage } from './pages/admin/QuestionnairesPage';
import { ReportsPage } from './pages/admin/ReportsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { CompletedPage } from './pages/participant/CompletedPage';
import { ParticipantAccessPage } from './pages/participant/ParticipantAccessPage';
import { QuestionnairePage } from './pages/participant/QuestionnairePage';
import { WelcomePage } from './pages/participant/WelcomePage';

function RequireAdminRoute({ children }: { children: React.ReactNode }) {
  const { admin, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <LoadingSpinner label="Checking administrator session..." />
      </div>
    );
  }
  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ParticipantAccessPage />} />

      {/* Participant Portal */}
      <Route path="/participant/:token" element={<WelcomePage />} />
      <Route path="/participant/:token/questionnaire" element={<QuestionnairePage />} />
      <Route path="/participant/:token/completed" element={<CompletedPage />} />

      {/* Admin Dashboard */}
      <Route path="/admin/login" element={<LoginPage />} />
      <Route
        path="/admin/dashboard"
        element={
          <RequireAdminRoute>
            <DashboardPage />
          </RequireAdminRoute>
        }
      />
      <Route
        path="/admin/participants"
        element={
          <RequireAdminRoute>
            <ParticipantsPage />
          </RequireAdminRoute>
        }
      />
      <Route
        path="/admin/email-campaigns"
        element={
          <RequireAdminRoute>
            <EmailCampaignsPage />
          </RequireAdminRoute>
        }
      />
      <Route
        path="/admin/questionnaires"
        element={
          <RequireAdminRoute>
            <QuestionnairesPage />
          </RequireAdminRoute>
        }
      />
      <Route
        path="/admin/reports"
        element={
          <RequireAdminRoute>
            <ReportsPage />
          </RequireAdminRoute>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <RequireAdminRoute>
            <SettingsPage />
          </RequireAdminRoute>
        }
      />
      <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

const routerBasename = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '') || '/';

export function App() {
  return (
    <BrowserRouter basename={routerBasename}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
