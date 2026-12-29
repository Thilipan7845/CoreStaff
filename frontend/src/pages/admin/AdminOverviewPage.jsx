import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Building2,
  CalendarCheck2,
  CalendarClock,
  Check,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
  Users,
  BadgeCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../../api/adminApi';
import { authApi } from '../../api/authApi';
import { dailyWorkReportApi } from '../../api/dailyWorkReportApi';
import { employeeApi } from '../../api/employeeApi';
const AdminAnalyticsSection = lazy(() =>
  import('../../components/admin/AdminAnalyticsSection')
);
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import { EMSLoader } from '../../components/loaders';
import { formatDateTime } from '../../utils/formatters';

const secondaryMetrics = [
  {
    key: 'confirmed_absent_today',
    label: 'Confirmed Absent Today',
    icon: CalendarClock,
    hint: 'Not tracked: no explicit absence records are stored.',
  },
  { key: 'on_approved_leave_today', label: 'On Approved Leave', icon: CalendarClock },
  { key: 'pending_leave_requests', label: 'Pending Leave Requests', icon: CalendarClock },
  { key: 'active_projects', label: 'Active Projects', icon: Activity },
  { key: 'pending_projects', label: 'Pending Projects', icon: ClipboardList },
  { key: 'total_departments', label: 'Departments', icon: Building2 },
];

