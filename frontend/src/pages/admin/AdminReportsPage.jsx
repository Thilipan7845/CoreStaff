import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileChartColumn, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../../api/adminApi';
import { attendanceApi } from '../../api/attendanceApi';
import { employeeApi } from '../../api/employeeApi';
import { payrollApi } from '../../api/payrollApi';
import { referenceApi } from '../../api/referenceApi';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import Select from '../../components/ui/Select';
import { ProcessingOverlay } from '../../components/loaders';

const reportOptions = [
  { value: 'employees', label: 'Employee report' },
  { value: 'attendance', label: 'Attendance report' },
  { value: 'leave', label: 'Leave report' },
  { value: 'payroll', label: 'Payroll report' },
  { value: 'departments', label: 'Department report' },
];

const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: new Date(2000, index).toLocaleString('en', { month: 'long' }),
}));
const EMPTY_LIST = [];

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AdminReportsPage() {
  const [reportType, setReportType] = useState('employees');
  const [month, setMonth] = useState(() => String(new Date().getMonth() + 1));
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [departmentId, setDepartmentId] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exporting, setExporting] = useState('');

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });
  const employeesQuery = useQuery({
    queryKey: ['admin', 'reports', 'employees'],
    queryFn: employeeApi.getAllEmployees,
  });
  const employees = employeesQuery.data?.employees || EMPTY_LIST;
  const employeesById = useMemo(
    () => new Map(employees.map((employee) => [employee.employee_id, employee])),
    [employees]
  );
  const departments = departmentsQuery.data?.departments || EMPTY_LIST;

  const reportQuery = useQuery({
    queryKey: ['admin', 'report-preview', reportType, month, year, departmentId, employmentStatus, status, startDate, endDate],
    enabled: reportType !== 'employees',
    queryFn: async () => {
      if (reportType === 'attendance') {
        return attendanceApi.getAdminReportRecords({
          month: Number(month) || 1,
          year: Number(year) || new Date().getFullYear(),
          departmentId: departmentId || undefined,
          status: status || undefined,
        });
      }
      if (reportType === 'leave') {
        return adminApi.getLeaveRequests({
          status: status || undefined,
          month: month || undefined,
          year: year || undefined,
        });
      }
      if (reportType === 'payroll') {
        return payrollApi.getAdminRecords({
          month: Number(month) || 1,
          year: Number(year) || new Date().getFullYear(),
          departmentId: departmentId || undefined,
          paymentStatus: status || undefined,
        });
      }
      return referenceApi.getDepartments();
    },
  });

  const matchingCount = useMemo(() => {
    if (reportType === 'employees') {
      return employees.filter((employee) =>
        (!departmentId || String(employee.department_id) === String(departmentId)) &&
        (!employmentStatus || String(employee.employment_status).toLowerCase() === employmentStatus.toLowerCase()) &&
        (!startDate || (employee.joining_date && employee.joining_date >= startDate)) &&
        (!endDate || (employee.joining_date && employee.joining_date <= endDate))
      ).length;
    }
    if (reportType === 'attendance') {
      return reportQuery.data?.total ?? 0;
    }
    if (reportType === 'leave') {
      const rows = reportQuery.data?.applications || [];
      return rows.filter((row) => {
        const employee = employeesById.get(row.employee_id);
        return !departmentId || String(employee?.department_id) === String(departmentId);
      }).length;
    }
    if (reportType === 'payroll') {
      const rows = reportQuery.data?.records || [];
      return rows.filter((row) => {
        const employee = employeesById.get(row.employee_id);
        return !departmentId || String(employee?.department_id) === String(departmentId);
      }).length;
    }
    const departments = reportQuery.data?.departments || EMPTY_LIST;
    return departments.filter((department) =>
      !departmentId || String(department.department_id) === String(departmentId)
    ).length;
  }, [reportType, employees, departmentId, employmentStatus, reportQuery.data, employeesById, startDate, endDate]);

  const exportReport = async (format) => {
    if (startDate && endDate && endDate < startDate) {
      toast.error('The end date must be on or after the start date.');
      return;
    }
    setExporting(format);
    try {
      let result;
      if (reportType === 'payroll') {
        result = format === 'pdf'
          ? await payrollApi.exportPdf({
              month: Number(month) || 1,
              year: Number(year) || new Date().getFullYear(),
              departmentId: departmentId || undefined,
              paymentStatus: status || undefined,
            })
          : await payrollApi.exportCsv({
              month: Number(month) || 1,
              year: Number(year) || new Date().getFullYear(),
              departmentId: departmentId || undefined,
              paymentStatus: status || undefined,
            });
      } else if (reportType === 'attendance') {
        result = await attendanceApi.exportAdminCsv({
          month: Number(month) || 1,
          year: Number(year) || new Date().getFullYear(),
          departmentId: departmentId || undefined,
          status: status || undefined,
        });
      } else {
        result = await adminApi.exportReport(reportType, {
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          month: ['leave', 'departments'].includes(reportType) ? month || undefined : undefined,
          year: ['leave', 'departments'].includes(reportType) ? year || undefined : undefined,
          departmentId: departmentId || undefined,
          employmentStatus: reportType === 'employees' ? employmentStatus || undefined : undefined,
          status: reportType === 'leave' ? status || undefined : undefined,
        });
      }
      download(result.blob, result.filename);
    } catch (error) {
      toast.error(error?.normalized?.message || error.message || 'Report export failed.');
    } finally {
      setExporting('');
    }
  };

  const supportsPeriod = ['attendance', 'leave', 'payroll'].includes(reportType);
  const supportsStatus = ['attendance', 'leave', 'payroll'].includes(reportType);

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-blue-300">
          Business intelligence
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Reports & Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Filter operational records and export the matching data from the shared FastAPI service.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileChartColumn className="h-4 w-4 text-emerald-700 dark:text-blue-300" />
            Report builder
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Select label="Report" value={reportType} onChange={(event) => {
              setReportType(event.target.value);
              setStatus('');
              setEmploymentStatus('');
            }}>
              {reportOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
            <Select label="Department" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.department_id} value={department.department_id}>
                  {department.department_name}
                </option>
              ))}
            </Select>
            {reportType === 'employees' && (
              <Select label="Employment status" value={employmentStatus} onChange={(event) => setEmploymentStatus(event.target.value)}>
                <option value="">All statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </Select>
            )}
            {supportsPeriod && (
              <>
                <Select label="Month" value={month} onChange={(event) => setMonth(event.target.value)}>
                  {monthOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </Select>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Year
                  </span>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    value={year}
                    onChange={(event) => setYear(event.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              </>
            )}
            {supportsStatus && (
              <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {reportType === 'attendance' && (
                  <>
                    <option value="PRESENT">Present</option>
                    <option value="NO_RECORD">No attendance record</option>
                    <option value="NOT_CHECKED_IN">Not checked in</option>
                    <option value="APPROVED_LEAVE">Approved leave</option>
                    <option value="HOLIDAY">Holiday</option>
                    <option value="WEEKEND">Weekend</option>
                  </>
                )}
                {reportType === 'leave' && (
                  <>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="CANCELLED">Cancelled</option>
                  </>
                )}
                {reportType === 'payroll' && (
                  <>
                    <option value="Pending">Pending</option>
                    <option value="Processing">Processing</option>
                    <option value="Paid">Paid</option>
                  </>
                )}
              </Select>
            )}
            {reportType === 'employees' && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    From date
                  </span>
                  <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900" />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    To date
                  </span>
                  <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900" />
                </label>
              </>
            )}
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Records matching selection
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
                {reportType === 'employees'
                  ? employeesQuery.isLoading ? '…' : matchingCount
                  : reportQuery.isLoading ? '…' : matchingCount}
              </p>
              {(reportQuery.isError || employeesQuery.isError) && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {reportQuery.error?.normalized?.message || employeesQuery.error?.normalized?.message || 'Unable to calculate the preview.'}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={Download} loading={exporting === 'csv'} onClick={() => exportReport('csv')}>
                Export CSV
              </Button>
              {reportType === 'payroll' && (
                <Button variant="secondary" icon={FileText} loading={exporting === 'pdf'} onClick={() => exportReport('pdf')}>
                  Export PDF
                </Button>
              )}
            </div>
          </div>
          {reportType === 'payroll' && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Payroll PDF and CSV use finalized payroll records for the selected period and payment status.
            </p>
          )}
        </CardContent>
      </Card>

      <ProcessingOverlay
        open={Boolean(exporting)}
        operation={exporting === 'pdf' ? 'export.pdf' : 'export.csv'}
        tone="admin"
      />
    </div>
  );
}
