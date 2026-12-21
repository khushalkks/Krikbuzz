import { Link } from 'react-router-dom';

const VARIANT_CLASSES = {
  primary:
    'bg-[#22C55E] text-[#04120A] hover:bg-[#16A34A] shadow-glowPrimary font-semibold border border-[#22C55E]/50',
  secondary:
    'bg-[#8B5CF6] text-white hover:bg-[#7C3AED] shadow-glowSecondary font-semibold border border-[#8B5CF6]/50',
  outline:
    'bg-[#111B2B]/80 text-[#F8FAFC] hover:bg-[#17243A] border border-slate-700/80 hover:border-slate-500/70 font-medium',
  ghost:
    'bg-transparent text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-slate-800/60 border border-transparent font-medium',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-5 py-3 text-sm rounded-xl gap-2.5',
};

export function Button({
  children,
  to,
  href,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) {
  const classes = `inline-flex items-center justify-center transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`;

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
