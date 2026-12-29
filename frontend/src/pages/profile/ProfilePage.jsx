import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CircleUserRound,
  DollarSign,
  Fingerprint,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Save,
  ShieldCheck,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { employeeApi } from '../../api/employeeApi';
import { payrollApi } from '../../api/payrollApi';
import { useAuth } from '../../context/AuthContext';
import { formatDateOnly } from '../../utils/formatters';
import { FIELD_LIMITS } from '../../utils/validators';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import UserAvatar from '../../components/ui/UserAvatar';
import { EMSLoader, SectionLoader } from '../../components/loaders';
import './ProfilePage.css';

const GENDER_OPTIONS = ['Male', 'Female', 'Non-binary', 'Other'];
const EDITABLE_FIELDS = ['full_name', 'phone', 'gender', 'location', 'date_of_birth'];
const NOT_ASSIGNED = 'Not Assigned';
const TODAY_ISO = new Date().toISOString().slice(0, 10);

function profileValue(value) {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
    return NOT_ASSIGNED;
  }
  return typeof value === 'string' ? value.trim() : String(value);
}

function payrollMoney(value) {
  if (value === null || value === undefined) return NOT_ASSIGNED;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(value));
}

function getEditableValues(employee) {
  return {
    full_name: employee?.full_name || '',
    phone: employee?.phone || '',
    gender: employee?.gender || '',
    location: employee?.location || '',
    date_of_birth: employee?.date_of_birth
      ? String(employee.date_of_birth).slice(0, 10)
      : '',
  };
}

function SummaryDetail({ icon: Icon, label, value }) {
  return (
    <div className="profile-summary-detail">
      <span className="profile-summary-icon" aria-hidden="true"><Icon /></span>
      <span className="profile-summary-copy">
        <span className="profile-summary-label">{label}</span>
        <span className="profile-summary-value" title={value}>{value}</span>
      </span>
    </div>
  );
}

function ReadOnlyField({ icon: Icon, label, value }) {
  return (
    <div className="profile-value-field">
      <div className="profile-value-label">
        <Icon aria-hidden="true" />
        <span>{label}</span>
        <span className="profile-readonly-tag">Read only</span>
      </div>
      <p className="profile-value-text">{value}</p>
    </div>
  );
}

