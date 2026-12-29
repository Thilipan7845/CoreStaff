import { useEffect, useRef, useState } from 'react';
import { dailyWorkReportApi } from '../api/dailyWorkReportApi';
import Button from './ui/Button';
import Modal from './ui/Modal';
import Select from './ui/Select';
import { EMSLoader } from './loaders';

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function DailyWorkReportModal({
  isOpen,
  onClose,
  onSubmitted,
  loggingOut,
}) {
  const [projects, setProjects] = useState([]);
  const [allowGeneralWork, setAllowGeneralWork] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [workCompleted, setWorkCompleted] = useState('');
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  useEffect(() => {
    if (!isOpen) return undefined;
    let isMounted = true;
    idempotencyKeyRef.current = createIdempotencyKey();

    dailyWorkReportApi
      .getMyReportProjects()
      .then((data) => {
        if (!isMounted) return;
        const assignedProjects = data?.projects || [];
        setProjects(assignedProjects);
        setAllowGeneralWork(Boolean(data?.allow_general_work));
        setProjectsLoaded(true);
      })
      .catch((requestError) => {
        if (isMounted) {
          setError(
            requestError?.normalized?.message ||
              'Unable to load your assigned projects.'
          );
        }
      })
      .finally(() => undefined);

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  const closeModal = () => {
    if (submitting || loggingOut) return;
    setProjectId('');
    setWorkCompleted('');
    setError('');
    setProjectsLoaded(false);
    onClose();
  };

  const submitReport = async () => {
    if (submitting || loggingOut) return;
    const trimmedWork = workCompleted.trim();
    if (!trimmedWork) {
      setError('Work Completed is required.');
      return;
    }
    if (projects.length > 0 && !projectId) {
      setError('Please select an assigned project.');
      return;
    }
    if (projects.length === 0 && !allowGeneralWork) {
      setError('Unable to determine your project options.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await dailyWorkReportApi.submit({
        project_id:
          projects.length > 0 ? Number(projectId) : null,
        work_completed: trimmedWork,
        idempotency_key: idempotencyKeyRef.current,
      });
      await onSubmitted();
    } catch (requestError) {
      setError(
        requestError?.normalized?.message ||
          'Daily Work Report submission failed. Please retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeModal}
      title="Daily Work Report"
      description="Submit your work before signing out."
      footer={
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={closeModal}
            disabled={submitting || loggingOut}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={submitReport}
            loading={submitting || loggingOut}
            disabled={!projectsLoaded || loggingOut}
          >
            Submit &amp; Logout
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {(submitting || loggingOut) && (
          <EMSLoader
            operation="report.dailySubmit"
            compact
            size="sm"
          />
        )}
        {projects.length > 0 ? (
          <Select
            label="Project"
            name="daily-work-project"
            required
            value={projectId}
            onChange={(event) => {
              setProjectId(event.target.value);
              setError('');
            }}
            disabled={!projectsLoaded || submitting}
          >
            <option value="">Select an assigned project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.project_name}
              </option>
            ))}
          </Select>
        ) : (
          <Select
            label="Project"
            name="daily-work-project"
            required
            value="general"
            disabled
          >
            {allowGeneralWork && (
              <option value="general">General Work / Other</option>
            )}
          </Select>
        )}

        <div>
          <label
            htmlFor="daily-work-completed"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
          >
            Work Completed <span className="ml-0.5 text-rose-500">*</span>
          </label>
          <textarea
            id="daily-work-completed"
            name="work_completed"
            rows="5"
            required
            maxLength={10000}
            value={workCompleted}
            onChange={(event) => {
              setWorkCompleted(event.target.value);
              if (error) setError('');
            }}
            disabled={submitting || !projectsLoaded}
            className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-100 dark:focus:border-blue-500"
            placeholder="Describe the work completed"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
          >
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
