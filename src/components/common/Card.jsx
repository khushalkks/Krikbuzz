const TINT_CLASSES = {
  white: 'bg-white border-slate-200/90',
  emerald: 'bg-gradient-to-br from-emerald-50/70 via-white to-white border-emerald-200/80',
  violet: 'bg-gradient-to-br from-violet-50/70 via-white to-white border-violet-200/80',
  sky: 'bg-gradient-to-br from-sky-50/70 via-white to-white border-sky-200/80',
  amber: 'bg-gradient-to-br from-amber-50/70 via-white to-white border-amber-200/80',
  rose: 'bg-gradient-to-br from-rose-50/70 via-white to-white border-rose-200/80',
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
          ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated hover:border-slate-300'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