function EmploymentField({ icon: Icon, label, value, status = false }) {
  const isActive = status && String(value).toLowerCase() === 'active';
  const valueClassName = status
    ? `profile-employment-value profile-status-value${isActive ? ' is-active' : ''}`
    : 'profile-employment-value';

  return (
    <div className="profile-employment-field">
      <span className="profile-employment-icon" aria-hidden="true"><Icon /></span>
      <div className="profile-employment-copy">
        <span className="profile-employment-label">{label}</span>
        <span className={valueClassName}>
          {status && <span className="profile-status-dot" aria-hidden="true" />}
          {value}
        </span>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { setUser } = useAuth();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['myProfile'],
    queryFn: employeeApi.getMyProfile,
    refetchOnMount: 'always',
  });
  const payrollQuery = useQuery({
    queryKey: ['payroll', 'mine'],
    queryFn: payrollApi.getMine,
  });

  const employee = data?.employee;
  const {
    register,
    handleSubmit,
    reset,
    clearErrors,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: getEditableValues(employee),
  });

  useEffect(() => {
    if (employee && !isEditing) {
      reset(getEditableValues(employee));
    }
  }, [employee, isEditing, reset]);

  useEffect(() => {
    if (!isEditing || !isDirty) return undefined;

    const warnBeforeDiscard = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeDiscard);
    return () => window.removeEventListener('beforeunload', warnBeforeDiscard);
  }, [isEditing, isDirty]);

  const updateMutation = useMutation({
    mutationFn: async (payload) => {
      const response = await employeeApi.updateMyProfile(payload);
      return response?.employee ? response : employeeApi.getMyProfile();
    },
    onSuccess: (response) => {
      queryClient.setQueryData(['myProfile'], response);
      if (response?.employee) {
        setUser(response.employee);
        reset(getEditableValues(response.employee));
      }
      setIsEditing(false);
      toast.success('Profile updated successfully');
    },
    onError: (updateError) => {
      const fieldErrors = updateError?.normalized?.fieldErrors || {};
      Object.entries(fieldErrors).forEach(([field, message]) => {
        if (EDITABLE_FIELDS.includes(field)) {
          setError(field, { type: 'server', message });
        }
      });
      toast.error(updateError?.normalized?.message || 'Failed to update profile');
    },
  });

  const startEditing = () => {
    reset(getEditableValues(employee));
    clearErrors();
    setIsEditing(true);
  };

  const cancelEditing = () => {
    reset(getEditableValues(employee));
    clearErrors();
    setIsEditing(false);
  };

  const onSubmit = (values) => {
    const payload = {
      full_name: values.full_name.trim(),
      phone: values.phone.trim(),
      gender: values.gender,
      location: values.location.trim(),
      date_of_birth: values.date_of_birth || null,
    };
    updateMutation.mutate(payload);
  };

  if (isLoading) {
    return (
      <div className="profile-page space-y-5" role="status" aria-label="Loading profile">
        <EMSLoader operation="profile.load" compact size="md" />
        <SectionLoader operation="payroll.statement" label="Preparing profile & compensation sections…" rows={4} className="enterprise-card" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="profile-error-card">
        <CardContent className="flex flex-col items-center py-14 text-center">
          <span className="profile-error-icon"><AlertCircle aria-hidden="true" /></span>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            We couldn’t load your profile
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-300">
            {error?.normalized?.message || 'Please check your connection and try again.'}
          </p>
          <Button variant="primary" className="mt-5" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!employee) {
    return (
      <Card className="profile-error-card">
        <CardContent className="flex flex-col items-center py-14 text-center">
          <span className="profile-error-icon"><CircleUserRound aria-hidden="true" /></span>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Profile information unavailable
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            The server did not return employee details for this account.
          </p>
          <Button variant="secondary" className="mt-5" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const employeeCode = profileValue(employee.employee_code);
  const employeeStatus = profileValue(employee.employment_status);
  const hasEmployeeStatus = employeeStatus.toLowerCase().trim() === 'active';
  const joinedDate = profileValue(employee.joining_date) === NOT_ASSIGNED
    ? NOT_ASSIGNED
    : formatDateOnly(employee.joining_date);

  return (
    <div className="profile-page animate-page-enter">
      <div className="profile-page-heading">
        <div>
          <p className="profile-eyebrow">EMPLOYEE PORTAL <span aria-hidden="true">/</span> PROFILE</p>
          <h2 className="profile-page-title">Your profile</h2>
          <p className="profile-page-description">
            Review your employee details and keep your personal information up to date.
          </p>
        </div>
        <span className="profile-secure-label"><ShieldCheck aria-hidden="true" /> Private to you</span>
      </div>

      <section className="profile-identity-card" aria-label="Employee profile summary">
        <div className="profile-identity-primary">
          <UserAvatar
            user={employee}
            sizeClass="h-[72px] w-[72px] text-2xl"
            className="profile-avatar !rounded-[18px]"
          />
          <div className="profile-identity-name-wrap">
            <div className="profile-identity-name-row">
              <h3 className="profile-identity-name">{profileValue(employee.full_name)}</h3>
              <span className={`profile-active-badge${hasEmployeeStatus ? '' : ' is-other'}`}>
                <span /> {employeeStatus}
              </span>
            </div>
            <p className="profile-identity-email">{profileValue(employee.email)}</p>
            <div className="profile-employee-code">
              <Fingerprint aria-hidden="true" />
              <span>Employee Code: <strong>{employeeCode}</strong></span>
            </div>
          </div>
        </div>
        <div className="profile-summary-details">
          <SummaryDetail icon={Phone} label="Phone number" value={profileValue(employee.phone)} />
          <SummaryDetail icon={BriefcaseBusiness} label="Role" value={profileValue(employee.role)} />
          <SummaryDetail icon={UsersRound} label="Gender" value={profileValue(employee.gender)} />
          <SummaryDetail icon={CalendarDays} label="Joined Date" value={joinedDate} />
        </div>
      </section>

      <div className="profile-sections-grid">
        <Card className={`profile-section-card profile-personal-card${isEditing ? ' profile-is-editing' : ''}`}>
          <CardHeader className="profile-section-header">
            <div className="profile-section-heading">
              <span className="profile-section-icon"><UserRound aria-hidden="true" /></span>
              <div>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>Contact details and personal preferences</CardDescription>
              </div>
            </div>
            {!isEditing && (
              <Button
                variant="secondary"
                size="sm"
                icon={Pencil}
                onClick={startEditing}
                aria-label="Edit profile"
              >
                Edit Profile
              </Button>
            )}
          </CardHeader>
          <CardContent className="profile-section-content">
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="profile-personal-grid">
                {isEditing ? (
                  <Input
                    label="Full Name"
                    icon={UserRound}
                    autoComplete="name"
                    required
                    error={errors.full_name?.message}
                    {...register('full_name', {
                      required: 'Full name is required.',
                      validate: (value) =>
                        value.trim().length >= FIELD_LIMITS.fullName.min ||
                        `Full name must be at least ${FIELD_LIMITS.fullName.min} characters.`,
                      maxLength: {
                        value: FIELD_LIMITS.fullName.max,
                        message: `Full name cannot exceed ${FIELD_LIMITS.fullName.max} characters.`,
                      },
                    })}
                  />
                ) : (
                  <ReadOnlyField icon={UserRound} label="Full Name" value={profileValue(employee.full_name)} />
                )}

                <ReadOnlyField icon={Mail} label="Email Address" value={profileValue(employee.email)} />

                {isEditing ? (
                  <Input
                    label="Phone Number"
                    icon={Phone}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="10-digit phone number"
                    maxLength={10}
                    required
                    error={errors.phone?.message}
                    {...register('phone', {
                      required: 'Phone number is required.',
                      validate: (value) =>
                        /^\d{10}$/.test(value.trim()) ||
                        'Enter exactly 10 digits, with no spaces or symbols.',
                    })}
                  />
                ) : (
                  <ReadOnlyField icon={Phone} label="Phone Number" value={profileValue(employee.phone)} />
                )}

                {isEditing ? (
                  <Input
                    label="Date of Birth"
                    icon={CalendarDays}
                    type="date"
                    max={TODAY_ISO}
                    error={errors.date_of_birth?.message}
                    {...register('date_of_birth', {
                      validate: (value) => {
                        if (!value) return true;
                        return value <= TODAY_ISO
                          || 'Date of birth cannot be in the future.';
                      },
                    })}
                  />
                ) : (
                  <ReadOnlyField
                    icon={CalendarDays}
                    label="Date of Birth"
                    value={profileValue(employee.date_of_birth) === NOT_ASSIGNED
                      ? NOT_ASSIGNED
                      : formatDateOnly(employee.date_of_birth)}
                  />
                )}

                {isEditing ? (
                  <Select
                    label="Gender"
                    required
                    error={errors.gender?.message}
                    {...register('gender', {
                      required: 'Please select a gender.',
                      validate: (value) =>
                        GENDER_OPTIONS.includes(value) || 'Please select one of the listed options.',
                    })}
                  >
                    <option value="">Select gender</option>
                    {GENDER_OPTIONS.map((gender) => <option key={gender} value={gender}>{gender}</option>)}
                  </Select>
                ) : (
                  <ReadOnlyField icon={UsersRound} label="Gender" value={profileValue(employee.gender)} />
                )}

                {isEditing ? (
                  <Input
                    label="Location"
                    icon={MapPin}
                    autoComplete="address-level2"
                    placeholder="Enter your location"
                    maxLength={150}
                    required
                    error={errors.location?.message}
                    {...register('location', {
                      required: 'Location is required.',
                      validate: (value) => Boolean(value.trim()) || 'Location cannot be blank.',
                      maxLength: {
                        value: 150,
                        message: 'Location cannot exceed 150 characters.',
                      },
                    })}
                  />
                ) : (
                  <ReadOnlyField icon={MapPin} label="Location" value={profileValue(employee.location)} />
                )}
              </div>

              {isEditing && (
                <div className="profile-form-actions">
                  <p className="profile-edit-note"><BadgeCheck aria-hidden="true" /> Only personal details can be changed.</p>
                  <div className="profile-action-buttons">
                    <Button
                      type="button"
                      variant="secondary"
                      icon={X}
                      disabled={updateMutation.isPending}
                      onClick={cancelEditing}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      icon={Save}
                      loading={updateMutation.isPending}
                      disabled={!isDirty || updateMutation.isPending}
                    >
                      Save Changes
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <Card className="profile-section-card profile-employment-card">
          <CardHeader className="profile-section-header">
            <div className="profile-section-heading">
              <span className="profile-section-icon profile-employment-heading-icon">
                <BriefcaseBusiness aria-hidden="true" />
              </span>
              <div>
                <CardTitle>Employment Information</CardTitle>
                <CardDescription>Organization-managed details</CardDescription>
              </div>
            </div>
            <span className="profile-locked-label"><ShieldCheck aria-hidden="true" /> Read only</span>
          </CardHeader>
          <CardContent className="profile-section-content">
            <div className="profile-employment-list">
              <EmploymentField icon={Fingerprint} label="Employee ID" value={profileValue(employee.employee_id)} />
              <EmploymentField icon={Fingerprint} label="Employee Code" value={employeeCode} />
              <EmploymentField icon={Building2} label="Department" value={profileValue(employee.department)} />
              <EmploymentField icon={BriefcaseBusiness} label="Designation" value={profileValue(employee.designation)} />
              <EmploymentField icon={ShieldCheck} label="Role" value={profileValue(employee.role)} />
              <EmploymentField icon={CalendarDays} label="Joined Date" value={joinedDate} />
              <EmploymentField
                icon={DollarSign}
                label="Salary"
                value={profileValue(employee.salary)}
              />
              <EmploymentField
                icon={BadgeCheck}
                label="Employment Status"
                value={employeeStatus}
                status
              />
            </div>
            <div className="profile-employment-note">
              <ShieldCheck aria-hidden="true" />
              <span>Employment details are maintained by your organization.</span>
            </div>
          </CardContent>
        </Card>
      </div>
      <Card className="profile-section-card profile-payroll-card">
        <CardHeader className="profile-section-header">
          <div className="profile-section-heading">
            <span className="profile-section-icon"><DollarSign aria-hidden="true" /></span>
            <div>
              <CardTitle>My Payroll</CardTitle>
              <CardDescription>Finalized salary and payment history</CardDescription>
            </div>
          </div>
          <span className="profile-locked-label"><ShieldCheck aria-hidden="true" /> Finalized only</span>
        </CardHeader>
        <CardContent className="profile-section-content">
          {payrollQuery.isLoading ? (
            <SectionLoader operation="payroll.statement" rows={2} className="!p-0" />
          ) : payrollQuery.isError ? (
            <p className="text-sm text-rose-600">
              {payrollQuery.error?.normalized?.message || 'Unable to load payroll history.'}
            </p>
          ) : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-4">
                {[
                  ['Basic Salary', payrollQuery.data?.salary_details?.basic_salary],
                  ['Default Allowances', payrollQuery.data?.salary_details?.default_allowances],
                  ['Default Deductions', payrollQuery.data?.salary_details?.default_deductions],
                  ['Records', payrollQuery.data?.total ?? 0],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-1 font-semibold">
                      {label === 'Records' ? value : payrollMoney(value)}
                    </p>
                  </div>
                ))}
              </div>
              {payrollQuery.data?.payroll_history?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 text-xs uppercase text-slate-500 dark:border-slate-800">
                      <tr>
                        {['Period', 'Basic', 'Allowances', 'Deductions', 'Net', 'Status', 'Payment Date'].map((label) => (
                          <th key={label} className="px-3 py-2">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {payrollQuery.data.payroll_history.map((record) => (
                        <tr key={record.payroll_id} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-3 py-3">{record.month_name} {record.year}</td>
                          <td className="px-3 py-3">{payrollMoney(record.basic_salary)}</td>
                          <td className="px-3 py-3">{payrollMoney(record.allowances)}</td>
                          <td className="px-3 py-3">{payrollMoney(record.deductions)}</td>
                          <td className="px-3 py-3 font-semibold">{payrollMoney(record.net_salary)}</td>
                          <td className="px-3 py-3">{record.payment_status}</td>
                          <td className="px-3 py-3">{record.payment_date || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No finalized payroll records are available.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
