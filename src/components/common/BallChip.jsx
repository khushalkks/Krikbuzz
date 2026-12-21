export function BallChip({ value, size = 'md' }) {
  const normalized = String(value).toUpperCase();

  let tone = 'bg-slate-800/90 text-[#F8FAFC] border-slate-700';
  if (normalized === 'W') {
    tone = 'bg-red-500/20 text-red-400 border-red-500/50 font-bold';
  } else if (normalized === '6') {
    tone = 'bg-[#8B5CF6]/25 text-[#DDD6FE] border-[#8B5CF6]/60 font-bold';
  } else if (normalized === '4') {
    tone = 'bg-[#22C55E]/20 text-[#22C55E] border-[#22C55E]/55 font-bold';
  } else if (normalized === '0' || normalized === '•') {
    tone = 'bg-slate-900/90 text-[#94A3B8] border-slate-800';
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