function percentage(value, total) {
  if (!total) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function AnimatedNumber({ value, loading }) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [displayValue, setDisplayValue] = useState(0);
  const displayRef = useRef(0);

  useEffect(() => {
    if (loading) return undefined;
    const startValue = displayRef.current;
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || startValue === target) {
      displayRef.current = target;
      setDisplayValue(target);
      return undefined;
    }

    let frameId;
    let startTime;
    const duration = 650;
    const animate = (time) => {
      if (startTime === undefined) startTime = time;
      const progress = Math.min((time - startTime) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      const nextValue = Math.round(startValue + (target - startValue) * eased);
      displayRef.current = nextValue;
      setDisplayValue(nextValue);
      if (progress < 1) frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [loading, target]);

  return loading ? '—' : displayValue.toLocaleString();
}

function RingStat({ label, value, total, loading }) {
  const pct = percentage(value, total);
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] p-4">
      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
        <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className="text-neutral-200 dark:text-neutral-800"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeDasharray={circumference}
            strokeDashoffset={loading ? circumference : offset}
            strokeLinecap="round"
            className="text-[var(--portal-accent)] transition-[stroke-dashoffset] duration-500"
          />
        </svg>
        <span className="absolute text-xs font-semibold tabular-nums text-neutral-900 dark:text-white">
          {loading ? '—' : `${pct}%`}
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">{label}</p>
        <p className="mt-0.5 text-lg font-semibold tabular-nums text-neutral-950 dark:text-white">
          {loading ? '—' : `${value} / ${total}`}
        </p>
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  const queryClient = useQueryClient();
  const [reportEmployeeId, setReportEmployeeId] = useState('');
  const [reportFromDate, setReportFromDate] = useState('');
  const [reportToDate, setReportToDate] = useState('');
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: adminApi.getOverview,
  });
  const employeesQuery = useQuery({
    queryKey: ['admin', 'daily-work-report', 'employees'],
    queryFn: employeeApi.getAllEmployees,
  });
  const reportsQuery = useQuery({
    queryKey: [
      'admin',
      'daily-work-reports',
      reportEmployeeId,
      reportFromDate,
      reportToDate,
    ],
    queryFn: () =>
      dailyWorkReportApi.getAdminReports({
        employee_id: reportEmployeeId || undefined,
        from_date: reportFromDate || undefined,
        to_date: reportToDate || undefined,
      }),
  });
  const reportEmployees = employeesQuery.data?.employees || [];
  const reports = reportsQuery.data?.reports || [];

  const adminRequestsQuery = useQuery({
    queryKey: ['admin', 'registration-requests'],
    queryFn: () => authApi.getAdminRegistrationRequests('Pending'),
  });
  const pendingAdminRequests = adminRequestsQuery.data?.requests || [];

  const approveAdminMutation = useMutation({
    mutationFn: (requestId) => authApi.approveAdminRegistrationRequest(requestId),
    onSuccess: (res) => {
      toast.success(res?.message || 'Administrator account approved.');
      queryClient.invalidateQueries({ queryKey: ['admin', 'registration-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to approve administrator request.');
    },
  });

  const rejectAdminMutation = useMutation({
    mutationFn: (requestId) => authApi.rejectAdminRegistrationRequest(requestId),
    onSuccess: (res) => {
      toast.success(res?.message || 'Administrator request rejected.');
      queryClient.invalidateQueries({ queryKey: ['admin', 'registration-requests'] });
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to reject administrator request.');
    },
  });

  const reportDate = data?.date
    ? new Date(`${String(data.date).slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const refreshDashboard = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'registration-requests'] });
  };

  return (
    <div className="space-y-6">
      <header className="admin-hero-banner flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/85">
            Workforce command center
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Organization, in view.
          </h1>
          <p className="mt-1 text-sm text-white/90">
            A live operational snapshot of your people, attendance, projects, and requests.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {reportDate && (
            <div className="rounded-2xl bg-white/18 px-3.5 py-2 text-right text-xs text-white backdrop-blur-xs">
              Reporting date
              <span className="mt-0.5 block font-semibold text-white">
                {reportDate}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={refreshDashboard}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#141518] shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-neutral-50 dark:bg-[var(--portal-accent)] dark:text-[var(--portal-accent-ink)] dark:hover:bg-[var(--portal-accent-hover)] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </header>

      {isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300">
              {error?.normalized?.message || 'Unable to load Admin dashboard statistics.'}
            </p>
            <Button variant="primary" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Hero Row matching Reference Image 2: Dark Overall Information Panel + Light Workforce Pulse */}
          <section className="grid gap-5 xl:grid-cols-12 spatial-stagger" aria-label="Overall organization overview">
            {/* Dark Overall Information Panel */}
            <div className="portal-dark-panel xl:col-span-5 p-6 flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">Overall Information</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Live workforce &amp; delivery summary
                  </p>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white">
                  <Users className="h-4 w-4" />
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-white/10 py-5">
                <div>
                  <p className="text-4xl font-semibold tabular-nums tracking-tight text-white">
                    <AnimatedNumber value={data?.total_employees ?? 0} loading={isLoading} />
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">Total employees</p>
                </div>
                <div className="border-l border-white/10 pl-4">
                  <p className="text-4xl font-semibold tabular-nums tracking-tight text-white">
                    <AnimatedNumber value={data?.present_today ?? 0} loading={isLoading} />
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">Present today</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    label: 'Active Staff',
                    value: data?.active_employees ?? 0,
                    icon: Activity,
                  },
                  {
                    label: 'Projects',
                    value: data?.total_projects ?? 0,
                    icon: ClipboardList,
                  },
                  {
                    label: 'Completed',
                    value: data?.completed_projects ?? 0,
                    icon: BadgeCheck,
                  },
                ].map((sub) => {
                  const Icon = sub.icon;
                  return (
                    <div
                      key={sub.label}
                      className="rounded-2xl border border-white/10 bg-white/7 p-3.5 text-center backdrop-blur-xs"
                    >
                      <Icon className="h-4 w-4 mx-auto text-[var(--portal-accent)]" />
                      <p className="mt-2 text-xl font-semibold tabular-nums text-white">
                        <AnimatedNumber value={sub.value} loading={isLoading} />
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-400 truncate">{sub.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Light Workforce Pulse & Ring Progress Card */}
            <Card className="xl:col-span-7 flex flex-col justify-between">
              <CardContent className="space-y-5 p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                      Workforce pulse
                    </h2>
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                      Attendance and active employment compared with the total workforce.
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--portal-accent-soft)] text-[var(--portal-accent-strong)]">
                    <CalendarCheck2 className="h-4 w-4" />
                  </span>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-3">
                  <RingStat
                    label="Active employees"
                    value={data?.active_employees || 0}
                    total={data?.total_employees || 0}
                    loading={isLoading}
                  />
                  <RingStat
                    label="Present today"
                    value={data?.present_today || 0}
                    total={data?.active_employees || 0}
                    loading={isLoading}
                  />
                  <RingStat
                    label="Approved leave"
                    value={data?.on_approved_leave_today || 0}
                    total={data?.active_employees || 0}
                    loading={isLoading}
                  />
                </div>

                <p className="border-t border-neutral-100 pt-3.5 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  {data?.date
                    ? `Live database metrics for ${data.date}`
                    : 'Statistics update from the shared MySQL database.'}
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Secondary Metric Cards */}
          <section className="admin-metric-grid spatial-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Operational metrics">
            {secondaryMetrics.map(({ key, label, icon: Icon, hint }) => (
              <Card key={key} interactive className="admin-metric-card overflow-hidden">
                <CardContent className="flex items-start justify-between gap-4 p-5">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                      {label}
                    </p>
                    <p
                      className={`admin-metric-value mt-2.5 font-semibold tabular-nums text-neutral-950 dark:text-white ${
                        hint ? 'text-sm' : 'text-3xl'
                      }`}
                      aria-live="polite"
                    >
                      {hint && !isLoading ? (
                        'Not tracked'
                      ) : (
                        <AnimatedNumber value={data?.[key] ?? 0} loading={isLoading} />
                      )}
                    </p>
                    {hint && (
                      <p className="mt-1.5 max-w-56 text-xs text-neutral-600 dark:text-neutral-300">
                        {hint}
                      </p>
                    )}
                  </div>
                  <span className="rounded-2xl bg-neutral-100 dark:bg-neutral-800/80 p-3 text-neutral-700 dark:text-neutral-300">
                    <Icon className="h-5 w-5" />
                  </span>
                </CardContent>
              </Card>
            ))}
          </section>

          {/* Admin Registration Requests */}
          <Card>
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-semibold text-neutral-950 dark:text-white">
                      <ShieldCheck className="h-4.5 w-4.5 text-neutral-600 dark:text-neutral-300" />
                      Admin Registration Requests
                    </h2>
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                      Review pending administrator account requests before granting Admin access.
                    </p>
                  </div>
                  <Badge variant={pendingAdminRequests.length > 0 ? 'warning' : 'default'}>
                    {pendingAdminRequests.length} pending
                  </Badge>
                </div>

                {adminRequestsQuery.isLoading ? (
                  <EMSLoader
                    operation="auth.login"
                    label="Loading pending admin requests…"
                    sublabel="Verifying approval queue"
                    compact
                    size="sm"
                    tone="admin"
                  />
                ) : adminRequestsQuery.isError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {adminRequestsQuery.error?.normalized?.message ||
                      'Unable to load admin registration requests.'}
                  </p>
                ) : pendingAdminRequests.length === 0 ? (
                  <p className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 px-4 py-3 text-xs text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900/40 dark:text-neutral-400">
                    No pending administrator registration requests.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 dark:bg-neutral-900/60 dark:text-neutral-400">
                        <tr>
                          <th className="px-4 py-2.5 font-medium">Applicant</th>
                          <th className="px-4 py-2.5 font-medium">Phone</th>
                          <th className="px-4 py-2.5 font-medium">Email</th>
                          <th className="px-4 py-2.5 font-medium">Requested</th>
                          <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {pendingAdminRequests.map((reqItem) => {
                          const busy =
                            approveAdminMutation.isPending || rejectAdminMutation.isPending;
                          return (
                            <tr key={reqItem.request_id}>
                              <td className="px-4 py-3 font-medium text-neutral-900 dark:text-white">
                                {reqItem.full_name}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-neutral-700 dark:text-neutral-300">
                                {reqItem.phone}
                              </td>
                              <td className="px-4 py-3 text-neutral-700 dark:text-neutral-300">
                                {reqItem.email}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-neutral-600 dark:text-neutral-300">
                                {formatDateTime(reqItem.created_at)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    disabled={busy}
                                    loading={
                                      approveAdminMutation.isPending &&
                                      approveAdminMutation.variables === reqItem.request_id
                                    }
                                    onClick={() =>
                                      approveAdminMutation.mutate(reqItem.request_id)
                                    }
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    disabled={busy}
                                    loading={
                                      rejectAdminMutation.isPending &&
                                      rejectAdminMutation.variables === reqItem.request_id
                                    }
                                    onClick={() =>
                                      rejectAdminMutation.mutate(reqItem.request_id)
                                    }
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    Reject
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-col gap-4">
                <div>
                  <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                    Daily Work Reports
                  </h2>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                    Submitted employee work reports
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <Select
                    label="Employee"
                    value={reportEmployeeId}
                    onChange={(event) => setReportEmployeeId(event.target.value)}
                  >
                    <option value="">All employees</option>
                    {reportEmployees.map((employee) => (
                      <option key={employee.employee_id} value={employee.employee_id}>
                        {employee.full_name} ({employee.employee_code})
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="From date"
                    type="date"
                    value={reportFromDate}
                    onChange={(event) => setReportFromDate(event.target.value)}
                  />
                  <Input
                    label="To date"
                    type="date"
                    value={reportToDate}
                    onChange={(event) => setReportToDate(event.target.value)}
                  />
                </div>

                {reportToDate && reportFromDate && reportToDate < reportFromDate ? (
                  <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                    The end date must be on or after the start date.
                  </p>
                ) : reportsQuery.isError ? (
                  <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                    Unable to load Daily Work Reports.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wider text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Date</th>
                          <th className="px-4 py-3 font-medium">Employee</th>
                          <th className="px-4 py-3 font-medium">Project</th>
                          <th className="px-4 py-3 font-medium">Work Completed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {reportsQuery.isLoading ? (
                          <tr>
                            <td colSpan="4" className="px-4 py-6">
                              <EMSLoader
                                operation="reports.generate"
                                label="Loading daily work reports…"
                                sublabel="Fetching employee submissions"
                                compact
                                size="sm"
                                tone="admin"
                                surface="minimal"
                              />
                            </td>
                          </tr>
                        ) : reports.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="px-4 py-8 text-center text-neutral-500">
                              No submitted reports found.
                            </td>
                          </tr>
                        ) : (
                          reports.map((report) => (
                            <tr key={report.report_id} className="align-top">
                              <td className="whitespace-nowrap px-4 py-3 text-neutral-700 dark:text-neutral-300">
                                {report.report_date}
                              </td>
                              <td className="px-4 py-3 text-neutral-700 dark:text-neutral-300">
                                {report.employee_name}
                              </td>
                              <td className="px-4 py-3 text-neutral-700 dark:text-neutral-300">
                                {report.project_name}
                              </td>
                              <td className="min-w-[280px] whitespace-pre-wrap px-4 py-3 text-neutral-700 dark:text-neutral-300">
                                {report.work_completed}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Suspense
            fallback={
              <Card>
                <CardContent className="flex min-h-48 items-center justify-center p-6">
                  <EMSLoader
                    operation="analytics.charts"
                    size="md"
                    tone="admin"
                    surface="minimal"
                  />
                </CardContent>
              </Card>
            }
          >
            <AdminAnalyticsSection />
          </Suspense>
        </>
      )}
    </div>
  );
}
