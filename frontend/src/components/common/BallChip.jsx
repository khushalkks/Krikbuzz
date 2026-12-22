export function BallChip({ value, size = 'md' }) {
  const normalized = String(value).toUpperCase();

  let tone = 'bg-slate-100 text-slate-700 border-slate-200';
  if (normalized === 'W') {
    tone = 'bg-rose-50 text-rose-700 border-rose-300 font-bold';
  } else if (normalized === '6') {
    tone = 'bg-violet-50 text-violet-700 border-violet-300 font-bold';
  } else if (normalized === '4') {
    tone = 'bg-emerald-50 text-emerald-700 border-emerald-300 font-bold';
  } else if (normalized === '0' || normalized === '•') {
    tone = 'bg-slate-50 text-slate-400 border-slate-200';
  }

  const sizeClass =
    size === 'sm' ? 'h-6 w-6 text-[11px]' : 'h-8 w-8 text-xs';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border font-mono tabular-nums ${sizeClass} ${tone}`}
      title={`Ball outcome: ${normalized === 'W' ? 'Wicket' : `${normalized} runs`}`}
    >
      {normalized}
    </span>
  );
}
