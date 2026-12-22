import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';

export function ErrorState({
  title = 'Unable to load broadcast feed',
  message = 'Something interrupted the data stream. Please retry.',
  onRetry,
}) {
  return (
    <Card
      role="alert"
      tint="rose"
      className="flex flex-col items-center justify-center px-6 py-8 text-center"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-200 bg-rose-100 text-rose-600">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-[#0F172A]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-sm text-[#475569]">{message}</p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="mt-4"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry Feed
        </Button>
      )}
    </Card>
  );
}
