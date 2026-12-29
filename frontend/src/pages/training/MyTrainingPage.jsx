import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { trainingApi } from '../../api/trainingApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { EMSLoader, SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { extractArrayField } from '../../utils/trainingHelpers';

const STATUS_FILTERS = ['ALL', 'Upcoming', 'Not Started', 'In Progress', 'Completed', 'Overdue'];
const DETAIL_TABS = [
  { id: 'details', label: 'Details & Activities', icon: BookOpen },
  { id: 'materials', label: 'Learning Materials', icon: FileText },
  { id: 'assessment', label: 'Assessment', icon: ClipboardCheck },
  { id: 'results', label: 'Results', icon: CheckCircle2 },
  { id: 'certificate', label: 'Certificate', icon: Award },
];

function statusVariant(status) {
  if (status === 'Completed') return 'success';
  if (status === 'In Progress') return 'info';
  if (status === 'Upcoming') return 'warning';
  if (status === 'Overdue') return 'danger';
  return 'default';
}

function isTrainingLockedBeforeStart(training) {
  if (!training) return false;
  if (training.has_started === false || training.effective_status === 'Upcoming') {
    return true;
  }
  if (!training.start_date) return false;
  const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  return String(training.start_date).slice(0, 10) > todayIst;
}

function ProgressBar({ value }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-slate-600 dark:text-slate-300">Progress</span>
        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-emerald-600 transition-[width] dark:bg-emerald-400"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function MyTrainingPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedTrainingId, setSelectedTrainingId] = useState(null);
  const [detailTab, setDetailTab] = useState('details');
  const [answers, setAnswers] = useState({});
  const submittingRef = useRef(false);

  const myTrainingQuery = useQuery({
    queryKey: ['employee-my-training', statusFilter],
    queryFn: () => trainingApi.getMyTraining(statusFilter),
  });

  const allTrainingQuery = useQuery({
    queryKey: ['employee-my-training', 'ALL'],
    queryFn: () => trainingApi.getMyTraining('ALL'),
  });

  const { items: trainings } = useMemo(
    () => extractArrayField(myTrainingQuery.data, 'trainings'),
    [myTrainingQuery.data]
  );
  const { items: allTrainings } = useMemo(
    () => extractArrayField(allTrainingQuery.data, 'trainings'),
    [allTrainingQuery.data]
  );

  const selectedTraining = useMemo(
    () => allTrainings.find((t) => t.training_id === selectedTrainingId) || null,
    [allTrainings, selectedTrainingId]
  );
  const selectedTrainingLocked = isTrainingLockedBeforeStart(selectedTraining);

  const assessmentQuery = useQuery({
    queryKey: ['employee-training-assessment', selectedTrainingId],
    queryFn: () => trainingApi.getAssessmentQuestions(selectedTrainingId),
    enabled: Boolean(selectedTrainingId) && detailTab === 'assessment' && !selectedTrainingLocked,
  });

  const resultsQuery = useQuery({
    queryKey: ['employee-training-results', selectedTrainingId],
    queryFn: () => trainingApi.getAssessmentResults(selectedTrainingId),
    enabled: Boolean(selectedTrainingId) && detailTab === 'results',
  });

  const counts = useMemo(
    () => ({
      total: allTrainings.length,
      pending: allTrainings.filter((t) => t.effective_status !== 'Completed').length,
      completed: allTrainings.filter((t) => t.effective_status === 'Completed').length,
      overdue: allTrainings.filter((t) => t.effective_status === 'Overdue').length,
    }),
    [allTrainings]
  );

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['employee-my-training'] });
    queryClient.invalidateQueries({ queryKey: ['employee-training-assessment'] });
    queryClient.invalidateQueries({ queryKey: ['employee-training-results'] });
  };

  const progressMutation = useMutation({
    mutationFn: ({ trainingId, activityId, completed }) =>
      trainingApi.updateMyProgress(trainingId, activityId, completed),
    onSuccess: (res) => {
      toast.success(`Progress updated (${res.progress_percentage}%).`);
      invalidate();
    },
    onError: (err) => toast.error(err.normalized?.message || 'Failed to update progress.'),
  });

  const submitAssessmentMutation = useMutation({
    mutationFn: ({ trainingId, formattedAnswers }) =>
      trainingApi.submitAssessment(trainingId, formattedAnswers),
    onSuccess: (res) => {
      submittingRef.current = false;
      toast.success(
        res.passed
          ? `Passed with ${res.score_percentage}%!`
          : `Submitted: ${res.score_percentage}% (Passing mark: ${res.passing_marks}%).`
      );
      setAnswers({});
      setDetailTab('results');
      invalidate();
    },
    onError: (err) => {
      submittingRef.current = false;
      toast.error(err.normalized?.message || 'Submission failed.');
    },
  });

  const openTraining = (trainingId, tab = 'details') => {
    setSelectedTrainingId(trainingId);
    setDetailTab(tab);
    setAnswers({});
  };

  const handleSubmitAssessment = () => {
    if (submittingRef.current || submitAssessmentMutation.isPending) return;
    if (assessmentQuery.data?.can_attempt === false) {
      toast.error('Assessment attempt limit reached. Ask an administrator to authorize a retake.');
      return;
    }
    const questions = assessmentQuery.data?.questions || [];
    if (questions.length === 0) return;
    const formattedAnswers = questions.map((q) => ({
      assessment_id: q.id,
      selected_answer: answers[q.id],
    }));
    if (formattedAnswers.some((a) => !a.selected_answer)) {
      toast.error('Please answer all questions before submitting.');
      return;
    }
    submittingRef.current = true;
    submitAssessmentMutation.mutate({
      trainingId: selectedTrainingId,
      formattedAnswers,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[var(--portal-accent-strong)]" />
            My Training &amp; Skill Development
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Complete assigned learning activities, access materials, take assessments, and download completion certificates.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={invalidate}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">Assigned</p>
            <p className="mt-0.5 text-xl font-bold">{counts.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">Pending</p>
            <p className="mt-0.5 text-xl font-bold text-amber-600 dark:text-amber-400">{counts.pending}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">Completed</p>
            <p className="mt-0.5 text-xl font-bold text-emerald-600 dark:text-emerald-400">{counts.completed}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">Overdue</p>
            <p className="mt-0.5 text-xl font-bold text-rose-600 dark:text-rose-400">{counts.overdue}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === st
                ? 'bg-[var(--portal-accent)] text-[var(--portal-accent-ink)] shadow-xs'
                : 'bg-[var(--portal-surface)] border border-[var(--portal-line)] text-neutral-600 hover:bg-[var(--portal-surface-soft)] dark:text-neutral-300'
            }`}
          >
            {st === 'ALL' ? 'All Training' : st}
          </button>
        ))}
      </div>

      {/* Training Cards */}
      {myTrainingQuery.isLoading ? (
        <SectionLoader
          operation="training.module"
          rows={3}
          className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/85 dark:bg-neutral-900/80"
        />
      ) : trainings.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No training programs found"
          description="You have no assigned training programs matching this filter."
        />
      ) : (
        <div
          className={`grid w-full gap-3.5 ${
            trainings.length === 1
              ? 'grid-cols-1'
              : trainings.length === 2
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {trainings.map((item) => (
            <Card key={item.assignment_id} interactive>
              <CardHeader className="!px-4 !py-3">
                <div className="flex w-full items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-sm sm:text-base">{item.title}</CardTitle>
                    <CardDescription className="mt-0.5 truncate text-xs">
                      {item.category} • {item.trainer_name}
                    </CardDescription>
                  </div>
                  <Badge variant={statusVariant(item.effective_status)}>
                    {isTrainingLockedBeforeStart(item) ? 'Upcoming / Not Yet Started' : item.effective_status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="!p-4 space-y-2.5">
                <p className="line-clamp-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {item.description}
                </p>
                <ProgressBar value={item.progress_percentage} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDateOnly(item.deadline)}
                  </span>
                  <span>
                    {item.activities.filter((a) => a.completed).length}/{item.activities.length}{' '}
                    activities • {item.materials.length} files
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Button size="sm" onClick={() => openTraining(item.training_id, 'details')}>
                    {isTrainingLockedBeforeStart(item) ? 'View Schedule' : 'Open Training'}
                  </Button>
                  {isTrainingLockedBeforeStart(item) ? (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                      Starts {formatDateOnly(item.start_date)}
                    </span>
                  ) : (
                    <>
                      {item.question_count > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            openTraining(
                              item.training_id,
                              item.can_attempt === false ? 'results' : 'assessment'
                            )
                          }
                        >
                          {item.can_attempt === false ? 'View Results' : 'Take Assessment'}
                        </Button>
                      )}
                      {item.certificate_eligible && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => trainingApi.downloadCertificate(item.training_id)}
                        >
                          <Award className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                          Certificate
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* TRAINING DETAILS MODAL */}
      <Modal
        isOpen={Boolean(selectedTraining)}
        onClose={() => setSelectedTrainingId(null)}
        title={selectedTraining?.title || 'Training Details'}
        maxWidth="max-w-3xl"
      >
        {selectedTraining && (
          <div className="space-y-5">
            {selectedTrainingLocked && (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <strong>Upcoming / Not Yet Started:</strong> This training program unlocks on{' '}
                <strong>{formatDateOnly(selectedTraining.start_date)}</strong>. Learning activities,
                materials, and assessments cannot be started before the scheduled start date.
              </div>
            )}

            {/* Sub-tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              {DETAIL_TABS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      detailTab === t.id
                        ? 'bg-[#141416] text-white dark:bg-white dark:text-[#141416]'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {detailTab === 'details' && (
              <div className="space-y-4">
                <div className="grid gap-3 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-900/60 sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">Category: </span>
                    <span className="font-medium">{selectedTraining.category}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Trainer: </span>
                    <span className="font-medium">{selectedTraining.trainer_name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Start Date: </span>
                    <span className="font-medium">{formatDateOnly(selectedTraining.start_date)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Deadline: </span>
                    <span className="font-medium">{formatDateOnly(selectedTraining.deadline)}</span>
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Description
                  </h4>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                    {selectedTraining.description}
                  </p>
                </div>
                {selectedTraining.learning_objectives && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Learning Objectives
                    </h4>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">
                      {selectedTraining.learning_objectives}
                    </p>
                  </div>
                )}
                <ProgressBar value={selectedTraining.progress_percentage} />
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Learning Activities
                  </h4>
                  {selectedTraining.activities.length === 0 ? (
                    <p className="text-sm text-slate-500">No learning activities configured yet.</p>
                  ) : (
                    selectedTraining.activities.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        disabled={progressMutation.isPending || selectedTrainingLocked}
                        onClick={() =>
                          progressMutation.mutate({
                            trainingId: selectedTraining.training_id,
                            activityId: act.id,
                            completed: !act.completed,
                          })
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed dark:border-slate-800 dark:hover:bg-slate-900/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {act.completed ? (
                            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                          ) : (
                            <Circle className="h-4.5 w-4.5 text-slate-400" />
                          )}
                          <span className={act.completed ? 'line-through text-slate-500' : ''}>
                            {act.title}
                          </span>
                        </div>
                        <Badge variant={act.completed ? 'success' : 'default'}>
                          {selectedTrainingLocked
                            ? 'Locked'
                            : act.completed
                              ? 'Completed'
                              : 'Mark Done'}
                        </Badge>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === 'materials' && (
              <div className="space-y-2">
                {selectedTraining.materials.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="No materials uploaded"
                    description="No training documents have been uploaded for this program yet."
                  />
                ) : (
                  selectedTraining.materials.map((mat) => (
                    <div
                      key={mat.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800"
                    >
                      <div>
                        <p className="text-sm font-medium">{mat.material_title}</p>
                        <p className="text-xs text-slate-500">
                          {mat.original_filename} • {(mat.file_size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={selectedTrainingLocked}
                        onClick={() => trainingApi.downloadMaterial(mat.id, mat.original_filename)}
                      >
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        {selectedTrainingLocked ? 'Locked' : 'Download'}
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'assessment' && (
              <div className="space-y-4">
                {selectedTrainingLocked ? (
                  <EmptyState
                    icon={ClipboardCheck}
                    title="Assessment Locked Until Start Date"
                    description={`This assessment will become available on ${formatDateOnly(selectedTraining.start_date)}.`}
                  />
                ) : assessmentQuery.isLoading ? (
                  <EMSLoader operation="training.assessment" label="Loading assessment questions…" size="md" />
                ) : (assessmentQuery.data?.questions || []).length === 0 ? (
                  <EmptyState
                    icon={ClipboardCheck}
                    title="No assessment available"
                    description="No assessment questions have been created for this training program."
                  />
                ) : assessmentQuery.data?.can_attempt === false ? (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Assessment Already Submitted
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      You have used {assessmentQuery.data.attempts_used} of{' '}
                      {assessmentQuery.data.allowed_attempts} allowed attempt(s). Contact an
                      administrator if you need a retake.
                    </p>
                    {selectedTraining.attempts?.[0] && (
                      <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60">
                        <div>
                          <p className="text-sm font-semibold">
                            Latest Score: {selectedTraining.attempts[0].score_percentage}% (
                            {selectedTraining.attempts[0].correct_count}/
                            {selectedTraining.attempts[0].total_questions})
                          </p>
                          <p className="text-xs text-slate-500">
                            Submitted: {formatDateTime(selectedTraining.attempts[0].submitted_at)}
                          </p>
                        </div>
                        <Badge
                          variant={selectedTraining.attempts[0].passed ? 'success' : 'danger'}
                        >
                          {selectedTraining.attempts[0].passed ? 'Passed' : 'Failed'}
                        </Badge>
                      </div>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setDetailTab('results')}>
                      View Full Results
                    </Button>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-slate-500">
                      Passing marks required: <strong>{assessmentQuery.data.passing_marks}%</strong>
                      {typeof assessmentQuery.data?.allowed_attempts === 'number' && (
                        <>
                          {' '}
                          • Attempt {(assessmentQuery.data.attempts_used || 0) + 1} of{' '}
                          {assessmentQuery.data.allowed_attempts}
                        </>
                      )}
                    </p>
                    {assessmentQuery.data.questions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                      >
                        <p className="mb-3 text-sm font-medium">
                          Q{idx + 1}. {q.question}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {['A', 'B', 'C', 'D'].map((opt) => (
                            <label
                              key={opt}
                              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                                answers[q.id] === opt
                                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                                  : 'border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                value={opt}
                                disabled={submitAssessmentMutation.isPending}
                                checked={answers[q.id] === opt}
                                onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                              />
                              <span>
                                <strong>{opt}.</strong> {q[`option_${opt.toLowerCase()}`]}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                    <Button
                      disabled={submitAssessmentMutation.isPending}
                      onClick={handleSubmitAssessment}
                    >
                      {submitAssessmentMutation.isPending ? 'Submitting...' : 'Submit Assessment'}
                    </Button>
                  </>
                )}
              </div>
            )}

            {detailTab === 'results' && (
              <div className="space-y-3">
                {resultsQuery.isLoading ? (
                  <Skeleton className="h-32 rounded-xl" />
                ) : (resultsQuery.data?.attempts || []).length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title="No assessment attempts yet"
                    description="Submit the assessment to view your score and pass/fail status."
                  />
                ) : (
                  resultsQuery.data.attempts.map((att) => (
                    <div
                      key={att.attempt_id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold">
                            Attempt #{att.attempt_number || 1} — Score: {att.score_percentage}% (
                            {att.correct_count}/{att.total_questions})
                          </p>
                          <p className="text-xs text-slate-500">
                            Submitted: {formatDateTime(att.submitted_at)} • Passing: {att.passing_marks}%
                          </p>
                        </div>
                        <Badge variant={att.passed ? 'success' : 'danger'}>
                          {att.passed ? 'Passed' : 'Failed'}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'certificate' && (
              <div className="rounded-xl border border-slate-200 p-5 text-center dark:border-slate-800">
                <Award
                  className={`mx-auto h-10 w-10 ${
                    selectedTraining.certificate_eligible ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <h4 className="mt-3 text-base font-semibold">
                  {selectedTraining.certificate_eligible
                    ? 'Certificate Ready to Download'
                    : 'Certificate Locked'}
                </h4>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedTraining.certificate_eligible
                    ? 'You have completed all required activities and passed the assessment.'
                    : selectedTraining.certificate_reason}
                </p>
                {selectedTraining.certificate_eligible && (
                  <Button
                    className="mt-4"
                    onClick={() => trainingApi.downloadCertificate(selectedTraining.training_id)}
                  >
                    <Download className="mr-1.5 h-4 w-4" />
                    Download PDF Certificate
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
