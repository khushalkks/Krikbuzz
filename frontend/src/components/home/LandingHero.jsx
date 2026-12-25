import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Layers,
  Radio,
  Sparkles,
  Target,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { TiltCard3D } from '../common/TiltCard3D';

const ARCHITECTURE_STEPS = [
  {
    step: '01',
    title: 'Live Ball Telemetry',
    detail: 'Sportmonks & demo ball loop streamed under 1s over /ws.',
    tone: 'text-[#15803D] bg-emerald-50/90 border-emerald-200/90',
  },
  {
    step: '02',
    title: 'Over Predictions',
    detail: 'Lock 0-5, 6-10, or 11+ forecasts for +10 / +3 live points.',
    tone: 'text-[#0369A1] bg-sky-50/90 border-sky-200/90',
  },
  {
    step: '03',
    title: 'Fans & Gemini AI',
    detail: 'Moderated stadium chat & stats-grounded Ask the Match.',
    tone: 'text-[#6D28D9] bg-violet-50/90 border-violet-200/90',
  },
];

export function LandingHero() {
  return (
    <motion.section
      aria-labelledby="landing-hero-title"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: DESIGN_TOKENS.motion.easeOut }}
      className="relative overflow-hidden rounded-[2rem] border border-slate-200/90 bg-gradient-to-br from-white via-[#F0F9FF]/75 to-[#F5F3FF]/85 p-6 shadow-prism sm:p-9 lg:p-11"
    >
      {/* Ambient pastel studio glow */}
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-200/35 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-sky-200/35 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">Daylight Broadcast Studio</Badge>
            <Badge variant="secondary">Gemini AI Grounded</Badge>
            <Badge variant="ocean">Real-Time WebSocket Hub</Badge>
          </div>

          <h1
            id="landing-hero-title"
            className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl lg:leading-[1.1]"
          >
            Where Every Delivery Sparks{' '}
            <span className="editorial-italic bg-gradient-to-r from-[#16A34A] via-[#0284C7] to-[#7C3AED] bg-clip-text text-transparent text-4xl sm:text-5xl lg:text-6xl">
              Live Strategy &amp; Fan Play
            </span>
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-[#475569] sm:text-base">
            <strong className="text-[#0F172A]">Krikbuzz Live</strong> unifies{' '}
            <em className="font-medium text-[#0F172A]">
              sub-second ball telemetry
            </em>
            ,{' '}
            <em className="font-medium text-[#0F172A]">
              next-over fan predictions
            </em>
            ,{' '}
            <em className="font-medium text-[#0F172A]">
              AI-powered tactical intelligence
            </em>
            , and{' '}
            <em className="font-medium text-[#0F172A]">
              moderated stadium chat
            </em>{' '}
            in a crisp, daylight studio interface.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              to={ROUTES.LIVE}
              variant="primary"
              size="lg"
              className="rounded-full bg-gradient-to-r from-[#16A34A] to-[#0D9488] shadow-glowEmerald hover:brightness-105"
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              Explore Live Scores
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              to={ROUTES.MATCH_CENTRE_DEFAULT}
              variant="ocean"
              size="lg"
              className="rounded-full"
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              Open Match Centre
            </Button>
            <Button
              to={ROUTES.ASK_AI}
              variant="outline"
              size="lg"
              className="rounded-full bg-white/85"
            >
              <Sparkles className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
              Try Ask AI
            </Button>
          </div>

          <div className="grid gap-2.5 pt-2 sm:grid-cols-3">
            {ARCHITECTURE_STEPS.map((item) => (
              <div
                key={item.step}
                className={`rounded-2xl border p-3.5 shadow-sm backdrop-blur-sm ${item.tone}`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold">
                    {item.step}
                  </span>
                  <h2 className="font-display text-xs font-bold text-[#0F172A] sm:text-sm">
                    {item.title}
                  </h2>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive 3D Daylight Cricket Stadium Showcase */}
        <div className="lg:col-span-5">
          <TiltCard3D maxTilt={8}>
            <div className="relative rounded-[1.75rem] border border-white/95 bg-white/80 p-3.5 shadow-elevated backdrop-blur-xl">
              <div className="relative overflow-hidden rounded-2xl border border-slate-100 bg-gradient-to-br from-[#F8FAFC] to-[#ECFDF5]">
                <img
                  src="/images/hero-cricket-3d.jpg"
                  alt="3D Isometric Cricket Stadium and Telemetry Ring"
                  className="aspect-square w-full object-cover animate-float-3d"
                />

                {/* Top Floating Live Pill */}
                <div className="animate-float-3d-slow absolute left-3 top-3 flex items-center gap-2 rounded-full border border-emerald-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#15803D] shadow-soft backdrop-blur-md">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#16A34A]" />
                  <span>&lt;1s Real-Time Replay</span>
                </div>

                {/* Bottom Floating Stats Overlay */}
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/90 bg-white/90 px-3.5 py-2.5 shadow-soft backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-sky-100 text-[#0284C7]">
                      <Target className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="leading-tight">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Over Arena
                      </p>
                      <p className="font-mono text-xs font-extrabold text-[#0F172A]">
                        +10 Exact • +3 Next
                      </p>
                    </div>
                  </div>
                  <Link
                    to={ROUTES.PROFILE}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800"
                  >
                    <UserCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Profile</span>
                  </Link>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between px-1.5 text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Layers className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />
                  PWA Offline + Voice AI
                </span>
                <span className="editorial-italic text-sm text-[#16A34A]">
                  Interactive 3D View
                </span>
              </div>
            </div>
          </TiltCard3D>
        </div>
      </div>
    </motion.section>
  );
}
