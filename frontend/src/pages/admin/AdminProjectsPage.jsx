import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Plus, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { projectApi } from '../../api/projectApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';

const PROJECT_CATEGORIES = ['Web Development', 'UI/UX', 'Mobile App', 'Other'];
const PROJECT_PRIORITIES = ['Low', 'Medium', 'High'];
const PROJECT_STATUSES = ['Pending', 'In Progress', 'Completed', 'On Hold'];

const EMPTY_FORM = {
  project_name: '',
  description: '',
  category: 'Web Development',
  start_date: '',
  end_date: '',
  priority: 'Medium',
  status: 'Pending',
  assigned_employee_ids: [],
};

function statusVariant(status) {
  if (status === 'Completed') return 'success';
  if (status === 'In Progress') return 'info';
  if (status === 'On Hold') return 'warning';
  return 'default';
}

function priorityVariant(priority) {
  if (priority === 'High') return 'danger';
  if (priority === 'Medium') return 'warning';
  return 'info';
}

function ProjectProgress({ value, label }) {
  const progress = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3 text-xs">
        <span className="text-slate-600 dark:text-slate-300">{label}</span>
        <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">{progress}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        role="progressbar"
        aria-label={label}
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full rounded-full bg-emerald-600 transition-[width] dark:bg-emerald-400" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

function ProjectFormField({ label, children, required = false, hint, error, id }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{hint}</p>
      ) : null}
    </div>
  );
}

function selectClassName() {
  return 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';
}

