import { CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ROUTES } from '../constants/routes';
import { useAuth } from '../hooks/useAuth';

export function SignupPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signupResult, setSignupResult] = useState(null);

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
    <div className="mx-auto max-w-md py-6">
      <Card tint="emerald" className="p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 text-center">
          <Badge variant="primary">Join Free</Badge>
          <h1 className="font-display text-2xl font-extrabold text-[#0F172A]">
            Create Your{' '}
            <span className="editorial-italic text-3xl text-[#7C3AED]">
              Fan Identity
            </span>
          </h1>
          <p className="text-xs text-[#475569]">
            Compete in Next-Over Predictions and track seasonal leaderboard
            badges.
          </p>
        </div>

        {signupResult ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
            <CheckCircle2
              className="mx-auto h-8 w-8 text-[#16A34A]"
              aria-hidden="true"
            />
            <p className="font-display text-base font-bold text-[#0F172A]">
              {signupResult.status === 'authenticated'
                ? 'Account Created'
                : 'Account Details Validated'}
            </p>
            <p className="text-xs text-[#475569]">{signupResult.message}</p>
            <div className="flex justify-center gap-2">
              <Button to={ROUTES.PROFILE} variant="primary" size="sm">
                View Player Profile
              </Button>
              <Button to={ROUTES.HOME} variant="outline" size="sm">
                Overview
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {errors.form && (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600"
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
              },
              {
                id: 'signup-email',
                key: 'email',
                label: 'Email Address',
                type: 'email',
                placeholder: 'you@example.com',
              },
              {
                id: 'signup-password',
                key: 'password',
                label: 'Password (8+ chars)',
                type: showPassword ? 'text' : 'password',
                placeholder: '••••••••',
                toggleable: true,
              },
              {
                id: 'signup-confirm',
                key: 'confirmPassword',
                label: 'Confirm Password',
                type: showPassword ? 'text' : 'password',
                placeholder: '••••••••',
              },
            ].map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={field.id}
                  className="block text-xs font-bold text-[#0F172A]"
                >
                  {field.label}
                </label>
                <div className="relative mt-1.5">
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
                    className={`h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:border-[#16A34A] focus:outline-none ${
                      field.toggleable ? 'pr-10' : ''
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
                {errors[field.key] && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors[field.key]}
                  </p>
                )}
              </div>
            ))}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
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
      </Card>
    </div>
  );
}
