import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  LifeBuoy,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { helpdeskApi } from '../../api/helpdeskApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import PaginationControls from '../../components/ui/PaginationControls';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { SectionLoader } from '../../components/loaders';
import { formatDateTime } from '../../utils/formatters';

const TICKET_CATEGORIES = ['IT Support', 'HR', 'Payroll', 'Attendance', 'Other'];
const TICKET_PRIORITIES = ['Low', 'Medium', 'High'];
const TICKET_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];
const PAGE_SIZE = 10;

function statusVariant(status) {
  if (status === 'Resolved') return 'success';
  if (status === 'In Progress') return 'info';
  if (status === 'Closed') return 'default';
  return 'warning';
}

function priorityVariant(priority) {
  if (priority === 'High') return 'danger';
  if (priority === 'Medium') return 'warning';
  return 'info';
}

function selectClassName() {
  return 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';
}

function StatCard({ label, value, icon: Icon, tone = 'default' }) {
  const toneClasses = {
    default: 'text-slate-700 bg-slate-100 dark:text-slate-200 dark:bg-slate-800',
    warning: 'text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-950/60',
    info: 'text-blue-700 bg-blue-100 dark:text-blue-300 dark:bg-blue-950/60',
    success: 'text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60',
    danger: 'text-rose-700 bg-rose-100 dark:text-rose-300 dark:bg-rose-950/60',
  };

  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-3 p-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {value}
          </p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneClasses[tone] || toneClasses.default}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminHelpdeskPage() {
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState({
    search: '',
    category: '',
    priority: '',
    status: '',
  });
  const [page, setPage] = useState(1);

  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [assigneeId, setAssigneeId] = useState('');
  const [ticketStatus, setTicketStatus] = useState('Open');
  const [replyMessage, setReplyMessage] = useState('');
  const [replyError, setReplyError] = useState('');

  const statsQuery = useQuery({
    queryKey: ['admin-ticket-statistics'],
    queryFn: helpdeskApi.getAdminStatistics,
  });

  const assignableQuery = useQuery({
    queryKey: ['admin-ticket-assignable-employees'],
    queryFn: helpdeskApi.getAssignableEmployees,
  });

  const ticketsQuery = useQuery({
    queryKey: ['admin-tickets', filters, page],
    queryFn: () =>
      helpdeskApi.getAdminTickets({
        ...filters,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const tickets = useMemo(() => ticketsQuery.data?.tickets || [], [ticketsQuery.data]);
  const totalTickets = ticketsQuery.data?.total ?? 0;
  const totalPages = ticketsQuery.data?.total_pages ?? 1;
  const assignableEmployees = useMemo(
    () => assignableQuery.data?.employees || [],
    [assignableQuery.data]
  );

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.ticket_id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const handleOpenManage = (ticket) => {
    setSelectedTicketId(ticket.ticket_id);
    setAssigneeId(
      ticket.assigned_to?.employee_id
        ? String(ticket.assigned_to.employee_id)
        : ''
    );
    setTicketStatus(ticket.status || 'Open');
    setReplyMessage('');
    setReplyError('');
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
    queryClient.invalidateQueries({ queryKey: ['admin-ticket-statistics'] });
    queryClient.invalidateQueries({ queryKey: ['employee-tickets'] });
    queryClient.invalidateQueries({ queryKey: ['employee-ticket-detail'] });
    queryClient.invalidateQueries({ queryKey: ['employee-ticket-replies'] });
  };

  const updateMutation = useMutation({
    mutationFn: ({ ticketId, payload }) => helpdeskApi.updateAdminTicket(ticketId, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Support ticket updated.');
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update support ticket.');
    },
  });

  const replyMutation = useMutation({
    mutationFn: ({ ticketId, message }) =>
      helpdeskApi.replyToTicket(ticketId, { message }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Reply sent successfully.');
      setReplyMessage('');
      setReplyError('');
      invalidateAll();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to send reply.');
    },
  });

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters({ search: '', category: '', priority: '', status: '' });
    setPage(1);
  };

  const handleSaveAssignment = () => {
    if (!selectedTicket) return;
    if (!assigneeId) {
      toast.error('Please select a responsible person to assign.');
      return;
    }
    updateMutation.mutate({
      ticketId: selectedTicket.ticket_id,
      payload: { assigned_to_employee_id: Number(assigneeId) },
    });
  };

  const handleSaveStatus = () => {
    if (!selectedTicket) return;
    updateMutation.mutate({
      ticketId: selectedTicket.ticket_id,
      payload: { status: ticketStatus },
    });
  };

  const handleSendReply = (event) => {
    event.preventDefault();
    if (!selectedTicket || replyMutation.isPending) return;
    if (!replyMessage.trim()) {
      setReplyError('Reply message cannot be empty.');
      return;
    }
    setReplyError('');
    replyMutation.mutate({
      ticketId: selectedTicket.ticket_id,
      message: replyMessage.trim(),
    });
  };

  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Helpdesk Management
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Review employee support tickets, assign owners, reply, and manage resolution statuses.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            statsQuery.refetch();
            ticketsQuery.refetch();
          }}
          loading={ticketsQuery.isFetching || statsQuery.isFetching}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Statistics */}
      {statsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Tickets"
            value={stats?.total_tickets ?? 0}
            icon={Ticket}
            tone="default"
          />
          <StatCard
            label="Open Tickets"
            value={stats?.open_tickets ?? 0}
            icon={Clock}
            tone="warning"
          />
          <StatCard
            label="In Progress"
            value={stats?.in_progress ?? 0}
            icon={LifeBuoy}
            tone="info"
          />
          <StatCard
            label="Resolved Tickets"
            value={stats?.resolved_tickets ?? 0}
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            label="High Priority"
            value={stats?.high_priority_unresolved ?? 0}
            icon={AlertTriangle}
            tone="danger"
          />
        </div>
      )}

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  aria-label="Search tickets"
                  placeholder="Search Ticket ID, employee name, or code..."
                  value={filters.search}
                  onChange={(e) => handleFilterChange('search', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by category"
                value={filters.category}
                onChange={(e) => handleFilterChange('category', e.target.value)}
                className={selectClassName()}
              >
                <option value="">All Categories</option>
                {TICKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by priority"
                value={filters.priority}
                onChange={(e) => handleFilterChange('priority', e.target.value)}
                className={selectClassName()}
              >
                <option value="">All Priorities</option>
                {TICKET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by status"
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className={selectClassName()}
              >
                <option value="">All Statuses</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center justify-end">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={handleResetFilters}
              >
                <Filter className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tickets Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>All Support Tickets</CardTitle>
            <CardDescription>
              Showing {tickets.length} of {totalTickets} matching tickets
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {ticketsQuery.isLoading ? (
            <SectionLoader operation="helpdesk.ticket" tone="admin" rows={5} />
          ) : ticketsQuery.isError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <p className="font-medium">
                {ticketsQuery.error?.normalized?.message || 'Unable to load support tickets.'}
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => ticketsQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : tickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="No matching support tickets"
              description="Try adjusting your search or filter criteria."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-3 pr-4">Ticket ID</th>
                      <th className="py-3 pr-4">Employee</th>
                      <th className="py-3 pr-4">Subject</th>
                      <th className="py-3 pr-4">Category</th>
                      <th className="py-3 pr-4">Priority</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 pr-4">Assigned To</th>
                      <th className="py-3 pr-4">Created</th>
                      <th className="py-3 pr-4">Updated</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {tickets.map((ticket) => (
                      <tr
                        key={ticket.ticket_id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                      >
                        <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {ticket.ticket_code}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-slate-900 dark:text-white">
                            {ticket.employee_name || 'Unknown'}
                          </p>
                          <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                            {ticket.employee_code || '—'}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 max-w-[240px]">
                          <p className="font-medium text-slate-900 dark:text-white line-clamp-1">
                            {ticket.subject}
                          </p>
                          {ticket.reopen_requested && (
                            <Badge variant="warning" className="mt-1">
                              <RotateCcw className="h-3 w-3" />
                              Reopen Requested
                            </Badge>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {ticket.category}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge variant={priorityVariant(ticket.priority)}>
                            {ticket.priority}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge variant={statusVariant(ticket.status)}>
                            {ticket.status}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-700 dark:text-slate-300">
                          {ticket.assigned_to ? (
                            <span className="font-medium">{ticket.assigned_to.full_name}</span>
                          ) : (
                            <span className="italic text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateTime(ticket.created_at)}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateTime(ticket.updated_at)}
                        </td>
                        <td className="py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleOpenManage(ticket)}
                          >
                            Manage
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
                label="support tickets"
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Manage Ticket Modal */}
      <Modal
        isOpen={Boolean(selectedTicket)}
        onClose={() => setSelectedTicketId(null)}
        title={
          selectedTicket
            ? `${selectedTicket.ticket_code} — ${selectedTicket.subject}`
            : 'Manage Support Ticket'
        }
        description={
          selectedTicket
            ? `Raised by ${selectedTicket.employee_name || 'Employee'} (${selectedTicket.employee_code || '—'})`
            : undefined
        }
        maxWidth="max-w-3xl"
      >
        {selectedTicket && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(selectedTicket.status)}>
                {selectedTicket.status}
              </Badge>
              <Badge variant={priorityVariant(selectedTicket.priority)}>
                {selectedTicket.priority} Priority
              </Badge>
              <Badge variant="default">{selectedTicket.category}</Badge>
              {selectedTicket.assigned_to && (
                <Badge variant="info">
                  <UserCheck className="h-3 w-3" />
                  Assigned: {selectedTicket.assigned_to.full_name}
                </Badge>
              )}
            </div>

            {selectedTicket.reopen_requested && (
              <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Reopen Requested</strong>
                  {selectedTicket.reopen_requested_at
                    ? ` on ${formatDateTime(selectedTicket.reopen_requested_at)}`
                    : ''}
                  . Update status to Open or In Progress to reopen this ticket.
                </span>
              </div>
            )}

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Description
              </p>
              <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                {selectedTicket.description}
              </p>
              <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>Created: {formatDateTime(selectedTicket.created_at)}</span>
                <span>Last Updated: {formatDateTime(selectedTicket.updated_at)}</span>
              </div>
            </div>

            {/* Assignment & Status Controls */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800 md:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="admin-assign-select"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Assign Responsible Person
                </label>
                <div className="flex gap-2">
                  <select
                    id="admin-assign-select"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className={selectClassName()}
                  >
                    <option value="">Select employee…</option>
                    {assignableEmployees.map((emp) => (
                      <option key={emp.employee_id} value={emp.employee_id}>
                        {emp.full_name} ({emp.employee_code})
                        {emp.role ? ` — ${emp.role}` : ''}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleSaveAssignment}
                    loading={updateMutation.isPending}
                  >
                    Assign
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="admin-status-select"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                >
                  Update Ticket Status
                </label>
                <div className="flex gap-2">
                  <select
                    id="admin-status-select"
                    value={ticketStatus}
                    onChange={(e) => setTicketStatus(e.target.value)}
                    className={selectClassName()}
                  >
                    {TICKET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    onClick={handleSaveStatus}
                    loading={updateMutation.isPending}
                  >
                    Update Status
                  </Button>
                </div>
              </div>
            </div>

            {/* Ticket History & Replies */}
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <MessageSquare className="h-3.5 w-3.5" />
                Ticket History &amp; Responses
              </h3>

              <div className="max-h-64 space-y-3 overflow-y-auto border-l-2 border-slate-200 pl-4 dark:border-slate-800">
                <div className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Ticket Submitted by {selectedTicket.employee_name} ({selectedTicket.employee_code})
                  </span>
                  <span className="ml-2 text-slate-600 dark:text-slate-300">
                    {formatDateTime(selectedTicket.created_at)}
                  </span>
                </div>

                {(selectedTicket.replies || []).map((reply) => (
                  <div
                    key={reply.reply_id}
                    className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {reply.author_name || 'Administrator'}
                        </span>
                        <Badge variant="admin">
                          <ShieldCheck className="h-3 w-3" />
                          {reply.author_role || 'Admin'}
                        </Badge>
                      </div>
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {formatDateTime(reply.created_at)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                      {reply.message}
                    </p>
                  </div>
                ))}

                {selectedTicket.reopen_requested_at && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                    <span className="font-semibold">Employee Requested Reopen</span>
                    <span className="ml-2 opacity-80">
                      {formatDateTime(selectedTicket.reopen_requested_at)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Reply Form */}
            <form onSubmit={handleSendReply} className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <label
                htmlFor="admin-reply-message"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
              >
                Reply to Employee
              </label>
              <textarea
                id="admin-reply-message"
                rows={3}
                placeholder="Write a clear response or resolution update for the employee..."
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
              {replyError && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                  {replyError}
                </p>
              )}
              <div className="flex justify-end">
                <Button type="submit" loading={replyMutation.isPending}>
                  <Send className="h-4 w-4" />
                  Send Reply
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
