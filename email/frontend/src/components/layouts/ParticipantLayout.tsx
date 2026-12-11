import React from 'react';

export function ParticipantLayout({
  portalTitle = 'MMUST DCBT Research Portal',
  institution = 'Masinde Muliro University of Science and Technology (MMUST), Kenya',
  participantCode,
  children
}: {
  portalTitle?: string;
  institution?: string;
  participantCode?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex w-full flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
              {portalTitle}
            </h1>
            <p className="text-xs text-slate-500">{institution}</p>
          </div>
          {participantCode && (
            <div className="flex items-center justify-between gap-2 self-start rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 sm:block sm:self-auto sm:text-right">
              <span className="text-[11px] font-medium uppercase tracking-wide text-brand-800 sm:block">
                Reference Code
              </span>
              <span className="font-mono text-sm font-bold text-brand-900">{participantCode}</span>
            </div>
          )}
        </div>
      </header>

      <main className="w-full flex-1 px-3 py-4 sm:px-4 sm:py-5">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-3 text-center text-xs text-slate-500">
        <div className="w-full px-3 sm:px-4">
          MMUST DCBT Research Study · Confidential Participant Portal
        </div>
      </footer>
    </div>
  );
}
