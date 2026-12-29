import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Download, History, LogOut, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { attendanceApi } from '../../api/attendanceApi';
import { useAuth } from '../../context/AuthContext';
import { formatDateOnly, formatHours, formatNaiveIstTime, formatUtcToIstDateTime } from '../../utils/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DatePickerInput from '../../components/ui/DatePickerInput';
import EmptyState from '../../components/ui/EmptyState';
import PaginationControls from '../../components/ui/PaginationControls';
import { Skeleton } from '../../components/ui/Skeleton';
import { EMSLoader, SectionLoader } from '../../components/loaders';

const ATTENDANCE_STATUS = {
  PRESENT: { label: 'Present', variant: 'success' },
  ABSENT: { label: 'Absent', variant: 'danger' },
  NOT_CHECKED_IN: { label: 'Not Checked In', variant: 'warning' },
  APPROVED_LEAVE: { label: 'Approved Leave', variant: 'info' },
  HOLIDAY: { label: 'Holiday', variant: 'info' },
  WEEKEND: { label: 'Weekend', variant: 'default' },
  NO_RECORD: { label: 'No Record', variant: 'default' },
};
const EMPTY_SESSIONS = [];
const EMPTY_HISTORY = [];
const PAGE_SIZE = 5;

function statusPresentation(status) {
  return ATTENDANCE_STATUS[String(status || '').toUpperCase()] || {
    label: status ? String(status).replaceAll('_', ' ') : 'Not available',
    variant: 'default',
  };
}

function isActiveSession(session) {
  return session?.status === 'ACTIVE'
    || session?.logout_time_ist === null
    || session?.logout_time === null
    || session?.logout_time_utc === null;
}

function sessionDate(session) {
  const timestamp = session?.login_time_ist || session?.login_time;
  return timestamp ? String(timestamp).slice(0, 10) : null;
}

function weekdayFor(value) {
  if (!value) return '—';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '—';
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(date);
}

function todayIstIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function parseDdmmyyyyToIso(value) {
  const trimmed = String(value || '').trim();
  const match = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return null;
  const [, ddStr, mmStr, yyyyStr] = match;
  const dd = Number(ddStr);
  const mm = Number(mmStr);
  const yyyy = Number(yyyyStr);
  if (yyyy < 2000 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const dt = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (
    dt.getUTCFullYear() !== yyyy ||
    dt.getUTCMonth() !== mm - 1 ||
    dt.getUTCDate() !== dd
  ) {
    return null;
  }
  return `${yyyyStr}-${mmStr}-${ddStr}`;
}

function isoToDdmmyyyy(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
}

const INITIAL_DATE = new Date();
const INITIAL_MONTH = INITIAL_DATE.getMonth() + 1;
const INITIAL_YEAR = INITIAL_DATE.getFullYear();

export default function AttendancePage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { logout, isAdmin } = useAuth();
  const [viewMode, setViewMode] = useState('monthly');
  const [month, setMonth] = useState(INITIAL_MONTH);
  const [year, setYear] = useState(INITIAL_YEAR);
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [appliedRange, setAppliedRange] = useState(null);
  const [rangeError, setRangeError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [confirmCheckOut, setConfirmCheckOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [sessionsPage, setSessionsPage] = useState(1);

  const isCustomActive = viewMode === 'custom' && Boolean(appliedRange?.startDate && appliedRange?.endDate);
  const periodParams = isCustomActive
    ? { startDate: appliedRange.startDate, endDate: appliedRange.endDate }
    : { month, year };

  const todayQuery = useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: attendanceApi.getToday,
  });
  const summaryQuery = useQuery({
    queryKey: ['attendance', 'summary', isCustomActive ? 'custom' : 'monthly', periodParams],
    queryFn: () => attendanceApi.getSummary(periodParams),
  });
  const historyQuery = useQuery({
    queryKey: ['attendance', 'history', isCustomActive ? 'custom' : 'monthly', periodParams],
    queryFn: () => attendanceApi.getHistory(periodParams),
  });
  const sessionsQuery = useQuery({
    queryKey: ['attendance', 'sessions', isCustomActive ? 'custom' : 'monthly', periodParams],
    queryFn: () => attendanceApi.getSessions(periodParams),
  });

  const applyCustomRange = () => {
    setRangeError('');
    const startIso = parseDdmmyyyyToIso(fromInput);
    const endIso = parseDdmmyyyyToIso(toInput);
    if (!startIso || !endIso) {
      setRangeError('Enter valid From and To dates in DD-MM-YYYY format.');
      return;
    }
    const todayIso = todayIstIso();
    if (startIso > todayIso || endIso > todayIso) {
      setRangeError('Future dates are not allowed.');
      return;
    }
    if (startIso > endIso) {
      setRangeError('From Date cannot be later than To Date.');
      return;
    }
    setAppliedRange({ startDate: startIso, endDate: endIso });
    setHistoryPage(1);
    setSessionsPage(1);
  };

  const clearCustomRange = () => {
    setViewMode('monthly');
    setFromInput('');
    setToInput('');
    setAppliedRange(null);
    setRangeError('');
    setHistoryPage(1);
    setSessionsPage(1);
  };

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['attendance'] });
    toast.success('Attendance data refreshed');
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await attendanceApi.exportCsv(periodParams);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${filename}`);
    } catch (error) {
      toast.error(error?.normalized?.message || error?.message || 'Unable to export attendance CSV');
    } finally {
      setExporting(false);
    }
  };

  const checkOutAndSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      toast.success('You have been signed out.');
      navigate(isAdmin ? '/login/admin' : '/login', { replace: true });
    } catch (error) {
      toast.error(error?.normalized?.message || 'Unable to sign out.');
    } finally {
      setSigningOut(false);
    }
  };

  const today = todayQuery.data;
  const summary = summaryQuery.data;
  const history = historyQuery.data?.history ?? EMPTY_HISTORY;
  const sessions = sessionsQuery.data?.sessions || EMPTY_SESSIONS;
  const activeSession = sessions.find(isActiveSession);
  const sessionsByDate = useMemo(() => sessions.reduce((grouped, session) => {
    const date = sessionDate(session);
    if (date) {
      grouped[date] = [...(grouped[date] || []), session];
    }
    return grouped;
  }, {}), [sessions]);
  const isFetching = todayQuery.isFetching
    || summaryQuery.isFetching
    || historyQuery.isFetching
    || sessionsQuery.isFetching;
  const historyPageCount = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const sessionsPageCount = Math.max(1, Math.ceil(sessions.length / PAGE_SIZE));
  const safeHistoryPage = Math.max(1, Math.min(historyPage, historyPageCount));
  const safeSessionsPage = Math.max(1, Math.min(sessionsPage, sessionsPageCount));
  const paginatedHistory = history.slice(
    (safeHistoryPage - 1) * PAGE_SIZE,
    safeHistoryPage * PAGE_SIZE
  );
  const paginatedSessions = sessions.slice(
    (safeSessionsPage - 1) * PAGE_SIZE,
    safeSessionsPage * PAGE_SIZE
  );

  const monthOptions = Array.from({ length: 12 }, (_, index) => index + 1);
  const yearOptions = Array.from(
    { length: INITIAL_YEAR - 2000 + 1 },
    (_, index) => INITIAL_YEAR - index
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">Attendance</h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            Review daily status, period totals, and every recorded login session.
          </p>
        </div>
        <div className="flex flex-col items-start lg:items-end gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="View By"
              value={viewMode}
              onChange={(event) => {
                const nextMode = event.target.value;
                setViewMode(nextMode);
                setRangeError('');
                setHistoryPage(1);
                setSessionsPage(1);
              }}
              className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
            >
              <option value="monthly">Monthly View</option>
              <option value="custom">Custom Date Range</option>
            </select>

            {viewMode === 'monthly' ? (
              <>
                <select
                  aria-label="Attendance month"
                  value={month}
                  onChange={(event) => {
                    setMonth(Number(event.target.value));
                    setHistoryPage(1);
                    setSessionsPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {monthOptions.map((value) => (
                    <option key={value} value={value}>
                      {new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(2020, value - 1, 1))}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Attendance year"
                  value={year}
                  onChange={(event) => {
                    setYear(Number(event.target.value));
                    setHistoryPage(1);
                    setSessionsPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-950"
                >
                  {yearOptions.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </>
            ) : (
              <>
                <DatePickerInput
                  ariaLabel="From Date (DD-MM-YYYY)"
                  placeholder="From: DD-MM-YYYY"
                  maxIso={todayIstIso()}
                  value={fromInput}
                  onChange={(val) => {
                    setFromInput(val);
                    if (rangeError) setRangeError('');
                  }}
                />
                <DatePickerInput
                  ariaLabel="To Date (DD-MM-YYYY)"
                  placeholder="To: DD-MM-YYYY"
                  maxIso={todayIstIso()}
                  value={toInput}
                  onChange={(val) => {
                    setToInput(val);
                    if (rangeError) setRangeError('');
                  }}
                />
                <Button variant="secondary" onClick={applyCustomRange}>Apply Filter</Button>
                <Button variant="ghost" onClick={clearCustomRange}>Clear Filter</Button>
              </>
            )}

            <Button variant="secondary" icon={RefreshCw} loading={isFetching} onClick={refresh}>Refresh</Button>
            <Button variant="primary" icon={Download} loading={exporting} onClick={exportCsv}>Export CSV</Button>
          </div>
          {rangeError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {rangeError}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Today&apos;s Status</CardTitle>
              <CardDescription>{formatDateOnly(today?.attendance_date)}</CardDescription>
            </div>
            {today && (() => {
              const status = statusPresentation(today.status);
              return <Badge variant={status.variant}>{status.label}</Badge>;
            })()}
          </CardHeader>
          <CardContent>
            {todayQuery.isLoading ? (
              <EMSLoader operation="attendance.sync" compact size="sm" />
            )
              : todayQuery.isError ? (
                <div role="alert" className="space-y-2 text-sm text-rose-600">
                  <p>{todayQuery.error?.normalized?.message || 'Unable to load today’s attendance.'}</p>
                  <Button variant="secondary" size="sm" onClick={() => todayQuery.refetch()}>Retry</Button>
                </div>
              )
                : (
                  <>
                    <dl className="space-y-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">First Check-In</dt>
                        <dd className="font-medium">{today?.first_check_in ? formatNaiveIstTime(today.first_check_in) : 'Not recorded'}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">Latest Check-Out</dt>
                        <dd className="font-medium">{today?.latest_check_out ? formatNaiveIstTime(today.latest_check_out) : 'Not recorded'}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">Completed Hours</dt>
                        <dd className="font-medium">{formatHours(today?.completed_working_hours)}</dd>
                      </div>
                    </dl>
                    {activeSession ? (
                      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          Active session · started {formatNaiveIstTime(activeSession.login_time_ist || activeSession.login_time)}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          Signing in starts a session; signing out closes it.
                        </p>
                        <Button
                          className="mt-3"
                          variant="secondary"
                          size="sm"
                          icon={LogOut}
                          onClick={() => setConfirmCheckOut(true)}
                        >
                          Check out &amp; sign out
                        </Button>
                      </div>
                    ) : (
                      <p className="mt-4 text-xs text-slate-500">
                        Attendance check-in is recorded when you sign in to the portal.
                      </p>
                    )}
                  </>
                )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>{isCustomActive ? 'Selected Period Summary' : 'Monthly Summary'}</CardTitle>
              <CardDescription>
                {isCustomActive
                  ? `Showing summary for ${isoToDdmmyyyy(appliedRange.startDate)} to ${isoToDdmmyyyy(appliedRange.endDate)}.`
                  : 'Approved leave and missing records are calculated by the backend.'}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {summaryQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="status" aria-label="Loading monthly summary">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="mt-3 h-7 w-12" />
                  </div>
                ))}
              </div>
            )
              : summaryQuery.isError ? (
                <div role="alert" className="space-y-2 text-sm text-rose-600">
                  <p>{summaryQuery.error?.normalized?.message || 'Unable to load monthly summary.'}</p>
                  <Button variant="secondary" size="sm" onClick={() => summaryQuery.refetch()}>Retry</Button>
                </div>
              )
                : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ['Present Days', summary?.present_days],
                      ['Approved Leave', summary?.approved_leave_days],
                      ['Eligible Days', summary?.eligible_working_days],
                      ['Missing Records', summary?.missing_records],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] p-3.5">
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{value ?? 0}</p>
                      </div>
                    ))}
                  </div>
                )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Attendance History</CardTitle>
            <CardDescription>
              {isCustomActive
                ? `Filtered range: ${isoToDdmmyyyy(appliedRange.startDate)} to ${isoToDdmmyyyy(appliedRange.endDate)}`
                : 'Backend-reported dates and status for the selected month. Future dates are not marked absent.'}
            </CardDescription>
          </div>
          {isCustomActive && (
            <Badge variant="info">
              {isoToDdmmyyyy(appliedRange.startDate)} &ndash; {isoToDdmmyyyy(appliedRange.endDate)}
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {historyQuery.isLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading attendance history">
              {[0, 1, 2, 3, 4].map((item) => (
                <div key={item} className="grid grid-cols-6 gap-4 border-b border-slate-100 py-3 dark:border-slate-800">
                  {[0, 1, 2, 3, 4, 5].map((column) => (
                    <Skeleton key={column} className="h-4 w-full" />
                  ))}
                </div>
              ))}
            </div>
          )
            : historyQuery.isError ? (
              <div role="alert" className="space-y-2 text-sm text-rose-600">
                <p>{historyQuery.error?.normalized?.message || 'Unable to load attendance history.'}</p>
                <Button variant="secondary" size="sm" onClick={() => historyQuery.refetch()}>Retry</Button>
              </div>
            )
              : history.length ? (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--portal-line)] text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          <th className="px-3.5 py-3">Date / Day</th>
                          <th className="px-3.5 py-3">Status</th>
                          <th className="px-3.5 py-3">Check-In</th>
                          <th className="px-3.5 py-3">Check-Out</th>
                          <th className="px-3.5 py-3">Completed Hours</th>
                          <th className="px-3.5 py-3">Sessions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--portal-line)]">
                        {paginatedHistory.map((row) => {
                          const date = String(row.attendance_date || row.date || '').slice(0, 10);
                          const rowSessions = (sessionsByDate[date] || []).slice().sort((left, right) => (
                            String(left.login_time_ist || left.login_time || '').localeCompare(
                              String(right.login_time_ist || right.login_time || '')
                            )
                          ));
                          const status = statusPresentation(row.status);
                          return (
                            <tr key={date} className="align-top transition-colors hover:bg-[var(--portal-surface-soft)]">
                              <td className="px-3.5 py-3.5">
                                <span className="block font-semibold text-slate-900 dark:text-white">{formatDateOnly(date)}</span>
                                <span className="mt-0.5 block text-xs font-medium text-slate-600 dark:text-slate-300">{weekdayFor(date)}</span>
                                {row.holiday_name && <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{row.holiday_name}</span>}
                              </td>
                              <td className="px-3.5 py-3.5">
                                <Badge variant={status.variant} className="font-semibold">{status.label}</Badge>
                                {(row.late_login || row.early_logout) && (
                                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                                    {row.late_login && <Badge variant="warning" className="font-semibold">Late login</Badge>}
                                    {row.early_logout && <Badge variant="warning" className="font-semibold">Early logout</Badge>}
                                  </span>
                                )}
                              </td>
                              <td className="px-3.5 py-3.5 font-medium tabular-nums text-slate-800 dark:text-slate-100">{row.first_check_in ? formatNaiveIstTime(row.first_check_in) : '—'}</td>
                              <td className="px-3.5 py-3.5 font-medium tabular-nums text-slate-800 dark:text-slate-100">{row.latest_check_out ? formatNaiveIstTime(row.latest_check_out) : '—'}</td>
                              <td className="px-3.5 py-3.5 font-semibold tabular-nums text-slate-900 dark:text-white">{formatHours(row.completed_working_hours)}</td>
                              <td className="px-3.5 py-3.5 font-semibold tabular-nums text-slate-800 dark:text-slate-100">{rowSessions.length || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 space-y-3">
                    {paginatedHistory.map((row) => {
                      const date = String(row.attendance_date || row.date || '').slice(0, 10);
                      const rowSessions = (sessionsByDate[date] || []).slice().sort((left, right) => (
                        String(left.login_time_ist || left.login_time || '').localeCompare(
                          String(right.login_time_ist || right.login_time || '')
                        )
                      ));
                      return (
                        <div key={`${date}-details`} className="space-y-2">
                          {rowSessions.length > 0 && (
                            <details className="rounded-xl border border-slate-100 px-4 py-3 dark:border-slate-800">
                              <summary className="cursor-pointer text-sm font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-200">
                                {formatDateOnly(date)} — View {rowSessions.length} {rowSessions.length === 1 ? 'session' : 'sessions'}
                              </summary>
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {rowSessions.map((session) => (
                                  <div key={session.session_id} className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-900/70">
                                    <div className="flex items-center justify-between gap-2">
                                      <strong>Session {session.session_id}</strong>
                                      <Badge variant={isActiveSession(session) ? 'warning' : 'success'}>
                                        {isActiveSession(session) ? 'Active' : 'Completed'}
                                      </Badge>
                                    </div>
                                    <p className="mt-2 text-slate-600 dark:text-slate-400">
                                      Check-in: {formatNaiveIstTime(session.login_time_ist || session.login_time)}
                                    </p>
                                    <p className="mt-1 text-slate-600 dark:text-slate-400">
                                      Check-out: {isActiveSession(session)
                                        ? 'Active'
                                        : formatNaiveIstTime(session.logout_time_ist || session.logout_time)}
                                    </p>
                                    <p className="mt-1 text-slate-600 dark:text-slate-400">
                                      Duration: {formatHours(session.duration_hours)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <PaginationControls
                    page={safeHistoryPage}
                    totalPages={historyPageCount}
                    onPageChange={setHistoryPage}
                    label="attendance history"
                  />
                </>
              ) : (
                <EmptyState
                  icon={History}
                  title="No attendance history"
                  description="There are no backend-reported attendance dates for this month."
                />
              )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Login Sessions</CardTitle>
            <CardDescription>Each login is shown separately, including multiple sessions on the same day.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {sessionsQuery.isLoading ? (
            <SectionLoader operation="attendance.sync" label="Loading session history…" rows={3} className="!p-0" />
          )
            : sessionsQuery.isError ? (
              <div role="alert" className="space-y-2 text-sm text-rose-600">
                <p>{sessionsQuery.error?.normalized?.message || 'Unable to load session history.'}</p>
                <Button variant="secondary" size="sm" onClick={() => sessionsQuery.refetch()}>Retry</Button>
              </div>
            )
              : sessions.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--portal-line)] text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        <th className="px-3.5 py-3">Login</th>
                        <th className="px-3.5 py-3">Logout</th>
                        <th className="px-3.5 py-3">Duration</th>
                        <th className="px-3.5 py-3">Session</th>
                        <th className="px-3.5 py-3">Attendance notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--portal-line)]">
                      {paginatedSessions.map((session) => {
                        const active = isActiveSession(session);
                        return (
                          <tr key={session.session_id} className="transition-colors hover:bg-[var(--portal-surface-soft)]">
                            <td className="px-3.5 py-3.5 font-medium text-slate-900 dark:text-slate-100">{session.login_time_utc
                              ? formatUtcToIstDateTime(session.login_time_utc)
                              : formatDateOnly(session.login_time_ist || session.login_time)}
                              {!(session.login_time_utc) && (
                                <span className="block text-xs text-slate-600 dark:text-slate-300">
                                  {formatNaiveIstTime(session.login_time_ist || session.login_time)}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-3.5 font-medium text-slate-800 dark:text-slate-200">{active
                              ? <span className="font-semibold text-amber-700 dark:text-amber-300">Active</span>
                              : session.logout_time_utc
                                ? formatUtcToIstDateTime(session.logout_time_utc)
                                : `${formatDateOnly(session.logout_time_ist || session.logout_time)} ${formatNaiveIstTime(session.logout_time_ist || session.logout_time)}`}
                            </td>
                            <td className="px-3.5 py-3.5 font-semibold tabular-nums text-slate-900 dark:text-white">{formatHours(session.duration_hours)}</td>
                            <td className="px-3.5 py-3.5"><Badge variant={active ? 'warning' : 'success'} className="font-semibold">{active ? 'Active' : 'Completed'}</Badge></td>
                            <td className="px-3.5 py-3.5">
                              {session.late_login && <Badge variant="warning" className="font-semibold">Late login</Badge>}
                              {session.early_logout && <Badge variant="warning" className="font-semibold">Early logout</Badge>}
                              {!session.late_login && !session.early_logout && <span className="text-slate-600 dark:text-slate-300">—</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                  <PaginationControls
                    page={safeSessionsPage}
                    totalPages={sessionsPageCount}
                    onPageChange={setSessionsPage}
                    label="login sessions"
                  />
                </>
              ) : <EmptyState icon={Clock} title="No sessions" description="No login sessions have been recorded." />}
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={confirmCheckOut}
        onClose={() => setConfirmCheckOut(false)}
        onConfirm={checkOutAndSignOut}
        loading={signingOut}
        title="Check out and sign out"
        message="Signing out closes your current attendance session. You will need to sign in again to start another session."
        confirmLabel="Check out & sign out"
      />
    </div>
  );
}
