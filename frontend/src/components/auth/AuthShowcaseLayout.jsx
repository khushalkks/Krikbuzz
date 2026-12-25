import { motion } from 'framer-motion';
import { Radio, Sparkles, Trophy, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../constants/routes';
import { DESIGN_TOKENS } from '../../styles/designTokens';
import { TiltCard3D } from '../common/TiltCard3D';

export function AuthShowcaseLayout({
  mode = 'login',
  badgeText,
  headingPrefix,
  headingAccent,
  accentClass = 'text-[#16A34A]',
  subtitle,
  children,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: DESIGN_TOKENS.motion.easeOut }}
      className="mx-auto max-w-5xl py-4 sm:py-8"
    >
      <div className="grid overflow-hidden rounded-[2rem] border border-slate-200/90 bg-white/90 shadow-prism backdrop-blur-2xl lg:grid-cols-12">
        {/* Left 3D Visual Studio Panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#ECFDF5] via-[#F0F9FF] to-[#F5F3FF] p-8 lg:col-span-6 lg:flex">
          {/* Ambient pastel light orbs */}
          <div
            className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-emerald-200/40 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-16 -right-12 h-64 w-64 rounded-full bg-violet-200/45 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-white/85 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#15803D] shadow-sm">
              <Radio className="h-3 w-3 animate-pulse text-[#16A34A]" aria-hidden="true" />
              Live Broadcast Arena
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#475569]">
              REAL-TIME TELEMETRY
            </span>
          </div>

          <div className="relative z-10 my-6 flex items-center justify-center">
            <TiltCard3D maxTilt={9}>
              <div className="relative mx-auto max-w-[320px] rounded-3xl border border-white/90 bg-white/70 p-3 shadow-elevated backdrop-blur-xl">
                <img
                  src="/images/auth-trophy-3d.jpg"
                  alt="3D Cricket Championship Trophy and Leather Ball"
                  className="aspect-square w-full rounded-2xl object-cover shadow-inner animate-float-3d"
                />

                {/* Floating 3D telemetry chips */}
                <div className="animate-float-3d-slow absolute -left-5 top-8 rounded-2xl border border-emerald-200/90 bg-white/95 px-3 py-2 shadow-soft backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100 text-[#16A34A]">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="leading-tight">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Next Over
                      </p>
                      <p className="font-mono text-xs font-extrabold text-[#0F172A]">
                        +10 / +3 pts
                      </p>
                    </div>
                  </div>
                </div>

                <div className="animate-float-3d absolute -right-5 bottom-8 rounded-2xl border border-violet-200/90 bg-white/95 px-3 py-2 shadow-soft backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-100 text-[#7C3AED]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="leading-tight">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Gemini AI
                      </p>
                      <p className="text-xs font-extrabold text-[#0F172A]">
                        Grounded Intel
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </TiltCard3D>
          </div>

          <div className="relative z-10 space-y-3">
            <p className="font-display text-2xl font-extrabold leading-tight text-[#0F172A]">
              Predict Every Over.{' '}
              <span className="editorial-italic text-3xl text-[#0284C7]">
                Climb the Live Podium.
              </span>
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              {[
                { label: 'WS Fan-Out', value: '<1s', tone: 'text-[#16A34A]' },
                { label: 'Prediction Win', value: '+10 pts', tone: 'text-[#0284C7]' },
                { label: 'Badges', value: '10 Tiers', tone: 'text-[#7C3AED]' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/90 bg-white/75 px-2.5 py-2 shadow-sm"
                >
                  <p className={`font-mono text-sm font-extrabold ${stat.tone}`}>
                    {stat.value}
                  </p>
                  <p className="text-[10px] font-semibold text-[#64748B]">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-between bg-white p-6 sm:p-10 lg:col-span-6">
          <div className="space-y-6">
            {/* Compact Mode Switcher Tabs */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-full border border-slate-200 bg-[#F6F9FE] p-1">
                <Link
                  to={ROUTES.LOGIN}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                    mode === 'login'
                      ? 'bg-white text-[#0F172A] shadow-sm ring-1 ring-slate-200'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Sign In
                </Link>
                <Link
                  to={ROUTES.SIGNUP}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                    mode === 'signup'
                      ? 'bg-white text-[#0F172A] shadow-sm ring-1 ring-slate-200'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Create Account
                </Link>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-[#B45309] border border-amber-200/80">
                <Trophy className="h-3 w-3" aria-hidden="true" />
                {badgeText}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                {headingPrefix}{' '}
                <span className={`editorial-italic text-3xl sm:text-4xl ${accentClass}`}>
                  {headingAccent}
                </span>
              </h1>
              <p className="text-sm text-[#475569]">{subtitle}</p>
            </div>

            {children}
          </div>

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-[11px] text-[#64748B]">
            Protected by bcrypt hashing, stateless JWT sessions &amp; single-use WebSocket tickets.
          </p>
        </div>
      </div>
    </motion.div>
  );
}
