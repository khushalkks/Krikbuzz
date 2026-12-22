import { CheckCircle2, Eye, EyeOff, LogIn } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ROUTES } from '../constants/routes';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const { login, authError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectFrom = location.state?.from || null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authResult, setAuthResult] = useState(null);

  const validate = () => {
    const next = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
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
      const result = await login({ email: email.trim(), password });
      if (redirectFrom) {
        navigate(redirectFrom, { replace: true });
        return;
      }
      setAuthResult(result);
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to sign in.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Card tint="sky" className="p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 text-center">
          <Badge variant="ocean">Welcome Back</Badge>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A]">
            Sign in to{' '}
            <span className="editorial-italic text-3xl text-[#16A34A]">
              Krikbuzz Live
            </span>
          </h1>
          <p className="text-xs text-[#475569]">
            Access your prediction streak, profile badges, and Fan Zone handle.
          </p>
        </div>

        {authResult ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
            <CheckCircle2
              className="mx-auto h-8 w-8 text-[#16A34A]"
              aria-hidden="true"
            />
            <p className="font-display text-base font-bold text-[#0F172A]">
              {authResult.status === 'authenticated'
                ? 'Signed In Successfully'
                : 'Validation Passed'}
            </p>
            <p className="text-xs text-[#475569]">{authResult.message}</p>
            <Button to={ROUTES.PROFILE} variant="primary" size="sm">
              View Player Profile
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {(errors.form || authError) && (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600"
              >
                {errors.form || authError}
              </p>
            )}
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold text-[#0F172A]"
              >
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
              />
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold text-[#0F172A]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F172A]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  {errors.password}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-[#475569]">
          New to Krikbuzz Live?{' '}
          <Link
            to={ROUTES.SIGNUP}
            className="font-bold text-[#0284C7] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
