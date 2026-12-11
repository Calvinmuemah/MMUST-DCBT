export function StatusBadge({
  status
}: {
  status: string;
}) {
  const styles: Record<string, string> = {
    completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    consented: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    sent: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    current: 'bg-amber-50 text-amber-800 border-amber-200',
    sending: 'bg-blue-50 text-blue-800 border-blue-200',
    in_progress: 'bg-blue-50 text-blue-800 border-blue-200',
    pending: 'bg-slate-100 text-slate-700 border-slate-200',
    not_invited: 'bg-slate-100 text-slate-600 border-slate-200',
    not_started: 'bg-slate-100 text-slate-600 border-slate-200',
    draft: 'bg-slate-100 text-slate-700 border-slate-200',
    paused: 'bg-amber-50 text-amber-800 border-amber-200',
    locked: 'bg-slate-100 text-slate-500 border-slate-200',
    failed: 'bg-red-50 text-red-800 border-red-200',
    declined: 'bg-red-50 text-red-800 border-red-200',
    withdrawn: 'bg-red-50 text-red-800 border-red-200'
  };

  const cls = styles[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}
