import { ArrowLeft, Layers } from 'lucide-react';
import { ROUTES } from '../constants/routes';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';

export function StagePlaceholderPage({ title, description, stageLabel = 'Stage 2 Module' }) {
  return (
    <div className="mx-auto max-w-2xl py-8">
      <Card className="p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]">
          <Layers className="h-6 w-6" aria-hidden="true" />
        </div>
        <Badge variant="secondary" className="mb-3">
          {stageLabel}
        </Badge>
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          {title}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#94A3B8]">
          {description}
        </p>
        <div className="mt-6 flex justify-center">
          <Button to={ROUTES.HOME} variant="primary" size="md">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Broadcast Home
          </Button>
        </div>
      </Card>
    </div>
  );
}
