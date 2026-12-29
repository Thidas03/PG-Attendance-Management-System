const STATUS_STYLES = {
  PRESENT: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ABSENT: 'bg-red-100 text-red-800 border-red-200',
  HALF_DAY: 'bg-teal-100 text-teal-800 border-teal-200',
  LEAVE: 'bg-blue-100 text-blue-800 border-blue-200',
  HOLIDAY: 'bg-purple-100 text-purple-800 border-purple-200',
  WEEKLY_OFF: 'bg-slate-100 text-slate-700 border-slate-200',
  MISSING_TIME_ENTRY: 'bg-amber-100 text-amber-800 border-amber-200',
  ALLOCATED_ELSEWHERE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  NOT_RECORDED: 'bg-slate-50 text-slate-400 border-slate-200',
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  INACTIVE: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = String(status || '').replace(/_/g, ' ');
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {label}
    </span>
  );
}
