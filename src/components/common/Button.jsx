import { Link } from 'react-router-dom';

const VARIANT_CLASSES = {
  primary:
    'bg-[#16A34A] text-white hover:bg-[#15803D] shadow-glowEmerald font-semibold border border-[#16A34A]',
  secondary:
    'bg-[#7C3AED] text-white hover:bg-[#6D28D9] shadow-glowViolet font-semibold border border-[#7C3AED]',
  ocean:
    'bg-[#0284C7] text-white hover:bg-[#0369A1] shadow-sm font-semibold border border-[#0284C7]',
  outline:
    'bg-white text-[#0F172A] hover:bg-slate-50 border border-slate-200 hover:border-slate-300 font-medium shadow-sm',
  ghost:
    'bg-transparent text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 border border-transparent font-medium',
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
