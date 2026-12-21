export function LoadingSkeleton({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-slate-200/80 ${className}`}
      aria-hidden="true"
    />
  );
}

export function MatchCardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-soft">
      <div className="flex items-center justify-between">
        <LoadingSkeleton className="h-4 w-32" />
        <LoadingSkeleton className="h-5 w-14 rounded-full" />
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LoadingSkeleton className="h-9 w-9 rounded-xl" />
            <LoadingSkeleton className="h-4 w-24" />
          </div>
          <LoadingSkeleton className="h-5 w-20" />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LoadingSkeleton className="h-9 w-9 rounded-xl" />
            <LoadingSkeleton className="h-4 w-24" />
          </div>
          <LoadingSkeleton className="h-5 w-20" />
        </div>
      </div>
      <LoadingSkeleton className="h-4 w-3/4" />
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 shadow-soft">
      <div className="flex items-center justify-between">
        <LoadingSkeleton className="h-6 w-56" />
        <LoadingSkeleton className="h-6 w-24 rounded-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <LoadingSkeleton className="h-32 lg:col-span-2" />
        <LoadingSkeleton className="h-32" />
      </div>
      <LoadingSkeleton className="h-12 w-full" />
    </div>
  );
}
