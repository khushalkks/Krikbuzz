import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthShowcaseLayout } from '../components/auth/AuthShowcaseLayout';
import { Button } from '../components/common/Button';
import { ROUTES } from '../constants/routes';
import { useAuth } from '../hooks/useAuth';

const FAVORITE_TEAMS = [
  'India (IND)',
  'Australia (AUS)',
  'England (ENG)',
  'South Africa (SA)',
  'New Zealand (NZ)',
  'Sri Lanka (SL)',
];

function getPasswordStrength(password) {
  if (!password) return { label: '', pct: 0, color: 'bg-slate-200' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { label: 'Weak', pct: 30, color: 'bg-rose-400' };
  if (score === 2) return { label: 'Fair', pct: 60, color: 'bg-amber-400' };
  if (score === 3) return { label: 'Strong', pct: 85, color: 'bg-[#0284C7]' };
  return { label: 'Excellent', pct: 100, color: 'bg-[#16A34A]' };
}

export function SignupPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    favoriteTeam: 'India (IND)',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signupResult, setSignupResult] = useState(null);

  const strength = getPasswordStrength(form.password);

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) {
      next.name = 'Full name must be at least 2 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      next.email = 'Please enter a valid email address.';
    }
    if (form.password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate() || isSubmitting) return;

    setIsSubmitting(true);
    setErrors({});
    try {
      const result = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        favoriteTeam: form.favoriteTeam,
      });
      setSignupResult(result);
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to register.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShowcaseLayout
      mode="signup"
      badgeText="Join Free"
      headingPrefix="Create Your"
      headingAccent="Fan Identity"
      accentClass="text-[#7C3AED]"
      subtitle="Compete in next-over predictions, earn achievement badges, and join live match chat."
    >
      {signupResult ? (
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white p-6 text-center space-y-3 shadow-sm">
          <CheckCircle2
            className="mx-auto h-9 w-9 text-[#16A34A]"
            aria-hidden="true"
          />
          <p className="font-display text-lg font-bold text-[#0F172A]">
            {signupResult.status === 'authenticated'
              ? 'Account Created'
              : 'Account Details Validated'}
          </p>
          <p className="text-xs text-[#475569]">{signupResult.message}</p>
          <div className="flex justify-center gap-2">
            <Button to={ROUTES.PROFILE} variant="primary" size="md">
              View Player Profile
            </Button>
            <Button to={ROUTES.HOME} variant="outline" size="md">
              Overview
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {errors.form && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-600"
            >
              {errors.form}
            </p>
          )}

          {[
            {
              id: 'signup-name',
              key: 'name',
              label: 'Full Name',
              type: 'text',
              placeholder: 'Khushal Sahu',
              icon: User,
            },
            {
              id: 'signup-email',
              key: 'email',
              label: 'Email Address',
              type: 'email',
              placeholder: 'you@example.com',
              icon: Mail,
            },
            {
              id: 'signup-password',
              key: 'password',
              label: 'Password (8+ chars)',
              type: showPassword ? 'text' : 'password',
              placeholder: '••••••••',
              icon: Lock,
              toggleable: true,
            },
            {
              id: 'signup-confirm',
              key: 'confirmPassword',
              label: 'Confirm Password',
              type: showPassword ? 'text' : 'password',
              placeholder: '••••••••',
              icon: ShieldCheck,
            },
          ].map((field) => {
            const IconComp = field.icon;
            return (
              <div key={field.key}>
                <label
                  htmlFor={field.id}
                  className="block text-xs font-bold text-[#0F172A]"
                >
                  {field.label}
                </label>
                <div className="relative mt-1">
                  <IconComp
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id={field.id}
                    type={field.type}
                    value={form[field.key]}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className={`h-10.5 h-11 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-10 text-sm text-[#0F172A] transition-colors focus:border-[#7C3AED] focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-100 ${
                      field.toggleable ? 'pr-10' : 'pr-3.5'
                    }`}
                  />
                  {field.toggleable && (
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F172A]"
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>

                {field.key === 'password' && form.password && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${strength.color}`}
                        style={{ width: `${strength.pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-[#64748B]">
                      {strength.label}
                    </span>
                  </div>
                )}

                {errors[field.key] && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors[field.key]}
                  </p>
                )}
              </div>
            );
          })}

          <div>
            <label
              htmlFor="signup-team"
              className="block text-xs font-bold text-[#0F172A]"
            >
              Favorite Squad
            </label>
            <select
              id="signup-team"
              value={form.favoriteTeam}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, favoriteTeam: e.target.value }))
              }
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            >
              {FAVORITE_TEAMS.map((team) => (
                <option key={team} value={team}>
                  {team}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full rounded-xl bg-gradient-to-r from-[#7C3AED] via-[#6366F1] to-[#0284C7] border-transparent shadow-glowViolet hover:brightness-105"
            disabled={isSubmitting}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </Button>
        </form>
      )}

      <p className="text-center text-xs text-[#475569]">
        Already registered?{' '}
        <Link
          to={ROUTES.LOGIN}
          className="font-bold text-[#0284C7] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthShowcaseLayout>
  );
}
