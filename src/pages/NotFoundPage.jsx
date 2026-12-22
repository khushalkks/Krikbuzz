import { Compass } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ROUTES } from '../constants/routes';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card tint="sky" className="p-8 text-center space-y-4">
        <Badge variant="ocean">404 • Out of Bounds</Badge>
        <h1 className="font-display text-3xl font-extrabold text-[#0F172A]">
          Page Not{' '}
          <span className="editorial-italic text-4xl text-[#0284C7]">
            Found
          </span>
        </h1>
        <p className="text-sm text-[#475569]">
          The match link or route you requested does not exist in Krikbuzz
          Live.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Button to={ROUTES.HOME} variant="primary" size="md">
            <Compass className="h-4 w-4" aria-hidden="true" />
            Return to Overview
          </Button>
          <Button to={ROUTES.LIVE} variant="outline" size="md">
            View Live Scores
          </Button>
        </div>
      </Card>
    </div>
  );
}
