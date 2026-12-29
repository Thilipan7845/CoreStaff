import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Palette,
  Pencil,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '../../api/authApi';
import { employeeApi } from '../../api/employeeApi';
import { settingsApi } from '../../api/settingsApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { FIELD_LIMITS } from '../../utils/validators';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import UserAvatar from '../../components/ui/UserAvatar';
import ProfilePhotoCropModal from '../../components/ui/ProfilePhotoCropModal';
import { SectionLoader } from '../../components/loaders';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

function validateImageFile(file) {
  if (!file) return 'Please select an image file.';
  if (!ALLOWED_MIME.includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are supported.';
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return 'Image exceeds the 5 MB maximum size.';
  }
  return null;
}

export default function SettingsPage() {
  const { setUser, isAdmin } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const queryClient = useQueryClient();

  const [activeSection, setActiveSection] = useState('profile');
  const [photoRefresh, setPhotoRefresh] = useState(0);
  const [logoRefresh, setLogoRefresh] = useState(0);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropFileMeta, setCropFileMeta] = useState({ name: 'profile-photo.png', type: 'image/png' });
  const [logoPreview, setLogoPreview] = useState(null);
  const [pendingLogoFile, setPendingLogoFile] = useState(null);
  const [companyLogoState, setCompanyLogoState] = useState({ key: null, url: null });
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const [confirmRemoveLogo, setConfirmRemoveLogo] = useState(false);
  const [isEditingCompany, setIsEditingCompany] = useState(false);

  const photoInputRef = useRef(null);
  const logoInputRef = useRef(null);

  const [showPassword, setShowPassword] = useState({
    current: false,
    newPassword: false,
    confirm: false,
  });

  const profileQuery = useQuery({
    queryKey: ['myProfile'],
    queryFn: employeeApi.getMyProfile,
  });
  const employee = profileQuery.data?.employee;

  const prefsQuery = useQuery({
    queryKey: ['myPreferences'],
    queryFn: settingsApi.getMyPreferences,
  });

  const companyQuery = useQuery({
    queryKey: ['admin', 'companySettings'],
    queryFn: settingsApi.getCompanySettings,
    enabled: isAdmin,
  });

  const auditQuery = useQuery({
    queryKey: ['admin', 'auditLogs'],
    queryFn: () => settingsApi.getAuditLogs({ limit: 50 }),
    enabled: isAdmin && activeSection === 'audit',
  });

  const adminPendingQuery = useQuery({
    queryKey: ['admin', 'registration-requests'],
    queryFn: () => authApi.getAdminRegistrationRequests('Pending'),
    enabled: isAdmin && activeSection === 'access',
  });

  const profileForm = useForm({
    mode: 'onBlur',
    defaultValues: {
      full_name: '',
      phone: '',
      date_of_birth: '',
      location: '',
      gender: '',
    },
  });

  const prefsForm = useForm({
    defaultValues: {
      notify_leave: true,
      notify_payroll: true,
      notify_training: true,
      notify_tasks: true,
      notify_announcements: true,
      language: 'English',
      date_format: 'YYYY-MM-DD',
      time_format: '12h',
    },
  });

  const companyForm = useForm({
    defaultValues: {
      company_name: '',
      company_email: '',
      contact_number: '',
      office_address: '',
      website: '',
      notify_leave_default: true,
      notify_payroll_default: true,
      notify_training_default: true,
      notify_tasks_default: true,
      notify_announcements_default: true,
    },
  });

  const passwordForm = useForm({
    mode: 'onBlur',
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  });

  useEffect(() => {
    if (employee) {
      profileForm.reset({
        full_name: employee.full_name || '',
        phone: employee.phone || '',
        date_of_birth: employee.date_of_birth ? String(employee.date_of_birth).slice(0, 10) : '',
        location: employee.location || '',
        gender: employee.gender || '',
      });
    }
  }, [employee, profileForm]);

  useEffect(() => {
    const p = prefsQuery.data?.preferences;
    if (p) {
      prefsForm.reset({
        notify_leave: Boolean(p.notify_leave),
        notify_payroll: Boolean(p.notify_payroll),
        notify_training: Boolean(p.notify_training),
        notify_tasks: Boolean(p.notify_tasks),
        notify_announcements: Boolean(p.notify_announcements),
        language: p.language || 'English',
        date_format: p.date_format || 'YYYY-MM-DD',
        time_format: p.time_format || '12h',
      });
    }
  }, [prefsQuery.data, prefsForm]);

  useEffect(() => {
    const c = companyQuery.data?.company;
    if (c) {
      companyForm.reset({
        company_name: c.company_name || '',
        company_email: c.company_email || '',
        contact_number: c.contact_number || '',
        office_address: c.office_address || '',
        website: c.website || '',
        notify_leave_default: Boolean(c.notify_leave_default),
        notify_payroll_default: Boolean(c.notify_payroll_default),
        notify_training_default: Boolean(c.notify_training_default),
        notify_tasks_default: Boolean(c.notify_tasks_default),
        notify_announcements_default: Boolean(c.notify_announcements_default),
      });
    }
  }, [companyQuery.data, companyForm]);

  // Load authenticated company logo blob for preview
  const companyHasLogo = Boolean(companyQuery.data?.company?.has_logo);
  const companyLogoUrl = companyQuery.data?.company?.company_logo_url;
  const companyLogoKey =
    isAdmin && companyHasLogo && companyLogoUrl ? `${companyLogoUrl}?v=${logoRefresh}` : null;

  useEffect(() => {
    if (!companyLogoKey) return undefined;
    let active = true;
    let urlObj = null;
    settingsApi
      .fetchProtectedImage(companyLogoKey)
      .then((url) => {
        if (active) {
          urlObj = url;
          setCompanyLogoState({ key: companyLogoKey, url });
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) setCompanyLogoState({ key: companyLogoKey, url: null });
      });
    return () => {
      active = false;
      if (urlObj) URL.revokeObjectURL(urlObj);
    };
  }, [companyLogoKey]);

  const companyLogoBlob = companyLogoState.key === companyLogoKey ? companyLogoState.url : null;

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [photoPreview, logoPreview]);

  const profileMutation = useMutation({
    mutationFn: employeeApi.updateMyProfile,
    onSuccess: (response) => {
      queryClient.setQueryData(['myProfile'], response);
      if (response?.employee) setUser(response.employee);
      toast.success('Profile settings saved.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to save profile settings.');
    },
  });

  const photoUploadMutation = useMutation({
    mutationFn: settingsApi.uploadMyPhoto,
    onSuccess: async () => {
      setCropModalOpen(false);
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
        setPhotoPreview(null);
      }
      if (photoInputRef.current) photoInputRef.current.value = '';
      setPhotoRefresh((n) => n + 1);
      const refreshed = await employeeApi.getMyProfile();
      queryClient.setQueryData(['myProfile'], refreshed);
      if (refreshed?.employee) setUser(refreshed.employee);
      toast.success('Profile photo updated.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to upload profile photo.');
    },
  });

  const photoDeleteMutation = useMutation({
    mutationFn: settingsApi.deleteMyPhoto,
    onSuccess: async () => {
      setConfirmRemovePhoto(false);
      setPhotoRefresh((n) => n + 1);
      const refreshed = await employeeApi.getMyProfile();
      queryClient.setQueryData(['myProfile'], refreshed);
      if (refreshed?.employee) setUser(refreshed.employee);
      toast.success('Profile photo removed.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to remove profile photo.');
    },
  });

  const prefsMutation = useMutation({
    mutationFn: settingsApi.updateMyPreferences,
    onSuccess: (res) => {
      queryClient.setQueryData(['myPreferences'], res);
      toast.success('Preferences saved.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to save preferences.');
    },
  });

  const companyMutation = useMutation({
    mutationFn: settingsApi.updateCompanySettings,
    onSuccess: (res) => {
      queryClient.setQueryData(['admin', 'companySettings'], res);
      setIsEditingCompany(false);
      toast.success('Company information saved.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to save company settings.');
    },
  });

  const logoUploadMutation = useMutation({
    mutationFn: settingsApi.uploadCompanyLogo,
    onSuccess: () => {
      setPendingLogoFile(null);
      if (logoPreview) {
        URL.revokeObjectURL(logoPreview);
        setLogoPreview(null);
      }
      setLogoRefresh((n) => n + 1);
      queryClient.invalidateQueries({ queryKey: ['admin', 'companySettings'] });
      toast.success('Company logo updated.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to upload company logo.');
    },
  });

  const logoDeleteMutation = useMutation({
    mutationFn: settingsApi.deleteCompanyLogo,
    onSuccess: () => {
      setConfirmRemoveLogo(false);
      setLogoRefresh((n) => n + 1);
      queryClient.invalidateQueries({ queryKey: ['admin', 'companySettings'] });
      toast.success('Company logo removed.');
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to remove company logo.');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: () => {
      passwordForm.reset();
      setShowPassword({ current: false, newPassword: false, confirm: false });
      toast.success('Password updated successfully.');
    },
    onError: (error) => {
      const fieldErrors = error?.normalized?.fieldErrors || {};
      Object.entries(fieldErrors).forEach(([field, message]) => {
        passwordForm.setError(field, { type: 'server', message });
      });
      toast.error(error?.normalized?.message || 'Unable to update password.');
    },
  });

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      toast.error(err);
      e.target.value = '';
      return;
    }
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setCropFileMeta({ name: file.name || 'profile-photo.png', type: file.type || 'image/png' });
    setPhotoPreview(URL.createObjectURL(file));
    setCropModalOpen(true);
  };

  const closeCropModal = () => {
    setCropModalOpen(false);
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
      setPhotoPreview(null);
    }
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const handleLogoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file);
    if (err) {
      toast.error(err);
      e.target.value = '';
      return;
    }
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setPendingLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const passwordToggle = (field) => (
    <button
      type="button"
      onClick={() => setShowPassword((current) => ({ ...current, [field]: !current[field] }))}
      className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
      aria-label={`${showPassword[field] ? 'Hide' : 'Show'} password`}
    >
      {showPassword[field] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  if (profileQuery.isLoading) {
    return (
      <div className="max-w-6xl space-y-5" role="status" aria-label="Loading settings">
        <SectionLoader
          operation="settings.save"
          label="Loading workspace settings…"
          sublabel="Fetching profile & notification preferences"
          rows={4}
          tone={isAdmin ? 'admin' : 'employee'}
          className="enterprise-card"
        />
      </div>
    );
  }

  if (profileQuery.isError) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <p className="text-sm text-rose-600">
            {profileQuery.error?.normalized?.message || 'Unable to load settings'}
          </p>
          <Button className="mt-4" onClick={() => profileQuery.refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const navItems = isAdmin
    ? [
        { id: 'profile', label: 'Admin Profile', icon: User },
        { id: 'company', label: 'Company Information', icon: Building2 },
        { id: 'security', label: 'Security', icon: LockKeyhole },
        { id: 'notifications', label: 'Notification Config', icon: Bell },
        { id: 'appearance', label: 'Appearance', icon: Palette },
        { id: 'access', label: 'User & Access', icon: Users },
        { id: 'audit', label: 'Audit & Activity', icon: Activity },
      ]
    : [
        { id: 'profile', label: 'Profile & Personal', icon: User },
        { id: 'security', label: 'Security', icon: LockKeyhole },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'appearance', label: 'Appearance', icon: Palette },
      ];

  const onSaveProfile = profileForm.handleSubmit((values) => {
    profileMutation.mutate({
      full_name: values.full_name.trim(),
      phone: values.phone.trim() || null,
      date_of_birth: values.date_of_birth || null,
      location: values.location.trim() || null,
      gender: values.gender.trim() || null,
    });
  });

  const onSavePrefs = prefsForm.handleSubmit((values) => {
    prefsMutation.mutate(values);
  });

  const onSaveCompany = companyForm.handleSubmit((values) => {
    companyMutation.mutate({
      ...values,
      company_email: values.company_email?.trim() || null,
    });
  });

  const onUpdatePassword = passwordForm.handleSubmit((values) => {
    passwordMutation.mutate({
      current_password: values.current_password,
      new_password: values.new_password,
    });
  });

  return (
    <div className="max-w-6xl space-y-5">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--portal-accent-strong)]">
            {isAdmin ? 'Administration / Settings' : 'Employee Portal / Settings'}
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            {isAdmin ? 'Admin & Company Settings' : 'Account Settings'}
          </h1>
          <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">
            {isAdmin
              ? 'Manage administrator profile, company details, security, notifications, and audit activity.'
              : 'Manage your personal profile, photo, security, notifications, and appearance.'}
          </p>
        </div>
        <Badge variant={isAdmin ? 'admin' : 'accent'}>
          {isAdmin ? 'Administrator' : 'Employee'}
        </Badge>
      </header>

      <div className="grid gap-5 lg:grid-cols-[264px_1fr]">
        {/* Category Navigation */}
        <Card className="h-fit">
          <CardContent className="p-2.5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--portal-accent)] text-[var(--portal-accent-ink)] font-semibold shadow-xs'
                      : 'text-neutral-600 hover:bg-[var(--portal-surface-soft)] dark:text-neutral-300'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        {/* Active Panel */}
        <div className="space-y-5 min-w-0">
          {/* PROFILE & PHOTO SECTION */}
          {activeSection === 'profile' && (
            <>
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Profile Photo</CardTitle>
                    <CardDescription>
                      JPEG, PNG, or WebP up to 5 MB. Stored securely and shown in your header &amp; profile.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--portal-line)] bg-[var(--portal-surface-soft)]">
                    <UserAvatar
                      user={employee}
                      sizeClass="h-20 w-20 text-xl"
                      refreshKey={photoRefresh}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={Camera}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {employee?.has_profile_photo ? 'Replace Photo' : 'Upload Photo'}
                    </Button>
                    {employee?.has_profile_photo && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        onClick={() => setConfirmRemovePhoto(true)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Personal Information</CardTitle>
                    <CardDescription>
                      Update your permitted contact and personal details. Company-controlled fields are read-only.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <form onSubmit={onSaveProfile} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Full Name"
                        required
                        error={profileForm.formState.errors.full_name?.message}
                        {...profileForm.register('full_name', {
                          required: 'Full name is required',
                          minLength: {
                            value: FIELD_LIMITS.fullName.min,
                            message: `Minimum ${FIELD_LIMITS.fullName.min} characters`,
                          },
                          maxLength: {
                            value: FIELD_LIMITS.fullName.max,
                            message: `Maximum ${FIELD_LIMITS.fullName.max} characters`,
                          },
                        })}
                      />
                      <Input
                        label="Email Address"
                        value={employee?.email || ''}
                        disabled
                        hint="Contact an administrator to change your registered email."
                      />
                      <Input
                        label="Phone Number"
                        placeholder="+91 98765 43210"
                        {...profileForm.register('phone', { maxLength: 20 })}
                      />
                      <Input
                        label="Date of Birth"
                        type="date"
                        {...profileForm.register('date_of_birth')}
                      />
                      <Input
                        label="Location"
                        placeholder="City / Office"
                        {...profileForm.register('location', { maxLength: 100 })}
                      />
                      <Select label="Gender" {...profileForm.register('gender')}>
                        <option value="">Prefer not to say</option>
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Non-binary">Non-binary</option>
                        <option value="Other">Other</option>
                      </Select>
                    </div>

                    {/* Company-Controlled Read-Only Fields */}
                    <div className="rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] p-4">
                      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                        Organization Record (Read-Only)
                      </p>
                      <div className="grid gap-3 text-xs sm:grid-cols-3">
                        <div>
                          <span className="text-neutral-500">Employee Code</span>
                          <p className="mt-0.5 font-semibold text-neutral-900 dark:text-neutral-100">
                            {employee?.employee_code || '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-neutral-500">Department</span>
                          <p className="mt-0.5 font-semibold text-neutral-900 dark:text-neutral-100">
                            {employee?.department || '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-neutral-500">Designation</span>
                          <p className="mt-0.5 font-semibold text-neutral-900 dark:text-neutral-100">
                            {employee?.designation || '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-neutral-500">Role</span>
                          <p className="mt-0.5 font-semibold text-neutral-900 dark:text-neutral-100">
                            {employee?.role || '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-neutral-500">Joining Date</span>
                          <p className="mt-0.5 font-semibold text-neutral-900 dark:text-neutral-100">
                            {formatDateOnly(employee?.joining_date)}
                          </p>
                        </div>
                        <div>
                          <span className="text-neutral-500">Employment Status</span>
                          <p className="mt-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                            {employee?.employment_status || '—'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => profileForm.reset()}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        loading={profileMutation.isPending}
                      >
                        Save Profile
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </>
          )}

          {/* SECURITY SECTION */}
          {activeSection === 'security' && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <Shield className="h-4.5 w-4.5 text-[var(--portal-accent-strong)]" />
                  <div>
                    <CardTitle>Change Password</CardTitle>
                    <CardDescription>
                      Verify your current password and set a strong new password (minimum {FIELD_LIMITS.password.min} characters).
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={onUpdatePassword} className="max-w-md space-y-4">
                  <Input
                    label="Current Password"
                    type={showPassword.current ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    rightElement={passwordToggle('current')}
                    error={passwordForm.formState.errors.current_password?.message}
                    {...passwordForm.register('current_password', {
                      required: 'Current password is required',
                    })}
                  />
                  <Input
                    label="New Password"
                    type={showPassword.newPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    rightElement={passwordToggle('newPassword')}
                    error={passwordForm.formState.errors.new_password?.message}
                    {...passwordForm.register('new_password', {
                      required: 'New password is required',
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
                  <Input
                    label="Confirm New Password"
                    type={showPassword.confirm ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    rightElement={passwordToggle('confirm')}
                    error={passwordForm.formState.errors.confirm_password?.message}
                    {...passwordForm.register('confirm_password', {
                      required: 'Please confirm your new password',
                      validate: (val) =>
                        val === passwordForm.getValues('new_password') ||
                        'Passwords do not match',
                    })}
                  />
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => passwordForm.reset()}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={passwordMutation.isPending}
                    >
                      Update Password
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* NOTIFICATION PREFERENCES (Employee) OR NOTIFICATION CONFIG (Admin) */}
          {activeSection === 'notifications' && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>
                    {isAdmin ? 'Company & Personal Notification Settings' : 'In-App Notification Preferences'}
                  </CardTitle>
                  <CardDescription>
                    {isAdmin
                      ? 'Configure default in-app notification categories across CoreStaff.'
                      : 'Choose which in-app notification categories appear in your workspace.'}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {isAdmin ? (
                  <form onSubmit={onSaveCompany} className="space-y-4">
                    {[
                      ['notify_leave_default', 'Leave Updates', 'Default in-app notifications for leave approvals and rejections.'],
                      ['notify_payroll_default', 'Payroll Updates', 'Default notifications when monthly payroll statements are finalized.'],
                      ['notify_training_default', 'Training Reminders', 'Default notifications for new training assignments and deadlines.'],
                      ['notify_tasks_default', 'Task & Project Updates', 'Default notifications for project assignments and task deadlines.'],
                      ['notify_announcements_default', 'General Announcements', 'Company-wide administrative announcements and broadcasts.'],
                    ].map(([key, title, desc]) => (
                      <label
                        key={key}
                        className="flex items-start justify-between gap-4 rounded-xl border border-[var(--portal-line)] p-3.5 cursor-pointer hover:bg-[var(--portal-surface-soft)]"
                      >
                        <div>
                          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{title}</p>
                          <p className="text-xs text-neutral-600 dark:text-neutral-300">{desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-[#181824] dark:accent-[#cfa363]"
                          {...companyForm.register(key)}
                        />
                      </label>
                    ))}
                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" loading={companyMutation.isPending}>
                        Save Configuration
                      </Button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={onSavePrefs} className="space-y-4">
                    {[
                      ['notify_leave', 'Leave Updates', 'Notifications when your leave requests are reviewed.'],
                      ['notify_payroll', 'Payroll Updates', 'Notifications when finalized salary statements are published.'],
                      ['notify_training', 'Training Reminders', 'Reminders for assigned training programs and assessments.'],
                      ['notify_tasks', 'Task & Project Updates', 'Updates for tasks, shifts, and project assignments.'],
                      ['notify_announcements', 'General Announcements', 'Organization-wide notices from Administration.'],
                    ].map(([key, title, desc]) => (
                      <label
                        key={key}
                        className="flex items-start justify-between gap-4 rounded-xl border border-[var(--portal-line)] p-3.5 cursor-pointer hover:bg-[var(--portal-surface-soft)]"
                      >
                        <div>
                          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{title}</p>
                          <p className="text-xs text-neutral-600 dark:text-neutral-300">{desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-[#181824] dark:accent-[#a3c962]"
                          {...prefsForm.register(key)}
                        />
                      </label>
                    ))}
                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" loading={prefsMutation.isPending}>
                        Save Preferences
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          )}

          {/* APPEARANCE & REGIONAL PREFERENCES */}
          {activeSection === 'appearance' && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Appearance &amp; Display Preferences</CardTitle>
                  <CardDescription>
                    Customize theme mode and date/time presentation preferences.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between rounded-xl border border-[var(--portal-line)] p-4">
                  <div>
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      Portal Theme
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">
                      Currently using {isDark ? 'Warm Dark' : 'Light'} theme.
                    </p>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={toggleTheme}>
                    Switch to {isDark ? 'Light' : 'Dark'} Mode
                  </Button>
                </div>

                <form onSubmit={onSavePrefs} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Select label="Language" {...prefsForm.register('language')}>
                      <option value="English">English</option>
                    </Select>
                    <Select label="Date Format" {...prefsForm.register('date_format')}>
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    </Select>
                    <Select label="Time Format" {...prefsForm.register('time_format')}>
                      <option value="12h">12-hour (AM/PM)</option>
                      <option value="24h">24-hour</option>
                    </Select>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={prefsMutation.isPending}>
                      Save Display Preferences
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* ADMIN: COMPANY INFORMATION */}
          {isAdmin && activeSection === 'company' && (() => {
            const c = companyQuery.data?.company;
            const hasCompanyInfo = Boolean(
              c && (c.company_name || c.company_email || c.contact_number || c.office_address || c.website)
            );
            const resetCompanyValues = () => {
              companyForm.reset({
                company_name: c?.company_name || '',
                company_email: c?.company_email || '',
                contact_number: c?.contact_number || '',
                office_address: c?.office_address || '',
                website: c?.website || '',
                notify_leave_default: Boolean(c?.notify_leave_default ?? true),
                notify_payroll_default: Boolean(c?.notify_payroll_default ?? true),
                notify_training_default: Boolean(c?.notify_training_default ?? true),
                notify_tasks_default: Boolean(c?.notify_tasks_default ?? true),
                notify_announcements_default: Boolean(c?.notify_announcements_default ?? true),
              });
            };
            const readOnlyClass = !isEditingCompany
              ? '!bg-[var(--portal-surface-soft)] text-neutral-700 dark:text-neutral-200 cursor-default focus:!ring-0'
              : '';

            return (
              <>
                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Company Logo</CardTitle>
                      <CardDescription>
                        Organization logo (JPEG, PNG, or WebP, max 5 MB). Stored securely in MySQL/uploads.
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)]">
                      {logoPreview ? (
                        <img src={logoPreview} alt="Logo preview" className="h-full w-full object-contain p-1.5" />
                      ) : companyLogoBlob ? (
                        <img src={companyLogoBlob} alt="Company logo" className="h-full w-full object-contain p-1.5" />
                      ) : (
                        <Building2 className="h-8 w-8 text-neutral-400" />
                      )}
                    </div>
                    {(isEditingCompany || !companyHasLogo || pendingLogoFile) && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleLogoSelect}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          icon={Sliders}
                          onClick={() => logoInputRef.current?.click()}
                        >
                          {companyHasLogo ? 'Replace Logo' : 'Choose Logo'}
                        </Button>
                        {pendingLogoFile && (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              icon={Upload}
                              loading={logoUploadMutation.isPending}
                              onClick={() => logoUploadMutation.mutate(pendingLogoFile)}
                            >
                              Save Logo
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setPendingLogoFile(null);
                                if (logoPreview) {
                                  URL.revokeObjectURL(logoPreview);
                                  setLogoPreview(null);
                                }
                              }}
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                        {isEditingCompany && companyHasLogo && !pendingLogoFile && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            onClick={() => setConfirmRemoveLogo(true)}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle>Company Profile</CardTitle>
                          {hasCompanyInfo && !isEditingCompany && (
                            <Badge variant="success">
                              <CheckCircle2 className="h-3 w-3" />
                              Saved
                            </Badge>
                          )}
                        </div>
                        <CardDescription>
                          {isEditingCompany
                            ? 'Update your official organization details and save changes.'
                            : 'Official organization contact details stored in MySQL.'}
                        </CardDescription>
                      </div>
                    </div>
                    {hasCompanyInfo && !isEditingCompany && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={Pencil}
                        onClick={() => setIsEditingCompany(true)}
                      >
                        Edit
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent>
                    {!hasCompanyInfo && !isEditingCompany ? (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--portal-line)] bg-[var(--portal-surface-soft)] px-6 py-10 text-center">
                        <Building2 className="h-9 w-9 text-neutral-400" />
                        <p className="mt-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          No company information saved yet
                        </p>
                        <p className="mt-1 max-w-sm text-xs text-neutral-600 dark:text-neutral-300">
                          Add your organization&apos;s legal name, contact email, phone, website, and office address.
                        </p>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          icon={Pencil}
                          className="mt-4"
                          onClick={() => setIsEditingCompany(true)}
                        >
                          Add Company Information
                        </Button>
                      </div>
                    ) : (
                      <form onSubmit={onSaveCompany} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Input
                            label="Company Name"
                            placeholder="Organization legal name"
                            readOnly={!isEditingCompany}
                            className={readOnlyClass}
                            {...companyForm.register('company_name', { maxLength: 150 })}
                          />
                          <Input
                            label="Company Email"
                            type="email"
                            placeholder="hr@company.com"
                            readOnly={!isEditingCompany}
                            className={readOnlyClass}
                            {...companyForm.register('company_email')}
                          />
                          <Input
                            label="Contact Number"
                            placeholder="+91 00000 00000"
                            readOnly={!isEditingCompany}
                            className={readOnlyClass}
                            {...companyForm.register('contact_number', { maxLength: 30 })}
                          />
                          <Input
                            label="Website"
                            placeholder="https://company.com"
                            readOnly={!isEditingCompany}
                            className={readOnlyClass}
                            {...companyForm.register('website', { maxLength: 200 })}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                            Office Address
                          </label>
                          <textarea
                            rows={3}
                            maxLength={1000}
                            readOnly={!isEditingCompany}
                            placeholder="Registered office address"
                            className={`w-full rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface)] p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--portal-ring)] ${readOnlyClass}`}
                            {...companyForm.register('office_address')}
                          />
                        </div>
                        {isEditingCompany && (
                          <div className="flex justify-end gap-2 border-t border-[var(--portal-line)] pt-3">
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={companyMutation.isPending}
                              onClick={() => {
                                resetCompanyValues();
                                setIsEditingCompany(false);
                              }}
                            >
                              Cancel
                            </Button>
                            <Button type="submit" variant="primary" loading={companyMutation.isPending}>
                              Save Changes
                            </Button>
                          </div>
                        )}
                      </form>
                    )}
                  </CardContent>
                </Card>
              </>
            );
          })()}

          {/* ADMIN: USER & ACCESS MANAGEMENT */}
          {isAdmin && activeSection === 'access' && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>User &amp; Access Governance</CardTitle>
                  <CardDescription>
                    Manage employee statuses, roles, and pending administrator registration requests using existing workflows.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] p-4">
                    <p className="text-xs text-neutral-500">Pending Admin Requests</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {(adminPendingQuery.data?.requests || []).length}
                    </p>
                  </div>
                  <Link
                    to="/admin/employees"
                    className="rounded-xl border border-[var(--portal-line)] p-4 hover:bg-[var(--portal-surface-soft)] transition-colors"
                  >
                    <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      Employee Accounts &rarr;
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      Activate/deactivate accounts &amp; edit profiles.
                    </p>
                  </Link>
                  <Link
                    to="/admin/roles"
                    className="rounded-xl border border-[var(--portal-line)] p-4 hover:bg-[var(--portal-surface-soft)] transition-colors"
                  >
                    <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      Roles &amp; Permissions &rarr;
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      Manage RBAC role definitions.
                    </p>
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ADMIN: AUDIT & ACTIVITY LOG */}
          {isAdmin && activeSection === 'audit' && (
            <Card className="overflow-hidden">
              <CardHeader>
                <div>
                  <CardTitle>Audit &amp; Activity Log</CardTitle>
                  <CardDescription>
                    Immutable log of settings, profile photo, and company configuration actions.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={RefreshCw}
                  onClick={() => auditQuery.refetch()}
                >
                  Refresh
                </Button>
              </CardHeader>
              {auditQuery.isLoading ? (
                <SectionLoader operation="reports.generate" label="Loading audit history…" tone="admin" rows={4} />
              ) : (auditQuery.data?.logs || []).length === 0 ? (
                <CardContent className="py-10 text-center text-sm text-neutral-500">
                  No audit activity recorded yet.
                </CardContent>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--portal-line)] font-semibold text-neutral-500">
                      <tr>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Actor</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--portal-line)]">
                      {(auditQuery.data?.logs || []).map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2.5 whitespace-nowrap text-neutral-500">
                            {formatDateTime(log.created_at)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap font-medium text-neutral-900 dark:text-neutral-100">
                            {log.actor_name || `ID #${log.actor_employee_id}`}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <Badge variant="default">{log.action}</Badge>
                          </td>
                          <td className="px-4 py-2.5 text-neutral-600 dark:text-neutral-300">
                            {log.details || `${log.resource_type} #${log.resource_id || ''}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      <ProfilePhotoCropModal
        isOpen={cropModalOpen}
        imageUrl={photoPreview}
        fileName={cropFileMeta.name}
        mimeType={cropFileMeta.type}
        saving={photoUploadMutation.isPending}
        onCancel={closeCropModal}
        onSave={(croppedFile) => photoUploadMutation.mutate(croppedFile)}
      />

      <ConfirmDialog
        isOpen={confirmRemovePhoto}
        onClose={() => setConfirmRemovePhoto(false)}
        onConfirm={() => photoDeleteMutation.mutate()}
        title="Remove Profile Photo"
        message="Are you sure you want to remove your profile photo? Your initials will be shown instead."
        confirmLabel="Remove Photo"
        loading={photoDeleteMutation.isPending}
      />

      <ConfirmDialog
        isOpen={confirmRemoveLogo}
        onClose={() => setConfirmRemoveLogo(false)}
        onConfirm={() => logoDeleteMutation.mutate()}
        title="Remove Company Logo"
        message="Are you sure you want to remove the uploaded company logo?"
        confirmLabel="Remove Logo"
        loading={logoDeleteMutation.isPending}
      />
    </div>
  );
}
