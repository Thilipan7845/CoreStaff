import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '../../api/authApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  EMAIL_REGEX,
  evaluatePasswordStrength,
  FIELD_LIMITS,
} from '../../utils/validators';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import CoreStaffLogo from '../../components/brand/CoreStaffLogo';

export default function AdminRegisterPage() {
  const { isAuthenticated, isAdmin } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordPreview, setPasswordPreview] = useState('');
  const [serverError, setServerError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      full_name: '',
      phone: '',
      email: '',
      password: '',
      confirm_password: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to={isAdmin ? '/admin/dashboard' : '/dashboard'} replace />;
  }

  const strength = evaluatePasswordStrength(passwordPreview);

  const onSubmit = async (values) => {
    if (isSubmitting) return;
    setServerError('');
    try {
      const response = await authApi.requestAdminAccount({
        full_name: values.full_name.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        password: values.password,
        confirm_password: values.confirm_password,
      });
      setSubmittedRequest(response?.request || { email: values.email.trim() });
      toast.success(
        response?.message ||
          'Admin registration request submitted and awaiting approval.'
      );
    } catch (error) {
      const message =
        error?.normalized?.message ||
        'Unable to submit administrator registration request.';
      setServerError(message);
    }
  };

  return (
    <div className="portal-auth-page portal-admin-auth min-h-screen flex flex-col justify-between px-4 py-8 sm:px-6">
      {/* Top Bar */}
      <div className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <CoreStaffLogo
          variant="full"
          size="md"
          surface="dark"
          subtitle="Administration Portal"
        />

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Main Card */}
      <div className="mx-auto w-full max-w-md my-8 animate-page-enter">
        <div className="enterprise-card p-7 sm:p-8">
          <div className="mb-6">
            <p className="portal-auth-eyebrow text-xs font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-400">
              Admin Onboarding
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Create a New Admin Account
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Requests require approval from an existing authorized administrator before login is enabled.
            </p>
          </div>

          {submittedRequest ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="font-semibold">Registration Request Submitted</p>
                    <p className="mt-1 text-xs leading-relaxed opacity-90">
                      Your administrator request for{' '}
                      <span className="font-semibold">{submittedRequest.email}</span>{' '}
                      is currently <strong>Pending Approval</strong>. You will be able to sign in once an existing administrator approves your request.
                    </p>
                  </div>
                </div>
              </div>

              <Link
                to="/admin/login"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-neutral-200 bg-white px-4 py-2.5 text-sm font-medium text-neutral-800 shadow-xs transition hover:bg-neutral-50 dark:border-neutral-800 dark:bg-[#181920] dark:text-neutral-100 dark:hover:bg-[#20222b]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Admin Login
              </Link>
            </div>
          ) : (
            <>
              {serverError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{serverError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <Input
                  label="Full Name"
                  type="text"
                  icon={User}
                  placeholder="Jane Doe"
                  autoComplete="name"
                  required
                  error={errors.full_name?.message}
                  {...register('full_name', {
                    required: 'Full name is required',
                    validate: (v) => {
                      const trimmed = v.trim();
                      if (trimmed.length < FIELD_LIMITS.fullName.min) {
                        return `Full name must be at least ${FIELD_LIMITS.fullName.min} characters`;
                      }
                      if (!/[A-Za-z]/.test(trimmed)) {
                        return 'Full name must contain letters';
                      }
                      return true;
                    },
                    maxLength: {
                      value: FIELD_LIMITS.fullName.max,
                      message: `Full name cannot exceed ${FIELD_LIMITS.fullName.max} characters`,
                    },
                  })}
                />

                <Input
                  label="Phone Number"
                  type="tel"
                  icon={Phone}
                  placeholder="10-digit mobile number"
                  autoComplete="tel"
                  required
                  maxLength={10}
                  error={errors.phone?.message}
                  {...register('phone', {
                    required: 'Phone number is required',
                    validate: (v) => {
                      const trimmed = v.trim();
                      if (!/^\d{10}$/.test(trimmed)) {
                        return 'Phone number must be exactly 10 digits';
                      }
                      return true;
                    },
                  })}
                />

                <Input
                  label="Email Address"
                  type="email"
                  icon={Mail}
                  placeholder="admin@company.com"
                  autoComplete="email"
                  required
                  error={errors.email?.message}
                  {...register('email', {
                    required: 'Email address is required',
                    validate: (v) =>
                      EMAIL_REGEX.test(v.trim()) || 'Enter a valid email address',
                  })}
                />

                <div>
                  <Input
                    label="New Password"
                    type={showPassword ? 'text' : 'password'}
                    icon={Lock}
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    required
                    error={errors.password?.message}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    }
                    {...register('password', {
                      required: 'Password is required',
                      minLength: {
                        value: FIELD_LIMITS.password.min,
                        message: `Password must be at least ${FIELD_LIMITS.password.min} characters`,
                      },
                      maxLength: {
                        value: FIELD_LIMITS.password.max,
                        message: `Password cannot exceed ${FIELD_LIMITS.password.max} characters`,
                      },
                      onChange: (e) => setPasswordPreview(e.target.value),
                    })}
                  />

                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full transition-all duration-300 ${strength.colorClass}`}
                        style={{ width: `${(strength.score / 4) * 100}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {strength.label}
                    </span>
                  </div>
                </div>

                <Input
                  label="Confirm Password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  icon={Lock}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                  error={errors.confirm_password?.message}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  }
                  {...register('confirm_password', {
                    required: 'Please confirm your password',
                    validate: (v) =>
                      v === getValues('password') || 'Passwords do not match',
                  })}
                />

                <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
                  <span>
                    New admin accounts remain inactive until approved by an existing administrator.
                  </span>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={isSubmitting}
                  className="w-full mt-2"
                >
                  Create Admin Account
                </Button>
              </form>

              <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-300">
                Already have an approved admin account?{' '}
                <Link
                  to="/admin/login"
                  className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Back to Admin Login
                </Link>
              </p>
            </>
          )}
        </div>
      </div>

      {/* Footer */}
      <p className="text-center text-xs text-slate-400 dark:text-slate-600">
        CoreStaff Enterprise Portal
      </p>
    </div>
  );
}
