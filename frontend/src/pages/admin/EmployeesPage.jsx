import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Eye,
  Pencil,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Users,
  ChevronLeft,
  ChevronRight,
  Info,
  AlertCircle,
  RefreshCw,
  Power,
} from 'lucide-react';
import { toast } from 'sonner';
import { employeeApi } from '../../api/employeeApi';
import { referenceApi } from '../../api/referenceApi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { displayValue, formatDate, formatDateTime, getInitials } from '../../utils/formatters';
import { EMAIL_REGEX, FIELD_LIMITS } from '../../utils/validators';
import { Card, CardContent } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import { SectionLoader } from '../../components/loaders';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';

const PAGE_SIZE = 10;

export default function EmployeesPage() {
  const { user, refreshProfile } = useAuth();
  const { compactTables } = useTheme();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [sortConfig, setSortConfig] = useState({ key: 'employee_id', direction: 'asc' });
  const [page, setPage] = useState(1);

  const [viewEmployeeId, setViewEmployeeId] = useState(null);
  const [editingEmployee, setEditingEmployee] = useState(null);

  const searchTerm = searchParams.get('q') || '';

  const {
    data: employeesData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['employees'],
    queryFn: employeeApi.getAllEmployees,
  });

  const { data: departmentsData } = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });

  const { data: rolesData } = useQuery({
    queryKey: ['roles'],
    queryFn: referenceApi.getRoles,
  });

  const {
    data: detailData,
    isLoading: detailLoading,
    isError: detailError,
    error: detailErrorObj,
  } = useQuery({
    queryKey: ['employee', viewEmployeeId],
    queryFn: () => employeeApi.getEmployeeById(viewEmployeeId),
    enabled: Boolean(viewEmployeeId),
  });

  const employees = useMemo(() => employeesData?.employees || [], [employeesData]);
  const departments = useMemo(() => departmentsData?.departments || [], [departmentsData]);
  const roles = useMemo(() => rolesData?.roles || [], [rolesData]);

  const handleSearchInput = (value) => {
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) {
      next.set('q', value);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  };

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  };

  const filteredAndSorted = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    const filtered = employees.filter((emp) => {
      const matchesQuery =
        !query ||
        String(emp.employee_id).includes(query) ||
        emp.full_name?.toLowerCase().includes(query) ||
        emp.email?.toLowerCase().includes(query) ||
        emp.phone?.toLowerCase().includes(query) ||
        emp.department?.toLowerCase().includes(query) ||
        emp.designation?.toLowerCase().includes(query) ||
        emp.role?.toLowerCase().includes(query);

      const matchesDepartment =
        departmentFilter === 'ALL' ||
        (departmentFilter === 'UNASSIGNED'
          ? !emp.department
          : emp.department === departmentFilter);

      const matchesRole =
        roleFilter === 'ALL' ||
        (roleFilter === 'UNASSIGNED' ? !emp.role : emp.role === roleFilter);

      return matchesQuery && matchesDepartment && matchesRole;
    });

    return [...filtered].sort((a, b) => {
      const { key, direction } = sortConfig;
      const factor = direction === 'asc' ? 1 : -1;

      if (key === 'employee_id') {
        return (a.employee_id - b.employee_id) * factor;
      }

      if (key === 'joining_date') {
        const tA = a.joining_date ? new Date(a.joining_date).getTime() : 0;
        const tB = b.joining_date ? new Date(b.joining_date).getTime() : 0;
        return (tA - tB) * factor;
      }

      const valA = (a[key] || '').toString().toLowerCase();
      const valB = (b[key] || '').toString().toLowerCase();
      return valA.localeCompare(valB) * factor;
    });
  }, [employees, searchTerm, departmentFilter, roleFilter, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedEmployees = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  // Edit form
  const {
    register,
    handleSubmit,
    reset: resetEditForm,
    formState: { errors: editErrors },
  } = useForm();

  useEffect(() => {
    if (editingEmployee) {
      const matchedDept = departments.find(
        (d) => d.department_name === editingEmployee.department
      );
      const matchedRole = roles.find((r) => r.role_name === editingEmployee.role);

      resetEditForm({
        full_name: editingEmployee.full_name || '',
        email: editingEmployee.email || '',
        phone: editingEmployee.phone || '',
        designation: editingEmployee.designation || '',
        department_id: matchedDept ? String(matchedDept.department_id) : '',
        role_id: matchedRole ? String(matchedRole.role_id) : '',
      });
    }
  }, [editingEmployee, departments, roles, resetEditForm]);

  const updateMutation = useMutation({
    mutationFn: ({ employeeId, payload }) => employeeApi.updateEmployee(employeeId, payload),
    onSuccess: async (res, variables) => {
      toast.success(res?.message || 'Employee updated successfully');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      queryClient.invalidateQueries({ queryKey: ['employee', variables.employeeId] });
      if (variables.employeeId === user?.employee_id) {
        await refreshProfile();
        queryClient.invalidateQueries({ queryKey: ['myProfile'] });
      }
      setEditingEmployee(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update employee');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ employeeId, status }) => employeeApi.updateEmployeeStatus(employeeId, status),
    onSuccess: (response) => {
      toast.success(response?.message || 'Employment status updated.');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to update employment status.');
    },
  });

  const onSubmitEdit = (values) => {
    if (!editingEmployee) return;

    const initialDept = departments.find(
      (d) => d.department_name === editingEmployee.department
    );
    const initialRole = roles.find((r) => r.role_name === editingEmployee.role);

    const payload = {};
    const trimmedName = values.full_name.trim();
    const trimmedEmail = values.email.trim();
    const trimmedPhone = values.phone.trim();
    const trimmedDesignation = values.designation.trim();
    const nextDeptId = values.department_id === '' ? null : Number(values.department_id);
    const nextRoleId = values.role_id === '' ? null : Number(values.role_id);

    if (trimmedName !== (editingEmployee.full_name || '').trim()) {
      payload.full_name = trimmedName;
    }
    if (trimmedEmail !== (editingEmployee.email || '').trim()) {
      payload.email = trimmedEmail;
    }
    if (trimmedPhone !== (editingEmployee.phone || '').trim()) {
      payload.phone = trimmedPhone === '' ? null : trimmedPhone;
    }
    if (trimmedDesignation !== (editingEmployee.designation || '').trim()) {
      payload.designation = trimmedDesignation === '' ? null : trimmedDesignation;
    }
    if (nextDeptId !== (initialDept ? initialDept.department_id : null)) {
      payload.department_id = nextDeptId;
    }
    if (nextRoleId !== (initialRole ? initialRole.role_id : null)) {
      payload.role_id = nextRoleId;
    }

    if (Object.keys(payload).length === 0) {
      toast.info('No changes detected.');
      return;
    }

    updateMutation.mutate({
      employeeId: editingEmployee.employee_id,
      payload,
    });
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-zinc-400" />;
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-zinc-900 dark:text-zinc-100" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-zinc-900 dark:text-zinc-100" />
    );
  };

  const cellPadding = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-5';

  return (
    <div className="space-y-5">
      {/* Header + Info Note */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Employee Directory
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Manage employee profiles, designations, departments, and account status ({employees.length}{' '}
            total).
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          onClick={() => refetch()}
        >
          Refresh
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
        <Info className="h-4 w-4 shrink-0 text-zinc-500 mt-0.5" />
        <span>
          Designation describes an employee's job title; system role controls access. Use Edit for
          profile assignments and the power control to activate or deactivate an account.
        </span>
      </div>

      {/* Filters Toolbar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="lg:col-span-2">
              <Input
                icon={Search}
                type="search"
                placeholder="Search by ID, name, email, phone..."
                value={searchTerm}
                onChange={(e) => handleSearchInput(e.target.value)}
              />

            </div>

            <Select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Departments</option>
              <option value="UNASSIGNED">Unassigned</option>
              {departments.map((d) => (
                <option key={d.department_id} value={d.department_name}>
                  {d.department_name}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Roles</option>
              <option value="UNASSIGNED">Unassigned</option>
              {roles.map((r) => (
                <option key={r.role_id} value={r.role_name}>
                  {r.role_name}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table Card */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <SectionLoader operation="directory.employees" tone="admin" rows={5} />
        ) : isError ? (
          <div className="py-12 px-4 text-center flex flex-col items-center">
            <AlertCircle className="h-8 w-8 text-rose-500 mb-3" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {error?.normalized?.message || 'Failed to load employees'}
            </p>
            <Button variant="primary" size="sm" onClick={() => refetch()} className="mt-4">
              Retry
            </Button>
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching employees"
            description={
              employees.length === 0
                ? 'There are currently no employees in the database.'
                : 'Try adjusting your search query or department/role filters.'
            }
            action={
              (searchTerm || departmentFilter !== 'ALL' || roleFilter !== 'ALL') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    handleSearchInput('');
                    setDepartmentFilter('ALL');
                    setRoleFilter('ALL');
                  }}
                >
                  Clear Filters
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1400px] table-fixed text-left border-collapse">
                <colgroup>
                  <col className="w-[80px]" />
                  <col className="w-[260px]" />
                  <col className="w-[140px]" />
                  <col className="w-[170px]" />
                  <col className="w-[130px]" />
                  <col className="w-[170px]" />
                  <col className="w-[140px]" />
                  <col className="w-[120px]" />
                  <col className="w-[190px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                    {[
                      { key: 'employee_id', label: 'ID' },
                      { key: 'full_name', label: 'Employee' },
                      { key: 'phone', label: 'Phone' },
                      { key: 'department', label: 'Department' },
                      { key: 'role', label: 'Role' },
                      { key: 'designation', label: 'Designation' },
                      { key: 'joining_date', label: 'Joined Date' },
                      { key: 'employment_status', label: 'Status' },
                    ].map((col) => (
                      <th key={col.key} className={`${cellPadding} whitespace-nowrap`}>
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                        >
                          {col.label}
                          {renderSortIcon(col.key)}
                        </button>
                      </th>
                    ))}
                    <th
                      className={`${cellPadding} sticky right-0 z-20 border-l border-zinc-200 bg-zinc-50 text-right whitespace-nowrap dark:border-zinc-800 dark:bg-zinc-950`}
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-sm">
                  {paginatedEmployees.map((emp) => {
                    const isSelf = emp.employee_id === user?.employee_id;
                    return (
                      <tr
                        key={emp.employee_id}
                        className="group hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors"
                      >
                        <td className={`${cellPadding} align-middle font-mono text-xs text-zinc-600 dark:text-zinc-300 tabular-nums whitespace-nowrap`}>
                          #{emp.employee_id}
                        </td>
                        <td className={`${cellPadding} align-middle`}>
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                              {getInitials(emp.full_name)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                {emp.full_name}
                                {isSelf && (
                                  <span className="ml-1.5 text-xs font-medium text-zinc-400">
                                    (You)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                                {emp.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className={`${cellPadding} align-middle text-zinc-600 dark:text-zinc-300 whitespace-nowrap`}>
                          {displayValue(emp.phone, '—')}
                        </td>
                        <td className={`${cellPadding} align-middle`}>
                          {emp.department ? (
                            <span className="text-zinc-800 dark:text-zinc-200">
                              {emp.department}
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-400">Unassigned</span>
                          )}
                        </td>
                        <td className={`${cellPadding} align-middle whitespace-nowrap`}>
                          <Badge variant={emp.role === 'Admin' ? 'admin' : 'default'}>
                            {displayValue(emp.role, 'Unassigned')}
                          </Badge>
                        </td>
                        <td className={`${cellPadding} align-middle whitespace-nowrap`}>
                          {displayValue(emp.designation, 'Not assigned')}
                        </td>
                        <td className={`${cellPadding} align-middle text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap`}>
                          {formatDate(emp.joining_date)}
                        </td>
                        <td className={`${cellPadding} align-middle whitespace-nowrap`}>
                          <Badge variant={String(emp.employment_status).toLowerCase() === 'active' ? 'success' : 'default'}>
                            {displayValue(emp.employment_status, 'Unknown')}
                          </Badge>
                        </td>
                        <td
                          className={`${cellPadding} sticky right-0 z-10 align-middle border-l border-zinc-100 bg-white text-right whitespace-nowrap group-hover:bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900 dark:group-hover:bg-zinc-800/30`}
                        >
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setViewEmployeeId(emp.employee_id)}
                              className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                              title="View details"
                              aria-label={`View ${emp.full_name}`}
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEmployee(emp)}
                              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                              title="Edit employee"
                              aria-label={`Edit ${emp.full_name}`}
                            >
                              <Pencil className="h-4 w-4" />
                              <span className="text-xs font-medium">Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={(isSelf && String(emp.employment_status).toLowerCase() === 'active') || statusMutation.isPending}
                              onClick={() => statusMutation.mutate({
                                employeeId: emp.employee_id,
                                status: String(emp.employment_status).toLowerCase() === 'active' ? 'Inactive' : 'Active',
                              })}
                              className="rounded-lg p-1.5 text-zinc-500 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:text-emerald-300 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                              title={isSelf ? 'You cannot deactivate your own administrator account' : `${String(emp.employment_status).toLowerCase() === 'active' ? 'Deactivate' : 'Activate'} employee`}
                              aria-label={`${String(emp.employment_status).toLowerCase() === 'active' ? 'Deactivate' : 'Activate'} ${emp.full_name}`}
                            >
                              <Power className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-zinc-100 dark:border-zinc-800 px-5 py-3.5 text-xs text-zinc-600 dark:text-zinc-300">
              <p>
                Showing{' '}
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {(safePage - 1) * PAGE_SIZE + 1}
                </span>
                –
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {Math.min(safePage * PAGE_SIZE, filteredAndSorted.length)}
                </span>{' '}
                of{' '}
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {filteredAndSorted.length}
                </span>{' '}
                employees
              </p>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={ChevronLeft}
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <span className="px-2.5 font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                  Page {safePage} / {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* View Employee Modal */}
      <Modal
        isOpen={Boolean(viewEmployeeId)}
        onClose={() => setViewEmployeeId(null)}
        title="Employee Details"
        description="Live record fetched from the employee directory"
      >
        {detailLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : detailError ? (
          <p className="text-sm text-rose-600 dark:text-rose-400">
            {detailErrorObj?.normalized?.message || 'Unable to fetch employee details.'}
          </p>
        ) : detailData?.employee ? (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-base font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                {getInitials(detailData.employee.full_name)}
              </div>
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {detailData.employee.full_name}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  {detailData.employee.email}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Employee ID</dt>
                <dd className="mt-1 font-semibold tabular-nums">
                  #{detailData.employee.employee_id}
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Phone</dt>
                <dd className="mt-1 font-medium">
                  {displayValue(detailData.employee.phone, 'Not provided')}
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Department</dt>
                <dd className="mt-1 font-medium">
                  {displayValue(detailData.employee.department, 'Unassigned')}
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Designation</dt>
                <dd className="mt-1 font-medium">
                  {displayValue(detailData.employee.designation, 'Unassigned')}
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">System role</dt>
                <dd className="mt-1 font-medium">
                  {displayValue(detailData.employee.role, 'Unassigned')}
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Joining date</dt>
                <dd className="mt-1 font-medium">
                  {formatDate(detailData.employee.joining_date)}
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Employment status</dt>
                <dd className="mt-1 font-medium">
                  {displayValue(detailData.employee.employment_status, 'Unknown')}
                </dd>
              </div>
              <div className="sm:col-span-2 rounded-xl border border-zinc-100 dark:border-zinc-800 p-3">
                <dt className="text-xs text-zinc-500">Account Created</dt>
                <dd className="mt-1 font-medium">
                  {formatDateTime(detailData.employee.created_at)}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
      </Modal>

      {/* Edit Employee Modal */}
      <Modal
        isOpen={Boolean(editingEmployee)}
        onClose={() => setEditingEmployee(null)}
        title="Edit Employee"
        description={
          editingEmployee
            ? `Updating record #${editingEmployee.employee_id} (${editingEmployee.full_name})`
            : ''
        }
      >
        <form onSubmit={handleSubmit(onSubmitEdit)} noValidate className="space-y-4">
          <Input
            label="Full Name"
            required
            error={editErrors.full_name?.message}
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
            required
            error={editErrors.email?.message}
            {...register('email', {
              required: 'Email address is required',
              pattern: {
                value: EMAIL_REGEX,
                message: 'Enter a valid email address',
              },
            })}
          />

          <Input
            label="Phone Number"
            placeholder="Optional"
            error={editErrors.phone?.message}
            {...register('phone', {
              maxLength: {
                value: FIELD_LIMITS.phone.max,
                message: `Phone cannot exceed ${FIELD_LIMITS.phone.max} characters`,
              },
            })}
          />

          <Input
            label="Designation"
            placeholder="e.g. HR Manager"
            error={editErrors.designation?.message}
            {...register('designation', {
              maxLength: {
                value: 100,
                message: 'Designation cannot exceed 100 characters',
              },
            })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Department" {...register('department_id')}>
              <option value="">Unassigned</option>
              {departments.map((d) => (
                <option key={d.department_id} value={String(d.department_id)}>
                  {d.department_name}
                </option>
              ))}
            </Select>

            <Select label="Role" {...register('role_id')}>
              <option value="">Unassigned</option>
              {roles.map((r) => (
                <option key={r.role_id} value={String(r.role_id)}>
                  {r.role_name}
                </option>
              ))}
            </Select>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-zinc-100 dark:border-zinc-800">
            <Button
              variant="secondary"
              onClick={() => setEditingEmployee(null)}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={updateMutation.isPending}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
