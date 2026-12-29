import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { referenceApi } from '../../api/referenceApi';
import { trainingApi } from '../../api/trainingApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { extractArrayField } from '../../utils/trainingHelpers';

const CATEGORIES = [
  'Technical Training',
  'Compliance & Security',
  'Leadership & Management',
  'Soft Skills',
  'Onboarding',
  'Operations',
];
const PROGRAM_STATUSES = ['Active', 'Draft', 'Completed', 'Inactive'];
const TABS = [
  { id: 'programs', label: 'Training Programs', icon: BookOpen },
  { id: 'assign', label: 'Assign Training', icon: UserPlus },
  { id: 'progress', label: 'Progress Dashboard', icon: Users },
  { id: 'assessments', label: 'Assessments & Results', icon: ClipboardCheck },
  { id: 'reports', label: 'Training Reports', icon: FileText },
];

const EMPTY_PROGRAM_FORM = {
  title: '',
  description: '',
  learning_objectives: '',
  category: 'Technical Training',
  department_id: '',
  trainer_name: '',
  start_date: '',
  end_date: '',
  status: 'Active',
  passing_marks: 60,
  initial_activities_text: '',
};

const EMPTY_QUESTION_FORM = {
  question: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_answer: 'A',
};

function statusVariant(status) {
  if (status === 'Completed' || status === 'Active') return 'success';
  if (status === 'In Progress') return 'info';
  if (status === 'Overdue' || status === 'Inactive') return 'danger';
  if (status === 'Draft') return 'warning';
  return 'default';
}

