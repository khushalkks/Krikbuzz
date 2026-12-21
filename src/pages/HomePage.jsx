import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Layers,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { CricketNewsSection } from '../components/home/CricketNewsSection';
import { HeroMatchSection } from '../components/home/HeroMatchSection';
import { QuickPredictionsBanner } from '../components/home/QuickPredictionsBanner';
import { ROUTES } from '../constants/routes';
import { useHomeData } from '../hooks/useHomeData';
import { DESIGN_TOKENS } from '../styles/designTokens';

const PLATFORM_PILLARS = [
  {
    title: 'Live Scores Hub',
    subtitle: 'Format-filtered live & upcoming fixtures',
    description:
      'Track T20I, ODI, and Test contests simultaneously with real-time run rates and stadium status.',
    path: ROUTES.LIVE,
    icon: Radio,
    tint: 'rose',
    iconClass: 'bg-rose-100 text-rose-600',
    cta: 'Open Live Hub',
  },
  {
    title: 'Match Centre',
    subtitle: 'Scorecard, Commentary & Recharts Telemetry',
    description:
      'Dive into full batting/bowling tables, ball-by-ball commentary, and live over momentum graphs.',
    path: ROUTES.MATCH_CENTRE_DEFAULT,
    icon: Activity,
    tint: 'sky',
    iconClass: 'bg-sky-100 text-sky-600',
    cta: 'Inspect Match Centre',
  },
  {
    title: 'Over Predictions',
    subtitle: '0-5, 6-10 & 11+ live run forecasting',
    description:
      'Lock your next-over prediction before the bowler’s run-up, watch lock states, and earn points.',
    path: ROUTES.PREDICTIONS,
    icon: Target,
    tint: 'emerald',
    iconClass: 'bg-emerald-100 text-emerald-700',
    cta: 'Enter Arena',
  },
  {
    title: 'Global Leaderboard',
    subtitle: 'Top 3 Podium & Accuracy Rankings',
    description:
      'Compare forecast accuracy, active win streaks, and seasonal points against top cricket minds.',
    path: ROUTES.LEADERBOARD,
    icon: Trophy,
    tint: 'amber',
    iconClass: 'bg-amber-100 text-amber-700',
    cta: 'View Standings',
  },
  {
    title: 'Live Fan Zone',
    subtitle: 'Real-time stadium chat & fan reactions',
    description:
      'Join 2,400+ active supporters reacting ball-by-ball with team tags and timestamped banter.',
    path: ROUTES.FAN_ZONE,
    icon: MessageSquare,
    tint: 'rose',
    iconClass: 'bg-pink-100 text-pink-600',
    cta: 'Join Fan Chat',
  },
  {
    title: 'Ask Krikbuzz AI',
    subtitle: 'Conversational tactical cricket analyst',
    description:
      'Ask match-specific strategy, pitch, dew, and matchup questions with curated quick prompts.',
    path: ROUTES.ASK_AI,
    icon: Sparkles,
    tint: 'violet',
    iconClass: 'bg-violet-100 text-violet-700',
    cta: 'Launch AI Studio',
  },
];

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

export function HomePage({ searchQuery = '' }) {
  const { featured, news, predictionHighlight } = useHomeData();

  return (
    <div className="space-y-10">
      {/* 1. Production Landing Hero describing the project */}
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

          {/* Right visual summary card */}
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
                  <UserCheck className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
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

      {/* 2. Dedicated Feature Directory (One Feature Per Page) */}
      <section aria-labelledby="features-directory-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#0284C7]">
              Modular Experience
            </p>
            <h2
              id="features-directory-heading"
              className="font-display text-2xl font-bold text-[#0F172A]"
            >
              One Feature,{' '}
              <span className="editorial-italic text-3xl text-[#16A34A]">
                One Dedicated Page
              </span>
            </h2>
          </div>
          <p className="text-xs text-[#475569]">
            Select any module below to open its focused workspace
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_PILLARS.map((pillar, index) => {
            const Icon = pillar.icon;
            return (
              <motion.div
                key={pillar.path}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  delay: index * 0.05,
                  ease: DESIGN_TOKENS.motion.easeOut,
                }}
              >
                <Link to={pillar.path} className="group block h-full">
                  <Card
                    hoverable
                    tint={pillar.tint}
                    className="flex h-full flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${pillar.iconClass}`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <span className="editorial-italic text-sm text-[#64748B]">
                          Module 0{index + 1}
                        </span>
                      </div>
                      <h3 className="mt-4 font-display text-lg font-bold text-[#0F172A]">
                        {pillar.title}
                      </h3>
                      <p className="text-xs font-semibold text-[#475569]">
                        {pillar.subtitle}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                        {pillar.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-[#0F172A] group-hover:text-[#16A34A]">
                      <span>{pillar.cta}</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. Featured Live Match Preview */}
      <HeroMatchSection
        match={featured.data}
        isLoading={featured.isLoading}
        error={featured.error}
        onRetry={featured.refetch}
      />

      {/* 4. Predictions Quick Entry */}
      <QuickPredictionsBanner
        highlight={predictionHighlight.data}
        isLoading={predictionHighlight.isLoading}
      />

      {/* 5. Latest Editorial Dispatches */}
      <CricketNewsSection
        articles={news.data}
        isLoading={news.isLoading}
        error={news.error}
        onRetry={news.refetch}
        searchQuery={searchQuery}
      />
    </div>
  );
}
