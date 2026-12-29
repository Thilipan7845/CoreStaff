import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Settings2,
  WalletCards,
  BadgeCheck,
  CheckCircle2,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { payrollApi } from '../../api/payrollApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Select from '../../components/ui/Select';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { ProcessingOverlay, SectionLoader } from '../../components/loaders';

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function money(value) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(value));
}

export default function PayrollReportsPage() {
  const queryClient = useQueryClient();
  const [initialPeriod] = useState(() => ({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  }));
  const [month, setMonth] = useState(initialPeriod.month);
  const [year, setYear] = useState(initialPeriod.year);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [exporting, setExporting] = useState('');
  const [activeTab, setActiveTab] = useState('management');
  const [editingRecord, setEditingRecord] = useState(null);
  const [draftAllowances, setDraftAllowances] = useState('');
  const [draftDeductions, setDraftDeductions] = useState('');
  const [editingSalary, setEditingSalary] = useState(null);
  const [salaryForm, setSalaryForm] = useState({
    basic_salary: '',
    default_allowances: '',
    default_deductions: '',
  });

  const salaryQuery = useQuery({
    queryKey: ['payroll', 'admin', 'salary-structures'],
    queryFn: payrollApi.getSalaryStructures,
  });

  const recordsQuery = useQuery({
    queryKey: ['payroll', 'admin', 'records', month, year, paymentStatus],
    queryFn: () => payrollApi.getAdminRecords({
      month,
      year,
      paymentStatus: paymentStatus || undefined,
    }),
  });

  const records = useMemo(() => recordsQuery.data?.records || [], [recordsQuery.data]);
  const finalizedRecords = useMemo(
    () => records.filter((record) => record.is_finalized),
    [records]
  );
  const salaryStructures = salaryQuery.data?.employees || [];

  const generateMutation = useMutation({
    mutationFn: () => payrollApi.generate(month, year),
    onSuccess: (response) => {
      toast.success(
        `Payroll generated: ${response.created_count} created, ${response.already_exists_count} already existed.`
      );
      queryClient.invalidateQueries({ queryKey: ['payroll', 'admin', 'records'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to generate payroll.');
    },
  });

  const draftMutation = useMutation({
    mutationFn: ({ payrollId, payload }) => payrollApi.updateDraft(payrollId, payload),
    onSuccess: () => {
      toast.success('Payroll draft updated and net salary recalculated.');
      setEditingRecord(null);
      queryClient.invalidateQueries({ queryKey: ['payroll', 'admin', 'records'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to update payroll draft.');
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: (payrollId) => payrollApi.finalize(payrollId),
    onSuccess: () => {
      toast.success('Payroll record finalized.');
      queryClient.invalidateQueries({ queryKey: ['payroll', 'admin', 'records'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to finalize payroll.');
    },
  });

  const paymentMutation = useMutation({
    mutationFn: ({ payrollId, status }) => payrollApi.updatePayment(payrollId, status),
    onSuccess: (_, variables) => {
      toast.success(
        variables.status === 'Paid'
          ? 'Payment confirmed and payment date recorded.'
          : 'Payment status updated.'
      );
      queryClient.invalidateQueries({ queryKey: ['payroll', 'admin', 'records'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to update payment status.');
    },
  });

  const salaryMutation = useMutation({
    mutationFn: ({ employeeId, payload }) => payrollApi.updateSalaryStructure(employeeId, payload),
    onSuccess: () => {
      toast.success('Employee salary details updated.');
      setEditingSalary(null);
      queryClient.invalidateQueries({ queryKey: ['payroll', 'admin', 'salary-structures'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to update salary details.');
    },
  });

  const openDraftEditor = (record) => {
    setEditingRecord(record);
    setDraftAllowances(String(record.allowances ?? 0));
    setDraftDeductions(String(record.deductions ?? 0));
  };

  const openSalaryEditor = (employee) => {
    setEditingSalary(employee);
    setSalaryForm({
      basic_salary: employee.basic_salary === null ? '' : String(employee.basic_salary),
      default_allowances: String(employee.default_allowances ?? 0),
      default_deductions: String(employee.default_deductions ?? 0),
    });
  };

  const submitDraft = (event) => {
    event.preventDefault();
    if (!editingRecord) return;
    draftMutation.mutate({
      payrollId: editingRecord.payroll_id,
      payload: {
        allowances: Number(draftAllowances),
        deductions: Number(draftDeductions),
      },
    });
  };

  const submitSalary = (event) => {
    event.preventDefault();
    if (!editingSalary) return;
    salaryMutation.mutate({
      employeeId: editingSalary.employee_id,
      payload: {
        basic_salary: Number(salaryForm.basic_salary),
        default_allowances: Number(salaryForm.default_allowances),
        default_deductions: Number(salaryForm.default_deductions),
      },
    });
  };

  const exportReport = async (format) => {
    setExporting(format);
    try {
      const result = format === 'csv'
        ? await payrollApi.exportCsv({
            month,
            year,
            paymentStatus: paymentStatus || undefined,
          })
        : await payrollApi.exportPdf({
            month,
            year,
            paymentStatus: paymentStatus || undefined,
          });
      downloadBlob(result.blob, result.filename);
      toast.success(`Downloaded ${result.filename}`);
    } catch (error) {
      toast.error(error?.normalized?.message || `Unable to export ${format.toUpperCase()} report.`);
    } finally {
      setExporting('');
    }
  };

  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' })
    .format(new Date(year, month - 1, 1));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">Payroll Reports</h2>
          <p className="text-sm text-slate-500">
            Finalized payroll records for {monthName} {year}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={RefreshCw}
            loading={recordsQuery.isFetching}
            onClick={() => recordsQuery.refetch()}
          >
            Refresh
          </Button>
          <Button
            variant="secondary"
            icon={FileSpreadsheet}
            loading={exporting === 'csv'}
            onClick={() => exportReport('csv')}
          >
            Export CSV
          </Button>
          <Button
            variant="primary"
            icon={FileText}
            loading={exporting === 'pdf'}
            onClick={() => exportReport('pdf')}
          >
            Export PDF
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <Select
            aria-label="Payroll month"
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
          >
            {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>
                {new Intl.DateTimeFormat('en-US', { month: 'long' })
                  .format(new Date(2020, value - 1, 1))}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Payroll year"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
          >
            {Array.from({ length: 11 }, (_, index) => initialPeriod.year - index).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </Select>
          <Select
            aria-label="Payment status"
            value={paymentStatus}
            onChange={(event) => setPaymentStatus(event.target.value)}
          >
            <option value="">All payment statuses</option>
            <option value="Pending">Pending</option>
            <option value="Processing">Processing</option>
            <option value="Paid">Paid</option>
          </Select>
        </CardContent>
      </Card>

      <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-950">
        <button
          type="button"
          onClick={() => setActiveTab('management')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'management'
              ? 'bg-emerald-700 text-white dark:bg-blue-600'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Payroll Management
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('salary')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === 'salary'
              ? 'bg-emerald-700 text-white dark:bg-blue-600'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Salary Details
        </button>
      </div>

      {activeTab === 'management' && (
        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>Monthly Payroll</CardTitle>
              <p className="mt-1 text-sm text-slate-500">Generate, review, finalize, and confirm payments.</p>
            </div>
            <Button
              icon={WalletCards}
              loading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              Generate Payroll
            </Button>
          </CardHeader>
          {recordsQuery.isLoading ? (
            <SectionLoader operation="payroll.calculate" tone="admin" rows={5} />
          ) : finalizedRecords.length === 0 ? (
            <EmptyState
              icon={WalletCards}
              title="No payroll records"
              description="Generate payroll for this month and year to begin review."
              action={
                <Button variant="secondary" onClick={() => generateMutation.mutate()} loading={generateMutation.isPending}>
                  Generate Payroll
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <tr>
                    {['Employee', 'Basic', 'Allowances', 'Deductions', 'Net', 'Status', 'Actions'].map((label) => (
                      <th key={label} className="px-4 py-3">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {finalizedRecords.map((record) => (
                    <tr key={record.payroll_id}>
                      <td className="px-4 py-3">
                        <strong className="block">{record.employee_name || '—'}</strong>
                        <span className="text-xs text-slate-500">ID #{record.employee_id}</span>
                      </td>
                      <td className="px-4 py-3">{money(record.basic_salary)}</td>
                      <td className="px-4 py-3">{money(record.allowances)}</td>
                      <td className="px-4 py-3">{money(record.deductions)}</td>
                      <td className="px-4 py-3 font-semibold">{money(record.net_salary)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={record.payment_status === 'Paid' ? 'success' : record.payment_status === 'Processing' ? 'info' : 'warning'}>
                          {record.is_finalized ? record.payment_status : 'Draft'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {!record.is_finalized && (
                            <>
                              <Button size="sm" variant="secondary" icon={Pencil} onClick={() => openDraftEditor(record)}>
                                Adjust
                              </Button>
                              <Button
                                size="sm"
                                icon={BadgeCheck}
                                loading={finalizeMutation.isPending}
                                onClick={() => finalizeMutation.mutate(record.payroll_id)}
                              >
                                Finalize
                              </Button>
                            </>
                          )}
                          {record.is_finalized && record.payment_status !== 'Paid' && (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => paymentMutation.mutate({ payrollId: record.payroll_id, status: 'Processing' })}
                              >
                                Processing
                              </Button>
                              <Button
                                size="sm"
                                icon={CheckCircle2}
                                onClick={() => paymentMutation.mutate({ payrollId: record.payroll_id, status: 'Paid' })}
                              >
                                Mark Paid
                              </Button>
                            </>
                          )}
                          {record.payment_status === 'Paid' && (
                            <span className="text-xs text-slate-500">Paid on {record.payment_date || '—'}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'salary' && (
        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>Employee Salary Details</CardTitle>
              <p className="mt-1 text-sm text-slate-500">Update current salary structures without changing historical payroll snapshots.</p>
            </div>
          </CardHeader>
          {salaryQuery.isLoading ? (
            <SectionLoader operation="payroll.statement" label="Loading salary structures…" tone="admin" rows={4} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <tr>
                    {['Employee', 'Basic Salary', 'Default Allowances', 'Default Deductions', 'Action'].map((label) => (
                      <th key={label} className="px-4 py-3">{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {salaryStructures.map((employee) => (
                    <tr key={employee.employee_id}>
                      <td className="px-4 py-3">
                        <strong className="block">{employee.employee_name}</strong>
                        <span className="text-xs text-slate-500">ID #{employee.employee_id}</span>
                      </td>
                      <td className="px-4 py-3">{money(employee.basic_salary)}</td>
                      <td className="px-4 py-3">{money(employee.default_allowances)}</td>
                      <td className="px-4 py-3">{money(employee.default_deductions)}</td>
                      <td className="px-4 py-3">
                        <Button size="sm" variant="secondary" icon={Settings2} onClick={() => openSalaryEditor(employee)}>
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>
            {finalizedRecords.length} finalized {finalizedRecords.length === 1 ? 'record' : 'records'}
          </CardTitle>
        </CardHeader>
        {recordsQuery.isLoading ? (
          <SectionLoader operation="payroll.statement" label="Loading finalized statements…" tone="admin" rows={5} />
        ) : recordsQuery.isError ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-600">
              {recordsQuery.error?.normalized?.message || 'Unable to load payroll records.'}
            </p>
            <Button className="mt-4" variant="secondary" onClick={() => recordsQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={Download}
            title="No finalized payroll records"
            description="Finalize payroll for the selected month and year before exporting a report."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  {['Employee ID', 'Employee Name', 'Basic Salary', 'Allowances', 'Deductions', 'Net Salary', 'Payment Status', 'Payment Date'].map((label) => (
                    <th key={label} className="px-4 py-3">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {records.map((record) => (
                  <tr key={record.payroll_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{record.employee_id}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium">{record.employee_name || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3">{money(record.basic_salary)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{money(record.allowances)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{money(record.deductions)}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">{money(record.net_salary)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge variant={record.payment_status === 'Paid' ? 'success' : record.payment_status === 'Processing' ? 'info' : 'warning'}>
                        {record.payment_status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{record.payment_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title="Adjust Payroll Draft"
        description={editingRecord ? `${editingRecord.employee_name || 'Employee'} - ${monthName} ${year}` : undefined}
      >
        {editingRecord && (
          <form onSubmit={submitDraft} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Allowances"
                type="number"
                min="0"
                step="0.01"
                value={draftAllowances}
                onChange={(event) => setDraftAllowances(event.target.value)}
                required
              />
              <Input
                label="Deductions"
                type="number"
                min="0"
                step="0.01"
                value={draftDeductions}
                onChange={(event) => setDraftDeductions(event.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingRecord(null)}>Cancel</Button>
              <Button type="submit" loading={draftMutation.isPending}>Save &amp; Recalculate</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(editingSalary)}
        onClose={() => setEditingSalary(null)}
        title="Edit Employee Salary Details"
        description={editingSalary?.employee_name}
      >
        {editingSalary && (
          <form onSubmit={submitSalary} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Basic Salary"
                type="number"
                min="0"
                step="0.01"
                value={salaryForm.basic_salary}
                onChange={(event) => setSalaryForm((current) => ({ ...current, basic_salary: event.target.value }))}
                required
              />
              <Input
                label="Default Allowances"
                type="number"
                min="0"
                step="0.01"
                value={salaryForm.default_allowances}
                onChange={(event) => setSalaryForm((current) => ({ ...current, default_allowances: event.target.value }))}
                required
              />
              <Input
                label="Default Deductions"
                type="number"
                min="0"
                step="0.01"
                value={salaryForm.default_deductions}
                onChange={(event) => setSalaryForm((current) => ({ ...current, default_deductions: event.target.value }))}
                required
              />
            </div>
            <p className="text-xs text-slate-500">
              Net salary in future/generated payroll records is calculated as Basic + Allowances - Deductions.
              Existing monthly payroll snapshots are preserved.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingSalary(null)}>Cancel</Button>
              <Button type="submit" loading={salaryMutation.isPending}>Save Salary</Button>
            </div>
          </form>
        )}
      </Modal>

      <ProcessingOverlay
        open={generateMutation.isPending || finalizeMutation.isPending || Boolean(exporting)}
        operation={
          exporting === 'pdf'
            ? 'export.pdf'
            : exporting === 'csv'
              ? 'export.csv'
              : finalizeMutation.isPending
                ? 'payroll.finalize'
                : 'payroll.calculate'
        }
        tone="admin"
      />
    </div>
  );
}
