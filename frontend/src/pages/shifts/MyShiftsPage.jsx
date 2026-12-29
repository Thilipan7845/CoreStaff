import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  RefreshCw,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { shiftApi } from '../../api/shiftApi';
import { useAuth } from '../../context/AuthContext';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import { SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';

function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function weekRangeFrom(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = (dt.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(y, m - 1, d - dayOfWeek));
  const end = new Date(Date.UTC(y, m - 1, d - dayOfWeek + 6));
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function monthRangeFrom(year, month) {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

function formatTime12(hms) {
  if (!hms) return '—';
  const [hh, mm] = String(hms).split(':').map(Number);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(hour12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${period}`;
}

function selectClassName() {
  return 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';
}

function statusVariant(status) {
  if (status === 'Approved') return 'success';
  if (status === 'Rejected') return 'danger';
  return 'warning';
}

export default function MyShiftsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const today = todayIso();

  const [viewMode, setViewMode] = useState('weekly');
  const [anchorDate, setAnchorDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m };
  });

  const [reqDate, setReqDate] = useState(today);
  const [reqShiftId, setReqShiftId] = useState('');
  const [reason, setReason] = useState('');
  const [formErrors, setFormErrors] = useState({});

  const range = useMemo(() => {
    if (viewMode === 'weekly') return weekRangeFrom(anchorDate);
    return monthRangeFrom(selectedMonth.year, selectedMonth.month);
  }, [viewMode, anchorDate, selectedMonth]);

  const scheduleQuery = useQuery({
    queryKey: ['employee-shift-schedule', range.start, range.end],
    queryFn: () =>
      shiftApi.getMySchedule({
        start_date: range.start,
        end_date: range.end,
      }),
  });

  const shiftsQuery = useQuery({
    queryKey: ['shifts'],
    queryFn: shiftApi.getShifts,
  });

  const requestsQuery = useQuery({
    queryKey: ['employee-shift-requests'],
    queryFn: shiftApi.getMyChangeRequests,
  });

  const assignments = useMemo(
    () => scheduleQuery.data?.assignments || [],
    [scheduleQuery.data]
  );
  const holidays = useMemo(() => scheduleQuery.data?.holidays || [], [scheduleQuery.data]);
  const approvedLeaves = useMemo(
    () => scheduleQuery.data?.approved_leaves || [],
    [scheduleQuery.data]
  );
  const shifts = useMemo(() => shiftsQuery.data?.shifts || [], [shiftsQuery.data]);
  const requests = useMemo(() => requestsQuery.data?.requests || [], [requestsQuery.data]);

  const currentAssignmentForDate = useMemo(
    () => assignments.find((a) => a.shift_date === reqDate) || null,
    [assignments, reqDate]
  );

  const upcomingShifts = useMemo(
    () => assignments.filter((a) => a.shift_date >= today),
    [assignments, today]
  );

  const changeMutation = useMutation({
    mutationFn: (payload) => shiftApi.createChangeRequest(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Shift change request submitted.');
      setReason('');
      setReqShiftId('');
      setFormErrors({});
      queryClient.invalidateQueries({ queryKey: ['employee-shift-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-shift-change-requests'] });
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to submit shift change request.');
    },
  });

  const handleStepPeriod = (direction) => {
    if (viewMode === 'weekly') {
      setAnchorDate((prev) => addDaysIso(prev, direction * 7));
    } else {
      setSelectedMonth((prev) => {
        let nextMonth = prev.month + direction;
        let nextYear = prev.year;
        if (nextMonth < 1) {
          nextMonth = 12;
          nextYear -= 1;
        } else if (nextMonth > 12) {
          nextMonth = 1;
          nextYear += 1;
        }
        return { year: nextYear, month: nextMonth };
      });
    }
  };

  const handleSubmitRequest = (e) => {
    e.preventDefault();
    if (changeMutation.isPending) return;

    const errors = {};
    if (!reqDate) errors.requested_date = 'Requested date is required.';
    if (!currentAssignmentForDate) {
      errors.requested_date =
        'You have no assigned shift on this date in the currently loaded schedule range.';
    }
    if (!reqShiftId) errors.requested_shift_id = 'Please select a requested shift.';
    if (
      currentAssignmentForDate &&
      reqShiftId &&
      Number(reqShiftId) === currentAssignmentForDate.shift_id
    ) {
      errors.requested_shift_id = 'Requested shift must be different from your current shift.';
    }
    if (!reason.trim() || reason.trim().length < 3) {
      errors.reason = 'Please provide a reason (at least 3 characters).';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    changeMutation.mutate({
      requested_date: reqDate,
      requested_shift_id: Number(reqShiftId),
      reason: reason.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Shift Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            View your assigned shifts, upcoming schedule, holidays, and submit shift change requests.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={scheduleQuery.isFetching || requestsQuery.isFetching}
          onClick={() => {
            scheduleQuery.refetch();
            requestsQuery.refetch();
          }}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* 1. My Shift Schedule */}
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              Assigned Schedule ({range.start} to {range.end})
            </CardTitle>
            <CardDescription>
              {upcomingShifts.length} upcoming shift(s) in this period
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={viewMode === 'weekly' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('weekly')}
            >
              Weekly
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'monthly' ? 'primary' : 'secondary'}
              onClick={() => setViewMode('monthly')}
            >
              Monthly
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleStepPeriod(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleStepPeriod(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {(holidays.length > 0 || approvedLeaves.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {holidays.map((h) => (
                <Badge key={h.holiday_date} variant="info">
                  <CalendarDays className="h-3 w-3" />
                  Holiday: {formatDateOnly(h.holiday_date)} ({h.holiday_name})
                </Badge>
              ))}
              {approvedLeaves.map((ld) => (
                <Badge key={ld} variant="success">
                  Approved Leave: {formatDateOnly(ld)}
                </Badge>
              ))}
            </div>
          )}

          {scheduleQuery.isLoading ? (
            <SectionLoader operation="shifts.schedule" rows={3} />
          ) : assignments.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No shifts scheduled in this period"
              description="Check another week/month or contact your administrator."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Shift</th>
                    <th className="py-3 pr-4">Start Time</th>
                    <th className="py-3 pr-4">End Time</th>
                    <th className="py-3">Break</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {assignments.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                        {formatDateOnly(item.shift_date)}
                        {item.shift_date === today && (
                          <Badge variant="solid" className="ml-2">Today</Badge>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900 dark:text-white">
                            {item.shift_name}
                          </span>
                          {item.is_overnight && (
                            <Badge variant="info">
                              <Moon className="h-3 w-3" />
                              Overnight
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {formatTime12(item.start_time)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {formatTime12(item.end_time)}
                        {item.is_overnight ? ' (+1d)' : ''}
                      </td>
                      <td className="py-3 text-xs text-slate-600 dark:text-slate-300">
                        {item.break_duration} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Request Shift Change */}
      <Card>
        <CardHeader>
          <CardTitle>Request Shift Change</CardTitle>
          <CardDescription>
            Submit a shift change request for administrator review. Approved requests update your schedule automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmitRequest} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Employee Name"
                value={user?.full_name || ''}
                disabled
              />
              <Input
                label="Requested Date"
                type="date"
                required
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
                error={formErrors.requested_date}
              />
              <Input
                label="Current Shift"
                value={
                  currentAssignmentForDate
                    ? `${currentAssignmentForDate.shift_name} (${formatTime12(
                        currentAssignmentForDate.start_time
                      )} – ${formatTime12(currentAssignmentForDate.end_time)})`
                    : 'No shift assigned on selected date'
                }
                disabled
              />
              <div>
                <label
                  htmlFor="req-shift-select"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  Requested Shift <span className="text-rose-500">*</span>
                </label>
                <select
                  id="req-shift-select"
                  value={reqShiftId}
                  onChange={(e) => setReqShiftId(e.target.value)}
                  className={selectClassName()}
                >
                  <option value="">Select requested shift…</option>
                  {shifts
                    .filter((s) => s.id !== currentAssignmentForDate?.shift_id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shift_name} ({formatTime12(s.start_time)} – {formatTime12(s.end_time)})
                      </option>
                    ))}
                </select>
                {formErrors.requested_shift_id && (
                  <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                    {formErrors.requested_shift_id}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="req-reason"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Reason for Change <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="req-reason"
                rows={3}
                placeholder="Explain why you need to switch shifts on this date..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
              {formErrors.reason && (
                <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  {formErrors.reason}
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={changeMutation.isPending}>
                <Send className="h-4 w-4" />
                Submit Shift Change Request
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 3. Shift Request History */}
      <Card>
        <CardHeader>
          <CardTitle>Shift Request History</CardTitle>
          <CardDescription>
            Track approval status of your submitted shift change requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requestsQuery.isLoading ? (
            <SectionLoader operation="shifts.schedule" label="Loading shift requests…" rows={2} />
          ) : requests.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No shift change requests yet"
              description="Submitted shift change requests and their review status will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Current → Requested</th>
                    <th className="py-3 pr-4">Reason</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Submitted / Reviewed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {requests.map((req) => (
                    <tr key={req.id}>
                      <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                        {formatDateOnly(req.requested_date)}
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span>{req.current_shift_name}</span>
                        {' → '}
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          {req.requested_shift_name}
                        </span>
                      </td>
                      <td className="py-3 pr-4 max-w-xs text-xs text-slate-600 dark:text-slate-300">
                        {req.reason}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={statusVariant(req.approval_status)}>
                          {req.approval_status}
                        </Badge>
                      </td>
                      <td className="py-3 text-xs text-slate-600 dark:text-slate-300">
                        <div>{formatDateTime(req.created_at)}</div>
                        {req.reviewed_at && (
                          <div className="text-xs">
                            Reviewed {formatDateTime(req.reviewed_at)}
                            {req.reviewed_by_name ? ` by ${req.reviewed_by_name}` : ''}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
