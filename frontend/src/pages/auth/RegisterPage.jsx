import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  User,
  Mail,
  Lock,
  Phone,
  Eye,
  EyeOff,
  Sun,
  Moon,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { evaluatePasswordStrength, FIELD_LIMITS, validateGmailAddress } from '../../utils/validators';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import CoreStaffLogo from '../../components/brand/CoreStaffLogo';

export default function RegisterPage() {
  const { register: registerEmployee, isAuthenticated } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      full_name: '',
      email: '',
      password: '',
      confirm_password: '',
      phone: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const passwordValue = watch('password');
  const strength = evaluatePasswordStrength(passwordValue);

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const payload = {
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        phone: values.phone.trim() ? values.phone.trim() : null,
      };

      await registerEmployee(payload);
      toast.success('Registration successful! Please sign in with your new account.');
      navigate('/login', { replace: true, state: { email: payload.email } });
    } catch (error) {
      const message =
        error?.normalized?.message || 'Registration failed. Please verify your details.';
      setServerError(message);
    }
  };

  return (
    <div className="portal-auth-page portal-employee-auth min-h-screen flex flex-col justify-between px-4 py-8 sm:px-6">
      {/* Top Bar */}
      <div className="mx-auto w-full max-w-5xl flex items-center justify-between">
        <CoreStaffLogo
          variant="full"
          size="md"
          subtitle="Employee Workspace"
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
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-400">
              Onboarding
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Create your account
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              New accounts receive the standard Employee role automatically.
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
              label="Full Name"
              type="text"
              icon={User}
              placeholder="Jane Doe"
              autoComplete="name"
              required
              error={errors.full_name?.message}
              {...register('full_name', {
                required: 'Full name is required',
                validate: (v) =>
                  v.trim().length >= FIELD_LIMITS.fullName.min ||
                  `Full name must be at least ${FIELD_LIMITS.fullName.min} characters`,
                maxLength: {
                  value: FIELD_LIMITS.fullName.max,
                  message: `Full name cannot exceed ${FIELD_LIMITS.fullName.max} characters`,
                },
              })}
            />

            <Input
              label="Email Address"
              type="email"
              icon={Mail}
              placeholder="jane.doe@gmail.com"
              autoComplete="email"
              required
              error={errors.email?.message}
              {...register('email', {
                validate: validateGmailAddress,
              })}
            />

            <Input
              label="Phone Number"
              type="tel"
              icon={Phone}
              placeholder="+1 555 010 2030 (optional)"
              autoComplete="tel"
              error={errors.phone?.message}
              {...register('phone', {
                maxLength: {
                  value: FIELD_LIMITS.phone.max,
                  message: `Phone number cannot exceed ${FIELD_LIMITS.phone.max} characters`,
                },
              })}
            />

            <div>
              <Input
                label="Password"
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
              {passwordValue && (
                <div className="mt-2">
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1 flex-1 rounded-full transition-colors ${
                          step <= strength.score
                            ? strength.colorClass
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Password strength:{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {strength.label}
                    </span>
                  </p>
                </div>
              )}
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
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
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
                validate: (value) => value === passwordValue || 'Passwords do not match',
              })}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full mt-2"
            >
              Create Account
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-600 dark:text-slate-300">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>

      {/* Footer */}
      <p className="text-center text-xs text-slate-400 dark:text-slate-600">
        CoreStaff Enterprise Portal · Employee Self-Registration
      </p>
    </div>
  );
}
