import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Card } from '../common/Card';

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

export function FeatureDirectory() {
  return (
    <section
      aria-labelledby="features-directory-heading"
      className="space-y-4"
    >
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
  );
}
