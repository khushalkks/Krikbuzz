const FLAG_STYLES = {
  IN: 'linear-gradient(135deg, #F97316 0%, #0284C7 55%, #16A34A 100%)',
  AU: 'linear-gradient(135deg, #1D4ED8 0%, #EAB308 100%)',
  GB: 'linear-gradient(135deg, #1E3A8A 0%, #E11D48 100%)',
  ZA: 'linear-gradient(135deg, #15803D 0%, #EAB308 55%, #DC2626 100%)',
  PK: 'linear-gradient(135deg, #15803D 0%, #0D9488 100%)',
  NZ: 'linear-gradient(135deg, #1E293B 0%, #475569 100%)',
  WI: 'linear-gradient(135deg, #881337 0%, #D97706 100%)',
  LK: 'linear-gradient(135deg, #1D4ED8 0%, #D97706 100%)',
  AF: 'linear-gradient(135deg, #0284C7 0%, #16A34A 100%)',
  BD: 'linear-gradient(135deg, #047857 0%, #E11D48 100%)',
  MI: 'linear-gradient(135deg, #0284C7 0%, #2563EB 100%)',
  CSK: 'linear-gradient(135deg, #F59E0B 0%, #EA580C 100%)',
};

export function TeamFlag({ flagCode, code, size = 'md' }) {
  const bg =
    FLAG_STYLES[flagCode] ||
    'linear-gradient(135deg, #334155 0%, #0F172A 100%)';

  const sizeClasses = {
    sm: 'h-7 w-7 text-[10px] rounded-lg',
    md: 'h-9 w-9 text-xs rounded-xl',
    lg: 'h-12 w-12 text-sm rounded-2xl',
  };

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-white/70 font-display font-bold shadow-sm ${sizeClasses[size] || sizeClasses.md}`}
      style={{ background: bg }}
      aria-hidden="true"
    >
      <span className="absolute inset-0 bg-slate-900/15" />
      <span className="relative z-10 tracking-tight text-white drop-shadow">
        {code?.slice(0, 3)}
      </span>
    </div>
  );
}
