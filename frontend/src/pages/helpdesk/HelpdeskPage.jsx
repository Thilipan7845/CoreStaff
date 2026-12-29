import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  LifeBuoy,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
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
import { SectionLoader } from '../../components/loaders';
import { formatDateTime } from '../../utils/formatters';

const TICKET_CATEGORIES = ['IT Support', 'HR', 'Payroll', 'Attendance', 'Other'];
const TICKET_PRIORITIES = ['Low', 'Medium', 'High'];

const EMPTY_FORM = {
  category: 'IT Support',
  subject: '',
  description: '',
  priority: 'Medium',
};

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

export default function HelpdeskPage() {
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [selectedTicketId, setSelectedTicketId] = useState(null);

  const ticketsQuery = useQuery({
    queryKey: ['employee-tickets'],
    queryFn: helpdeskApi.getMyTickets,
  });

  const ticketDetailQuery = useQuery({
    queryKey: ['employee-ticket-detail', selectedTicketId],
    queryFn: () => helpdeskApi.getMyTicket(selectedTicketId),
    enabled: Boolean(selectedTicketId),
  });

  const ticketRepliesQuery = useQuery({
    queryKey: ['employee-ticket-replies', selectedTicketId],
    queryFn: () => helpdeskApi.getMyTicketReplies(selectedTicketId),
    enabled: Boolean(selectedTicketId),
  });

  const tickets = useMemo(() => ticketsQuery.data?.tickets || [], [ticketsQuery.data]);

  const selectedTicket =
    ticketDetailQuery.data?.ticket ||
    tickets.find((t) => t.ticket_id === selectedTicketId) ||
    null;

  const replies = useMemo(
    () => ticketRepliesQuery.data?.replies || selectedTicket?.replies || [],
    [ticketRepliesQuery.data, selectedTicket]
  );

  const invalidateHelpdesk = () => {
    queryClient.invalidateQueries({ queryKey: ['employee-tickets'] });
    queryClient.invalidateQueries({ queryKey: ['employee-ticket-detail'] });
    queryClient.invalidateQueries({ queryKey: ['employee-ticket-replies'] });
    queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
    queryClient.invalidateQueries({ queryKey: ['admin-ticket-statistics'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload) => helpdeskApi.createTicket(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Support ticket submitted successfully.');
      setForm(EMPTY_FORM);
      setFormErrors({});
      setCreateOpen(false);
      invalidateHelpdesk();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to submit support ticket.');
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (ticketId) => helpdeskApi.requestReopen(ticketId),
    onSuccess: (res) => {
      toast.success(res?.message || 'Reopening request submitted.');
      invalidateHelpdesk();
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to submit reopening request.');
    },
  });

  const handleOpenCreate = () => {
    setForm(EMPTY_FORM);
    setFormErrors({});
    setCreateOpen(true);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (createMutation.isPending) return;

    const errors = {};
    if (!TICKET_CATEGORIES.includes(form.category)) {
      errors.category = 'Please select a valid category.';
    }
    if (!TICKET_PRIORITIES.includes(form.priority)) {
      errors.priority = 'Please select a valid priority.';
    }
    if (!form.subject.trim()) {
      errors.subject = 'Subject is required.';
    } else if (form.subject.trim().length > 200) {
      errors.subject = 'Subject must be 200 characters or fewer.';
    }
    if (!form.description.trim()) {
      errors.description = 'Description is required.';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    createMutation.mutate({
      category: form.category,
      priority: form.priority,
      subject: form.subject.trim(),
      description: form.description.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Helpdesk &amp; Support
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Raise support requests, track ticket progress, and view administrator responses.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => ticketsQuery.refetch()}
            loading={ticketsQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" />
            Raise Ticket
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Ticket className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              My Ticket History
            </CardTitle>
            <CardDescription>
              Only tickets submitted by your account are shown here.
            </CardDescription>
          </div>
          {!ticketsQuery.isLoading && (
            <Badge variant="default">{tickets.length} total</Badge>
          )}
        </CardHeader>
        <CardContent>
          {ticketsQuery.isLoading ? (
            <SectionLoader operation="helpdesk.ticket" rows={4} />
          ) : ticketsQuery.isError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <p className="font-medium">
                {ticketsQuery.error?.normalized?.message || 'Unable to load your support tickets.'}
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
              icon={LifeBuoy}
              title="No support tickets yet"
              description="Need help with IT, HR, payroll, or attendance? Raise your first support ticket."
              action={
                <Button onClick={handleOpenCreate}>
                  <Plus className="h-4 w-4" />
                  Raise Ticket
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">Ticket ID</th>
                    <th className="py-3 pr-4">Subject</th>
                    <th className="py-3 pr-4">Category</th>
                    <th className="py-3 pr-4">Priority</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Created</th>
                    <th className="py-3 pr-4">Last Updated</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {tickets.map((ticket) => (
                    <tr
                      key={ticket.ticket_id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                    >
                      <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {ticket.ticket_code}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-slate-900 dark:text-white line-clamp-1">
                          {ticket.subject}
                        </p>
                        {ticket.reopen_requested && (
                          <span className="mt-0.5 inline-block text-xs font-medium text-amber-600 dark:text-amber-400">
                            Reopen requested
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-600 dark:text-slate-300">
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
                      <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDateTime(ticket.created_at)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDateTime(ticket.updated_at)}
                      </td>
                      <td className="py-3.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedTicketId(ticket.ticket_id)}
                        >
                          View Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Raise a Ticket Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => !createMutation.isPending && setCreateOpen(false)}
        title="Raise a Support Ticket"
        description="Submit a workplace or technical issue to the Helpdesk team."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ticket-category"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Ticket Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="ticket-category"
                value={form.category}
                onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                className={selectClassName()}
              >
                {TICKET_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              {formErrors.category && (
                <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  {formErrors.category}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="ticket-priority"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Priority <span className="text-rose-500">*</span>
              </label>
              <select
                id="ticket-priority"
                value={form.priority}
                onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                className={selectClassName()}
              >
                {TICKET_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
              {formErrors.priority && (
                <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  {formErrors.priority}
                </p>
              )}
            </div>
          </div>

          <Input
            id="ticket-subject"
            label="Subject"
            required
            maxLength={200}
            placeholder="Brief summary of the issue"
            value={form.subject}
            onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
            error={formErrors.subject}
          />

          <div>
            <label
              htmlFor="ticket-description"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="ticket-description"
              rows={5}
              placeholder="Provide detailed context, steps, or affected dates/systems..."
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
            {formErrors.description && (
              <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {formErrors.description}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Submit Ticket
            </Button>
          </div>
        </form>
      </Modal>

      {/* Ticket Details & Conversation Modal */}
      <Modal
        isOpen={Boolean(selectedTicketId)}
        onClose={() => setSelectedTicketId(null)}
        title={selectedTicket ? `${selectedTicket.ticket_code} — ${selectedTicket.subject}` : 'Ticket Details'}
        description={
          selectedTicket
            ? `Submitted on ${formatDateTime(selectedTicket.created_at)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {ticketDetailQuery.isLoading && !selectedTicket ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">Loading ticket details…</p>
        ) : ticketDetailQuery.isError && !selectedTicket ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
            {ticketDetailQuery.error?.normalized?.message || 'Unable to load ticket details.'}
          </div>
        ) : selectedTicket ? (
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

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Issue Description
              </p>
              <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                {selectedTicket.description}
              </p>
              <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  Created: {formatDateTime(selectedTicket.created_at)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  Updated: {formatDateTime(selectedTicket.updated_at)}
                </span>
              </div>
            </div>

            {/* Reopen Request Workflow */}
            {selectedTicket.status === 'Resolved' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                <div className="text-xs text-amber-900 dark:text-amber-200">
                  {selectedTicket.reopen_requested ? (
                    <span>
                      <strong>Reopen request pending</strong>
                      {selectedTicket.reopen_requested_at
                        ? ` (requested ${formatDateTime(selectedTicket.reopen_requested_at)})`
                        : ''}
                      . An administrator will review your request.
                    </span>
                  ) : (
                    <span>
                      Issue still unresolved? Request an administrator to reopen this ticket.
                    </span>
                  )}
                </div>
                {!selectedTicket.reopen_requested && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={reopenMutation.isPending}
                    onClick={() => reopenMutation.mutate(selectedTicket.ticket_id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Request Reopen
                  </Button>
                )}
              </div>
            )}

            {/* Conversation / Timeline */}
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <MessageSquare className="h-3.5 w-3.5" />
                Ticket Timeline &amp; Admin Responses
              </h3>

              {ticketRepliesQuery.isLoading && replies.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">Loading responses…</p>
              ) : (
                <div className="space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-800">
                  <div className="relative rounded-xl border border-slate-200/80 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Ticket Created ({selectedTicket.ticket_code})
                    </span>
                    <span className="ml-2 text-slate-600 dark:text-slate-300">
                      {formatDateTime(selectedTicket.created_at)}
                    </span>
                  </div>

                  {replies.length === 0 ? (
                    <p className="text-xs italic text-slate-600 dark:text-slate-300">
                      No administrator responses yet.
                    </p>
                  ) : (
                    replies.map((reply) => (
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
                    ))
                  )}

                  {selectedTicket.reopen_requested_at && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
                      <span className="font-semibold">Reopen Requested</span>
                      <span className="ml-2 opacity-80">
                        {formatDateTime(selectedTicket.reopen_requested_at)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
