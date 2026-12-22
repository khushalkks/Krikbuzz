import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Layers,
  Radio,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Card } from '../common/Card';

const ARCHITECTURE_STEPS = [
  {
    step: '01',
    title: 'Stream Live Telemetry',
    detail:
      'Ball-by-ball scorecards, win probability swings, and WebSocket-ready feed synchronization.',
    tone: 'text-[#16A34A] bg-emerald-50 border-emerald-200',
  },
  {
    step: '02',
    title: 'Forecast Every Over',
    detail:
      'Interactive 0-5, 6-10, and 11+ run predictions with timed locking states and instant scoring.',
    tone: 'text-[#0284C7] bg-sky-50 border-sky-200',
  },
  {
    step: '03',
    title: 'Debate With Fans & AI',
    detail:
      'Combine live stadium chat energy with data-backed tactical briefings inside Ask Krikbuzz AI.',
    tone: 'text-[#7C3AED] bg-violet-50 border-violet-200',
  },
];

export function LandingHero() {
  return (
    <motion.section
      aria-labelledby="landing-hero-title"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: DESIGN_TOKENS.motion.easeOut }}
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white via-sky-50/60 to-violet-50/70 p-6 shadow-elevated sm:p-9 lg:p-11"
    >
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">Project Overview</Badge>
            <Badge variant="secondary">AI + Fan Predictions</Badge>
            <Badge variant="ocean">Daylight Studio UI</Badge>
          </div>

          <h1
            id="landing-hero-title"
            className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl lg:leading-[1.12]"
          >
            Where Every Delivery Sparks{' '}
            <span className="editorial-italic bg-gradient-to-r from-[#16A34A] via-[#0284C7] to-[#7C3AED] bg-clip-text text-transparent text-4xl sm:text-5xl lg:text-6xl">
              Live Strategy & Fan Play
            </span>
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-[#475569] sm:text-base">
            <strong className="text-[#0F172A]">Krikbuzz Live</strong> is a
            modern real-time cricket broadcast platform built to unify{' '}
            <em className="font-medium text-[#0F172A]">
              ball-by-ball match telemetry
            </em>
            ,{' '}
            <em className="font-medium text-[#0F172A]">
              next-over fan predictions
            </em>
            ,{' '}
            <em className="font-medium text-[#0F172A]">
              AI-powered tactical analysis
            </em>
            , and{' '}
            <em className="font-medium text-[#0F172A]">
              live stadium conversations
            </em>{' '}
            — each organized on its own dedicated, distraction-free page.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button to={ROUTES.LIVE} variant="primary" size="lg">
              <Radio className="h-4 w-4" aria-hidden="true" />
              Explore Live Scores
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button to={ROUTES.MATCH_CENTRE_DEFAULT} variant="ocean" size="lg">
              <Activity className="h-4 w-4" aria-hidden="true" />
              Open Match Centre
            </Button>
            <Button to={ROUTES.ASK_AI} variant="outline" size="lg">
              <Sparkles className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
              Try Ask AI
            </Button>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <Card className="p-5 border-slate-200/90 bg-white/95 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                <Layers className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                How Krikbuzz Live Works
              </span>
              <span className="editorial-italic text-sm text-[#16A34A]">
                3-Step Flow
              </span>
            </div>

            <div className="space-y-2.5">
              {ARCHITECTURE_STEPS.map((item) => (
                <div
                  key={item.step}
                  className={`rounded-2xl border p-3.5 ${item.tone}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold">
                      {item.step}
                    </span>
                    <h2 className="font-display text-sm font-bold text-[#0F172A]">
                      {item.title}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200/80 pt-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#475569]">
                <UserCheck
                  className="h-4 w-4 text-[#16A34A]"
                  aria-hidden="true"
                />
                Dedicated Page Per Feature
              </span>
              <Link
                to={ROUTES.PROFILE}
                className="font-bold text-[#0284C7] hover:underline"
              >
                View Player Profile →
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </motion.section>
  );
}
