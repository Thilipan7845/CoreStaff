import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Download, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { attendanceApi } from '../../api/attendanceApi';
import { employeeApi } from '../../api/employeeApi';
import { referenceApi } from '../../api/referenceApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import PaginationControls from '../../components/ui/PaginationControls';
import Select from '../../components/ui/Select';
import { SectionLoader } from '../../components/loaders';

const today = new Date();
const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const EMPTY_LIST = [];
const PAGE_SIZE = 5;

function saveDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function statusVariant(status) {
  if (status === 'PRESENT') return 'success';
  if (status === 'APPROVED_LEAVE') return 'info';
  if (status === 'ABSENT') return 'danger';
  if (status === 'NOT_CHECKED_IN') return 'warning';
  if (status === 'NO_RECORD') return 'default';
  return 'default';
}

function statusLabel(status) {
  const labels = {
    PRESENT: 'Present',
    APPROVED_LEAVE: 'Approved leave',
    NOT_CHECKED_IN: 'Not checked in',
    NO_RECORD: 'No record',
    HOLIDAY: 'Holiday',
    WEEKEND: 'Weekend',
  };
  return labels[status] || String(status || 'Other').replaceAll('_', ' ');
}

function statusTone(status) {
  const tones = {
    PRESENT: 'bg-emerald-600 dark:bg-emerald-400',
    APPROVED_LEAVE: 'bg-sky-600 dark:bg-sky-400',
    NOT_CHECKED_IN: 'bg-orange-500 dark:bg-orange-400',
    NO_RECORD: 'bg-stone-500 dark:bg-stone-400',
    HOLIDAY: 'bg-amber-500 dark:bg-amber-400',
    WEEKEND: 'bg-slate-400 dark:bg-slate-500',
  };
  return tones[status] || 'bg-slate-500 dark:bg-slate-400';
}