function renderInlineBold(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

function ProjectDescription({ text }) {
  const lines = String(text || '').split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const heading = line.match(/^(#{1,3})\s+(.+)$/);
        if (heading) {
          return (
            <p key={idx} className="font-semibold text-slate-900 dark:text-slate-100 pt-1">
              {renderInlineBold(heading[2])}
            </p>
          );
        }
        const bullet = line.match(/^[-*]\s+(.+)$/);
        if (bullet) {
          return (
            <p key={idx} className="pl-4 relative">
              <span className="absolute left-1.5 text-slate-400">•</span>
              {renderInlineBold(bullet[1])}
            </p>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export default function AdminProjectsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [assignmentSyncFailed, setAssignmentSyncFailed] = useState(false);
  const [assignmentSelection, setAssignmentSelection] = useState({});
  const [confirmation, setConfirmation] = useState(null);

  const projectsQuery = useQuery({
    queryKey: ['admin', 'projects', statusFilter, priorityFilter],
    queryFn: () => projectApi.getAdminProjects({
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(priorityFilter ? { priority: priorityFilter } : {}),
    }),
  });
  const employeesQuery = useQuery({
    queryKey: ['admin', 'project-assignable-employees'],
    queryFn: projectApi.getAssignableEmployees,
  });

  const refreshProjectData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'projects'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
    ]);
  };

  const saveProjectMutation = useMutation({
    mutationFn: async ({
      projectId,
      payload,
      assignEmployeeIds = [],
      unassignEmployeeIds = [],
    }) => {
      if (!projectId) return projectApi.createProject(payload);

      const response = await projectApi.updateProject(projectId, payload);
      try {
        if (assignEmployeeIds.length) {
          await projectApi.assignEmployees(projectId, assignEmployeeIds);
        }
        for (const employeeId of unassignEmployeeIds) {
          await projectApi.unassignEmployee(projectId, employeeId);
        }
      } catch {
        const error = new Error('Project details were saved, but employee assignments were not fully synchronized.');
        error.assignmentSyncFailed = true;
        throw error;
      }
      return response;
    },
    onSuccess: (response) => {
      refreshProjectData();
      toast.success(response?.message || 'Project saved successfully.');
      setAssignmentSyncFailed(false);
      setEditorOpen(false);
    },
    onError: async (error) => {
      if (error?.assignmentSyncFailed) {
        setAssignmentSyncFailed(true);
        await refreshProjectData();
        setFormError('Project details were saved, but employee assignments could not be fully updated. Close and reopen the project before retrying.');
        return;
      }
      setFormError(error?.normalized?.message || 'Unable to save this project.');
    },
  });
  const deleteProjectMutation = useMutation({
    mutationFn: projectApi.deleteProject,
    onSuccess: (response) => {
      refreshProjectData();
      setConfirmation(null);
      toast.success(response?.message || 'Project deleted successfully.');
    },
    onError: (error) => toast.error(error?.normalized?.message || 'Unable to delete this project.'),
  });
  const assignEmployeesMutation = useMutation({
    mutationFn: ({ projectId, employeeIds }) => projectApi.assignEmployees(projectId, employeeIds),
    onSuccess: (response, variables) => {
      setAssignmentSelection((current) => ({ ...current, [variables.projectId]: '' }));
      refreshProjectData();
      toast.success(response?.message || 'Employee assigned successfully.');
    },
    onError: (error) => toast.error(error?.normalized?.message || 'Unable to assign this employee.'),
  });
  const unassignEmployeeMutation = useMutation({
    mutationFn: ({ projectId, employeeId }) => projectApi.unassignEmployee(projectId, employeeId),
    onSuccess: (response) => {
      refreshProjectData();
      setConfirmation(null);
      toast.success(response?.message || 'Employee unassigned successfully.');
    },
    onError: (error) => toast.error(error?.normalized?.message || 'Unable to unassign this employee.'),
  });

  const projects = Array.isArray(projectsQuery.data?.projects) ? projectsQuery.data.projects : [];
  const assignableEmployees = Array.isArray(employeesQuery.data?.employees)
    ? employeesQuery.data.employees
    : [];
  const activeEmployeeIds = new Set(assignableEmployees.map((employee) => Number(employee.employee_id)));
  const existingAssignments = Array.isArray(editingProject?.assignments)
    ? editingProject.assignments
    : [];
  const existingAssignmentIds = new Set(
    existingAssignments.map((assignment) => Number(assignment.employee_id))
  );
  const assignedEmployeesMissingFromActiveList = existingAssignments
    .filter((assignment) => !activeEmployeeIds.has(Number(assignment.employee_id)))
    .map((assignment) => ({
      employee_id: assignment.employee_id,
      employee_code: assignment.employee_code,
      full_name: assignment.employee_name,
      email: assignment.email,
      role: assignment.assigned_role,
    }));
  const employeeOptions = [...assignableEmployees, ...assignedEmployeesMissingFromActiveList];
  const normalizedEmployeeSearch = employeeSearch.trim().toLowerCase();
  const filteredEmployeeOptions = employeeOptions.filter((employee) => (
    [
      employee.full_name,
      employee.employee_code,
      employee.email,
      employee.role,
    ].some((value) => String(value || '').toLowerCase().includes(normalizedEmployeeSearch))
  ));

  const openCreateForm = () => {
    setEditingProject(null);
    setForm({ ...EMPTY_FORM, assigned_employee_ids: [] });
    setFormError('');
    setFieldErrors({});
    setEmployeeSearch('');
    setAssignmentSyncFailed(false);
    setEditorOpen(true);
  };

  const openEditForm = (project) => {
    setEditingProject(project);
    setForm({
      project_name: project.project_name,
      description: project.description,
      category: project.category,
      start_date: String(project.start_date).slice(0, 10),
      end_date: String(project.end_date).slice(0, 10),
      priority: project.priority,
      status: project.status,
      assigned_employee_ids: (project.assignments || []).map((assignment) => Number(assignment.employee_id)),
    });
    setFormError('');
    setFieldErrors({});
    setEmployeeSearch('');
    setAssignmentSyncFailed(false);
    setEditorOpen(true);
  };

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError('');
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[field];
      if (field === 'start_date' || field === 'end_date') delete next.end_date;
      return next;
    });
  };

  const submitForm = (event) => {
    event.preventDefault();
    const errors = {};
    if (!form.project_name.trim()) {
      errors.project_name = 'Project name is required.';
    }
    if (!form.description.trim()) {
      errors.description = 'Project description is required.';
    }
    if (!form.start_date) errors.start_date = 'Start date is required.';
    if (!form.end_date) errors.end_date = 'Deadline is required.';
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      errors.end_date = 'Deadline cannot be earlier than the start date.';
    }
    if (!editingProject && form.assigned_employee_ids.length === 0) {
      errors.assigned_employee_ids = 'Select at least one active employee to assign.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length || assignmentSyncFailed) {
      return;
    }

    const payload = {
      project_name: form.project_name.trim(),
      description: form.description.trim(),
      category: form.category,
      start_date: form.start_date,
      end_date: form.end_date,
      priority: form.priority,
      status: form.status,
    };
    const selectedIds = new Set(form.assigned_employee_ids.map(Number));
    const assignEmployeeIds = [...selectedIds].filter((employeeId) => !existingAssignmentIds.has(employeeId));
    const unassignEmployeeIds = [...existingAssignmentIds].filter((employeeId) => !selectedIds.has(employeeId));
    if (!editingProject) payload.assigned_employee_ids = [...selectedIds];
    saveProjectMutation.mutate({
      projectId: editingProject?.id,
      payload,
      assignEmployeeIds,
      unassignEmployeeIds,
    });
  };

  const toggleEmployeeSelection = (employeeId, checked) => {
    setForm((current) => {
      const selectedIds = new Set(current.assigned_employee_ids.map(Number));
      if (checked) selectedIds.add(Number(employeeId));
      else selectedIds.delete(Number(employeeId));
      return { ...current, assigned_employee_ids: [...selectedIds] };
    });
    setFormError('');
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.assigned_employee_ids;
      return next;
    });
  };

  const selectVisibleEmployees = () => {
    setForm((current) => ({
      ...current,
      assigned_employee_ids: [...new Set([
        ...current.assigned_employee_ids.map(Number),
        ...filteredEmployeeOptions
          .filter((employee) => activeEmployeeIds.has(Number(employee.employee_id)))
          .map((employee) => Number(employee.employee_id)),
      ])],
    }));
    setFormError('');
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.assigned_employee_ids;
      return next;
    });
  };

  const clearEmployeeSelection = () => {
    setForm((current) => ({ ...current, assigned_employee_ids: [] }));
    setFormError('');
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.assigned_employee_ids;
      return next;
    });
  };

  const confirmPendingAction = () => {
    if (confirmation?.type === 'delete') {
      deleteProjectMutation.mutate(confirmation.project.id);
    } else if (confirmation?.type === 'unassign') {
      unassignEmployeeMutation.mutate({
        projectId: confirmation.project.id,
        employeeId: confirmation.assignment.employee_id,
      });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800 dark:text-emerald-300">
            Delivery workspace
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">Projects</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Create projects, manage employee assignments, and review progress.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={RefreshCw}
            loading={projectsQuery.isFetching}
            onClick={() => projectsQuery.refetch()}
          >
            Refresh
          </Button>
          <Button variant="primary" icon={Plus} onClick={openCreateForm}>Create Project</Button>
        </div>
      </header>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Project status
            <select
              aria-label="Filter projects by status"
              className={`${selectClassName()} mt-1.5`}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Priority
            <select
              aria-label="Filter projects by priority"
              className={`${selectClassName()} mt-1.5`}
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
            >
              <option value="">All priorities</option>
              {PROJECT_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
            </select>
          </label>
        </CardContent>
      </Card>

      {projectsQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {projectsQuery.error?.normalized?.message || 'Unable to load projects.'}
            </p>
            <Button variant="primary" size="sm" onClick={() => projectsQuery.refetch()}>Try again</Button>
          </CardContent>
        </Card>
      ) : projectsQuery.isLoading ? (
        <SectionLoader
          operation="projects.load"
          tone="admin"
          rows={4}
          className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/85 dark:bg-neutral-900/80"
        />
      ) : projects.length === 0 ? (
        <Card>
          <EmptyState
            icon={Briefcase}
            title={statusFilter || priorityFilter ? 'No matching projects' : 'No projects yet'}
            description={statusFilter || priorityFilter
              ? 'Try changing or clearing the selected filters.'
              : 'Create a project and assign one or more active employees to get started.'}
            action={statusFilter || priorityFilter
              ? <Button variant="secondary" size="sm" onClick={() => {
                setStatusFilter('');
                setPriorityFilter('');
              }}>Clear filters</Button>
              : <Button variant="primary" size="sm" icon={Plus} onClick={openCreateForm}>Create Project</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {projects.map((project) => {
            const assignedIds = new Set(project.assignments.map((assignment) => assignment.employee_id));
            const availableEmployees = assignableEmployees.filter((employee) => !assignedIds.has(employee.employee_id));
            const selectedEmployeeId = assignmentSelection[project.id] || '';
            return (
              <Card key={project.id} className="overflow-hidden">
                <CardHeader className="flex-wrap">
                  <div className="min-w-0">
                    <CardTitle>{project.project_name}</CardTitle>
                    <CardDescription>Project ID #{project.id} · {project.category}</CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {project.overdue && <Badge variant="danger">Overdue</Badge>}
                    <Badge variant={priorityVariant(project.priority)}>{project.priority}</Badge>
                    <Badge variant={statusVariant(project.status)}>{project.status}</Badge>
                    <Button variant="secondary" size="sm" onClick={() => openEditForm(project)}>Edit</Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={Trash2}
                      onClick={() => setConfirmation({ type: 'delete', project })}
                    >
                      Delete
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <ProjectDescription text={project.description} />
                  <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div><span className="block text-xs text-slate-500">Start date</span><strong>{formatDateOnly(project.start_date)}</strong></div>
                    <div><span className="block text-xs text-slate-500">Deadline</span><strong className={project.overdue ? 'text-rose-700 dark:text-rose-300' : ''}>{formatDateOnly(project.end_date)}</strong></div>
                    <div><span className="block text-xs text-slate-500">Created</span><strong>{formatDateTime(project.created_at)}</strong></div>
                    <div><span className="block text-xs text-slate-500">Assigned employees</span><strong>{project.assignments.length}</strong></div>
                  </div>
                  <ProjectProgress value={project.average_progress} label="Average employee progress" />

                  <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Assigned employees</h3>
                        <p className="mt-0.5 text-xs text-slate-500">Progress is employee-reported; project status remains Admin-controlled.</p>
                      </div>
                      {employeesQuery.isError ? (
                        <Button variant="secondary" size="sm" onClick={() => employeesQuery.refetch()}>Retry employee list</Button>
                      ) : availableEmployees.length ? (
                        <div className="flex w-full gap-2 sm:w-auto">
                          <select
                            aria-label={`Select employee to assign to ${project.project_name}`}
                            className={`${selectClassName()} min-w-0 sm:w-64`}
                            value={selectedEmployeeId}
                            onChange={(event) => setAssignmentSelection((current) => ({
                              ...current,
                              [project.id]: event.target.value,
                            }))}
                          >
                            <option value="">Select active employee</option>
                            {availableEmployees.map((employee) => (
                              <option key={employee.employee_id} value={employee.employee_id}>
                                {employee.full_name} · {employee.employee_code}
                              </option>
                            ))}
                          </select>
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={UserPlus}
                            loading={assignEmployeesMutation.isPending && assignEmployeesMutation.variables?.projectId === project.id}
                            disabled={!selectedEmployeeId || assignEmployeesMutation.isPending}
                            onClick={() => assignEmployeesMutation.mutate({
                              projectId: project.id,
                              employeeIds: [Number(selectedEmployeeId)],
                            })}
                          >
                            Assign
                          </Button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          {employeesQuery.isLoading ? 'Loading active employees…' : 'All active employees are assigned.'}
                        </p>
                      )}
                    </div>
                    {project.assignments.length === 0 ? (
                      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-900/70">
                        No employees are currently assigned.
                      </p>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        {project.assignments.map((assignment) => (
                          <div key={assignment.id} className="space-y-3 rounded-xl border border-slate-100 p-4 dark:border-slate-800">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{assignment.employee_name}</p>
                                <p className="mt-0.5 text-xs text-slate-500">{assignment.employee_code} · {assignment.assigned_role}</p>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmation({ type: 'unassign', project, assignment })}
                              >
                                Unassign
                              </Button>
                            </div>
                            <ProjectProgress value={assignment.progress} label="Employee progress" />
                            <p className="text-xs text-slate-500">
                              Assigned {formatDateOnly(assignment.assigned_at)}
                              {assignment.remarks ? ` · ${assignment.remarks}` : ' · No remarks'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={editorOpen}
        onClose={() => {
          if (!saveProjectMutation.isPending) setEditorOpen(false);
        }}
        title={editingProject ? `Edit ${editingProject.project_name}` : 'Create project'}
        description={editingProject
          ? `Project ID #${editingProject.id}. Update project details and team assignments.`
          : 'Set project details and select the active employees to assign.'}
        maxWidth="max-w-3xl"
        footer={(
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Fields marked <span className="text-rose-500">*</span> are required.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setEditorOpen(false)}
                disabled={saveProjectMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="project-editor-form"
                loading={saveProjectMutation.isPending}
                disabled={assignmentSyncFailed || (!editingProject && (
                  employeesQuery.isLoading || employeesQuery.isError || assignableEmployees.length === 0
                ))}
              >
                {editingProject ? 'Save changes' : 'Create project'}
              </Button>
            </div>
          </div>
        )}
      >
        <form id="project-editor-form" className="space-y-5" onSubmit={submitForm} noValidate>
          {formError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300">
              {formError}
            </p>
          )}
          <Input
            label="Project name"
            value={form.project_name}
            onChange={(event) => updateForm('project_name', event.target.value)}
            maxLength={150}
            required
            error={fieldErrors.project_name}
            disabled={saveProjectMutation.isPending}
          />
          <ProjectFormField
            id="project-description"
            label="Description"
            required
            error={fieldErrors.description}
          >
            <textarea
              id="project-description"
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? 'project-description-error' : undefined}
              className={`${selectClassName()} min-h-28`}
              value={form.description}
              onChange={(event) => updateForm('description', event.target.value)}
              maxLength={10000}
              required
              disabled={saveProjectMutation.isPending}
            />
          </ProjectFormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <ProjectFormField id="project-category" label="Category" required>
              <select id="project-category" className={selectClassName()} value={form.category} onChange={(event) => updateForm('category', event.target.value)} disabled={saveProjectMutation.isPending}>
                {PROJECT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              </select>
            </ProjectFormField>
            <ProjectFormField id="project-priority" label="Priority" required>
              <select id="project-priority" className={selectClassName()} value={form.priority} onChange={(event) => updateForm('priority', event.target.value)} disabled={saveProjectMutation.isPending}>
                {PROJECT_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
              </select>
            </ProjectFormField>
            <ProjectFormField
              id="project-start-date"
              label="Start date"
              required
              error={fieldErrors.start_date}
            >
              <input
                id="project-start-date"
                type="date"
                aria-invalid={Boolean(fieldErrors.start_date)}
                aria-describedby={fieldErrors.start_date ? 'project-start-date-error' : undefined}
                className={selectClassName()}
                value={form.start_date}
                onChange={(event) => updateForm('start_date', event.target.value)}
                required
                disabled={saveProjectMutation.isPending}
              />
            </ProjectFormField>
            <ProjectFormField
              id="project-end-date"
              label="Deadline"
              required
              error={fieldErrors.end_date}
            >
              <input
                id="project-end-date"
                type="date"
                aria-invalid={Boolean(fieldErrors.end_date)}
                aria-describedby={fieldErrors.end_date ? 'project-end-date-error' : undefined}
                className={selectClassName()}
                value={form.end_date}
                onChange={(event) => updateForm('end_date', event.target.value)}
                min={form.start_date || undefined}
                required
                disabled={saveProjectMutation.isPending}
              />
            </ProjectFormField>
            <ProjectFormField id="project-status" label="Overall status" required>
              <select id="project-status" className={selectClassName()} value={form.status} onChange={(event) => updateForm('status', event.target.value)} disabled={saveProjectMutation.isPending}>
                {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </ProjectFormField>
          </div>

          <section aria-labelledby="assigned-employees-heading" className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 id="assigned-employees-heading" className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Assigned active employees
                  {!editingProject && <span className="ml-0.5 text-rose-500">*</span>}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300" aria-live="polite">
                  {form.assigned_employee_ids.length} selected
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Only active employees can be newly assigned. Existing assignments stay selected unless deselected.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={selectVisibleEmployees}
                  aria-label="Select all employees matching the current search"
                  disabled={employeesQuery.isLoading || employeesQuery.isError || !filteredEmployeeOptions.some((employee) => activeEmployeeIds.has(Number(employee.employee_id))) || saveProjectMutation.isPending}
                >
                  Select all
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearEmployeeSelection}
                  disabled={form.assigned_employee_ids.length === 0 || saveProjectMutation.isPending}
                >
                  Clear
                </Button>
              </div>
            </div>

            <Input
              label="Search employees"
              icon={Search}
              type="search"
              value={employeeSearch}
              onChange={(event) => setEmployeeSearch(event.target.value)}
              placeholder="Search by name, ID, email, or role"
              disabled={saveProjectMutation.isPending}
            />

            <div
              role="group"
              aria-labelledby="assigned-employees-heading"
              className="max-h-56 space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-950/40"
            >
              {employeesQuery.isLoading && employeeOptions.length === 0 ? (
                <p role="status" className="p-3 text-sm text-slate-600 dark:text-slate-300">Loading active employees…</p>
              ) : filteredEmployeeOptions.length > 0 ? (
                filteredEmployeeOptions.map((employee) => {
                  const employeeId = Number(employee.employee_id);
                  const selected = form.assigned_employee_ids.includes(employeeId);
                  const canAssign = activeEmployeeIds.has(employeeId);
                  return (
                    <label
                      key={employeeId}
                      className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors focus-within:ring-2 focus-within:ring-emerald-600/50 ${
                        selected
                          ? 'border-emerald-600/60 bg-emerald-50 dark:border-emerald-500/60 dark:bg-emerald-950/30'
                          : 'border-transparent bg-white hover:border-slate-300 dark:bg-slate-900 dark:hover:border-slate-700'
                      } ${!canAssign && !selected ? 'cursor-not-allowed opacity-60' : ''}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                        checked={selected}
                        disabled={saveProjectMutation.isPending || (!canAssign && !selected)}
                        onChange={(event) => toggleEmployeeSelection(employeeId, event.target.checked)}
                        aria-label={`Assign ${employee.full_name}, ${employee.employee_code}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{employee.full_name}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                            selected
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}>
                            {selected ? 'Selected' : canAssign ? 'Active' : 'Current assignment'}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-slate-300">
                          {employee.employee_code}{employee.role ? ` · ${employee.role}` : ''}
                        </span>
                        {employee.email && (
                          <span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-slate-300">
                            {employee.email}
                          </span>
                        )}
                        {!canAssign && selected && (
                          <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-300">
                            Currently assigned; unavailable for new assignments.
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })
              ) : employeeOptions.length === 0 && !employeesQuery.isLoading ? (
                <p className="p-3 text-sm text-slate-600 dark:text-slate-300">
                  No active employees are available to assign.
                </p>
              ) : (
                <p className="p-3 text-sm text-slate-600 dark:text-slate-300">
                  No employees match your search.
                </p>
              )}
              {employeesQuery.isError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                  <span>{employeesQuery.error?.normalized?.message || 'Unable to load active employees.'}</span>
                  <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => employeesQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              )}
            </div>
            {!editingProject && fieldErrors.assigned_employee_ids && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.assigned_employee_ids}
              </p>
            )}
            {editingProject && existingAssignments.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Existing assignments stay selected unless you explicitly clear or deselect them.
              </p>
            )}
          </section>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmation)}
        onClose={() => setConfirmation(null)}
        onConfirm={confirmPendingAction}
        loading={deleteProjectMutation.isPending || unassignEmployeeMutation.isPending}
        title={confirmation?.type === 'delete' ? 'Delete project' : 'Unassign employee'}
        message={confirmation?.type === 'delete'
          ? `Delete "${confirmation.project.project_name}" and its employee assignments? This cannot be undone.`
          : `Unassign ${confirmation?.assignment?.employee_name} from "${confirmation?.project?.project_name}"? Their assignment progress and remarks will be removed.`}
        confirmLabel={confirmation?.type === 'delete' ? 'Delete project' : 'Unassign'}
      />
    </div>
  );
}
