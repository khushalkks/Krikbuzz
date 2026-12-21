export function Badge({
  children,
  variant = 'neutral',
  pulse = false,
  className = '',
}) {
  const variants = {
    live: 'bg-red-500/15 text-red-400 border-red-500/35',
    primary: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35',
    secondary: 'bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/35',
    warning: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    neutral: 'bg-slate-800/80 text-[#94A3B8] border-slate-700/70',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${variants[variant] || variants.neutral} ${className}`}
    >
      {pulse && (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
        </span>
      )}
      {children}
    </span>
  );
}
