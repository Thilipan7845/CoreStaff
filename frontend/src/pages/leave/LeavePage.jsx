import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileCheck2,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { attendanceApi } from '../../api/attendanceApi';
import { employeeApi } from '../../api/employeeApi';
import { leaveApi } from '../../api/leaveApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { EMSLoader, SectionLoader } from '../../components/loaders';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import './LeavePage.css';

const LEAVE_TYPES = ['Casual', 'Sick', 'Earned', 'Other'];
const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

function applicationStatus(status) {
  const normalized = String(status || '').toUpperCase();
  const variants = {
    PENDING: 'warning',
    APPROVED: 'success',
    REJECTED: 'danger',
    CANCELLED: 'default',
  };
  return {
    label: normalized ? `${normalized[0]}${normalized.slice(1).toLowerCase()}` : 'Not Assigned',
    variant: variants[normalized] || 'default',
  };
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

function dateParts(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? match.slice(1).map(Number) : null;
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function estimateWorkingDays(fromDate, toDate, holidays) {
  const start = dateParts(fromDate);
  const end = dateParts(toDate);
  if (!start || !end) return null;

  const current = new Date(start[0], start[1] - 1, start[2]);
  const finalDate = new Date(end[0], end[1] - 1, end[2]);
  if (Number.isNaN(current.getTime()) || Number.isNaN(finalDate.getTime()) || current > finalDate) {
    return null;
  }

  let total = 0;
  while (current <= finalDate) {
    const weekday = current.getDay() !== 0 && current.getDay() !== 6;
    if (weekday && !holidays.has(dateKey(current))) total += 1;
    current.setDate(current.getDate() + 1);
  }
  return total;
}

function detailValue(value) {
  return hasValue(value) ? String(value) : 'Not Assigned';
}

function leaveDate(value) {
  return hasValue(value) ? formatDateOnly(value) : 'Not Assigned';
}

function leaveDateTime(value) {
  return hasValue(value) ? formatDateTime(value) : 'Not Assigned';
}

function SummaryMetric({ icon: Icon, label, value, tone = '' }) {
  return (
    <article className={`leave-summary-metric ${tone}`}>
      <span className="leave-summary-icon"><Icon aria-hidden="true" /></span>
      <div className="min-w-0">
        <p>{label}</p>
        <strong>{value ?? 'Not Assigned'}</strong>
      </div>
    </article>
  );
}

function ApplicationActions({ application, onView, onCancel }) {
  return (
    <div className="leave-application-actions">
      <Button variant="ghost" size="sm" onClick={() => onView(application.application_id)}>
        Details
      </Button>
      {String(application.status).toUpperCase() === 'PENDING' && (
        <Button variant="ghost" size="sm" className="leave-cancel-link" onClick={() => onCancel(application)}>
          Cancel
        </Button>
      )}
    </div>
  );
}

export default function LeavePage() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [leaveType, setLeaveType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [currentYear] = useState(() => new Date().getFullYear());
  const [reason, setReason] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedApplicationId, setSelectedApplicationId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const profileQuery = useQuery({
    queryKey: ['myProfile'],
    queryFn: employeeApi.getMyProfile,
  });
  const summaryQuery = useQuery({
    queryKey: ['leaves', 'summary'],
    queryFn: leaveApi.getSummary,
    refetchOnMount: 'always',
  });
  const holidaysQuery = useQuery({
    queryKey: ['attendance', 'holidays'],
    queryFn: () => attendanceApi.getHolidays(),
  });
  const applicationsQuery = useQuery({
    queryKey: ['leaves', 'mine', statusFilter, typeFilter, monthFilter, yearFilter],
    queryFn: () => leaveApi.getMine({
      status: statusFilter || undefined,
      leaveType: typeFilter || undefined,
      month: monthFilter ? Number(monthFilter) : undefined,
      year: yearFilter ? Number(yearFilter) : undefined,
    }),
    refetchOnMount: 'always',
  });
  const detailQuery = useQuery({
    queryKey: ['leaves', 'details', selectedApplicationId],
    queryFn: () => leaveApi.getById(selectedApplicationId),
    enabled: selectedApplicationId !== null,
  });

  const holidays = useMemo(() => new Set(
    (holidaysQuery.data?.holidays || []).map((holiday) => String(holiday.holiday_date).slice(0, 10))
  ), [holidaysQuery.data]);
  const estimatedDays = useMemo(
    () => holidaysQuery.data
      ? estimateWorkingDays(fromDate, toDate, holidays)
      : null,
    [fromDate, toDate, holidays, holidaysQuery.data]
  );

  useEffect(() => {
    if (!location.hash) return undefined;
    const targetId = decodeURIComponent(location.hash.slice(1));
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [location.hash]);

  const refreshLeaveData = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['leaves'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'history'] }),
    queryClient.invalidateQueries({ queryKey: ['attendance', 'summary'] }),
  ]);

  const applyMutation = useMutation({
    mutationFn: leaveApi.apply,
    onSuccess: async (response) => {
      setServerError('');
      setFormErrors({});
      setLeaveType('');
      setFromDate('');
      setToDate('');
      setReason('');
      await refreshLeaveData();
      toast.success(response?.message || 'Leave application submitted successfully.');
    },
    onError: (error) => {
      const fieldErrors = error?.normalized?.fieldErrors || {};
      setFormErrors(fieldErrors);
      setServerError(error?.normalized?.message || 'Unable to submit your leave application.');
      toast.error(error?.normalized?.message || 'Unable to submit your leave application.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: leaveApi.cancel,
    onSuccess: async (response) => {
      setCancelTarget(null);
      await refreshLeaveData();
      toast.success(response?.message || 'Leave application cancelled successfully.');
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to cancel this leave application.');
    },
  });

  const employee = profileQuery.data?.employee;
  const summary = summaryQuery.data;
  const applications = applicationsQuery.data?.applications || [];
  const filteredApplications = applications.filter((application) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [
      application.application_id,
      application.leave_type,
      application.reason,
      application.status,
      application.from_date,
      application.to_date,
    ].some((value) => String(value ?? '').toLowerCase().includes(query));
  });

  const yearOptions = Array.from({ length: 101 }, (_, index) => 2100 - index);
  const holidaysUnavailable = holidaysQuery.isError;

  const clearFieldError = (field) => {
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setServerError('');
  };

  const submitApplication = (event) => {
    event.preventDefault();
    const errors = {};
    if (!leaveType) errors.leave_type = 'Select a leave type.';
    if (!fromDate) errors.from_date = 'Select a start date.';
    if (!toDate) errors.to_date = 'Select an end date.';
    if (fromDate && toDate && dateParts(fromDate) && dateParts(toDate) && toDate < fromDate) {
      errors.to_date = 'To Date cannot be earlier than From Date.';
    }
    if (estimatedDays === 0) {
      errors.to_date = 'The selected date range contains no working days.';
    }
    if (!reason.trim()) errors.reason = 'A reason is required.';
    if (reason.trim().length > 1000) errors.reason = 'Reason must be 1,000 characters or fewer.';

    setFormErrors(errors);
    setServerError('');
    if (Object.keys(errors).length) return;

    applyMutation.mutate({
      leave_type: leaveType,
      from_date: fromDate,
      to_date: toDate,
      reason: reason.trim(),
    });
  };

  const openCancelConfirmation = (application) => {
    setSelectedApplicationId(null);
    setCancelTarget(application);
  };

  const selectedApplication = detailQuery.data;
  const selectedStatus = applicationStatus(selectedApplication?.status);

  return (
    <div className="leave-page">
      <header className="leave-page-header">
        <div>
          <p className="leave-page-eyebrow"><span /> Employee services</p>
          <h2>Leave Management</h2>
          <p>Request time away and follow each application from submission through decision.</p>
        </div>
        <Button
          variant="secondary"
          icon={RefreshCw}
          loading={applicationsQuery.isFetching || summaryQuery.isFetching}
          onClick={refreshLeaveData}
        >
          Refresh
        </Button>
      </header>

      <section className="leave-summary-grid" aria-label="Leave summary">
        {summaryQuery.isLoading ? (
          Array.from({ length: 7 }).map((_, index) => (
            <div className="leave-summary-metric" key={index} role={index === 0 ? 'status' : undefined} aria-label={index === 0 ? 'Loading leave summary' : undefined}>
              <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-3">
                <Skeleton className="h-3 w-20 max-w-full" />
                <Skeleton className="h-6 w-10" />
              </div>
            </div>
          ))
        ) : summaryQuery.isError ? (
          <div className="leave-summary-error" role="alert">
            <span>{summaryQuery.error?.normalized?.message || 'Unable to load leave summary.'}</span>
            <Button size="sm" variant="secondary" onClick={() => summaryQuery.refetch()}>Retry</Button>
          </div>
        ) : (
          <>
            <SummaryMetric icon={ClipboardList} label="Total requests" value={summary?.total_requests} />
            <SummaryMetric icon={Clock3} label="Pending" value={summary?.pending_requests} tone="is-pending" />
            <SummaryMetric icon={CheckCircle2} label="Approved" value={summary?.approved_requests} tone="is-approved" />
            <SummaryMetric icon={XCircle} label="Rejected" value={summary?.rejected_requests} tone="is-rejected" />
            <SummaryMetric icon={FileCheck2} label="Cancelled" value={summary?.cancelled_requests} />
            <SummaryMetric icon={CalendarDays} label={`Approved days · ${summary?.year || currentYear}`} value={summary?.approved_leave_days} tone="is-approved" />
            <SummaryMetric icon={CalendarDays} label="Upcoming approved days" value={summary?.upcoming_approved_leave_days} tone="is-upcoming" />
          </>
        )}
      </section>

      <section id="apply" className="leave-content-grid">
        <Card className="leave-apply-card">
          <CardHeader className="leave-card-heading">
            <div>
              <p className="leave-card-kicker">New request</p>
              <CardTitle>Apply for Leave</CardTitle>
            </div>
            <span className="leave-card-heading-icon"><CalendarDays aria-hidden="true" /></span>
          </CardHeader>
          <CardContent>
            <div className="leave-employee-identity">
              <div>
                <span>Employee Name</span>
                <strong>{detailValue(employee?.full_name)}</strong>
              </div>
              <div>
                <span>Employee ID</span>
                <strong>{detailValue(employee?.employee_code || employee?.employee_id)}</strong>
              </div>
            </div>
            {profileQuery.isError && (
              <p className="leave-inline-warning" role="status">
                Employee profile details could not be loaded. Your authenticated identity will still be used by the server.
              </p>
            )}

            <form className="leave-application-form" onSubmit={submitApplication} noValidate>
              <Select
                label="Leave type"
                name="leave_type"
                value={leaveType}
                required
                error={formErrors.leave_type}
                onChange={(event) => {
                  setLeaveType(event.target.value);
                  clearFieldError('leave_type');
                }}
              >
                <option value="">Select a leave type</option>
                {LEAVE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>

              <div className="leave-date-fields">
                <Input
                  type="date"
                  label="From Date"
                  name="from_date"
                  value={fromDate}
                  required
                  error={formErrors.from_date}
                  onChange={(event) => {
                    setFromDate(event.target.value);
                    clearFieldError('from_date');
                    if (toDate && event.target.value > toDate) {
                      setFormErrors((current) => ({ ...current, to_date: 'To Date cannot be earlier than From Date.' }));
                    }
                  }}
                />
                <Input
                  type="date"
                  label="To Date"
                  name="to_date"
                  value={toDate}
                  min={fromDate || undefined}
                  required
                  error={formErrors.to_date}
                  onChange={(event) => {
                    setToDate(event.target.value);
                    clearFieldError('to_date');
                  }}
                />
              </div>

              <div className="leave-estimate" role="status" aria-live="polite">
                <div>
                  <span>Total working days</span>
                  <strong>{estimatedDays === null ? '—' : estimatedDays}</strong>
                </div>
                <p>
                  {holidaysQuery.isLoading
                    ? 'Loading the company holiday calendar…'
                    : holidaysUnavailable
                      ? 'Holiday calendar unavailable; the server will confirm the final total.'
                      : 'Estimate excludes weekends and company holidays. The server confirms the final total.'}
                </p>
              </div>

              <label className="leave-reason-field" htmlFor="leave-reason">
                <span>Reason <b aria-hidden="true">*</b></span>
                <textarea
                  id="leave-reason"
                  name="reason"
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value);
                    clearFieldError('reason');
                  }}
                  maxLength={1000}
                  rows={4}
                  required
                  aria-invalid={Boolean(formErrors.reason)}
                  aria-describedby={formErrors.reason ? 'leave-reason-error' : 'leave-reason-count'}
                  className={formErrors.reason ? 'has-error' : ''}
                  placeholder="Share the context your manager needs to review this request."
                />
                <span className="leave-reason-footer">
                  {formErrors.reason
                    ? <small id="leave-reason-error" className="leave-field-error">{formErrors.reason}</small>
                    : <small id="leave-reason-count">Keep your explanation clear and concise.</small>}
                  <small>{reason.length}/1,000</small>
                </span>
              </label>

              {serverError && <p className="leave-form-error" role="alert">{serverError}</p>}

              <div className="leave-form-actions">
                <Button
                  type="submit"
                  loading={applyMutation.isPending}
                  disabled={applyMutation.isPending}
                >
                  Submit application
                </Button>
                <span>Submitting sends this request for review.</span>
              </div>
            </form>
          </CardContent>
        </Card>

        <aside className="leave-guidance">
          <div className="leave-guidance-mark"><FileCheck2 aria-hidden="true" /></div>
          <p className="leave-card-kicker">A note before you submit</p>
          <h3>Clear requests are easier to review.</h3>
          <p>Choose the dates and leave type that match your request, then include enough context to support a timely decision.</p>
          <ul>
            <li>Weekends and company holidays are excluded from working-day totals.</li>
            <li>Dates covered by pending or approved requests cannot overlap.</li>
            <li>You can cancel a request while it is still pending.</li>
          </ul>
          <div className="leave-guidance-foot">
            <span aria-hidden="true" />
            The final working-day count is confirmed by the leave service.
          </div>
        </aside>
      </section>

      <section id="requests" className="leave-requests-section">
        <Card>
          <CardHeader className="leave-requests-heading">
            <div>
              <p className="leave-card-kicker">Your records</p>
              <CardTitle>My Leave Applications</CardTitle>
              <p className="leave-requests-count">
                {applicationsQuery.isLoading
                  ? 'Loading your applications…'
                  : `${filteredApplications.length} shown${applicationsQuery.data?.total !== undefined ? ` · ${applicationsQuery.data.total} matching server filters` : ''}`}
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="leave-filter-bar">
              <label className="leave-search-field">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search type, reason or request ID"
                  aria-label="Search leave applications"
                />
              </label>
              <Select label="Status filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{applicationStatus(status).label}</option>)}
              </Select>
              <Select label="Leave type filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="">All leave types</option>
                {LEAVE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </Select>
              <Select label="Month filter" value={monthFilter} onChange={(event) => setMonthFilter(event.target.value)}>
                <option value="">All months</option>
                {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
                  <option key={month} value={month}>
                    {new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(2020, month - 1, 1))}
                  </option>
                ))}
              </Select>
              <Select label="Year filter" value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
                <option value="">All years</option>
                {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
              </Select>
            </div>

            {applicationsQuery.isLoading ? (
              <SectionLoader operation="leave.history" rows={4} className="!p-2" />
            ) : applicationsQuery.isError ? (
              <div className="leave-list-error" role="alert">
                <p>{applicationsQuery.error?.normalized?.message || 'Unable to load your leave applications.'}</p>
                <Button variant="secondary" size="sm" onClick={() => applicationsQuery.refetch()}>Try again</Button>
              </div>
            ) : filteredApplications.length ? (
              <>
                <div className="leave-table-wrap">
                  <table className="leave-applications-table">
                    <thead>
                      <tr>
                        <th>Request</th>
                        <th>Leave type</th>
                        <th>Dates</th>
                        <th>Working days</th>
                        <th>Status</th>
                        <th aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApplications.map((application) => {
                        const status = applicationStatus(application.status);
                        return (
                          <tr key={application.application_id}>
                            <td>
                              <strong>#{application.application_id}</strong>
                              <span>Applied {leaveDate(application.applied_at)}</span>
                            </td>
                            <td>{detailValue(application.leave_type)}</td>
                            <td>
                              <strong>{leaveDate(application.from_date)}</strong>
                              <span>through {leaveDate(application.to_date)}</span>
                            </td>
                            <td>{application.total_days ?? 'Not Assigned'}</td>
                            <td><Badge variant={status.variant}>{status.label}</Badge></td>
                            <td>
                              <ApplicationActions
                                application={application}
                                onView={setSelectedApplicationId}
                                onCancel={openCancelConfirmation}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="leave-application-cards">
                  {filteredApplications.map((application) => {
                    const status = applicationStatus(application.status);
                    return (
                      <article key={application.application_id} className="leave-application-mobile-card">
                        <div className="leave-mobile-card-top">
                          <div>
                            <strong>Request #{application.application_id}</strong>
                            <span>{detailValue(application.leave_type)}</span>
                          </div>
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </div>
                        <dl>
                          <div><dt>Dates</dt><dd>{leaveDate(application.from_date)} – {leaveDate(application.to_date)}</dd></div>
                          <div><dt>Working days</dt><dd>{application.total_days ?? 'Not Assigned'}</dd></div>
                          <div><dt>Applied</dt><dd>{leaveDate(application.applied_at)}</dd></div>
                        </dl>
                        <ApplicationActions
                          application={application}
                          onView={setSelectedApplicationId}
                          onCancel={openCancelConfirmation}
                        />
                      </article>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyState
                icon={ClipboardList}
                title={applications.length ? 'No matching applications' : 'No leave applications yet'}
                description={applications.length
                  ? 'Try adjusting the search or filters.'
                  : 'Applications you submit will appear here with their latest status.'}
              />
            )}
          </CardContent>
        </Card>
      </section>

      <Modal
        isOpen={selectedApplicationId !== null}
        onClose={() => setSelectedApplicationId(null)}
        title={`Leave application${selectedApplicationId ? ` #${selectedApplicationId}` : ''}`}
        description="Details returned for your employee account."
      >
        {detailQuery.isLoading ? (
          <EMSLoader operation="leave.history" label="Loading application details…" compact size="sm" />
        )
          : detailQuery.isError ? (
            <div role="alert" className="space-y-3">
              <p className="text-sm text-rose-600">{detailQuery.error?.normalized?.message || 'Unable to load application details.'}</p>
              <Button variant="secondary" size="sm" onClick={() => detailQuery.refetch()}>Retry</Button>
            </div>
          ) : selectedApplication ? (
            <div className="leave-detail-content">
              <div className="leave-detail-status">
                <Badge variant={selectedStatus.variant}>{selectedStatus.label}</Badge>
                <strong>{detailValue(selectedApplication.leave_type)} leave</strong>
              </div>
              <dl className="leave-detail-grid">
                <div><dt>Employee</dt><dd>{detailValue(selectedApplication.employee_name)}</dd></div>
                <div><dt>Employee ID</dt><dd>{detailValue(selectedApplication.employee_code || selectedApplication.employee_id)}</dd></div>
                <div><dt>From Date</dt><dd>{leaveDate(selectedApplication.from_date)}</dd></div>
                <div><dt>To Date</dt><dd>{leaveDate(selectedApplication.to_date)}</dd></div>
                <div><dt>Total working days</dt><dd>{selectedApplication.total_days ?? 'Not Assigned'}</dd></div>
                <div><dt>Applied</dt><dd>{leaveDateTime(selectedApplication.applied_at)}</dd></div>
                <div><dt>Decision date</dt><dd>{leaveDateTime(selectedApplication.decided_at)}</dd></div>
                {String(selectedApplication.status).toUpperCase() === 'CANCELLED' && (
                  <div><dt>Cancelled</dt><dd>{leaveDateTime(selectedApplication.cancelled_at)}</dd></div>
                )}
              </dl>
              <div className="leave-detail-copy">
                <span>Reason</span>
                <p>{detailValue(selectedApplication.reason)}</p>
              </div>
              <div className="leave-detail-copy">
                <span>Admin remarks</span>
                <p>{detailValue(selectedApplication.admin_remarks)}</p>
              </div>
              {String(selectedApplication.status).toUpperCase() === 'PENDING' && (
                <div className="leave-detail-actions">
                  <Button variant="danger" onClick={() => openCancelConfirmation(selectedApplication)}>
                    Cancel application
                  </Button>
                </div>
              )}
            </div>
          ) : <p className="text-sm text-slate-500">Application details are unavailable.</p>}
      </Modal>

      <ConfirmDialog
        isOpen={cancelTarget !== null}
        onClose={() => {
          if (!cancelMutation.isPending) setCancelTarget(null);
        }}
        onConfirm={() => {
          if (cancelTarget) cancelMutation.mutate(cancelTarget.application_id);
        }}
        loading={cancelMutation.isPending}
        title="Cancel leave application?"
        message={cancelTarget
          ? `Request #${cancelTarget.application_id} will be marked as cancelled. This action cannot be undone.`
          : 'This pending request will be marked as cancelled.'}
        confirmLabel="Cancel application"
      />
    </div>
  );
}
