import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Eye,
  Filter,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { projectApi } from '../../api/projectApi';
import { taskApi } from '../../api/taskApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';

const TASK_PRIORITIES = ['Low', 'Medium', 'High'];
const TASK_STATUSES = ['To Do', 'In Progress', 'Completed'];

const EMPTY_FORM = {
  task_title: '',
  project_id: '',
  description: '',
  assigned_employee_id: '',
  due_date: '',
  priority: 'Medium',
  status: 'To Do',
  progress: 0,
};

function statusVariant(status) {
  if (status === 'Completed') return 'success';
  if (status === 'In Progress') return 'info';
  return 'default';
}

function priorityVariant(priority) {
  if (priority === 'High') return 'danger';
  if (priority === 'Medium') return 'warning';
  return 'info';
}

function selectClassName() {
  return 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';
}

function Field({ label, required = false, error, hint, id, children }) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
      >
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{hint}</p>
      ) : null}
    </div>
  );
}

function ProgressBar({ value }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="min-w-[110px]">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
          {pct}%
        </span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] ${
            pct === 100 ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-blue-600 dark:bg-blue-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function AdminTasksPage() {
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState({
    search: '',
    employee_id: '',
    project_id: '',
    priority: '',
    status: '',
    deadline: '',
  });

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [updatesTaskId, setUpdatesTaskId] = useState(null);

  const tasksQuery = useQuery({
    queryKey: ['admin-tasks', filters],
    queryFn: () => taskApi.getAdminTasks(filters),
  });

  const projectsQuery = useQuery({
    queryKey: ['admin-projects-for-tasks'],
    queryFn: () => projectApi.getAdminProjects(),
  });

  const assignableEmployeesQuery = useQuery({
    queryKey: ['admin-assignable-employees'],
    queryFn: () => projectApi.getAssignableEmployees(),
  });

  const projectEligibleEmployeesQuery = useQuery({
    queryKey: ['project-eligible-employees', form.project_id],
    queryFn: () => taskApi.getProjectEligibleEmployees(Number(form.project_id)),
    enabled: editorOpen && Boolean(form.project_id),
  });

  const taskUpdatesQuery = useQuery({
    queryKey: ['admin-task-updates', updatesTaskId],
    queryFn: () => taskApi.getAdminTaskUpdates(updatesTaskId),
    enabled: Boolean(updatesTaskId),
  });

  const tasks = tasksQuery.data?.tasks || [];
  const statistics = tasksQuery.data?.statistics || {
    total_tasks: 0,
    completed_tasks: 0,
    in_progress_tasks: 0,
    overdue_tasks: 0,
  };
  const projects = projectsQuery.data?.projects || [];
  const allEmployees = assignableEmployeesQuery.data?.employees || [];
  const eligibleEmployees = projectEligibleEmployeesQuery.data?.employees || [];

  const invalidateTaskQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['admin-task-updates'] });
    queryClient.invalidateQueries({ queryKey: ['employee-tasks'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload) => taskApi.createTask(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Task created successfully.');
      setEditorOpen(false);
      setEditingTask(null);
      setForm(EMPTY_FORM);
      setFormErrors({});
      invalidateTaskQueries();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to create task.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ taskId, payload }) => taskApi.updateTask(taskId, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Task updated successfully.');
      setEditorOpen(false);
      setEditingTask(null);
      setForm(EMPTY_FORM);
      setFormErrors({});
      invalidateTaskQueries();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update task.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId) => taskApi.deleteTask(taskId),
    onSuccess: (res) => {
      toast.success(res?.message || 'Task deleted successfully.');
      setDeleteTarget(null);
      invalidateTaskQueries();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to delete task.');
    },
  });

  const openCreateModal = () => {
    setEditingTask(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setEditorOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setForm({
      task_title: task.task_title || '',
      project_id: String(task.project_id || ''),
      description: task.description || '',
      assigned_employee_id: String(task.assigned_employee_id || ''),
      due_date: task.due_date || '',
      priority: task.priority || 'Medium',
      status: task.status || 'To Do',
      progress: Number(task.progress ?? 0),
    });
    setFormErrors({});
    setEditorOpen(true);
  };

  const handleProjectChange = (nextProjectId) => {
    setForm((prev) => ({
      ...prev,
      project_id: nextProjectId,
      assigned_employee_id: '',
    }));
    setFormErrors((prev) => ({ ...prev, project_id: '', assigned_employee_id: '' }));
  };

  const handleStatusChange = (nextStatus) => {
    setForm((prev) => {
      let nextProgress = Number(prev.progress) || 0;
      if (nextStatus === 'Completed') nextProgress = 100;
      else if (nextStatus === 'To Do') nextProgress = 0;
      else if (nextStatus === 'In Progress' && nextProgress === 100) nextProgress = 50;
      return { ...prev, status: nextStatus, progress: nextProgress };
    });
    setFormErrors((prev) => ({ ...prev, status: '', progress: '' }));
  };

  const validateForm = () => {
    const errors = {};
    if (!form.task_title.trim()) errors.task_title = 'Task Title is required.';
    if (!form.project_id) errors.project_id = 'Project selection is required.';
    if (!form.description.trim()) errors.description = 'Task Description is required.';
    if (!form.assigned_employee_id) {
      errors.assigned_employee_id = 'Assigned Employee is required.';
    }
    if (!form.due_date) {
      errors.due_date = 'Due Date is required.';
    } else if (editingTask?.assigned_date && form.due_date < editingTask.assigned_date) {
      errors.due_date = `Due Date cannot be earlier than Assigned Date (${editingTask.assigned_date}).`;
    } else if (!editingTask) {
      const todayIst = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
      }).format(new Date());
      if (form.due_date < todayIst) {
        errors.due_date = 'Due Date cannot be earlier than today.';
      }
    }

    const pct = Number(form.progress);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      errors.progress = 'Progress must be between 0 and 100.';
    } else if (form.status === 'Completed' && pct !== 100) {
      errors.progress = 'Completed tasks must have 100% progress.';
    } else if (form.status === 'To Do' && pct > 0) {
      errors.progress = 'To Do tasks must have 0% progress.';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmitForm = (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    const payload = {
      task_title: form.task_title.trim(),
      project_id: Number(form.project_id),
      description: form.description.trim(),
      assigned_employee_id: Number(form.assigned_employee_id),
      due_date: form.due_date,
      priority: form.priority,
      status: form.status,
      progress: Number(form.progress),
    };

    if (editingTask) {
      updateMutation.mutate({ taskId: editingTask.task_id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const hasActiveFilters = Object.values(filters).some((v) => Boolean(v));
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const statCards = [
    {
      label: 'Total Tasks',
      value: statistics.total_tasks,
      icon: CheckSquare,
      tone: 'text-slate-900 dark:text-slate-100',
    },
    {
      label: 'Completed Tasks',
      value: statistics.completed_tasks,
      icon: CheckCircle2,
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      label: 'In-Progress Tasks',
      value: statistics.in_progress_tasks,
      icon: Clock,
      tone: 'text-blue-700 dark:text-blue-400',
    },
    {
      label: 'Overdue Tasks',
      value: statistics.overdue_tasks,
      icon: AlertTriangle,
      tone: 'text-rose-600 dark:text-rose-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Task Management &amp; Monitoring
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Create project tasks, assign eligible team members, and monitor daily progress updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            loading={tasksQuery.isFetching}
            onClick={() => tasksQuery.refetch()}
          >
            Refresh
          </Button>
          <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
            Create Task
          </Button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tasksQuery.isLoading ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : (
          statCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      {item.label}
                    </span>
                    <Icon className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className={`mt-2.5 text-2xl font-semibold tabular-nums ${item.tone}`}>
                    {item.value}
                  </p>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Filters Toolbar */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500" />
            <CardTitle>Task Monitoring Filters</CardTitle>
          </div>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setFilters({
                  search: '',
                  employee_id: '',
                  project_id: '',
                  priority: '',
                  status: '',
                  deadline: '',
                })
              }
            >
              Clear Filters
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2">
              <Input
                icon={Search}
                type="search"
                placeholder="Search task, project, employee, ID..."
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              />
            </div>

            <select
              aria-label="Filter by employee"
              className={selectClassName()}
              value={filters.employee_id}
              onChange={(e) => setFilters((f) => ({ ...f, employee_id: e.target.value }))}
            >
              <option value="">All Employees</option>
              {allEmployees.map((emp) => (
                <option key={emp.employee_id} value={String(emp.employee_id)}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by project"
              className={selectClassName()}
              value={filters.project_id}
              onChange={(e) => setFilters((f) => ({ ...f, project_id: e.target.value }))}
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.project_name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by priority"
              className={selectClassName()}
              value={filters.priority}
              onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}
            >
              <option value="">All Priorities</option>
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter by status"
                className={selectClassName()}
                value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="">All Status</option>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <input
                type="date"
                aria-label="Filter by deadline"
                className={selectClassName()}
                value={filters.deadline}
                onChange={(e) => setFilters((f) => ({ ...f, deadline: e.target.value }))}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Monitoring Table */}
      <Card className="overflow-hidden">
        {tasksQuery.isLoading ? (
          <SectionLoader operation="tasks.load" tone="admin" rows={5} />
        ) : tasksQuery.isError ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
              {tasksQuery.error?.normalized?.message || 'Failed to load tasks.'}
            </p>
            <Button variant="primary" size="sm" onClick={() => tasksQuery.refetch()} className="mt-4">
              Retry
            </Button>
          </div>
        ) : tasks.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title={hasActiveFilters ? 'No tasks match your filters' : 'No tasks created yet'}
            description={
              hasActiveFilters
                ? 'Try clearing or adjusting your monitoring filters.'
                : 'Create your first task under an existing project and assign it to a project team member.'
            }
            action={
              !hasActiveFilters && (
                <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                  Create Task
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <th className="py-3.5 px-4">ID</th>
                  <th className="py-3.5 px-4">Task</th>
                  <th className="py-3.5 px-4">Employee</th>
                  <th className="py-3.5 px-4">Project</th>
                  <th className="py-3.5 px-4">Deadline</th>
                  <th className="py-3.5 px-4">Priority</th>
                  <th className="py-3.5 px-4">Progress</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {tasks.map((task) => (
                  <tr
                    key={task.task_id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      #{task.task_id}
                    </td>
                    <td className="py-3.5 px-4 max-w-[240px]">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {task.task_title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        {task.description}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {task.employee_name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {task.employee_code}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {task.project_name}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-xs">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {formatDateOnly(task.due_date)}
                        </span>
                      </div>
                      {task.overdue && (
                        <Badge variant="danger" className="mt-1">
                          Overdue
                        </Badge>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <Badge variant={priorityVariant(task.priority)}>{task.priority}</Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      <ProgressBar value={task.progress} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <Badge variant={statusVariant(task.status)}>{task.status}</Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setUpdatesTaskId(task.task_id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
                          title="View daily progress history"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Updates ({task.updates_count})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="rounded-lg p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit or reassign task"
                          aria-label={`Edit ${task.task_title}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(task)}
                          className="rounded-lg p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                          title="Delete task"
                          aria-label={`Delete ${task.task_title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Task Modal (centered, scrollable with fixed footer) */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingTask ? `Edit Task #${editingTask.task_id}` : 'Create & Assign Task'}
        description={
          editingTask
            ? `Assigned on ${formatDateOnly(editingTask.assigned_date)}. Historical daily updates are preserved.`
            : 'Task ID and Assigned Date are generated automatically by the backend.'
        }
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setEditorOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" form="admin-task-form" variant="primary" loading={isSaving}>
              {editingTask ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        }
      >
        <form id="admin-task-form" onSubmit={handleSubmitForm} noValidate className="space-y-4">
          <Input
            label="Task Title"
            required
            placeholder="e.g. Implement JWT Login API"
            value={form.task_title}
            error={formErrors.task_title}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, task_title: e.target.value }));
              setFormErrors((prev) => ({ ...prev, task_title: '' }));
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Project Name" required id="task-project" error={formErrors.project_id}>
              <select
                id="task-project"
                className={selectClassName()}
                value={form.project_id}
                onChange={(e) => handleProjectChange(e.target.value)}
              >
                <option value="">Select an existing project</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.project_name} ({p.status})
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="Assigned Employee"
              required
              id="task-assignee"
              error={formErrors.assigned_employee_id}
              hint={
                !form.project_id
                  ? 'Select a project first to load eligible employees.'
                  : projectEligibleEmployeesQuery.isLoading
                  ? 'Loading project employees...'
                  : eligibleEmployees.length === 0
                  ? 'No active employees are assigned to this project.'
                  : 'Only employees assigned to this project are shown.'
              }
            >
              <select
                id="task-assignee"
                className={selectClassName()}
                disabled={!form.project_id || projectEligibleEmployeesQuery.isLoading}
                value={form.assigned_employee_id}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, assigned_employee_id: e.target.value }));
                  setFormErrors((prev) => ({ ...prev, assigned_employee_id: '' }));
                }}
              >
                <option value="">
                  {!form.project_id
                    ? 'Select project first'
                    : eligibleEmployees.length === 0
                    ? 'No eligible employees'
                    : 'Select assigned employee'}
                </option>
                {eligibleEmployees.map((emp) => (
                  <option key={emp.employee_id} value={String(emp.employee_id)}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Task Description"
            required
            id="task-description"
            error={formErrors.description}
          >
            <textarea
              id="task-description"
              rows={3}
              placeholder="Describe the deliverables and acceptance criteria..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              value={form.description}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, description: e.target.value }));
                setFormErrors((prev) => ({ ...prev, description: '' }));
              }}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Due Date"
              type="date"
              required
              value={form.due_date}
              error={formErrors.due_date}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, due_date: e.target.value }));
                setFormErrors((prev) => ({ ...prev, due_date: '' }));
              }}
            />

            <Field label="Priority" required id="task-priority">
              <select
                id="task-priority"
                className={selectClassName()}
                value={form.priority}
                onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Status" required id="task-status">
              <select
                id="task-status"
                className={selectClassName()}
                value={form.status}
                onChange={(e) => handleStatusChange(e.target.value)}
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>

            <Input
              label="Progress (%)"
              type="number"
              min={0}
              max={100}
              required
              value={form.progress}
              error={formErrors.progress}
              onChange={(e) => {
                const raw = e.target.value;
                setForm((prev) => ({ ...prev, progress: raw === '' ? '' : Number(raw) }));
                setFormErrors((prev) => ({ ...prev, progress: '' }));
              }}
            />
          </div>
        </form>
      </Modal>

      {/* Daily Progress History Modal */}
      <Modal
        isOpen={Boolean(updatesTaskId)}
        onClose={() => setUpdatesTaskId(null)}
        title={
          taskUpdatesQuery.data?.task
            ? `Daily Progress · ${taskUpdatesQuery.data.task.task_title}`
            : 'Daily Progress History'
        }
        description={
          taskUpdatesQuery.data?.task
            ? `${taskUpdatesQuery.data.task.employee_name} · ${taskUpdatesQuery.data.task.project_name}`
            : ''
        }
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setUpdatesTaskId(null)}>
              Close
            </Button>
          </div>
        }
      >
        {taskUpdatesQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : taskUpdatesQuery.isError ? (
          <p className="text-sm text-rose-600 dark:text-rose-400">
            {taskUpdatesQuery.error?.normalized?.message || 'Unable to load daily progress updates.'}
          </p>
        ) : !taskUpdatesQuery.data?.updates?.length ? (
          <EmptyState
            icon={Clock}
            title="No daily updates submitted yet"
            description="Employee daily progress submissions for this task will appear here."
          />
        ) : (
          <div className="space-y-4">
            {taskUpdatesQuery.data.updates.map((upd) => (
              <div
                key={upd.update_id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatDateOnly(upd.update_date)} · {upd.employee_name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Submitted {formatDateTime(upd.created_at)}
                    </p>
                  </div>
                  <Badge variant={upd.progress_percentage === 100 ? 'success' : 'info'}>
                    {upd.progress_percentage}% Progress
                  </Badge>
                </div>

                <div className="text-sm text-slate-700 dark:text-slate-200 space-y-1.5">
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Work Completed:{' '}
                    </span>
                    {upd.work_completed}
                  </p>
                  {upd.challenges && (
                    <p>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Challenges:{' '}
                      </span>
                      {upd.challenges}
                    </p>
                  )}
                  {upd.next_plan && (
                    <p>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Next Plan:{' '}
                      </span>
                      {upd.next_plan}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.task_id)}
        title="Delete Task"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.task_title}" (#${deleteTarget.task_id})? This will also permanently remove its daily progress history.`
            : ''
        }
        confirmLabel="Delete Task"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
