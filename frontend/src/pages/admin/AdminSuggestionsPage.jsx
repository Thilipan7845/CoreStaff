import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Eye,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { suggestionApi } from '../../api/suggestionApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import { SectionLoader } from '../../components/loaders';
import { formatDateTime } from '../../utils/formatters';

const STATUS_OPTIONS = ['Pending', 'Reviewing', 'Resolved', 'Rejected'];

function statusBadgeVariant(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'resolved') return 'success';
  if (s === 'reviewing' || s === 'under review') return 'info';
  if (s === 'rejected') return 'danger';
  return 'warning';
}

export default function AdminSuggestionsPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [nextStatus, setNextStatus] = useState('Reviewing');

  const suggestionsQuery = useQuery({
    queryKey: ['admin', 'suggestions'],
    queryFn: suggestionApi.getAll,
  });

  const suggestions = useMemo(
    () => suggestionsQuery.data?.suggestions || [],
    [suggestionsQuery.data]
  );

  const departments = useMemo(() => {
    const set = new Set();
    suggestions.forEach((s) => {
      if (s.department_name) set.add(s.department_name);
    });
    return Array.from(set).sort();
  }, [suggestions]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return suggestions.filter((item) => {
      if (statusFilter && String(item.status || '').toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (departmentFilter && item.department_name !== departmentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.message || '').toLowerCase().includes(q) ||
        String(item.employee_name || '').toLowerCase().includes(q) ||
        String(item.employee_code || '').toLowerCase().includes(q) ||
        String(item.employee_id || '').includes(q)
      );
    });
  }, [suggestions, searchTerm, statusFilter, departmentFilter]);

  const counts = useMemo(() => {
    const total = suggestions.length;
    const pending = suggestions.filter((s) => s.status === 'Pending').length;
    const reviewing = suggestions.filter(
      (s) => s.status === 'Reviewing' || s.status === 'Under Review'
    ).length;
    const resolved = suggestions.filter((s) => s.status === 'Resolved').length;
    return { total, pending, reviewing, resolved };
  }, [suggestions]);

  const updateMutation = useMutation({
    mutationFn: ({ suggestionId, payload }) => suggestionApi.update(suggestionId, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Suggestion updated.');
      queryClient.invalidateQueries({ queryKey: ['admin', 'suggestions'] });
      setSelected(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to update suggestion.');
    },
  });

  const openDetail = (item) => {
    setSelected(item);
    setNextStatus(
      item.status === 'Under Review' ? 'Reviewing' : item.status || 'Reviewing'
    );
    setReplyText(item.admin_reply || '');
  };

  const handleSave = (event) => {
    event.preventDefault();
    if (!selected || updateMutation.isPending) return;
    updateMutation.mutate({
      suggestionId: selected.suggestion_id,
      payload: {
        status: nextStatus,
        admin_reply: replyText.trim() || null,
      },
    });
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--portal-accent-strong)]">
            Employee feedback &amp; ideas
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            Suggestions Review
          </h1>
          <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">
            Review employee suggestions, update workflow statuses, and post official responses.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          onClick={() => suggestionsQuery.refetch()}
        >
          Refresh
        </Button>
      </header>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-neutral-600 dark:text-neutral-300">Total Suggestions</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums">{counts.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-neutral-600 dark:text-neutral-300">Pending</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {counts.pending}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-neutral-600 dark:text-neutral-300">Reviewing</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {counts.reviewing}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-xs text-neutral-600 dark:text-neutral-300">Resolved</p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {counts.resolved}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <Input
            icon={Search}
            aria-label="Search suggestions"
            placeholder="Search title, message, or employee…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option value="">All departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {/* Suggestions Table */}
      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle>Employee Submissions</CardTitle>
            <CardDescription>{filtered.length} matching suggestion(s)</CardDescription>
          </div>
        </CardHeader>
        {suggestionsQuery.isLoading ? (
          <SectionLoader
            operation="suggestions.submit"
            label="Loading employee suggestions…"
            tone="admin"
            rows={5}
          />
        ) : suggestionsQuery.isError ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">
            {suggestionsQuery.error?.normalized?.message || 'Unable to load suggestions.'}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No suggestions found"
            description="Try adjusting your search or filter criteria."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--portal-line)] text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Suggestion</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--portal-line)]">
                {filtered.map((item) => (
                  <tr key={item.suggestion_id}>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-medium text-neutral-900 dark:text-neutral-100">
                        {item.employee_name}
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300">
                        {item.employee_code || `ID #${item.employee_id}`}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-600 dark:text-neutral-300">
                      {item.department_name || '—'}
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-1">
                        {item.message}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-600 dark:text-neutral-300">
                      {formatDateTime(item.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant={statusBadgeVariant(item.status)}>{item.status}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Eye}
                        onClick={() => openDetail(item)}
                      >
                        Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Suggestion Detail & Reply Modal */}
      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Suggestion Details'}
        description={
          selected
            ? `Submitted by ${selected.employee_name} (${selected.employee_code || `#${selected.employee_id}`})`
            : ''
        }
        maxWidth="max-w-xl"
      >
        {selected && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface-soft)] p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-neutral-600 dark:text-neutral-300">
                  Submitted: {formatDateTime(selected.created_at)}
                </span>
                <Badge variant={statusBadgeVariant(selected.status)}>{selected.status}</Badge>
              </div>
              <p className="text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-line">
                {selected.message}
              </p>
            </div>

            {selected.admin_reply && (
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-3 text-xs dark:border-emerald-800/40 dark:bg-emerald-950/30">
                <div className="flex items-center justify-between gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Previous Admin Reply {selected.replied_by_name ? `(${selected.replied_by_name})` : ''}
                  </span>
                  {selected.replied_at && (
                    <span className="inline-flex items-center gap-1 font-normal">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(selected.replied_at)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-neutral-700 dark:text-neutral-200 whitespace-pre-line">
                  {selected.admin_reply}
                </p>
              </div>
            )}

            <Select
              label="Update Status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                Admin Reply
              </label>
              <textarea
                rows={4}
                maxLength={5000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a response or decision note for the employee…"
                className="w-full rounded-xl border border-[var(--portal-line)] bg-[var(--portal-surface)] p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--portal-ring)]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--portal-line)] pt-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelected(null)}
                disabled={updateMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                icon={Send}
                loading={updateMutation.isPending}
              >
                Save Decision
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
