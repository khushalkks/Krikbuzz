export function Badge({
  children,
  variant = 'neutral',
  pulse = false,
  className = '',
}) {
  const variants = {
    live: 'bg-rose-50 text-rose-700 border-rose-200',
    primary: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    secondary: 'bg-violet-50 text-violet-700 border-violet-200',
    ocean: 'bg-sky-50 text-sky-700 border-sky-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    neutral: 'bg-slate-100 text-slate-600 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${variants[variant] || variants.neutral} ${className}`}
    >
      {pulse && (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
        </span>
      )}
      {children}
    </span>
  );
}
