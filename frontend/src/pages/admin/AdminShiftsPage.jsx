import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { employeeApi } from '../../api/employeeApi';
import { referenceApi } from '../../api/referenceApi';
import { shiftApi } from '../../api/shiftApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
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
  const dayOfWeek = (dt.getUTCDay() + 6) % 7; // Monday = 0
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

function requestStatusVariant(status) {
  if (status === 'Approved') return 'success';
  if (status === 'Rejected') return 'danger';
  return 'warning';
}

function lateStatusVariant(status) {
  if (status === 'LATE') return 'danger';
  if (status === 'ON_TIME') return 'success';
  if (status === 'HOLIDAY' || status === 'APPROVED_LEAVE') return 'info';
  return 'default';
}

const EMPTY_SHIFT_FORM = {
  shift_name: '',
  start_time: '09:00',
  end_time: '18:00',
  break_duration: 60,
};

export default function AdminShiftsPage() {
  const queryClient = useQueryClient();
  const today = todayIso();
  const [activeTab, setActiveTab] = useState('shifts');

  // Shift CRUD modal state
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftForm, setShiftForm] = useState(EMPTY_SHIFT_FORM);
  const [shiftErrors, setShiftErrors] = useState({});
  const [deleteShiftTarget, setDeleteShiftTarget] = useState(null);

  // Assignment state
  const [assignForm, setAssignForm] = useState({
    employee_id: '',
    shift_id: '',
    shift_date: today,
  });
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [editAssignForm, setEditAssignForm] = useState({ shift_id: '', shift_date: '' });
  const [deleteAssignTarget, setDeleteAssignTarget] = useState(null);

  // Roster state (weekly / monthly)
  const [rosterMode, setRosterMode] = useState('weekly');
  const [anchorDate, setAnchorDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m };
  });
  const [rosterFilters, setRosterFilters] = useState({
    shift_id: '',
    employee_id: '',
    department_id: '',
  });

  // Change requests & Late arrivals state
  const [requestFilter, setRequestFilter] = useState('Pending');
  const [lateFilters, setLateFilters] = useState({
    from_date: addDaysIso(today, -6),
    to_date: today,
    shift_id: '',
    employee_id: '',
  });

  const rosterRange = useMemo(() => {
    if (rosterMode === 'weekly') return weekRangeFrom(anchorDate);
    return monthRangeFrom(selectedMonth.year, selectedMonth.month);
  }, [rosterMode, anchorDate, selectedMonth]);

  const shiftsQuery = useQuery({
    queryKey: ['shifts'],
    queryFn: shiftApi.getShifts,
  });

  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: employeeApi.getAllEmployees,
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });

  const rosterQuery = useQuery({
    queryKey: ['admin-roster', rosterRange.start, rosterRange.end, rosterFilters],
    queryFn: () =>
      shiftApi.getWeeklyRoster({
        start_date: rosterRange.start,
        end_date: rosterRange.end,
        ...rosterFilters,
      }),
  });

  const requestsQuery = useQuery({
    queryKey: ['admin-shift-change-requests', requestFilter],
    queryFn: () => shiftApi.getAllChangeRequests(requestFilter || undefined),
  });

  const lateQuery = useQuery({
    queryKey: ['admin-shift-late-arrivals', lateFilters],
    queryFn: () => shiftApi.getLateArrivals(lateFilters),
  });

  const shifts = useMemo(() => shiftsQuery.data?.shifts || [], [shiftsQuery.data]);
  const employees = useMemo(
    () =>
      (employeesQuery.data?.employees || []).filter(
        (e) => String(e.employment_status || '').toLowerCase() === 'active'
      ),
    [employeesQuery.data]
  );
  const departments = useMemo(
    () => departmentsQuery.data?.departments || [],
    [departmentsQuery.data]
  );
  const assignments = useMemo(
    () => rosterQuery.data?.assignments || [],
    [rosterQuery.data]
  );
  const holidays = useMemo(() => rosterQuery.data?.holidays || [], [rosterQuery.data]);
  const changeRequests = useMemo(
    () => requestsQuery.data?.requests || [],
    [requestsQuery.data]
  );
  const lateRecords = useMemo(() => lateQuery.data?.records || [], [lateQuery.data]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['shifts'] });
    queryClient.invalidateQueries({ queryKey: ['admin-roster'] });
    queryClient.invalidateQueries({ queryKey: ['admin-shift-change-requests'] });
    queryClient.invalidateQueries({ queryKey: ['admin-shift-late-arrivals'] });
    queryClient.invalidateQueries({ queryKey: ['employee-shift-schedule'] });
    queryClient.invalidateQueries({ queryKey: ['employee-shift-requests'] });
  };

  // Shift CRUD mutations
  const saveShiftMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? shiftApi.updateShift(id, payload) : shiftApi.createShift(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Shift saved.');
      setShiftModalOpen(false);
      setEditingShift(null);
      setShiftErrors({});
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to save shift.');
    },
  });

  const deleteShiftMutation = useMutation({
    mutationFn: (id) => shiftApi.deleteShift(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Shift deleted.');
      setDeleteShiftTarget(null);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to delete shift.');
    },
  });

  // Assignment mutations
  const assignMutation = useMutation({
    mutationFn: (payload) => shiftApi.assignShift(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Shift assigned.');
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to assign shift.');
    },
  });

  const updateAssignMutation = useMutation({
    mutationFn: ({ id, payload }) => shiftApi.updateAssignment(id, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Assignment updated.');
      setEditingAssignment(null);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update assignment.');
    },
  });

  const deleteAssignMutation = useMutation({
    mutationFn: (id) => shiftApi.deleteAssignment(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Assignment removed.');
      setDeleteAssignTarget(null);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to remove assignment.');
    },
  });

  // Change request review mutation
  const reviewMutation = useMutation({
    mutationFn: ({ id, status }) => shiftApi.reviewChangeRequest(id, status),
    onSuccess: (res) => {
      toast.success(res?.message || 'Request updated.');
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to process request.');
    },
  });

  const openCreateShift = () => {
    setEditingShift(null);
    setShiftForm(EMPTY_SHIFT_FORM);
    setShiftErrors({});
    setShiftModalOpen(true);
  };

  const openEditShift = (shift) => {
    setEditingShift(shift);
    setShiftForm({
      shift_name: shift.shift_name,
      start_time: String(shift.start_time).slice(0, 5),
      end_time: String(shift.end_time).slice(0, 5),
      break_duration: shift.break_duration ?? 0,
    });
    setShiftErrors({});
    setShiftModalOpen(true);
  };

  const handleSaveShift = (e) => {
    e.preventDefault();
    const errors = {};
    if (!shiftForm.shift_name.trim() || shiftForm.shift_name.trim().length < 2) {
      errors.shift_name = 'Shift name must be at least 2 characters.';
    }
    if (!shiftForm.start_time) errors.start_time = 'Start time is required.';
    if (!shiftForm.end_time) errors.end_time = 'End time is required.';
    const breakMin = Number(shiftForm.break_duration);
    if (Number.isNaN(breakMin) || breakMin < 0 || breakMin > 480) {
      errors.break_duration = 'Break duration must be between 0 and 480 minutes.';
    }
    if (Object.keys(errors).length > 0) {
      setShiftErrors(errors);
      return;
    }
    saveShiftMutation.mutate({
      id: editingShift?.id,
      payload: {
        shift_name: shiftForm.shift_name.trim(),
        start_time: `${shiftForm.start_time}:00`,
        end_time: `${shiftForm.end_time}:00`,
        break_duration: breakMin,
      },
    });
  };

  const handleAssignSubmit = (e) => {
    e.preventDefault();
    if (!assignForm.employee_id || !assignForm.shift_id || !assignForm.shift_date) {
      toast.error('Please select an employee, shift, and date.');
      return;
    }
    assignMutation.mutate({
      employee_id: Number(assignForm.employee_id),
      shift_id: Number(assignForm.shift_id),
      shift_date: assignForm.shift_date,
    });
  };

  const openEditAssignment = (item) => {
    setEditingAssignment(item);
    setEditAssignForm({
      shift_id: String(item.shift_id),
      shift_date: item.shift_date,
    });
  };

  const handleStepPeriod = (direction) => {
    if (rosterMode === 'weekly') {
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

  const tabs = [
    { id: 'shifts', label: 'Shift Management' },
    { id: 'assign', label: 'Employee Shift Assignment' },
    { id: 'roster', label: 'Weekly & Monthly Roster' },
    { id: 'requests', label: 'Change Requests & Late Arrivals' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Shift Scheduling &amp; Work Roster
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Configure shifts, assign employee schedules, manage rosters, and review shift change requests.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={invalidateAll}
            loading={shiftsQuery.isFetching || rosterQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={openCreateShift}>
            <Plus className="h-4 w-4" />
            Create Shift
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SHIFT MANAGEMENT */}
      {activeTab === 'shifts' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>Configured Shifts</CardTitle>
              <CardDescription>
                Morning, General, Evening, Night, and custom shifts stored in MySQL.
              </CardDescription>
            </div>
            <Badge variant="default">{shifts.length} shifts</Badge>
          </CardHeader>
          <CardContent>
            {shiftsQuery.isLoading ? (
              <SectionLoader operation="shifts.schedule" label="Loading shift definitions…" tone="admin" rows={4} />
            ) : shifts.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No shifts configured"
                description="Create your first shift to begin scheduling employees."
                action={
                  <Button onClick={openCreateShift}>
                    <Plus className="h-4 w-4" />
                    Create Shift
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-3 pr-4">Shift Name</th>
                      <th className="py-3 pr-4">Start Time</th>
                      <th className="py-3 pr-4">End Time</th>
                      <th className="py-3 pr-4">Break</th>
                      <th className="py-3 pr-4">Net Duration</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {shifts.map((shift) => (
                      <tr key={shift.id}>
                        <td className="py-3.5 pr-4 font-medium text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2">
                            <span>{shift.shift_name}</span>
                            {shift.is_overnight && (
                              <Badge variant="info">
                                <Moon className="h-3 w-3" />
                                Overnight
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                          {formatTime12(shift.start_time)}
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                          {formatTime12(shift.end_time)}
                          {shift.is_overnight ? ' (+1d)' : ''}
                        </td>
                        <td className="py-3.5 pr-4 text-slate-600 dark:text-slate-300">
                          {shift.break_duration} min
                        </td>
                        <td className="py-3.5 pr-4 text-slate-600 dark:text-slate-300">
                          {shift.duration_hours} hrs
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openEditShift(shift)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setDeleteShiftTarget(shift)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: EMPLOYEE SHIFT ASSIGNMENT */}
      {activeTab === 'assign' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Assign Shift to Employee</CardTitle>
              <CardDescription>
                Overlapping shifts (including overnight carry-overs) and duplicate employee/date assignments are blocked.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAssignSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div>
                  <label
                    htmlFor="assign-employee"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
                  >
                    Employee <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="assign-employee"
                    value={assignForm.employee_id}
                    onChange={(e) => setAssignForm((p) => ({ ...p, employee_id: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">Select active employee…</option>
                    {employees.map((emp) => (
                      <option key={emp.employee_id} value={emp.employee_id}>
                        {emp.full_name} ({emp.employee_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assign-shift"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
                  >
                    Shift <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="assign-shift"
                    value={assignForm.shift_id}
                    onChange={(e) => setAssignForm((p) => ({ ...p, shift_id: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">Select shift…</option>
                    {shifts.map((sh) => (
                      <option key={sh.id} value={sh.id}>
                        {sh.shift_name} ({formatTime12(sh.start_time)} – {formatTime12(sh.end_time)})
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  id="assign-date"
                  label="Shift Date"
                  type="date"
                  required
                  value={assignForm.shift_date}
                  onChange={(e) => setAssignForm((p) => ({ ...p, shift_date: e.target.value }))}
                />

                <div className="flex items-end">
                  <Button type="submit" className="w-full" loading={assignMutation.isPending}>
                    <UserCheck className="h-4 w-4" />
                    Assign Shift
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Current Roster Assignments ({rosterRange.start} to {rosterRange.end})</CardTitle>
            </CardHeader>
            <CardContent>
              {rosterQuery.isLoading ? (
                <SectionLoader operation="shifts.schedule" label="Loading shift assignments…" tone="admin" rows={4} />
              ) : assignments.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No shift assignments in this range"
                  description="Assign an employee above or switch to another week/month in the Roster tab."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-3 pr-4">Date</th>
                        <th className="py-3 pr-4">Employee</th>
                        <th className="py-3 pr-4">Department</th>
                        <th className="py-3 pr-4">Shift</th>
                        <th className="py-3 pr-4">Timings</th>
                        <th className="py-3 pr-4">Assigned By</th>
                        <th className="py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {assignments.map((item) => (
                        <tr key={item.id}>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {formatDateOnly(item.shift_date)}
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900 dark:text-white">{item.employee_name}</p>
                            <p className="text-xs font-mono text-slate-500">{item.employee_code}</p>
                          </td>
                          <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                            {item.department || '—'}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={item.is_overnight ? 'info' : 'default'}>
                              {item.shift_name}
                            </Badge>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatTime12(item.start_time)} – {formatTime12(item.end_time)}
                            {item.is_overnight ? ' (+1d)' : ''}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                            {item.assigned_by_name || '—'}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openEditAssignment(item)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => setDeleteAssignTarget(item)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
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
      )}

      {/* TAB 3: WEEKLY & MONTHLY ROSTER */}
      {activeTab === 'roster' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={rosterMode === 'weekly' ? 'primary' : 'secondary'}
                    onClick={() => setRosterMode('weekly')}
                  >
                    Weekly Roster
                  </Button>
                  <Button
                    size="sm"
                    variant={rosterMode === 'monthly' ? 'primary' : 'secondary'}
                    onClick={() => setRosterMode('monthly')}
                  >
                    Monthly Roster
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => handleStepPeriod(-1)}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 px-2">
                    {rosterRange.start} to {rosterRange.end}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => handleStepPeriod(1)}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  aria-label="Filter roster by shift"
                  value={rosterFilters.shift_id}
                  onChange={(e) => setRosterFilters((p) => ({ ...p, shift_id: e.target.value }))}
                  className={selectClassName()}
                >
                  <option value="">All Shifts</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>{s.shift_name}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter roster by employee"
                  value={rosterFilters.employee_id}
                  onChange={(e) => setRosterFilters((p) => ({ ...p, employee_id: e.target.value }))}
                  className={selectClassName()}
                >
                  <option value="">All Employees</option>
                  {employees.map((e) => (
                    <option key={e.employee_id} value={e.employee_id}>
                      {e.full_name} ({e.employee_code})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter roster by department"
                  value={rosterFilters.department_id}
                  onChange={(e) => setRosterFilters((p) => ({ ...p, department_id: e.target.value }))}
                  className={selectClassName()}
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {holidays.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span className="font-semibold">Company Holidays in range:</span>
              {holidays.map((h) => (
                <Badge key={h.holiday_date} variant="info">
                  {formatDateOnly(h.holiday_date)} — {h.holiday_name}
                </Badge>
              ))}
            </div>
          )}

          <Card>
            <CardContent className="pt-5">
              {rosterQuery.isLoading ? (
                <SectionLoader operation="shifts.schedule" label="Loading shift roster…" tone="admin" rows={4} />
              ) : assignments.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No scheduled shifts for this period"
                  description="Adjust filters or assign shifts in the Employee Shift Assignment tab."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[800px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-3 pr-4">Date</th>
                        <th className="py-3 pr-4">Employee</th>
                        <th className="py-3 pr-4">Department</th>
                        <th className="py-3 pr-4">Shift</th>
                        <th className="py-3 pr-4">Start – End</th>
                        <th className="py-3">Assigned By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {assignments.map((item) => (
                        <tr key={item.id}>
                          <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                            {formatDateOnly(item.shift_date)}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="font-medium text-slate-900 dark:text-white">{item.employee_name}</span>{' '}
                            <span className="text-xs font-mono text-slate-500">({item.employee_code})</span>
                          </td>
                          <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                            {item.department || '—'}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={item.is_overnight ? 'info' : 'default'}>
                              {item.shift_name}
                            </Badge>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                            {formatTime12(item.start_time)} – {formatTime12(item.end_time)}
                            {item.is_overnight ? ' (+1d)' : ''}
                          </td>
                          <td className="py-3 text-xs text-slate-600 dark:text-slate-300">
                            {item.assigned_by_name || '—'}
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
      )}

      {/* TAB 4: CHANGE REQUESTS & LATE ARRIVALS */}
      {activeTab === 'requests' && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Employee Shift Change Requests</CardTitle>
                <CardDescription>
                  Approving a request atomically updates the employee&apos;s shift assignment after overlap verification.
                </CardDescription>
              </div>
              <select
                aria-label="Filter change requests by status"
                value={requestFilter}
                onChange={(e) => setRequestFilter(e.target.value)}
                className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="">All Requests</option>
              </select>
            </CardHeader>
            <CardContent>
              {requestsQuery.isLoading ? (
                <SectionLoader operation="shifts.schedule" tone="admin" rows={4} />
              ) : changeRequests.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No shift change requests"
                  description="No requests match the selected status filter."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[840px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-3 pr-4">Employee</th>
                        <th className="py-3 pr-4">Date</th>
                        <th className="py-3 pr-4">Current → Requested</th>
                        <th className="py-3 pr-4">Reason</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {changeRequests.map((req) => (
                        <tr key={req.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-slate-900 dark:text-white">{req.employee_name}</p>
                            <p className="text-xs font-mono text-slate-500">{req.employee_code}</p>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                            {formatDateOnly(req.requested_date)}
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            <span className="font-medium">{req.current_shift_name}</span>
                            {' → '}
                            <span className="font-semibold text-blue-700 dark:text-blue-400">
                              {req.requested_shift_name}
                            </span>
                          </td>
                          <td className="py-3 pr-4 max-w-xs text-xs text-slate-600 dark:text-slate-300">
                            {req.reason}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={requestStatusVariant(req.approval_status)}>
                              {req.approval_status}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            {req.approval_status === 'Pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  size="sm"
                                  disabled={reviewMutation.isPending}
                                  onClick={() =>
                                    reviewMutation.mutate({ id: req.id, status: 'Approved' })
                                  }
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={reviewMutation.isPending}
                                  onClick={() =>
                                    reviewMutation.mutate({ id: req.id, status: 'Rejected' })
                                  }
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Reject
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {req.reviewed_by_name ? `By ${req.reviewed_by_name}` : '—'}
                              </span>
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

          <Card>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
                  Shift-Based Attendance &amp; Late Arrivals
                </CardTitle>
                <CardDescription>
                  Compares actual check-in times against assigned shift start times (respecting holidays &amp; approved leaves).
                </CardDescription>
              </div>
              <Badge variant={lateQuery.data?.late_count ? 'danger' : 'default'}>
                {lateQuery.data?.late_count ?? 0} late arrivals
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <Input
                  label="From Date"
                  type="date"
                  value={lateFilters.from_date}
                  onChange={(e) => setLateFilters((p) => ({ ...p, from_date: e.target.value }))}
                />
                <Input
                  label="To Date"
                  type="date"
                  value={lateFilters.to_date}
                  onChange={(e) => setLateFilters((p) => ({ ...p, to_date: e.target.value }))}
                />
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Shift
                  </label>
                  <select
                    value={lateFilters.shift_id}
                    onChange={(e) => setLateFilters((p) => ({ ...p, shift_id: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">All Shifts</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>{s.shift_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Employee
                  </label>
                  <select
                    value={lateFilters.employee_id}
                    onChange={(e) => setLateFilters((p) => ({ ...p, employee_id: e.target.value }))}
                    className={selectClassName()}
                  >
                    <option value="">All Employees</option>
                    {employees.map((e) => (
                      <option key={e.employee_id} value={e.employee_id}>
                        {e.full_name} ({e.employee_code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {lateQuery.isLoading ? (
                <SectionLoader operation="shifts.schedule" tone="admin" rows={4} />
              ) : lateRecords.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No shift attendance records"
                  description="No shift assignments found in the selected date range."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-3 pr-4">Date</th>
                        <th className="py-3 pr-4">Employee</th>
                        <th className="py-3 pr-4">Assigned Shift</th>
                        <th className="py-3 pr-4">Actual Check-In</th>
                        <th className="py-3 pr-4">Late Duration</th>
                        <th className="py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {lateRecords.map((rec) => (
                        <tr key={rec.assignment_id}>
                          <td className="py-3 pr-4 font-mono text-xs whitespace-nowrap">
                            {formatDateOnly(rec.shift_date)}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="font-medium">{rec.employee_name}</span>{' '}
                            <span className="text-xs font-mono text-slate-500">({rec.employee_code})</span>
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            {rec.shift_name} ({formatTime12(rec.shift_start_time)})
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs">
                            {rec.actual_check_in ? formatDateTime(rec.actual_check_in) : '—'}
                          </td>
                          <td className="py-3 pr-4 text-xs font-semibold tabular-nums">
                            {rec.is_late ? `${rec.late_minutes} min` : '0 min'}
                          </td>
                          <td className="py-3">
                            <Badge variant={lateStatusVariant(rec.status)}>
                              {rec.status}
                            </Badge>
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
      )}

      {/* Create / Edit Shift Modal */}
      <Modal
        isOpen={shiftModalOpen}
        onClose={() => !saveShiftMutation.isPending && setShiftModalOpen(false)}
        title={editingShift ? 'Edit Shift' : 'Create New Shift'}
        description="Define shift timings. End time earlier than or equal to start time is treated as an overnight shift."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveShift} className="space-y-4" noValidate>
          <Input
            label="Shift Name"
            required
            placeholder="e.g. Morning Shift"
            value={shiftForm.shift_name}
            onChange={(e) => setShiftForm((p) => ({ ...p, shift_name: e.target.value }))}
            error={shiftErrors.shift_name}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Start Time"
              type="time"
              required
              value={shiftForm.start_time}
              onChange={(e) => setShiftForm((p) => ({ ...p, start_time: e.target.value }))}
              error={shiftErrors.start_time}
            />
            <Input
              label="End Time"
              type="time"
              required
              value={shiftForm.end_time}
              onChange={(e) => setShiftForm((p) => ({ ...p, end_time: e.target.value }))}
              error={shiftErrors.end_time}
            />
          </div>
          <Input
            label="Break Duration (minutes)"
            type="number"
            min={0}
            max={480}
            required
            value={shiftForm.break_duration}
            onChange={(e) => setShiftForm((p) => ({ ...p, break_duration: e.target.value }))}
            error={shiftErrors.break_duration}
          />
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShiftModalOpen(false)}
              disabled={saveShiftMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saveShiftMutation.isPending}>
              {editingShift ? 'Save Changes' : 'Create Shift'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Assignment Modal */}
      <Modal
        isOpen={Boolean(editingAssignment)}
        onClose={() => !updateAssignMutation.isPending && setEditingAssignment(null)}
        title="Edit Shift Assignment"
        description={
          editingAssignment
            ? `${editingAssignment.employee_name} (${editingAssignment.employee_code})`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Shift
            </label>
            <select
              value={editAssignForm.shift_id}
              onChange={(e) => setEditAssignForm((p) => ({ ...p, shift_id: e.target.value }))}
              className={selectClassName()}
            >
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shift_name} ({formatTime12(s.start_time)} – {formatTime12(s.end_time)})
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Shift Date"
            type="date"
            value={editAssignForm.shift_date}
            onChange={(e) => setEditAssignForm((p) => ({ ...p, shift_date: e.target.value }))}
          />
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button variant="secondary" onClick={() => setEditingAssignment(null)}>
              Cancel
            </Button>
            <Button
              loading={updateAssignMutation.isPending}
              onClick={() =>
                updateAssignMutation.mutate({
                  id: editingAssignment.id,
                  payload: {
                    shift_id: Number(editAssignForm.shift_id),
                    shift_date: editAssignForm.shift_date,
                  },
                })
              }
            >
              Save Assignment
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteShiftTarget)}
        onClose={() => setDeleteShiftTarget(null)}
        onConfirm={() => deleteShiftMutation.mutate(deleteShiftTarget.id)}
        loading={deleteShiftMutation.isPending}
        title="Delete Shift"
        description={`Are you sure you want to delete "${deleteShiftTarget?.shift_name}"? Shifts in use cannot be deleted.`}
        confirmText="Delete"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={Boolean(deleteAssignTarget)}
        onClose={() => setDeleteAssignTarget(null)}
        onConfirm={() => deleteAssignMutation.mutate(deleteAssignTarget.id)}
        loading={deleteAssignMutation.isPending}
        title="Remove Shift Assignment"
        description={`Remove ${deleteAssignTarget?.shift_name} assignment for ${deleteAssignTarget?.employee_name} on ${deleteAssignTarget?.shift_date}?`}
        confirmText="Remove"
        variant="danger"
      />
    </div>
  );
}
