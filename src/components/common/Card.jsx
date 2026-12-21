export function Card({
  children,
  className = '',
  hoverable = false,
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={`rounded-2xl bg-[#111B2B] border border-slate-800/90 shadow-broadcast ${
        hoverable
          ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-700 hover:bg-[#142033]'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
