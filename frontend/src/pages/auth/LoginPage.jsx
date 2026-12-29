import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Mail, Lock, Eye, EyeOff, Sun, Moon, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { EMAIL_REGEX, FIELD_LIMITS } from '../../utils/validators';
import { isAdminRole } from '../../utils/roles';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import CoreStaffLogo from '../../components/brand/CoreStaffLogo';
import { EMSLoader } from '../../components/loaders';

const REMEMBER_EMAIL_KEY = 'portal_remembered_email';

export default function LoginPage({ adminOnly = false }) {
  const { login, logout, isAuthenticated, isAdmin } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
  const prefilledEmail = location.state?.email || savedEmail;

  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(Boolean(savedEmail));
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      email: prefilledEmail,
      password: '',
    },
  });

  if (isAuthenticated) {
    if (adminOnly) {
      return <Navigate to={isAdmin ? '/admin/dashboard' : '/dashboard'} replace />;
    }
    return <Navigate to={isAdmin ? '/admin/dashboard' : '/dashboard'} replace />;
  }

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const email = values.email.trim();
      const response = await login({
        email,
        password: values.password,
        portal: adminOnly ? 'admin' : 'employee',
      });
      const signedInAsAdmin = isAdminRole(response?.employee?.role);

      if (adminOnly && !signedInAsAdmin) {
        await logout();
        setServerError('This account does not have administrator access.');
        return;
      }

      if (rememberEmail) {
        localStorage.setItem(REMEMBER_EMAIL_KEY, email);
      } else {
        localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }

      toast.success(
        signedInAsAdmin
          ? 'Welcome back, Administrator.'
          : 'Welcome back! Attendance session started.'
      );
      const requestedDestination = location.state?.from?.pathname;
      const destination = signedInAsAdmin
        ? '/admin/dashboard'
        : requestedDestination || '/dashboard';
      navigate(destination, { replace: true });
    } catch (error) {
      const message = error?.normalized?.message || 'Invalid email or password.';
      setServerError(message);
    }
  };

  return (
    <div
      className={`portal-auth-page ${adminOnly ? 'portal-admin-auth' : 'portal-employee-auth'} min-h-screen flex flex-col justify-between px-4 py-8 sm:px-6`}
    >
      {/* Top Bar */}
      <div className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <CoreStaffLogo
          variant="full"
          size="md"
          surface={adminOnly ? 'dark' : 'auto'}
          subtitle={adminOnly ? 'Administration Portal' : 'Employee Workspace'}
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
      <div className="mx-auto w-full max-w-md my-10 animate-page-enter">
        <div className="enterprise-card p-7 sm:p-8">
          <div className="mb-6">
            <p className="portal-auth-eyebrow text-xs font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-400">
              {adminOnly ? 'Admin access' : 'Employee access'}
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {adminOnly ? 'Admin sign in' : 'Employee sign in'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {adminOnly
                ? 'Sign in with your administrator account to manage the organization.'
                : 'Sign in to access your portal and record your daily check-in.'}
            </p>
          </div>

          {serverError && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              icon={Mail}
              placeholder="you@company.com"
              autoComplete="email"
              required
              error={errors.email?.message}
              {...register('email', {
                required: 'Email address is required',
                pattern: {
                  value: EMAIL_REGEX,
                  message: 'Enter a valid email address',
                },
              })}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              icon={Lock}
              placeholder="Minimum 8 characters"
              autoComplete="current-password"
              required
              error={errors.password?.message}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
              })}
            />

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberEmail}
                  onChange={(e) => setRememberEmail(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-600 dark:bg-slate-900"
                />
                Remember my email
              </label>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Auto check-in on sign in
              </span>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full mt-2"
            >
              {adminOnly ? 'Sign in as Admin' : 'Sign in to Portal'}
            </Button>

            {isSubmitting && (
              <EMSLoader
                operation="auth.login"
                compact
                size="sm"
                tone={adminOnly ? 'admin' : 'employee'}
                className="mt-2"
              />
            )}
          </form>

          {adminOnly ? (
            <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-300">
              New to CoreStaff?{' '}
              <Link
                to="/admin/register"
                className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                Create a New Admin Account
              </Link>
            </p>
          ) : (
            <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-300">
              New employee?{' '}
              <Link
                to="/register"
                className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                Create an account
              </Link>
            </p>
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
