import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  FilePlus2,
  History,
  Play,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { taskApi } from '../../api/taskApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';

const TASK_STATUSES = ['To Do', 'In Progress', 'Completed'];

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

function todayIstIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export default function MyTasksPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Update Progress Modal
  const [progressTask, setProgressTask] = useState(null);
  const [progressForm, setProgressForm] = useState({ status: 'In Progress', progress: 0 });
  const [progressError, setProgressError] = useState('');

  // Submit Daily Update Modal
  const [updateTask, setUpdateTask] = useState(null);
  const [dailyForm, setDailyForm] = useState({
    work_completed: '',
    progress_percentage: 0,
    challenges: '',
    next_plan: '',
    mark_completed: false,
  });
  const [dailyErrors, setDailyErrors] = useState({});

  // View Previous Updates Modal
  const [historyTaskId, setHistoryTaskId] = useState(null);

  const tasksQuery = useQuery({
    queryKey: ['employee-tasks'],
    queryFn: taskApi.getMyTasks,
  });

  const updatesQuery = useQuery({
    queryKey: ['employee-task-updates', historyTaskId],
    queryFn: () => taskApi.getMyTaskUpdates(historyTaskId),
    enabled: Boolean(historyTaskId),
  });

  const tasks = useMemo(() => tasksQuery.data?.tasks || [], [tasksQuery.data]);

  const counts = useMemo(() => {
    return {
      total: tasks.length,
      inProgress: tasks.filter((t) => t.status === 'In Progress').length,
      completed: tasks.filter((t) => t.status === 'Completed').length,
      overdue: tasks.filter((t) => t.overdue).length,
    };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'ALL') return tasks;
    if (statusFilter === 'OVERDUE') return tasks.filter((t) => t.overdue);
    return tasks.filter((t) => t.status === statusFilter);
  }, [tasks, statusFilter]);

  const invalidateTasks = () => {
    queryClient.invalidateQueries({ queryKey: ['employee-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['employee-task-updates'] });
    queryClient.invalidateQueries({ queryKey: ['admin-tasks'] });
  };

  const progressMutation = useMutation({
    mutationFn: ({ taskId, payload }) => taskApi.updateMyTaskProgress(taskId, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Task progress updated.');
      setProgressTask(null);
      setProgressError('');
      invalidateTasks();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update task progress.');
    },
  });

  const dailyUpdateMutation = useMutation({
    mutationFn: ({ taskId, payload }) => taskApi.submitDailyUpdate(taskId, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Daily work update submitted.');
      setUpdateTask(null);
      setDailyErrors({});
      invalidateTasks();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to submit daily update.');
    },
  });

  const handleStartWork = (task) => {
    progressMutation.mutate({
      taskId: task.task_id,
      payload: {
        status: 'In Progress',
        progress: Number(task.progress || 0),
      },
    });
  };

  const openProgressModal = (task) => {
    setProgressTask(task);
    setProgressForm({
      status: task.status,
      progress: Number(task.progress ?? 0),
    });
    setProgressError('');
  };

  const handleProgressStatusChange = (nextStatus) => {
    setProgressForm((prev) => {
      let nextProgress = Number(prev.progress) || 0;
      if (nextStatus === 'Completed') nextProgress = 100;
      else if (nextStatus === 'To Do') nextProgress = 0;
      else if (nextStatus === 'In Progress' && nextProgress === 100) nextProgress = 50;
      return { status: nextStatus, progress: nextProgress };
    });
    setProgressError('');
  };

  const submitProgressForm = (e) => {
    e.preventDefault();
    const pct = Number(progressForm.progress);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      setProgressError('Progress must be between 0 and 100.');
      return;
    }
    if (progressForm.status === 'Completed' && pct !== 100) {
      setProgressError('Completed tasks must have 100% progress.');
      return;
    }
    if (progressForm.status === 'To Do' && pct > 0) {
      setProgressError('Tasks with progress above 0% cannot remain in To Do status.');
      return;
    }

    progressMutation.mutate({
      taskId: progressTask.task_id,
      payload: { status: progressForm.status, progress: pct },
    });
  };

  const openDailyUpdateModal = (task) => {
    setUpdateTask(task);
    setDailyForm({
      work_completed: '',
      progress_percentage: Number(task.progress ?? 0),
      challenges: '',
      next_plan: '',
      mark_completed: false,
    });
    setDailyErrors({});
  };

  const submitDailyForm = (e) => {
    e.preventDefault();
    const errors = {};
    if (!dailyForm.work_completed.trim()) {
      errors.work_completed = 'Work Completed description is required.';
    }
    const pct = Number(dailyForm.progress_percentage);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      errors.progress_percentage = 'Progress Percentage must be between 0 and 100.';
    } else if (dailyForm.mark_completed && pct !== 100) {
      errors.mark_completed = 'Progress must be 100% to mark the task Completed.';
    }

    setDailyErrors(errors);
    if (Object.keys(errors).length > 0) return;

    dailyUpdateMutation.mutate({
      taskId: updateTask.task_id,
      payload: {
        work_completed: dailyForm.work_completed.trim(),
        progress_percentage: pct,
        challenges: dailyForm.challenges.trim() || null,
        next_plan: dailyForm.next_plan.trim() || null,
        mark_completed: Boolean(dailyForm.mark_completed),
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            My Tasks
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            View tasks assigned to you, update progress, and submit daily work updates.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          loading={tasksQuery.isFetching}
          onClick={() => tasksQuery.refetch()}
        >
          Refresh
        </Button>
      </div>

      {/* Task Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Assigned Tasks
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {counts.total}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
              In Progress
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-blue-700 dark:text-blue-400">
              {counts.inProgress}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Completed
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {counts.completed}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Overdue
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {counts.overdue}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'ALL', label: 'All Tasks' },
          { id: 'To Do', label: 'To Do' },
          { id: 'In Progress', label: 'In Progress' },
          { id: 'Completed', label: 'Completed' },
          { id: 'OVERDUE', label: 'Overdue' },
        ].map((pill) => {
          const active = statusFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-700 text-white dark:bg-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Tasks List */}
      {tasksQuery.isLoading ? (
        <SectionLoader operation="tasks.load" rows={3} className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/85 dark:bg-neutral-900/80" />
      ) : tasksQuery.isError ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
              {tasksQuery.error?.normalized?.message || 'Unable to load your tasks.'}
            </p>
            <Button variant="primary" size="sm" onClick={() => tasksQuery.refetch()} className="mt-4">
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : filteredTasks.length === 0 ? (
        <Card>
          <EmptyState
            icon={CheckSquare}
            title={statusFilter === 'ALL' ? 'No tasks assigned yet' : 'No matching tasks'}
            description={
              statusFilter === 'ALL'
                ? 'Tasks assigned to you by an administrator under your projects will appear here.'
                : 'Try switching the status filter above.'
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredTasks.map((task) => {
            const pct = Math.max(0, Math.min(100, Number(task.progress) || 0));
            return (
              <Card key={task.task_id} interactive className="w-full">
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          #{task.task_id}
                        </span>
                        <Badge variant={priorityVariant(task.priority)}>{task.priority}</Badge>
                        <Badge variant={statusVariant(task.status)}>{task.status}</Badge>
                        {task.overdue && (
                          <Badge variant="danger">
                            <AlertTriangle className="h-3 w-3" />
                            Overdue
                          </Badge>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {task.task_title}
                      </h3>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {task.project_name}
                      </p>
                      <p className="pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {task.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 lg:w-80 lg:shrink-0">
                      <div>
                        <span className="text-slate-400">Assigned Date</span>
                        <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap">
                          <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {formatDateOnly(task.assigned_date)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Deadline</span>
                        <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {formatDateOnly(task.due_date)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Progress + Actions */}
                  <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
                    <div className="w-full lg:max-w-md">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-300">Progress</span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {pct}%
                        </span>
                      </div>
                      <div
                        className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={`h-full rounded-full transition-[width] ${
                            pct === 100
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : 'bg-blue-600 dark:bg-blue-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {task.status === 'To Do' && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={Play}
                          loading={progressMutation.isPending}
                          onClick={() => handleStartWork(task)}
                        >
                          Start Work
                        </Button>
                      )}

                      <Button
                        variant="secondary"
                        size="sm"
                        icon={SlidersHorizontal}
                        onClick={() => openProgressModal(task)}
                      >
                        Update Progress
                      </Button>

                      <Button
                        variant="primary"
                        size="sm"
                        icon={FilePlus2}
                        onClick={() => openDailyUpdateModal(task)}
                      >
                        Add Daily Update
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        icon={History}
                        onClick={() => setHistoryTaskId(task.task_id)}
                      >
                        History ({task.updates_count})
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Update Progress Modal */}
      <Modal
        isOpen={Boolean(progressTask)}
        onClose={() => setProgressTask(null)}
        title="Update Task Status & Progress"
        description={progressTask ? `${progressTask.task_title} · ${progressTask.project_name}` : ''}
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setProgressTask(null)}
              disabled={progressMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="employee-progress-form"
              variant="primary"
              loading={progressMutation.isPending}
            >
              Save Progress
            </Button>
          </div>
        }
      >
        <form id="employee-progress-form" onSubmit={submitProgressForm} className="space-y-4">
          <div>
            <label
              htmlFor="emp-task-status"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Status
            </label>
            <select
              id="emp-task-status"
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              value={progressForm.status}
              onChange={(e) => handleProgressStatusChange(e.target.value)}
            >
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Progress Percentage (0–100%)"
            type="number"
            min={0}
            max={100}
            required
            value={progressForm.progress}
            error={progressError}
            onChange={(e) => {
              const raw = e.target.value;
              setProgressForm((prev) => ({
                ...prev,
                progress: raw === '' ? '' : Number(raw),
              }));
              setProgressError('');
            }}
          />
        </form>
      </Modal>

      {/* Daily Work Progress Submission Modal */}
      <Modal
        isOpen={Boolean(updateTask)}
        onClose={() => setUpdateTask(null)}
        title="Submit Daily Work Progress"
        description="Every submission is saved as a separate historical record."
        maxWidth="max-w-lg"
        footer={
          <div className="flex justify-end gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setUpdateTask(null)}
              disabled={dailyUpdateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="daily-update-form"
              variant="primary"
              loading={dailyUpdateMutation.isPending}
            >
              Submit Update
            </Button>
          </div>
        }
      >
        <form id="daily-update-form" onSubmit={submitDailyForm} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Task Name"
              value={updateTask?.task_title || ''}
              disabled
            />
            <Input
              label="Date"
              type="date"
              value={todayIstIso()}
              disabled
            />
          </div>

          <div>
            <label
              htmlFor="daily-work-completed"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Work Completed <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="daily-work-completed"
              rows={3}
              placeholder="Summarize what you completed today..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              value={dailyForm.work_completed}
              onChange={(e) => {
                setDailyForm((prev) => ({ ...prev, work_completed: e.target.value }));
                setDailyErrors((prev) => ({ ...prev, work_completed: '' }));
              }}
            />
            {dailyErrors.work_completed && (
              <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {dailyErrors.work_completed}
              </p>
            )}
          </div>

          <Input
            label="Progress Percentage (0–100%)"
            type="number"
            min={0}
            max={100}
            required
            value={dailyForm.progress_percentage}
            error={dailyErrors.progress_percentage}
            onChange={(e) => {
              const raw = e.target.value;
              const nextPct = raw === '' ? '' : Number(raw);
              setDailyForm((prev) => ({
                ...prev,
                progress_percentage: nextPct,
                mark_completed: nextPct === 100 ? prev.mark_completed : false,
              }));
              setDailyErrors((prev) => ({ ...prev, progress_percentage: '', mark_completed: '' }));
            }}
          />

          <div>
            <label
              htmlFor="daily-challenges"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Challenges
            </label>
            <textarea
              id="daily-challenges"
              rows={2}
              placeholder="Any blockers or issues encountered (optional)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              value={dailyForm.challenges}
              onChange={(e) => setDailyForm((prev) => ({ ...prev, challenges: e.target.value }))}
            />
          </div>

          <div>
            <label
              htmlFor="daily-next-plan"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Next Plan
            </label>
            <textarea
              id="daily-next-plan"
              rows={2}
              placeholder="Work planned for the next day (optional)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              value={dailyForm.next_plan}
              onChange={(e) => setDailyForm((prev) => ({ ...prev, next_plan: e.target.value }))}
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              disabled={Number(dailyForm.progress_percentage) !== 100}
              checked={dailyForm.mark_completed}
              onChange={(e) => {
                setDailyForm((prev) => ({ ...prev, mark_completed: e.target.checked }));
                setDailyErrors((prev) => ({ ...prev, mark_completed: '' }));
              }}
              className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700 disabled:opacity-40"
            />
            <span>
              Mark task as <strong>Completed</strong> (available when progress is 100%)
            </span>
          </label>
          {dailyErrors.mark_completed && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {dailyErrors.mark_completed}
            </p>
          )}
        </form>
      </Modal>

      {/* Previous Updates History Modal */}
      <Modal
        isOpen={Boolean(historyTaskId)}
        onClose={() => setHistoryTaskId(null)}
        title={
          updatesQuery.data?.task
            ? `Previous Updates · ${updatesQuery.data.task.task_title}`
            : 'Previous Daily Updates'
        }
        description={updatesQuery.data?.task?.project_name || ''}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setHistoryTaskId(null)}>
              Close
            </Button>
          </div>
        }
      >
        {updatesQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : updatesQuery.isError ? (
          <p className="text-sm text-rose-600 dark:text-rose-400">
            {updatesQuery.error?.normalized?.message || 'Unable to load previous updates.'}
          </p>
        ) : !updatesQuery.data?.updates?.length ? (
          <EmptyState
            icon={History}
            title="No daily updates yet"
            description="Submit your first daily work update to start tracking progress history."
          />
        ) : (
          <div className="space-y-4">
            {updatesQuery.data.updates.map((upd) => (
              <div
                key={upd.update_id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatDateOnly(upd.update_date)}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Submitted {formatDateTime(upd.created_at)}
                    </p>
                  </div>
                  <Badge variant={upd.progress_percentage === 100 ? 'success' : 'info'}>
                    <CheckCircle2 className="h-3 w-3" />
                    {upd.progress_percentage}%
                  </Badge>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">Work Completed: </span>
                  {upd.work_completed}
                </p>
                {upd.challenges && (
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">Challenges: </span>
                    {upd.challenges}
                  </p>
                )}
                {upd.next_plan && (
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">Next Plan: </span>
                    {upd.next_plan}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
