const TINT_CLASSES = {
  white: 'bg-white/90 backdrop-blur-md border-slate-200/85',
  emerald:
    'bg-gradient-to-br from-emerald-50/85 via-white/95 to-teal-50/45 border-emerald-200/80',
  violet:
    'bg-gradient-to-br from-violet-50/85 via-white/95 to-fuchsia-50/40 border-violet-200/80',
  sky: 'bg-gradient-to-br from-sky-50/85 via-white/95 to-cyan-50/45 border-sky-200/80',
  amber:
    'bg-gradient-to-br from-amber-50/85 via-white/95 to-orange-50/40 border-amber-200/80',
  rose: 'bg-gradient-to-br from-rose-50/85 via-white/95 to-pink-50/40 border-rose-200/80',
};

export function Card({
  children,
  className = '',
  hoverable = false,
  tint = 'white',
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={`rounded-2xl border shadow-soft ${TINT_CLASSES[tint] || TINT_CLASSES.white} ${
        hoverable
          ? 'transition-all duration-300 hover:-translate-y-1 hover:shadow-prism hover:border-slate-300/90'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
