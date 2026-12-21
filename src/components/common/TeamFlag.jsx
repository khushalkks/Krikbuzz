const FLAG_STYLES = {
  IN: { bg: 'linear-gradient(180deg, #FF9933 0%, #FF9933 33%, #FFFFFF 33%, #FFFFFF 66%, #138808 66%, #138808 100%)', text: '#0F172A' },
  AU: { bg: 'linear-gradient(135deg, #00008B 0%, #1E3A8A 65%, #FACC15 100%)', text: '#F8FAFC' },
  GB: { bg: 'linear-gradient(135deg, #012169 0%, #FFFFFF 50%, #C8102E 100%)', text: '#F8FAFC' },
  ZA: { bg: 'linear-gradient(135deg, #007A4D 0%, #FFB612 50%, #DE3831 100%)', text: '#F8FAFC' },
  PK: { bg: 'linear-gradient(90deg, #FFFFFF 0%, #FFFFFF 28%, #01411C 28%, #01411C 100%)', text: '#F8FAFC' },
  NZ: { bg: 'linear-gradient(135deg, #0F172A 0%, #1E293B 60%, #DC2626 100%)', text: '#F8FAFC' },
  WI: { bg: 'linear-gradient(135deg, #7B002C 0%, #991B1B 65%, #FACC15 100%)', text: '#F8FAFC' },
  LK: { bg: 'linear-gradient(135deg, #8D153A 0%, #FFBE29 65%, #00534E 100%)', text: '#F8FAFC' },
  AF: { bg: 'linear-gradient(90deg, #111827 0%, #111827 33%, #DC2626 33%, #DC2626 66%, #16A34A 66%, #16A34A 100%)', text: '#F8FAFC' },
  BD: { bg: 'radial-gradient(circle, #F42A41 34%, #006A4E 35%)', text: '#F8FAFC' },
  MI: { bg: 'linear-gradient(135deg, #004BA0 0%, #0EA5E9 100%)', text: '#F8FAFC' },
  CSK: { bg: 'linear-gradient(135deg, #F59E0B 0%, #FACC15 100%)', text: '#0F172A' },
};

export function TeamFlag({ flagCode, code, size = 'md' }) {
  const style = FLAG_STYLES[flagCode] || {
    bg: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
    text: '#F8FAFC',
  };

  const sizeClasses = {
    sm: 'h-7 w-7 text-[10px] rounded-lg',
    md: 'h-9 w-9 text-xs rounded-xl',
    lg: 'h-12 w-12 text-sm rounded-2xl',
  };

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-white/15 font-display font-bold shadow-sm ${sizeClasses[size] || sizeClasses.md}`}
      style={{ background: style.bg }}
      aria-hidden="true"
    >
      <span className="absolute inset-0 bg-slate-950/35" />
      <span className="relative z-10 tracking-tight text-white drop-shadow">
        {code?.slice(0, 3)}
      </span>
    </div>
  );
}