export default function AdminAttendancePage() {
  const [mode, setMode] = useState('day');
  const [attendanceDate, setAttendanceDate] = useState(todayValue);
  const [month, setMonth] = useState(() => String(new Date().getMonth() + 1));
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [employeeId, setEmployeeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [exporting, setExporting] = useState(false);
  const [recordsPage, setRecordsPage] = useState(1);

  const employeesQuery = useQuery({
    queryKey: ['admin', 'attendance', 'employees'],
    queryFn: employeeApi.getAllEmployees,
  });
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });
  const recordsQuery = useQuery({
    queryKey: ['admin', 'attendance', mode, attendanceDate, month, year, employeeId, departmentId],
    queryFn: () => attendanceApi.getAdminRecords({
      ...(mode === 'day'
        ? { attendanceDate }
        : { month: Number(month) || 1, year: Number(year) || new Date().getFullYear() }),
      employeeId: employeeId || undefined,
      departmentId: departmentId || undefined,
    }),
  });

  const employees = employeesQuery.data?.employees || EMPTY_LIST;
  const departments = departmentsQuery.data?.departments || EMPTY_LIST;
  const records = useMemo(() => recordsQuery.data?.attendance || [], [recordsQuery.data]);
  const recordsPageCount = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const safeRecordsPage = Math.max(1, Math.min(recordsPage, recordsPageCount));
  const paginatedRecords = records.slice(
    (safeRecordsPage - 1) * PAGE_SIZE,
    safeRecordsPage * PAGE_SIZE
  );
  const attendanceInsights = useMemo(() => {
    const statusCounts = new Map();
    const hoursByDate = new Map();
    let totalHours = 0;
    records.forEach((record) => {
      statusCounts.set(record.status, (statusCounts.get(record.status) || 0) + 1);
      const hours = Number(record.working_hours) || 0;
      totalHours += hours;
      const date = String(record.attendance_date).slice(0, 10);
      hoursByDate.set(date, (hoursByDate.get(date) || 0) + hours);
    });
    const dailyHours = [...hoursByDate.entries()]
      .map(([date, hours]) => ({ date, hours }))
      .sort((left, right) => left.date.localeCompare(right.date))
      .slice(-14);
    return {
      statusCounts: [...statusCounts.entries()].sort((left, right) => left[0].localeCompare(right[0])),
      dailyHours,
      totalHours,
      maxDailyHours: Math.max(0, ...dailyHours.map((item) => item.hours)),
    };
  }, [records]);

  const downloadReport = async () => {
    setExporting(true);
    try {
      const filters = {
        employeeId: employeeId || undefined,
        departmentId: departmentId || undefined,
        ...(mode === 'day'
          ? { startDate: attendanceDate, endDate: attendanceDate }
          : { month: Number(month) || 1, year: Number(year) || new Date().getFullYear() }),
      };
      const result = await attendanceApi.exportAdminCsv(filters);
      saveDownload(result.blob, result.filename);
    } catch (error) {
      toast.error(error?.normalized?.message || error.message || 'Attendance export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-blue-300">
            Workforce operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Attendance
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Review the same check-in sessions recorded by the Employee Dashboard. Missing records are not treated as confirmed absences.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => recordsQuery.refetch()}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" icon={Download} loading={exporting} onClick={downloadReport}>
            Export CSV
          </Button>
        </div>
      </header>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
          <Select aria-label="Attendance period" value={mode} onChange={(event) => {
            setMode(event.target.value);
            setRecordsPage(1);
          }}>
            <option value="day">Single day</option>
            <option value="month">Month</option>
          </Select>
          {mode === 'day' ? (
            <label className="block">
              <span className="sr-only">Attendance date</span>
              <input
                type="date"
                value={attendanceDate}
                onChange={(event) => {
                  setAttendanceDate(event.target.value);
                  setRecordsPage(1);
                }}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
          ) : (
            <>
              <Select aria-label="Month" value={month} onChange={(event) => {
                setMonth(event.target.value);
                setRecordsPage(1);
              }}>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {new Date(2000, index).toLocaleString('en', { month: 'long' })}
                  </option>
                ))}
              </Select>
              <input
                aria-label="Year"
                type="number"
                min="2000"
                max="2100"
                value={year}
                onChange={(event) => {
                  setYear(event.target.value);
                  setRecordsPage(1);
                }}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </>
          )}
          <Select aria-label="Filter by employee" value={employeeId} onChange={(event) => {
            setEmployeeId(event.target.value);
            setRecordsPage(1);
          }}>
            <option value="">All employees</option>
            {employees.map((employee) => (
              <option key={employee.employee_id} value={employee.employee_id}>
                #{employee.employee_id} · {employee.full_name}
              </option>
            ))}
          </Select>
          <Select aria-label="Filter by department" value={departmentId} onChange={(event) => {
            setDepartmentId(event.target.value);
            setRecordsPage(1);
          }}>
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.department_id} value={department.department_id}>
                {department.department_name}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {records.length > 0 && (
        <section className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(260px,0.7fr)]" aria-label="Attendance insights">
          <Card className="admin-attendance-chart">
            <CardHeader>
              <div>
                <CardTitle>Recorded working hours</CardTitle>
                <CardDescription>
                  Backend-calculated totals · {attendanceInsights.totalHours.toFixed(1)} hours across returned records
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div
                className="flex h-36 items-end gap-2 border-b border-slate-200 px-1 pb-1 dark:border-slate-700 sm:gap-3"
                role="img"
                aria-label={`Daily backend-reported working hours for ${attendanceInsights.dailyHours.length} dates`}
              >
                {attendanceInsights.dailyHours.map(({ date, hours }) => (
                  <div key={date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {hours.toFixed(1)}h
                    </span>
                    <div className="flex h-20 w-full items-end rounded-t-md bg-slate-100 dark:bg-slate-800">
                      <span
                        title={`${date}: ${hours.toFixed(2)} hours`}
                        className="w-full rounded-t-md bg-emerald-700 transition-[height] duration-500 dark:bg-emerald-400"
                        style={{
                          height: attendanceInsights.maxDailyHours
                            ? `${(hours / attendanceInsights.maxDailyHours) * 100}%`
                            : '0%',
                        }}
                      />
                    </div>
                    <span className="text-[9px] text-slate-400">
                      {new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
                Only dates with returned attendance records are plotted. Missing dates are not treated as zero hours or confirmed absences.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Record status mix</CardTitle>
                <CardDescription>{records.length} returned employee-date records</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {attendanceInsights.statusCounts.map(([status, count]) => (
                <div key={status}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{statusLabel(status)}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${statusTone(status)}`}
                      style={{ width: `${(count / records.length) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      <Card className="overflow-hidden">
        {recordsQuery.isLoading ? (
          <SectionLoader operation="attendance.admin" tone="admin" rows={5} />
        ) : recordsQuery.isError ? (
          <div className="p-10 text-center text-sm text-rose-700 dark:text-rose-300">
            {recordsQuery.error?.normalized?.message || 'Unable to load attendance records.'}
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No attendance records"
            description="There are no employee records for this period and filter selection."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  {['Employee', 'Department', 'Date', 'Status', 'Check-in / sessions', 'Check-out', 'Hours'].map((label) => (
                    <th key={label} className="px-5 py-3.5 font-semibold">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedRecords.map((record) => (
                  <tr key={`${record.employee_id}-${record.attendance_date}`} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{record.employee_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">#{record.employee_id} · {record.employee_code}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{record.department || '—'}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-slate-600 dark:text-slate-300">{record.attendance_date}</td>
                    <td className="px-5 py-4"><Badge variant={statusVariant(record.status)}>{String(record.status).replaceAll('_', ' ')}</Badge></td>
                    <td className="px-5 py-4">
                      {record.sessions?.length ? (
                        <div className="space-y-1.5">
                          {record.sessions.map((session) => (
                            <p key={session.session_id} className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                              {new Date(session.login_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              {' · '}{session.duration_hours}h
                            </p>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {record.status === 'NOT_CHECKED_IN' ? 'No check-in recorded' : 'No session'}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {record.latest_check_out
                        ? new Date(record.latest_check_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '—'}
                    </td>
                    <td className="px-5 py-4 tabular-nums text-slate-700 dark:text-slate-200">{record.working_hours.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
            <div className="px-5 pb-5">
              <PaginationControls
                page={safeRecordsPage}
                totalPages={recordsPageCount}
                onPageChange={setRecordsPage}
                label="attendance records"
              />
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
