import { Activity, CloudSun, ShieldCheck } from 'lucide-react';
import { Card } from '../common/Card';

function formatPartnershipLabel(partnership, homeCode, awayCode) {
  if (!partnership) {
    return `${homeCode} vs ${awayCode}`;
  }
  if (typeof partnership === 'string') {
    return partnership;
  }
  if (typeof partnership === 'object') {
    const runs = partnership.runs ?? 0;
    const balls = partnership.balls ?? 0;
    return `${runs} (${balls} balls)`;
  }
  return `${homeCode} vs ${awayCode}`;
}

export function OverviewTab({ match, details }) {
  const partnershipLabel = formatPartnershipLabel(
    match.partnership,
    match.homeTeam.code,
    match.awayTeam.code
  );

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card tint="emerald" className="p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#16A34A]">
          <Activity className="h-4 w-4" aria-hidden="true" />
          Partnership & Momentum
        </div>
        <p className="font-display text-xl font-bold text-[#0F172A]">
          {partnershipLabel}
        </p>
        <p className="text-sm text-[#475569]">{details.momentumSummary}</p>
      </Card>

      <Card tint="sky" className="p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0284C7]">
          <CloudSun className="h-4 w-4" aria-hidden="true" />
          Pitch & Venue
        </div>
        <p className="text-sm font-semibold text-[#0F172A]">
          {details.weather}
        </p>
        <p className="text-sm text-[#475569]">{details.pitchReport}</p>
      </Card>

      <Card tint="violet" className="p-5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Match Officials & Toss
        </div>
        <p className="text-sm font-semibold text-[#0F172A]">{match.toss}</p>
        <p className="text-sm text-[#475569]">Umpires: {details.umpires}</p>
      </Card>
    </div>
  );
}