function ProgressBar({ value, label }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="min-w-[120px]">
      {label && (
        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 dark:text-slate-300">{label}</span>
          <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">{pct}%</span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-emerald-600 transition-[width] dark:bg-emerald-400"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export default function AdminTrainingPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('programs');
  const [searchTerm, setSearchTerm] = useState('');

  // Create / Edit Program Modal
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState(null);
  const [programForm, setProgramForm] = useState(EMPTY_PROGRAM_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Program Details Modal (Activities + Materials)
  const [detailsTrainingId, setDetailsTrainingId] = useState(null);
  const [newActivity, setNewActivity] = useState({ title: '', description: '', is_required: true });
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialFile, setMaterialFile] = useState(null);

  // Assign Tab State
  const [assignForm, setAssignForm] = useState({
    training_id: '',
    mode: 'employees',
    department_id: '',
    employee_ids: [],
    deadline: '',
  });

  // Progress Tab State
  const [progressTrainingId, setProgressTrainingId] = useState('');
  const [deadlineModal, setDeadlineModal] = useState(null);
  const [newDeadline, setNewDeadline] = useState('');

  // Assessments Tab State
  const [assessmentTrainingId, setAssessmentTrainingId] = useState('');
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [questionForm, setQuestionForm] = useState(EMPTY_QUESTION_FORM);

  // Reports Tab State
  const [reportFilters, setReportFilters] = useState({
    training_id: '',
    department_id: '',
    status: '',
  });

  const programsQuery = useQuery({
    queryKey: ['admin-training-programs', searchTerm],
    queryFn: () => trainingApi.getPrograms(searchTerm ? { search: searchTerm } : {}),
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });

  const employeesQuery = useQuery({
    queryKey: ['training-assignable-employees'],
    queryFn: () => trainingApi.getAssignableEmployees(),
  });

  const detailsQuery = useQuery({
    queryKey: ['admin-training-details', detailsTrainingId],
    queryFn: () => trainingApi.getProgramDetails(detailsTrainingId),
    enabled: Boolean(detailsTrainingId),
  });

  const progressDetailsQuery = useQuery({
    queryKey: ['admin-training-details', progressTrainingId],
    queryFn: () => trainingApi.getProgramDetails(Number(progressTrainingId)),
    enabled: activeTab === 'progress' && Boolean(progressTrainingId),
  });

  const assessmentQuestionsQuery = useQuery({
    queryKey: ['admin-training-questions', assessmentTrainingId],
    queryFn: () => trainingApi.getAssessmentQuestions(Number(assessmentTrainingId)),
    enabled: activeTab === 'assessments' && Boolean(assessmentTrainingId),
  });

  const assessmentResultsQuery = useQuery({
    queryKey: ['admin-training-results', assessmentTrainingId],
    queryFn: () => trainingApi.getAssessmentResults(Number(assessmentTrainingId)),
    enabled: activeTab === 'assessments' && Boolean(assessmentTrainingId),
  });

  const reportsQuery = useQuery({
    queryKey: ['admin-training-reports', reportFilters],
    queryFn: () =>
      trainingApi.getTrainingReports({
        ...(reportFilters.training_id ? { training_id: Number(reportFilters.training_id) } : {}),
        ...(reportFilters.department_id
          ? { department_id: Number(reportFilters.department_id) }
          : {}),
        ...(reportFilters.status ? { status: reportFilters.status } : {}),
      }),
    enabled: activeTab === 'reports',
  });

  const { items: programs, isMalformed: programsMalformed } = useMemo(
    () => extractArrayField(programsQuery.data, 'trainings'),
    [programsQuery.data]
  );
  const { items: departments, isMalformed: departmentsMalformed } = useMemo(
    () => extractArrayField(departmentsQuery.data, 'departments'),
    [departmentsQuery.data]
  );
  const { items: employees, isMalformed: employeesMalformed } = useMemo(
    () => extractArrayField(employeesQuery.data, 'employees'),
    [employeesQuery.data]
  );
  const { items: detailActivities, isMalformed: activitiesMalformed } = useMemo(
    () => extractArrayField(detailsQuery.data, 'activities'),
    [detailsQuery.data]
  );
  const { items: detailMaterials, isMalformed: materialsMalformed } = useMemo(
    () => extractArrayField(detailsQuery.data, 'materials'),
    [detailsQuery.data]
  );
  const { items: enrolledEmployees, isMalformed: enrolledMalformed } = useMemo(
    () => extractArrayField(progressDetailsQuery.data, 'enrolled_employees'),
    [progressDetailsQuery.data]
  );
  const { items: assessmentQuestions, isMalformed: questionsMalformed } = useMemo(
    () => extractArrayField(assessmentQuestionsQuery.data, 'questions'),
    [assessmentQuestionsQuery.data]
  );
  const { items: assessmentAttempts, isMalformed: attemptsMalformed } = useMemo(
    () => extractArrayField(assessmentResultsQuery.data, 'attempts'),
    [assessmentResultsQuery.data]
  );
  const { items: reportRecords, isMalformed: reportsMalformed } = useMemo(
    () => extractArrayField(reportsQuery.data, 'records'),
    [reportsQuery.data]
  );

  const invalidateTraining = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-training-programs'] });
    queryClient.invalidateQueries({ queryKey: ['admin-training-details'] });
    queryClient.invalidateQueries({ queryKey: ['admin-training-questions'] });
    queryClient.invalidateQueries({ queryKey: ['admin-training-results'] });
    queryClient.invalidateQueries({ queryKey: ['admin-training-reports'] });
    queryClient.invalidateQueries({ queryKey: ['employee-my-training'] });
  };

  const saveProgramMutation = useMutation({
    mutationFn: async (form) => {
      if (editingProgram) {
        return trainingApi.updateProgram(editingProgram.id, {
          title: form.title,
          description: form.description,
          learning_objectives: form.learning_objectives || null,
          category: form.category,
          department_id: form.department_id ? Number(form.department_id) : null,
          clear_department: !form.department_id,
          trainer_name: form.trainer_name,
          start_date: form.start_date,
          end_date: form.end_date,
          status: form.status,
          passing_marks: Number(form.passing_marks),
        });
      }
      const activities = form.initial_activities_text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((title, idx) => ({ title, sort_order: idx + 1, is_required: true }));
      return trainingApi.createProgram({
        title: form.title,
        description: form.description,
        learning_objectives: form.learning_objectives || null,
        category: form.category,
        department_id: form.department_id ? Number(form.department_id) : null,
        trainer_name: form.trainer_name,
        start_date: form.start_date,
        end_date: form.end_date,
        status: form.status,
        passing_marks: Number(form.passing_marks),
        activities,
      });
    },
    onSuccess: () => {
      toast.success(editingProgram ? 'Training program updated.' : 'Training program created.');
      setProgramModalOpen(false);
      setEditingProgram(null);
      setProgramForm(EMPTY_PROGRAM_FORM);
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to save training program.'),
  });

  const deleteProgramMutation = useMutation({
    mutationFn: (id) => trainingApi.deleteProgram(id),
    onSuccess: () => {
      toast.success('Training program deleted.');
      setDeleteTarget(null);
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to delete program.'),
  });

  const addActivityMutation = useMutation({
    mutationFn: () =>
      trainingApi.addActivity(detailsTrainingId, {
        title: newActivity.title,
        description: newActivity.description || null,
        sort_order: (detailsQuery.data?.activities?.length || 0) + 1,
        is_required: newActivity.is_required,
      }),
    onSuccess: () => {
      toast.success('Learning activity added.');
      setNewActivity({ title: '', description: '', is_required: true });
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to add activity.'),
  });

  const deleteActivityMutation = useMutation({
    mutationFn: (activityId) => trainingApi.deleteActivity(activityId),
    onSuccess: () => {
      toast.success('Learning activity removed.');
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to remove activity.'),
  });

  const uploadMaterialMutation = useMutation({
    mutationFn: async () => {
      if (!materialFile) throw new Error('Please choose a file.');
      const base64 = await fileToBase64(materialFile);
      return trainingApi.uploadMaterial(detailsTrainingId, {
        material_title: materialTitle.trim() || materialFile.name,
        filename: materialFile.name,
        content_type: materialFile.type || 'application/octet-stream',
        content_base64: base64,
      });
    },
    onSuccess: () => {
      toast.success('Training material uploaded.');
      setMaterialTitle('');
      setMaterialFile(null);
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || err.message || 'Upload failed.'),
  });

  const deleteMaterialMutation = useMutation({
    mutationFn: (materialId) => trainingApi.deleteMaterial(materialId),
    onSuccess: () => {
      toast.success('Material deleted.');
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to delete material.'),
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      trainingApi.assignTraining({
        training_id: Number(assignForm.training_id),
        employee_ids:
          assignForm.mode === 'employees' ? assignForm.employee_ids.map(Number) : [],
        department_id:
          assignForm.mode === 'department' && assignForm.department_id
            ? Number(assignForm.department_id)
            : null,
        deadline: assignForm.deadline || null,
      }),
    onSuccess: (res) => {
      toast.success(res.message || 'Training assigned successfully.');
      setAssignForm((prev) => ({ ...prev, employee_ids: [] }));
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Assignment failed.'),
  });

  const updateDeadlineMutation = useMutation({
    mutationFn: ({ assignmentId, deadline }) =>
      trainingApi.updateAssignmentDeadline(assignmentId, deadline),
    onSuccess: () => {
      toast.success('Deadline updated.');
      setDeadlineModal(null);
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to update deadline.'),
  });

  const allowRetakeMutation = useMutation({
    mutationFn: (assignmentId) => trainingApi.allowAssessmentRetake(assignmentId),
    onSuccess: () => {
      toast.success('Assessment retake authorized for employee.');
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to authorize retake.'),
  });

  const saveQuestionMutation = useMutation({
    mutationFn: (form) => {
      if (editingQuestion) {
        return trainingApi.updateAssessmentQuestion(editingQuestion.id, form);
      }
      return trainingApi.createAssessmentQuestion(Number(assessmentTrainingId), form);
    },
    onSuccess: () => {
      toast.success(editingQuestion ? 'Question updated.' : 'Question added.');
      setQuestionModalOpen(false);
      setEditingQuestion(null);
      setQuestionForm(EMPTY_QUESTION_FORM);
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to save question.'),
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: (questionId) => trainingApi.deleteAssessmentQuestion(questionId),
    onSuccess: () => {
      toast.success('Question deleted.');
      invalidateTraining();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to delete question.'),
  });

  const openCreateProgram = () => {
    setEditingProgram(null);
    setProgramForm(EMPTY_PROGRAM_FORM);
    setProgramModalOpen(true);
  };

  const openEditProgram = (program) => {
    setEditingProgram(program);
    setProgramForm({
      title: program.title,
      description: program.description,
      learning_objectives: program.learning_objectives || '',
      category: program.category,
      department_id: program.department_id ? String(program.department_id) : '',
      trainer_name: program.trainer_name,
      start_date: program.start_date,
      end_date: program.end_date,
      status: program.status,
      passing_marks: program.passing_marks,
      initial_activities_text: '',
    });
    setProgramModalOpen(true);
  };

  const toggleEmployeeSelection = (empId) => {
    setAssignForm((prev) => {
      const exists = prev.employee_ids.includes(empId);
      return {
        ...prev,
        employee_ids: exists
          ? prev.employee_ids.filter((id) => id !== empId)
          : [...prev.employee_ids, empId],
      };
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[var(--portal-accent-strong)]" />
            Training &amp; Skill Development
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Create training programs, upload materials, assign employees, manage assessments, and track completion reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={invalidateTraining}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateProgram}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Create Training
          </Button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--portal-line)] pb-2.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--portal-accent)] text-[var(--portal-accent-ink)] shadow-xs'
                  : 'bg-[var(--portal-surface)] border border-[var(--portal-line)] text-neutral-600 hover:bg-[var(--portal-surface-soft)] dark:text-neutral-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TRAINING PROGRAMS */}
      {activeTab === 'programs' && (
        <div className="space-y-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search training programs or trainers..."
                className="pl-9"
              />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {programs.length} training program(s)
            </p>
          </div>

          {programsQuery.isLoading ? (
            <SectionLoader
              operation="training.module"
              tone="admin"
              rows={3}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/85 dark:bg-neutral-900/80"
            />
          ) : programsQuery.isError || programsMalformed ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
            >
              {programsMalformed
                ? 'Unexpected training programs response from server.'
                : programsQuery.error?.normalized?.message || 'Failed to load training programs.'}
            </div>
          ) : programs.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No training programs yet"
              description="Create your first training program to start assigning learning activities and assessments."
              action={
                <Button onClick={openCreateProgram}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create Training Program
                </Button>
              }
            />
          ) : (
            <div
              className={`grid w-full gap-3.5 ${
                programs.length === 1
                  ? 'grid-cols-1'
                  : programs.length === 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {programs.map((program) => (
                <Card key={program.id} interactive>
                  <CardHeader className="!px-4 !py-3">
                    <div className="flex w-full items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-sm sm:text-base">{program.title}</CardTitle>
                        <CardDescription className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                          <span>{program.category}</span>
                          <span>•</span>
                          <span>{program.department_name}</span>
                          <span>•</span>
                          <span>{program.trainer_name}</span>
                        </CardDescription>
                      </div>
                      <Badge variant={statusVariant(program.status)}>{program.status}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="!p-4 space-y-2.5">
                    <p className="line-clamp-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {program.description}
                    </p>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--portal-surface-soft)] p-2.5 text-xs">
                      <div>
                        <span className="text-slate-500">Duration: </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {formatDateOnly(program.start_date)} – {formatDateOnly(program.end_date)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Pass Mark: </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {program.passing_marks}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Enrolled: </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {program.completed_count}/{program.assigned_count} completed
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Content: </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {program.activity_count} activities • {program.material_count} files • {program.question_count} MCQs
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDetailsTrainingId(program.id)}
                      >
                        <Layers className="mr-1.5 h-3.5 w-3.5" />
                        Activities &amp; Materials
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setAssessmentTrainingId(String(program.id));
                          setActiveTab('assessments');
                        }}
                      >
                        <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                        Assessment
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit ${program.title}`}
                        title="Edit training program"
                        onClick={() => openEditProgram(program)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${program.title}`}
                        title="Delete training program"
                        className="text-rose-600 hover:text-rose-700"
                        onClick={() => setDeleteTarget(program)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ASSIGN TRAINING */}
      {activeTab === 'assign' && (
        <Card>
          <CardHeader className="!px-5 !py-3.5">
            <div>
              <CardTitle>Assign Employee Training</CardTitle>
              <CardDescription>
                Assign a training program to individual employees, multiple employees, or an entire department. Duplicate assignments are automatically prevented.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="!p-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Training Program *
                </label>
                <select
                  value={assignForm.training_id}
                  onChange={(e) => {
                    const tid = e.target.value;
                    const prog = programs.find((p) => String(p.id) === tid);
                    setAssignForm((prev) => ({
                      ...prev,
                      training_id: tid,
                      deadline: prog ? prog.end_date : prev.deadline,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">Select a training program...</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.category})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Completion Deadline
                </label>
                <Input
                  type="date"
                  value={assignForm.deadline}
                  onChange={(e) => setAssignForm((prev) => ({ ...prev, deadline: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant={assignForm.mode === 'employees' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setAssignForm((prev) => ({ ...prev, mode: 'employees' }))}
              >
                Individual / Multiple Employees
              </Button>
              <Button
                type="button"
                variant={assignForm.mode === 'department' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setAssignForm((prev) => ({ ...prev, mode: 'department' }))}
              >
                Entire Department
              </Button>
            </div>

            {assignForm.mode === 'department' ? (
              <div className="max-w-md">
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Department *
                </label>
                <select
                  value={assignForm.department_id}
                  onChange={(e) =>
                    setAssignForm((prev) => ({ ...prev, department_id: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">Select department...</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
                {(departmentsQuery.isError || departmentsMalformed) && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {departmentsMalformed
                      ? 'Unexpected department response format.'
                      : departmentsQuery.error?.normalized?.message || 'Failed to load departments.'}
                  </p>
                )}
              </div>
            ) : (
              <div>
                <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Select Employees ({assignForm.employee_ids.length} selected)
                </label>
                <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                  {employeesQuery.isLoading ? (
                    <p className="p-3 text-sm text-slate-500">Loading employees...</p>
                  ) : employeesQuery.isError || employeesMalformed ? (
                    <p role="alert" className="p-3 text-sm text-rose-600 dark:text-rose-400">
                      {employeesMalformed
                        ? 'Unexpected employee list response format.'
                        : employeesQuery.error?.normalized?.message || 'Failed to load employees.'}
                    </p>
                  ) : employees.length === 0 ? (
                    <p className="p-3 text-sm text-slate-500">No active assignable employees found.</p>
                  ) : (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {employees.map((emp) => {
                        const checked = assignForm.employee_ids.includes(emp.employee_id);
                        return (
                          <label
                            key={emp.employee_id}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                              checked
                                ? 'border-emerald-500 bg-emerald-50/60 dark:border-emerald-500/60 dark:bg-emerald-950/30'
                                : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEmployeeSelection(emp.employee_id)}
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900 dark:text-white">
                                {emp.full_name}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {emp.employee_code} • {emp.department_name}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            <Button
              disabled={
                !assignForm.training_id ||
                assignMutation.isPending ||
                (assignForm.mode === 'employees'
                  ? assignForm.employee_ids.length === 0
                  : !assignForm.department_id)
              }
              onClick={() => assignMutation.mutate()}
            >
              <UserPlus className="mr-1.5 h-4 w-4" />
              {assignMutation.isPending ? 'Assigning...' : 'Assign Training'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* TAB 3: PROGRESS DASHBOARD */}
      {activeTab === 'progress' && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Training Progress Dashboard</CardTitle>
                <CardDescription>
                  Monitor enrolled employees, learning activity progress bars, and deadlines.
                </CardDescription>
              </div>
              <select
                value={progressTrainingId}
                onChange={(e) => setProgressTrainingId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Select training program...</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
          <CardContent>
            {!progressTrainingId ? (
              <EmptyState
                icon={Users}
                title="Select a training program"
                description="Choose a training program above to view enrolled employees and their learning progress."
              />
            ) : progressDetailsQuery.isLoading ? (
              <Skeleton className="h-40 rounded-xl" />
            ) : progressDetailsQuery.isError || enrolledMalformed ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {enrolledMalformed
                  ? 'Unexpected enrolled employees response format.'
                  : progressDetailsQuery.error?.normalized?.message ||
                    'Failed to load enrolled employees.'}
              </div>
            ) : enrolledEmployees.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No employees enrolled"
                description="Assign employees to this training program to track their progress."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                      <th className="py-3 pr-4">Employee</th>
                      <th className="py-3 pr-4">Department</th>
                      <th className="py-3 pr-4">Assigned</th>
                      <th className="py-3 pr-4">Deadline</th>
                      <th className="py-3 pr-4">Progress</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {enrolledEmployees.map((row) => (
                      <tr key={row.assignment_id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-900 dark:text-white">{row.full_name}</p>
                          <p className="text-xs text-slate-500">{row.employee_code}</p>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {row.department_name}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {formatDateOnly(row.assigned_date)}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {formatDateOnly(row.deadline)}
                        </td>
                        <td className="py-3 pr-4">
                          <ProgressBar value={row.progress_percentage} />
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={statusVariant(row.effective_status)}>
                            {row.effective_status}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-2">
                            {row.can_retake && (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={allowRetakeMutation.isPending}
                                onClick={() => allowRetakeMutation.mutate(row.assignment_id)}
                              >
                                Allow Retake
                              </Button>
                            )}
                            {row.attempts_used > 0 && row.allowed_attempts > row.attempts_used && (
                              <Badge variant="info">Retake Authorized</Badge>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setDeadlineModal(row);
                                setNewDeadline(row.deadline);
                              }}
                            >
                              Edit Deadline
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

      {/* TAB 4: ASSESSMENTS & RESULTS */}
      {activeTab === 'assessments' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Assessment Management</CardTitle>
                  <CardDescription>
                    Create multiple-choice questions and review employee assessment results.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={assessmentTrainingId}
                    onChange={(e) => setAssessmentTrainingId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Select training program...</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} (Pass: {p.passing_marks}%)
                      </option>
                    ))}
                  </select>
                  {assessmentTrainingId && (
                    <Button
                      onClick={() => {
                        setEditingQuestion(null);
                        setQuestionForm(EMPTY_QUESTION_FORM);
                        setQuestionModalOpen(true);
                      }}
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      Add Question
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {!assessmentTrainingId ? (
                <EmptyState
                  icon={ClipboardCheck}
                  title="Select a training program"
                  description="Choose a training program to manage its MCQ questions and review employee scores."
                />
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Questions */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                      Questions ({assessmentQuestions.length})
                    </h3>
                    {assessmentQuestionsQuery.isLoading ? (
                      <Skeleton className="h-32 rounded-xl" />
                    ) : assessmentQuestionsQuery.isError || questionsMalformed ? (
                      <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                        {questionsMalformed
                          ? 'Unexpected assessment questions response format.'
                          : assessmentQuestionsQuery.error?.normalized?.message || 'Failed to load questions.'}
                      </p>
                    ) : assessmentQuestions.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800">
                        No questions added yet.
                      </p>
                    ) : (
                      assessmentQuestions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">
                              Q{idx + 1}. {q.question}
                            </p>
                            <div className="flex shrink-0 gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Edit question"
                                title="Edit question"
                                onClick={() => {
                                  setEditingQuestion(q);
                                  setQuestionForm({
                                    question: q.question,
                                    option_a: q.option_a,
                                    option_b: q.option_b,
                                    option_c: q.option_c,
                                    option_d: q.option_d,
                                    correct_answer: q.correct_answer,
                                  });
                                  setQuestionModalOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label="Delete question"
                                title="Delete question"
                                className="text-rose-600"
                                onClick={() => deleteQuestionMutation.mutate(q.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                          <ul className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            {['A', 'B', 'C', 'D'].map((opt) => (
                              <li
                                key={opt}
                                className={`rounded-lg px-2 py-1 ${
                                  q.correct_answer === opt
                                    ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    : 'bg-slate-50 dark:bg-slate-900/60'
                                }`}
                              >
                                {opt}: {q[`option_${opt.toLowerCase()}`]}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Employee Results */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                      Employee Attempts ({assessmentAttempts.length})
                    </h3>
                    {assessmentResultsQuery.isLoading ? (
                      <Skeleton className="h-32 rounded-xl" />
                    ) : assessmentResultsQuery.isError || attemptsMalformed ? (
                      <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                        {attemptsMalformed
                          ? 'Unexpected assessment results response format.'
                          : assessmentResultsQuery.error?.normalized?.message || 'Failed to load assessment results.'}
                      </p>
                    ) : assessmentAttempts.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-800">
                        No assessment submissions yet.
                      </p>
                    ) : (
                      assessmentAttempts.map((att) => (
                        <div
                          key={att.attempt_id}
                          className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-slate-900 dark:text-white">
                                {att.employee_name} ({att.employee_code}) • Attempt #{att.attempt_number || 1}
                              </p>
                              <p className="text-xs text-slate-500">
                                {formatDateTime(att.submitted_at)} • {att.correct_count}/{att.total_questions} correct
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold tabular-nums">
                                {att.score_percentage}%
                              </span>
                              <Badge variant={att.passed ? 'success' : 'danger'}>
                                {att.passed ? 'Passed' : 'Failed'}
                              </Badge>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: TRAINING REPORTS */}
      {activeTab === 'reports' && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Training Completion Reports</CardTitle>
                <CardDescription>
                  Live database-backed report of enrolled employees, progress, completion dates, and assessment scores.
                </CardDescription>
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  trainingApi.exportReportsCsv({
                    ...(reportFilters.training_id
                      ? { training_id: Number(reportFilters.training_id) }
                      : {}),
                    ...(reportFilters.department_id
                      ? { department_id: Number(reportFilters.department_id) }
                      : {}),
                    ...(reportFilters.status ? { status: reportFilters.status } : {}),
                  })
                }
              >
                <Download className="mr-1.5 h-4 w-4" />
                Export CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={reportFilters.training_id}
                onChange={(e) =>
                  setReportFilters((prev) => ({ ...prev, training_id: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">All Training Programs</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <select
                value={reportFilters.department_id}
                onChange={(e) =>
                  setReportFilters((prev) => ({ ...prev, department_id: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name}
                  </option>
                ))}
              </select>
              <select
                value={reportFilters.status}
                onChange={(e) =>
                  setReportFilters((prev) => ({ ...prev, status: e.target.value }))
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">All Statuses</option>
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>

            {reportsQuery.data?.summary && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Total Assigned</p>
                  <p className="text-xl font-bold">{reportsQuery.data.summary.total_assignments}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Completed</p>
                  <p className="text-xl font-bold text-emerald-600">{reportsQuery.data.summary.completed}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500">In Progress</p>
                  <p className="text-xl font-bold">{reportsQuery.data.summary.in_progress}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Overdue</p>
                  <p className="text-xl font-bold text-rose-600">{reportsQuery.data.summary.overdue}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Completion Rate</p>
                  <p className="text-xl font-bold">{reportsQuery.data.summary.completion_rate}%</p>
                </div>
              </div>
            )}

            {reportsQuery.isLoading ? (
              <Skeleton className="h-44 rounded-xl" />
            ) : reportsQuery.isError || reportsMalformed ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {reportsMalformed
                  ? 'Unexpected training report response format.'
                  : reportsQuery.error?.normalized?.message || 'Failed to load training reports.'}
              </div>
            ) : reportRecords.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No report records"
                description="No training assignments match the selected filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                      <th className="py-3 pr-4">Training</th>
                      <th className="py-3 pr-4">Employee</th>
                      <th className="py-3 pr-4">Department</th>
                      <th className="py-3 pr-4">Deadline</th>
                      <th className="py-3 pr-4">Progress</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 pr-4">Best Score</th>
                      <th className="py-3">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {reportRecords.map((r) => (
                      <tr key={r.assignment_id}>
                        <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                          {r.training_title}
                        </td>
                        <td className="py-3 pr-4">
                          {r.employee_name}{' '}
                          <span className="text-xs text-slate-500">({r.employee_code})</span>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {r.department_name}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {formatDateOnly(r.deadline)}
                        </td>
                        <td className="py-3 pr-4">
                          <ProgressBar value={r.progress_percentage} />
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={statusVariant(r.effective_status)}>
                            {r.effective_status}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          {r.best_score !== null ? (
                            <Badge variant={r.passed_assessment ? 'success' : 'warning'}>
                              {r.best_score}%
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 text-xs text-slate-500">
                          {r.completed_at ? formatDateOnly(r.completed_at) : '—'}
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

      {/* CREATE / EDIT TRAINING MODAL */}
      <Modal
        isOpen={programModalOpen}
        onClose={() => setProgramModalOpen(false)}
        title={editingProgram ? 'Edit Training Program' : 'Create Training Program'}
        maxWidth="max-w-2xl"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveProgramMutation.mutate(programForm);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Training Title *
              </label>
              <Input
                required
                value={programForm.title}
                onChange={(e) => setProgramForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. React.js Advanced Development"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Description *
              </label>
              <textarea
                required
                rows={3}
                value={programForm.description}
                onChange={(e) => setProgramForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Learning Objectives
              </label>
              <textarea
                rows={2}
                value={programForm.learning_objectives}
                onChange={(e) =>
                  setProgramForm((p) => ({ ...p, learning_objectives: e.target.value }))
                }
                placeholder="Key skills and outcomes employees will achieve..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Category *
              </label>
              <select
                value={programForm.category}
                onChange={(e) => setProgramForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Assigned Department
              </label>
              <select
                value={programForm.department_id}
                onChange={(e) => setProgramForm((p) => ({ ...p, department_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Trainer Name *
              </label>
              <Input
                required
                value={programForm.trainer_name}
                onChange={(e) => setProgramForm((p) => ({ ...p, trainer_name: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Passing Marks (%) *
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                required
                value={programForm.passing_marks}
                onChange={(e) => setProgramForm((p) => ({ ...p, passing_marks: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Start Date *
              </label>
              <Input
                type="date"
                required
                value={programForm.start_date}
                onChange={(e) => setProgramForm((p) => ({ ...p, start_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Completion Deadline *
              </label>
              <Input
                type="date"
                required
                value={programForm.end_date}
                onChange={(e) => setProgramForm((p) => ({ ...p, end_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Status
              </label>
              <select
                value={programForm.status}
                onChange={(e) => setProgramForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {PROGRAM_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            {!editingProgram && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                  Initial Learning Activities (one per line)
                </label>
                <textarea
                  rows={3}
                  value={programForm.initial_activities_text}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, initial_activities_text: e.target.value }))
                  }
                  placeholder={'Module 1: Core Concepts\nModule 2: Hands-on Lab\nModule 3: Final Review'}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setProgramModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveProgramMutation.isPending}>
              {saveProgramMutation.isPending ? 'Saving...' : 'Save Program'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ACTIVITIES & MATERIALS MODAL */}
      <Modal
        isOpen={Boolean(detailsTrainingId)}
        onClose={() => setDetailsTrainingId(null)}
        title={detailsQuery.data?.title || 'Training Content'}
        maxWidth="max-w-3xl"
      >
        {detailsQuery.isLoading ? (
          <Skeleton className="h-48 rounded-xl" />
        ) : detailsQuery.isError || activitiesMalformed || materialsMalformed ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
          >
            {activitiesMalformed || materialsMalformed
              ? 'Unexpected training content response format.'
              : detailsQuery.error?.normalized?.message || 'Failed to load training content.'}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Learning Activities */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Learning Activities ({detailActivities.length})
              </h3>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={newActivity.title}
                  onChange={(e) => setNewActivity((a) => ({ ...a, title: e.target.value }))}
                  placeholder="New activity title..."
                />
                <Button
                  disabled={!newActivity.title.trim() || addActivityMutation.isPending}
                  onClick={() => addActivityMutation.mutate()}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add Activity
                </Button>
              </div>
              <div className="space-y-2">
                {detailActivities.map((act, idx) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-slate-400" />
                      <span>
                        {idx + 1}. {act.title}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete activity ${act.title}`}
                      title="Delete activity"
                      className="text-rose-600"
                      onClick={() => deleteActivityMutation.mutate(act.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Training Materials */}
            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Training Materials ({detailMaterials.length})
              </h3>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  value={materialTitle}
                  onChange={(e) => setMaterialTitle(e.target.value)}
                  placeholder="Material title..."
                />
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                  onChange={(e) => setMaterialFile(e.target.files?.[0] || null)}
                  className="text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-medium dark:file:bg-slate-800"
                />
                <Button
                  disabled={!materialFile || uploadMaterialMutation.isPending}
                  onClick={() => uploadMaterialMutation.mutate()}
                >
                  <Upload className="mr-1.5 h-4 w-4" />
                  {uploadMaterialMutation.isPending ? 'Uploading...' : 'Upload Material'}
                </Button>
              </div>
              <div className="space-y-2">
                {detailMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{mat.material_title}</p>
                      <p className="text-xs text-slate-500">
                        {mat.original_filename} • {(mat.file_size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`Download ${mat.original_filename || 'material'}`}
                        title="Download material"
                        onClick={() => trainingApi.downloadMaterial(mat.id, mat.original_filename)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${mat.original_filename || 'material'}`}
                        title="Delete material"
                        className="text-rose-600"
                        onClick={() => deleteMaterialMutation.mutate(mat.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* QUESTION MODAL */}
      <Modal
        isOpen={questionModalOpen}
        onClose={() => setQuestionModalOpen(false)}
        title={editingQuestion ? 'Edit Assessment Question' : 'Add Assessment Question'}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveQuestionMutation.mutate(questionForm);
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
              Question *
            </label>
            <textarea
              required
              rows={2}
              value={questionForm.question}
              onChange={(e) => setQuestionForm((q) => ({ ...q, question: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          {['A', 'B', 'C', 'D'].map((opt) => (
            <div key={opt}>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
                Option {opt} *
              </label>
              <Input
                required
                value={questionForm[`option_${opt.toLowerCase()}`]}
                onChange={(e) =>
                  setQuestionForm((q) => ({
                    ...q,
                    [`option_${opt.toLowerCase()}`]: e.target.value,
                  }))
                }
              />
            </div>
          ))}
          <div>
            <label className="mb-1 block text-xs font-medium uppercase text-slate-500">
              Correct Answer *
            </label>
            <select
              value={questionForm.correct_answer}
              onChange={(e) =>
                setQuestionForm((q) => ({ ...q, correct_answer: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {['A', 'B', 'C', 'D'].map((opt) => (
                <option key={opt} value={opt}>
                  Option {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setQuestionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveQuestionMutation.isPending}>
              {saveQuestionMutation.isPending ? 'Saving...' : 'Save Question'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* EDIT DEADLINE MODAL */}
      <Modal
        isOpen={Boolean(deadlineModal)}
        onClose={() => setDeadlineModal(null)}
        title="Modify Training Deadline"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Update deadline for <strong>{deadlineModal?.full_name}</strong>
          </p>
          <Input
            type="date"
            value={newDeadline}
            onChange={(e) => setNewDeadline(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeadlineModal(null)}>
              Cancel
            </Button>
            <Button
              disabled={!newDeadline || updateDeadlineMutation.isPending}
              onClick={() =>
                updateDeadlineMutation.mutate({
                  assignmentId: deadlineModal.assignment_id,
                  deadline: newDeadline,
                })
              }
            >
              Save Deadline
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteProgramMutation.mutate(deleteTarget.id)}
        title="Delete Training Program"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? All associated materials, activities, assignments, and assessments will be removed.`}
        confirmLabel="Delete Program"
        loading={deleteProgramMutation.isPending}
      />
    </div>
  );
}
