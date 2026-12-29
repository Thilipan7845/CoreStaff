import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  LogIn,
  LogOut,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Timer,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { attendanceApi } from '../../api/attendanceApi';
import { dashboardApi } from '../../api/dashboardApi';
import { leaveApi } from '../../api/leaveApi';
import { notificationApi } from '../../api/notificationApi';
import { projectApi } from '../../api/projectApi';
import { suggestionApi } from '../../api/suggestionApi';
import { useAuth } from '../../context/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { EMSLoader, SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime, formatHours, formatNaiveIstTime, getFirstName, getInitials } from '../../utils/formatters';
import './DashboardPage.css';

const NOT_ASSIGNED = 'Not Assigned';
const SUGGESTIONS_TO_PREVIEW = 4;

function valueOrFallback(value, fallback = NOT_ASSIGNED) {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
    return fallback;
  }
  return String(value);
}

function sortNewestFirst(items = []) {
  return [...items].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

function getAttendanceVariant(status) {
  const variants = {
    PRESENT: 'success',
    NOT_CHECKED_IN: 'warning',
    ABSENT: 'danger',
    APPROVED_LEAVE: 'info',
    HOLIDAY: 'info',
    WEEKEND: 'default',
  };
  return variants[String(status || '').toUpperCase()] || 'default';
}

function getSuggestionVariant(status) {
  const variants = {
    pending: 'warning',
    reviewed: 'info',
    resolved: 'success',
  };
  return variants[String(status || '').toLowerCase()] || 'default';
}

function PanelHeading({ icon: Icon, title, description, action, trailing }) {
  return (
    <CardHeader className="dashboard-panel-header">
      <div className="dashboard-panel-title-wrap">
        <span className="dashboard-panel-icon"><Icon aria-hidden="true" /></span>
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </div>
      <div className="dashboard-panel-trailing">
        {trailing}
        {action}
      </div>
    </CardHeader>
  );
}

function AttendanceCard({ icon: Icon, label, value, detail, loading, accent = '' }) {
  return (
    <Card interactive className={`dashboard-attendance-card ${accent}`}>
      <div className="dashboard-attendance-card-top">
        <span className="dashboard-attendance-icon"><Icon aria-hidden="true" /></span>
        <span className="dashboard-attendance-label">{label}</span>
      </div>
      <div className="dashboard-attendance-value">
        {loading ? <Skeleton className="h-7 w-24" /> : value}
      </div>
      {detail && <p className="dashboard-attendance-detail">{detail}</p>}
    </Card>
  );
}

function SuggestionItem({ suggestion }) {
  return (
    <article className="dashboard-suggestion-item">
      <div className="dashboard-suggestion-item-heading">
        <div className="min-w-0">
          <h4>{valueOrFallback(suggestion.title, '—')}</h4>
          <p>{formatDateTime(suggestion.created_at)}</p>
        </div>
        <Badge variant={getSuggestionVariant(suggestion.status)}>
          {valueOrFallback(suggestion.status, '—')}
        </Badge>
      </div>
      <p className="dashboard-suggestion-message">{valueOrFallback(suggestion.message, '—')}</p>
    </article>
  );
}

function NotificationItem({ notification, onMarkRead, isSaving, isAnySaving }) {
  const isRead = Boolean(notification.is_read);
  return (
    <article className={`dashboard-notification-item${isRead ? ' is-read' : ' is-unread'}`}>
      <span className="dashboard-notification-indicator" aria-hidden="true">
        {isRead ? <Check /> : <span />}
      </span>
      <div className="dashboard-notification-body">
        <div className="dashboard-notification-heading">
          <h4>{valueOrFallback(notification.title, '—')}</h4>
          <span className="dashboard-notification-date">{formatDateTime(notification.created_at)}</span>
        </div>
        <p>{valueOrFallback(notification.message, '—')}</p>
        {!isRead && (
          <Button
            variant="ghost"
            size="sm"
            icon={Check}
            loading={isSaving}
            disabled={isAnySaving}
            className="dashboard-mark-read"
            onClick={() => onMarkRead(notification.notification_id)}
          >
            Mark as read
          </Button>
        )}
      </div>
    </article>
  );
}

function SectionError({ message, onRetry, retrying, retryLabel = 'Try again' }) {
  return (
    <div className="dashboard-section-error" role="alert">
      <p>{message}</p>
      <Button variant="secondary" size="sm" icon={RefreshCw} loading={retrying} onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  );
}

function getProjectStatusVariant(status) {
  if (status === 'Completed') return 'success';
  if (status === 'In Progress') return 'info';
  if (status === 'On Hold') return 'warning';
  return 'default';
}

function QuickLink({ to, icon: Icon, title, description }) {
  return (
    <Link to={to} className="dashboard-quick-link">
      <span className="dashboard-quick-link-icon"><Icon aria-hidden="true" /></span>
      <span className="dashboard-quick-link-copy">
        <span className="dashboard-quick-link-title">{title}</span>
        <span className="dashboard-quick-link-description">{description}</span>
      </span>
      <ChevronRight className="dashboard-quick-link-arrow" aria-hidden="true" />
    </Link>
  );
}

export default function DashboardPage() {
  const [suggestionTitle, setSuggestionTitle] = useState('');
  const [suggestionMessage, setSuggestionMessage] = useState('');
  const [suggestionErrors, setSuggestionErrors] = useState({});
  const [suggestionTouched, setSuggestionTouched] = useState({});
  const [suggestionOverride, setSuggestionOverride] = useState();
  const [notificationOverride, setNotificationOverride] = useState();
  const [unreadCountOverride, setUnreadCountOverride] = useState();
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [projectDrafts, setProjectDrafts] = useState({});
  const [expandedDescriptions, setExpandedDescriptions] = useState({});
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: dashboardApi.getDashboard,
  });
  const todayQuery = useQuery({
    queryKey: ['attendanceToday'],
    queryFn: attendanceApi.getToday,
  });
  const summaryQuery = useQuery({
    queryKey: ['attendanceSummary'],
    queryFn: () => attendanceApi.getSummary(),
  });
  const leaveSummaryQuery = useQuery({
    queryKey: ['leaves', 'summary'],
    queryFn: leaveApi.getSummary,
    refetchOnMount: 'always',
  });
  const myProjectsQuery = useQuery({
    queryKey: ['employee', 'projects'],
    queryFn: projectApi.getMyProjects,
    enabled: !isAdmin,
  });
  const projectProgressMutation = useMutation({
    mutationFn: ({ projectId, payload }) => projectApi.updateMyProgress(projectId, payload),
    onSuccess: (response, variables) => {
      setProjectDrafts((current) => {
        const next = { ...current };
        delete next[variables.projectId];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ['employee', 'projects'] });
      toast.success(response?.message || 'Project progress updated.');
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to update project progress.');
    },
  });

  const dashboard = dashboardQuery.data;
  const employee = dashboard?.employee;
  const today = todayQuery.data;
  const monthlySummary = summaryQuery.data;
  const suggestions = suggestionOverride ?? (
    dashboard
      ? Array.isArray(dashboard.suggestions) ? dashboard.suggestions : []
      : null
  );
  const notifications = notificationOverride ?? (
    dashboard
      ? Array.isArray(dashboard.notifications) ? dashboard.notifications : []
      : null
  );
  const unreadNotifications = unreadCountOverride ??
    (dashboard?.unread_count !== null && dashboard?.unread_count !== undefined
      ? Number(dashboard.unread_count)
      : (notifications || []).filter((item) => !item.is_read).length);

  const refreshSuggestionsMutation = useMutation({
    mutationFn: suggestionApi.getMine,
    onSuccess: (response) => {
      setSuggestionOverride(Array.isArray(response?.suggestions) ? response.suggestions : []);
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to refresh your suggestions.');
    },
  });

  const refreshNotificationsMutation = useMutation({
    mutationFn: notificationApi.getMine,
    onSuccess: (response) => {
      const refreshed = Array.isArray(response?.notifications) ? response.notifications : [];
      setNotificationOverride(refreshed);
      setUnreadCountOverride(
        Number.isFinite(Number(response?.unread_count))
          ? Number(response.unread_count)
          : refreshed.filter((item) => !item.is_read).length
      );
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to refresh notifications.');
    },
  });

  const suggestionMutation = useMutation({
    mutationFn: suggestionApi.create,
    onSuccess: (response) => {
      const savedSuggestion = response?.suggestion;
      if (savedSuggestion) {
        setSuggestionOverride(sortNewestFirst([
          savedSuggestion,
          ...(suggestions || []).filter(
            (item) => item.suggestion_id !== savedSuggestion.suggestion_id
          ),
        ]));
      }
      setSuggestionTitle('');
      setSuggestionMessage('');
      setSuggestionErrors({});
      setSuggestionTouched({});
      toast.success(response?.message || 'Suggestion submitted successfully');
      refreshSuggestionsMutation.mutate();
    },
    onError: (error) => {
      const fieldErrors = error?.normalized?.fieldErrors || {};
      setSuggestionErrors(fieldErrors);
      toast.error(error?.normalized?.message || 'Unable to submit your suggestion.');
    },
  });

  const markReadMutation = useMutation({
    mutationFn: notificationApi.markAsRead,
    onSuccess: (response, notificationId) => {
      setNotificationOverride((notifications || []).map((item) =>
        item.notification_id === notificationId
          ? { ...item, is_read: true, read_at: response?.read_at ?? item.read_at }
          : item
      ));
      setUnreadCountOverride(Math.max(0, unreadNotifications - 1));
      toast.success(response?.message === 'Notification already marked as read'
        ? response.message
        : 'Notification marked as read');
      refreshNotificationsMutation.mutate();
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to mark this notification as read.');
    },
  });

  const titleError =
    suggestionErrors.title ||
    (suggestionTouched.title && suggestionTitle.trim().length === 0
      ? 'A title is required.'
      : suggestionTitle.length > 150
        ? 'Title cannot exceed 150 characters.'
        : '');
  const messageError =
    suggestionErrors.message ||
    (suggestionTouched.message && suggestionMessage.trim().length === 0
      ? 'A message is required.'
      : suggestionMessage.length > 5000
        ? 'Message cannot exceed 5,000 characters.'
        : '');
  const suggestionIsValid =
    Boolean(suggestionTitle.trim()) &&
    suggestionTitle.length <= 150 &&
    Boolean(suggestionMessage.trim()) &&
    suggestionMessage.length <= 5000;

  const submitSuggestion = (event) => {
    event.preventDefault();
    setSuggestionTouched({ title: true, message: true });
    if (!suggestionIsValid || suggestionMutation.isPending) return;
    setSuggestionErrors({});
    suggestionMutation.mutate({
      title: suggestionTitle.trim(),
      message: suggestionMessage.trim(),
    });
  };

  const sortedSuggestions = sortNewestFirst(suggestions || []);
  const visibleSuggestions = showAllSuggestions
    ? sortedSuggestions
    : sortedSuggestions.slice(0, SUGGESTIONS_TO_PREVIEW);
  const sortedNotifications = sortNewestFirst(notifications || []);
  const myProjects = Array.isArray(myProjectsQuery.data?.projects)
    ? myProjectsQuery.data.projects
    : [];
  const welcomeMessage = dashboard?.welcome_message ||
    (employee?.full_name ? `Welcome, ${getFirstName(employee.full_name)}!` : 'Welcome to your workspace');
  const employeeCode = valueOrFallback(
    employee?.employee_code,
    employee?.employee_id ? `#${employee.employee_id}` : NOT_ASSIGNED
  );
  const currentDate = dashboard?.current_date ? formatDateOnly(dashboard.current_date) : '—';
  const attendanceStatus = today?.status || '—';
  const attendancePercentage = Number(monthlySummary?.attendance_percentage);
  const percentageLabel = Number.isFinite(attendancePercentage)
    ? `${attendancePercentage.toFixed(1)}%`
    : '—';
  const progressWidth = Number.isFinite(attendancePercentage)
    ? `${Math.max(0, Math.min(100, attendancePercentage))}%`
    : '0%';

  return (
    <div className="dashboard-page animate-page-enter">
      <section className="dashboard-welcome-panel">
        <div className="dashboard-welcome-main">
          <p className="dashboard-overline"><span /> EMPLOYEE WORKSPACE</p>
          {dashboardQuery.isLoading ? (
            <EMSLoader
              operation="dashboard.employee"
              compact
              size="md"
              surface="glass"
              className="mt-2"
            />
          ) : dashboardQuery.isError && !dashboard ? (
            <div className="dashboard-welcome-error">
              <h2>Your dashboard is temporarily unavailable</h2>
              <p>{dashboardQuery.error?.normalized?.message || 'Please try again in a moment.'}</p>
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => dashboardQuery.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <h2 className="dashboard-welcome-title">{welcomeMessage}</h2>
              <p className="dashboard-welcome-description">
                A clear view of your day, your updates, and what needs your attention.
              </p>
            </>
          )}
          {dashboardQuery.isError && dashboard && (
            <p className="dashboard-stale-notice" role="status">
              Latest dashboard details could not be refreshed.
            </p>
          )}
        </div>
        <div className="dashboard-welcome-aside">
          <div className="dashboard-today">
            <span className="dashboard-today-icon"><CalendarDays aria-hidden="true" /></span>
            <span>
              <span className="dashboard-today-label">Today</span>
              <strong>{currentDate}</strong>
            </span>
          </div>
          {employee && (
            <div className="dashboard-employee-overview">
              <div className="dashboard-employee-avatar" aria-hidden="true">
                {getInitials(employee.full_name)}
              </div>
              <div className="dashboard-employee-details">
                <strong>{valueOrFallback(employee.full_name)}</strong>
                <span>{employeeCode}</span>
              </div>
            </div>
          )}
          <div className="dashboard-welcome-meta">
            <div>
              <span>Department</span>
              <strong>{valueOrFallback(employee?.department)}</strong>
            </div>
            <div>
              <span>Designation</span>
              <strong>{valueOrFallback(employee?.designation)}</strong>
            </div>
          </div>
        </div>
        <Sparkles className="dashboard-welcome-decoration" aria-hidden="true" />
      </section>

      <section className="dashboard-attendance-section" aria-labelledby="dashboard-attendance-heading">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-section-eyebrow">YOUR DAY AT A GLANCE</p>
            <h2 id="dashboard-attendance-heading">Attendance</h2>
          </div>
          <Link to="/attendance" className="dashboard-inline-link">
            Attendance history <ArrowRight aria-hidden="true" />
          </Link>
        </div>

        {(todayQuery.isError || summaryQuery.isError) && (
          <div className="dashboard-attendance-errors">
            {todayQuery.isError && (
              <SectionError
                message={todayQuery.error?.normalized?.message || 'Today’s attendance could not be loaded.'}
                onRetry={() => todayQuery.refetch()}
                retrying={todayQuery.isFetching}
              />
            )}
            {summaryQuery.isError && (
              <SectionError
                message={summaryQuery.error?.normalized?.message || 'Monthly attendance could not be loaded.'}
                onRetry={() => summaryQuery.refetch()}
                retrying={summaryQuery.isFetching}
              />
            )}
          </div>
        )}

        <div className="dashboard-attendance-grid spatial-stagger">
          <AttendanceCard
            icon={CalendarCheck2}
            label="Today's status"
            value={todayQuery.isError
              ? 'Unavailable'
              : <Badge variant={getAttendanceVariant(attendanceStatus)} className="dashboard-attendance-status">{attendanceStatus}</Badge>}
            detail={today?.attendance_date ? formatDateOnly(today.attendance_date) : currentDate}
            loading={todayQuery.isLoading}
            accent="dashboard-attendance-status-card"
          />
          <AttendanceCard
            icon={LogIn}
            label="Login time"
            value={todayQuery.isError
              ? 'Unavailable'
              : today?.first_check_in
                ? formatNaiveIstTime(today.first_check_in)
                : 'Not recorded'}
            detail="First check-in"
            loading={todayQuery.isLoading}
          />
          <AttendanceCard
            icon={LogOut}
            label="Logout time"
            value={todayQuery.isError
              ? 'Unavailable'
              : today?.latest_check_out
                ? formatNaiveIstTime(today.latest_check_out)
                : 'Not recorded'}
            detail="Latest check-out"
            loading={todayQuery.isLoading}
          />
          <AttendanceCard
            icon={Timer}
            label="Working hours"
            value={todayQuery.isError
              ? 'Unavailable'
              : today?.completed_working_hours !== null && today?.completed_working_hours !== undefined
                ? formatHours(today.completed_working_hours)
                : 'Not recorded'}
            detail="Completed today"
            loading={todayQuery.isLoading}
          />
          <AttendanceCard
            icon={CalendarDays}
            label="Present this month"
            value={summaryQuery.isError
              ? 'Unavailable'
              : monthlySummary?.present_days ?? '—'}
            detail={monthlySummary
              ? `${monthlySummary.eligible_working_days} eligible days · ${percentageLabel}`
              : 'Current month'}
            loading={summaryQuery.isLoading}
            accent="dashboard-attendance-present-card"
          />
        </div>

        {monthlySummary && (
          <div className="dashboard-monthly-progress">
            <div className="dashboard-progress-copy">
              <span>
                {monthlySummary.approved_leave_days} approved leave
                {monthlySummary.approved_leave_days === 1 ? '' : 's'}
                <span className="dashboard-progress-divider">·</span>
                {monthlySummary.holidays} holiday{monthlySummary.holidays === 1 ? '' : 's'}
                <span className="dashboard-progress-divider">·</span>
                {monthlySummary.missing_records} missing record{monthlySummary.missing_records === 1 ? '' : 's'}
              </span>
              <strong>{percentageLabel} attendance</strong>
            </div>
            <div
              className="dashboard-progress-track"
              role="progressbar"
              aria-label="Monthly attendance percentage"
              aria-valuenow={Number.isFinite(attendancePercentage) ? attendancePercentage : 0}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: progressWidth }} />
            </div>
          </div>
        )}

        {today && (today.late_login || today.early_logout || today.approved_leave) && (
          <div className="dashboard-attendance-signals" aria-label="Attendance notes">
            {today.approved_leave && <Badge variant="info">Approved leave</Badge>}
            {today.late_login && <Badge variant="warning">Late login</Badge>}
            {today.early_logout && <Badge variant="warning">Early logout</Badge>}
          </div>
        )}
      </section>

      {!isAdmin && (
        <section className="space-y-4" aria-labelledby="dashboard-projects-heading">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-section-eyebrow">ASSIGNED WORK</p>
              <h2 id="dashboard-projects-heading">My Projects</h2>
            </div>
          </div>

          {myProjectsQuery.isError ? (
            <SectionError
              message={myProjectsQuery.error?.normalized?.message || 'Your assigned projects could not be loaded.'}
              onRetry={() => myProjectsQuery.refetch()}
              retrying={myProjectsQuery.isFetching}
            />
          ) : myProjectsQuery.isLoading ? (
            <SectionLoader
              operation="projects.load"
              rows={2}
              className="rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/70"
            />
          ) : myProjects.length === 0 ? (
            <Card>
              <EmptyState
                icon={Briefcase}
                title="No projects assigned"
                description="Projects assigned to you will appear here."
              />
            </Card>
          ) : (
            <div className={myProjects.length === 1
              ? 'grid gap-4 sm:grid-cols-1'
              : 'grid gap-4 sm:grid-cols-2 2xl:grid-cols-3'}>
              {myProjects.map((project) => {
                const draft = projectDrafts[project.id] || {
                  progress: project.progress,
                  remarks: project.remarks || '',
                };
                const numericProgress = Number(draft.progress);
                const validProgress = draft.progress !== ''
                  && Number.isInteger(numericProgress)
                  && numericProgress >= 0
                  && numericProgress <= 100;
                const isSaving = projectProgressMutation.isPending
                  && projectProgressMutation.variables?.projectId === project.id;
                return (
                  <Card key={project.id} className="h-full">
                    <CardHeader>
                      <div className="min-w-0">
                        <CardTitle>{project.project_name}</CardTitle>
                        <CardDescription>Project #{project.id} · {project.category}</CardDescription>
                      </div>
                      <Badge variant={getProjectStatusVariant(project.status)}>{project.status}</Badge>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className={`project-description whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300${expandedDescriptions[project.id] ? ' is-expanded' : ''}`}>
                          {project.description}
                        </p>
                        {project.description && (
                          <button
                            type="button"
                            className="mt-2 text-xs font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-300"
                            aria-expanded={Boolean(expandedDescriptions[project.id])}
                            onClick={() => setExpandedDescriptions((current) => ({
                              ...current,
                              [project.id]: !current[project.id],
                            }))}
                          >
                            {expandedDescriptions[project.id] ? 'Show less' : 'Read full description'}
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div><span className="block text-slate-500">Assigned</span><strong>{formatDateOnly(project.assigned_date)}</strong></div>
                        <div><span className="block text-slate-500">Start date</span><strong>{formatDateOnly(project.start_date)}</strong></div>
                        <div><span className="block text-slate-500">Deadline</span><strong className={project.overdue ? 'text-rose-700 dark:text-rose-300' : ''}>{formatDateOnly(project.end_date)}</strong>{project.overdue && <span className="block text-xs font-medium text-rose-600">Overdue</span>}</div>
                        <div><span className="block text-slate-500">Priority</span><strong>{project.priority}</strong></div>
                      </div>
                      <div>
                        <label htmlFor={`project-progress-${project.id}`} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          Your progress (0-100%)
                        </label>
                        <input
                          id={`project-progress-${project.id}`}
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={draft.progress}
                          onChange={(event) => setProjectDrafts((current) => ({
                            ...current,
                            [project.id]: { ...draft, progress: event.target.value },
                          }))}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label htmlFor={`project-remarks-${project.id}`} className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          Remarks
                        </label>
                        <textarea
                          id={`project-remarks-${project.id}`}
                          value={draft.remarks}
                          maxLength={5000}
                          rows={3}
                          onChange={(event) => setProjectDrafts((current) => ({
                            ...current,
                            [project.id]: { ...draft, remarks: event.target.value },
                          }))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                          placeholder="Share a progress update"
                        />
                      </div>
                      <div className="flex justify-end">
                        <Button
                          icon={Check}
                          loading={isSaving}
                          disabled={!validProgress || projectProgressMutation.isPending}
                          onClick={() => projectProgressMutation.mutate({
                            projectId: project.id,
                            payload: {
                              progress: numericProgress,
                              remarks: draft.remarks,
                            },
                          })}
                        >
                          Save progress
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="dashboard-leave-section" aria-labelledby="dashboard-leave-heading">
        <div className="dashboard-leave-heading">
          <div>
            <p className="dashboard-section-eyebrow">TIME AWAY</p>
            <h2 id="dashboard-leave-heading">Leave summary</h2>
          </div>
          <Link to="/leaves" className="dashboard-inline-link">
            Open Leave Management <ArrowRight aria-hidden="true" />
          </Link>
        </div>

        {leaveSummaryQuery.isError ? (
          <SectionError
            message={leaveSummaryQuery.error?.normalized?.message || 'Leave summary could not be loaded.'}
            onRetry={() => leaveSummaryQuery.refetch()}
            retrying={leaveSummaryQuery.isFetching}
          />
        ) : (
          <>
            <div className="dashboard-leave-metrics">
              <div>
                <span>Pending requests</span>
                <strong>{leaveSummaryQuery.isLoading ? '—' : leaveSummaryQuery.data?.pending_requests ?? NOT_ASSIGNED}</strong>
              </div>
              <div>
                <span>Approved leave days · {leaveSummaryQuery.data?.year || 'this year'}</span>
                <strong>{leaveSummaryQuery.isLoading ? '—' : leaveSummaryQuery.data?.approved_leave_days ?? NOT_ASSIGNED}</strong>
              </div>
              <div>
                <span>Upcoming approved days</span>
                <strong>{leaveSummaryQuery.isLoading ? '—' : leaveSummaryQuery.data?.upcoming_approved_leave_days ?? NOT_ASSIGNED}</strong>
              </div>
            </div>
            <div className="dashboard-leave-links">
              <Link to="/leaves#apply" className="dashboard-leave-primary-link">
                Apply for Leave <ArrowRight aria-hidden="true" />
              </Link>
              <Link to="/leaves#requests" className="dashboard-leave-secondary-link">
                View My Requests
              </Link>
            </div>
          </>
        )}
      </section>

      <div className="dashboard-lower-grid">
        <div className="dashboard-primary-column">
          <Card className="dashboard-panel dashboard-suggestion-panel">
            <PanelHeading
              icon={MessageSquareText}
              title="Suggestion Box"
              description="Share an idea that could make work better."
              trailing={<span className="dashboard-character-hint">Private feedback</span>}
            />
            <CardContent className="dashboard-suggestion-content">
              <form onSubmit={submitSuggestion} noValidate className="dashboard-suggestion-form">
                <Input
                  label="Suggestion title"
                  name="suggestion-title"
                  value={suggestionTitle}
                  onChange={(event) => {
                    setSuggestionTitle(event.target.value);
                    setSuggestionErrors((current) => ({ ...current, title: undefined }));
                  }}
                  onBlur={() => setSuggestionTouched((current) => ({ ...current, title: true }))}
                  maxLength={150}
                  required
                  disabled={suggestionMutation.isPending}
                  error={titleError}
                  placeholder="Give your idea a clear title"
                />
                <label className="dashboard-message-field" htmlFor="suggestion-message">
                  <span className="dashboard-message-label">
                    Your suggestion <span aria-hidden="true">*</span>
                  </span>
                  <textarea
                    id="suggestion-message"
                    value={suggestionMessage}
                    onChange={(event) => {
                      setSuggestionMessage(event.target.value);
                      setSuggestionErrors((current) => ({ ...current, message: undefined }));
                    }}
                    onBlur={() => setSuggestionTouched((current) => ({ ...current, message: true }))}
                    maxLength={5000}
                    rows={4}
                    required
                    disabled={suggestionMutation.isPending}
                    aria-invalid={Boolean(messageError)}
                    aria-describedby={messageError ? 'suggestion-message-error' : 'suggestion-message-count'}
                    className={messageError ? 'has-error' : ''}
                    placeholder="Describe your suggestion and the impact it could have..."
                  />
                  <span className="dashboard-message-footer">
                    {messageError
                      ? <span id="suggestion-message-error" className="dashboard-field-error">{messageError}</span>
                      : <span id="suggestion-message-count" className="dashboard-character-count">A little detail helps us understand your idea.</span>}
                    <span className="dashboard-character-count">{suggestionMessage.length}/5,000</span>
                  </span>
                </label>
                <div className="dashboard-suggestion-submit-row">
                  <p><BadgeCheck aria-hidden="true" /> Your feedback is sent to the organization.</p>
                  <Button
                    type="submit"
                    icon={Send}
                    loading={suggestionMutation.isPending}
                    disabled={!suggestionIsValid || suggestionMutation.isPending}
                  >
                    Submit suggestion
                  </Button>
                </div>
              </form>

              <div className="dashboard-suggestions-section">
                <div className="dashboard-subsection-heading">
                  <div>
                    <h3>My Suggestions</h3>
                    <p>Your submitted feedback and its progress.</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={RefreshCw}
                    loading={refreshSuggestionsMutation.isPending}
                    onClick={() => refreshSuggestionsMutation.mutate()}
                    aria-label="Refresh my suggestions"
                  >
                    Refresh
                  </Button>
                </div>

                {suggestions === null && dashboardQuery.isLoading ? (
                  <SectionLoader
                    operation="suggestions.submit"
                    label="Loading suggestions…"
                    sublabel="Syncing feedback status"
                    rows={2}
                    className="!p-0"
                  />
                ) : suggestions === null ? (
                  <SectionError
                    message="Suggestions could not be loaded from the dashboard."
                    onRetry={() => refreshSuggestionsMutation.mutate()}
                    retrying={refreshSuggestionsMutation.isPending}
                    retryLabel="Load suggestions"
                  />
                ) : sortedSuggestions.length === 0 ? (
                  <EmptyState
                    icon={ClipboardList}
                    title="No suggestions yet"
                    description="Suggestions you submit will appear here with their latest status."
                  />
                ) : (
                  <div className="dashboard-suggestions-list">
                    {visibleSuggestions.map((suggestion) => (
                      <SuggestionItem key={suggestion.suggestion_id} suggestion={suggestion} />
                    ))}
                    {sortedSuggestions.length > SUGGESTIONS_TO_PREVIEW && (
                      <button
                        type="button"
                        className="dashboard-show-more"
                        onClick={() => setShowAllSuggestions((current) => !current)}
                      >
                        {showAllSuggestions ? 'Show fewer' : `Show all ${sortedSuggestions.length} suggestions`}
                        <ChevronRight className={showAllSuggestions ? 'rotate-90' : ''} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="dashboard-secondary-column">
          <Card className="dashboard-panel dashboard-notifications-panel">
            <PanelHeading
              icon={Bell}
              title="Notifications"
              description="Important updates from your organization."
              trailing={
                <span className="dashboard-unread-count" aria-label={`${unreadNotifications} unread notifications`}>
                  {unreadNotifications}
                </span>
              }
              action={(
                <Button
                  variant="ghost"
                  size="sm"
                  icon={RefreshCw}
                  loading={refreshNotificationsMutation.isPending}
                  onClick={() => refreshNotificationsMutation.mutate()}
                  aria-label="Refresh notifications"
                />
              )}
            />
            <CardContent className="dashboard-notification-content">
              {notifications === null && dashboardQuery.isLoading ? (
                <SectionLoader
                  operation="notifications.sync"
                  rows={2}
                  className="!p-0"
                />
              ) : notifications === null ? (
                <SectionError
                  message="Notifications could not be loaded from the dashboard."
                  onRetry={() => refreshNotificationsMutation.mutate()}
                  retrying={refreshNotificationsMutation.isPending}
                  retryLabel="Load notifications"
                />
              ) : sortedNotifications.length === 0 ? (
                <EmptyState icon={Bell} title="No notifications available" />
              ) : (
                <div className="dashboard-notifications-list">
                  {sortedNotifications.map((notification) => (
                    <NotificationItem
                      key={notification.notification_id}
                      notification={notification}
                      onMarkRead={(id) => markReadMutation.mutate(id)}
                      isSaving={
                        markReadMutation.isPending &&
                        markReadMutation.variables === notification.notification_id
                      }
                      isAnySaving={markReadMutation.isPending}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="dashboard-panel dashboard-quick-nav-panel">
            <PanelHeading
              icon={ArrowRight}
              title="Quick navigation"
              description="Jump straight to a portal section."
            />
            <CardContent className="dashboard-quick-nav-content">
              <QuickLink
                to="/profile"
                icon={UserRound}
                title="My Profile"
                description="Personal and employment details"
              />
              <QuickLink
                to="/attendance"
                icon={CalendarCheck2}
                title="Attendance"
                description="View attendance history"
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
