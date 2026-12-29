import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Send, Users } from 'lucide-react';
import { toast } from 'sonner';
import { notificationApi } from '../../api/notificationApi';
import { employeeApi } from '../../api/employeeApi';
import { referenceApi } from '../../api/referenceApi';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Select from '../../components/ui/Select';
import { SectionLoader } from '../../components/loaders';

const EMPTY_LIST = [];

export default function AdminNotificationsPage() {
  const queryClient = useQueryClient();
  const [targetType, setTargetType] = useState('ALL');
  const [departmentId, setDepartmentId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const notificationsQuery = useQuery({
    queryKey: ['admin', 'notifications'],
    queryFn: notificationApi.getAllAdmin,
  });
  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: employeeApi.getAllEmployees,
  });
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });
  const notifications = useMemo(
    () => notificationsQuery.data?.notifications || [],
    [notificationsQuery.data]
  );
  const employees = employeesQuery.data?.employees || EMPTY_LIST;
  const departments = departmentsQuery.data?.departments || EMPTY_LIST;
  const employeeNames = useMemo(
    () => new Map(employees.map((employee) => [employee.employee_id, employee.full_name])),
    [employees]
  );
  const departmentNames = useMemo(
    () => new Map(departments.map((department) => [department.department_id, department.department_name])),
    [departments]
  );

  const createMutation = useMutation({
    mutationFn: notificationApi.create,
    onSuccess: () => {
      toast.success('Notification sent.');
      setTitle('');
      setMessage('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'notifications'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to send notification.');
    },
  });

  const submit = (event) => {
    event.preventDefault();
    const payload = {
      title: title.trim(),
      message: message.trim(),
      target_type: targetType,
    };
    if (targetType === 'DEPARTMENT') payload.department_id = Number(departmentId);
    if (targetType === 'EMPLOYEE') payload.employee_id = Number(employeeId);
    createMutation.mutate(payload);
  };

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-blue-300">
          Organization updates
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Publish to all employees, a department, or one selected employee using the existing notification service.
        </p>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="h-4 w-4 text-emerald-700 dark:text-blue-300" />
              Compose notification
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Title
                </span>
                <input
                  required
                  maxLength={150}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Message
                </span>
                <textarea
                  required
                  maxLength={3000}
                  rows={5}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:border-emerald-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
              <Select label="Audience" value={targetType} onChange={(event) => setTargetType(event.target.value)}>
                <option value="ALL">All employees</option>
                <option value="DEPARTMENT">One department</option>
                <option value="EMPLOYEE">One employee</option>
              </Select>
              {targetType === 'DEPARTMENT' && (
                <Select label="Department" required value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department.department_id} value={department.department_id}>
                      {department.department_name}
                    </option>
                  ))}
                </Select>
              )}
              {targetType === 'EMPLOYEE' && (
                <Select label="Employee" required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
                  <option value="">Select employee</option>
                  {employees.map((employee) => (
                    <option key={employee.employee_id} value={employee.employee_id}>
                      #{employee.employee_id} · {employee.full_name}
                    </option>
                  ))}
                </Select>
              )}
              <Button
                type="submit"
                variant="primary"
                icon={Send}
                loading={createMutation.isPending}
                disabled={!title.trim() || !message.trim() || (targetType === 'DEPARTMENT' && !departmentId) || (targetType === 'EMPLOYEE' && !employeeId)}
                className="w-full"
              >
                Send notification
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>Notification history</CardTitle>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {notificationsQuery.data?.total ?? 0} published records
              </p>
            </div>
          </CardHeader>
          {notificationsQuery.isLoading ? (
            <SectionLoader operation="notifications.sync" tone="admin" rows={4} />
          ) : notificationsQuery.isError ? (
            <div className="p-10 text-center text-sm text-rose-700 dark:text-rose-300">
              {notificationsQuery.error?.normalized?.message || 'Unable to load notification history.'}
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications yet" description="Published notifications will appear here." />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((item) => {
                const audience = item.target_type === 'ALL'
                  ? 'All employees'
                  : item.target_type === 'DEPARTMENT'
                    ? departmentNames.get(item.department_id) || `Department #${item.department_id}`
                    : employeeNames.get(item.employee_id) || `Employee #${item.employee_id}`;
                return (
                  <article key={item.notification_id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 dark:text-slate-100">{item.title}</h3>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{item.message}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Users className="h-3.5 w-3.5" />
                        {audience}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-slate-400">
                      {item.created_at ? new Date(item.created_at).toLocaleString() : 'Timestamp unavailable'}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
