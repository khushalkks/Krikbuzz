import { Inbox } from 'lucide-react';
import { Card } from './Card';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'Check back soon for live updates.',
  action = null,
}) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-[#475569]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-[#0F172A]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-sm text-[#475569]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
