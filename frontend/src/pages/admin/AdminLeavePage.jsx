import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardCheck, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../../api/adminApi';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import { ProcessingOverlay, SectionLoader } from '../../components/loaders';

const EMPTY_LIST = [];

function displayDate(value) {
  if (!value) return '—';
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

export default function AdminLeavePage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [decisionRequest, setDecisionRequest] = useState(null);
  const [remarks, setRemarks] = useState('');

  const requestsQuery = useQuery({
    queryKey: ['admin', 'leaves', status, month, year],
    queryFn: () => adminApi.getLeaveRequests({
      status: status || undefined,
      month: month || undefined,
      year: year || undefined,
    }),
  });
  const requests = useMemo(() => requestsQuery.data?.applications || EMPTY_LIST, [requestsQuery.data]);

  const decisionMutation = useMutation({
    mutationFn: ({ applicationId, decision, adminRemarks }) =>
      adminApi.decideLeave(applicationId, { decision, admin_remarks: adminRemarks || null }),
    onSuccess: (response) => {
      toast.success(response?.message || 'Leave decision saved.');
      setDecisionRequest(null);
      setRemarks('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'leaves'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (error) => {
      toast.error(error?.normalized?.message || 'Unable to save the leave decision.');
    },
  });

  const openDecision = (request, decision) => {
    setRemarks('');
    setDecisionRequest({ ...request, decision });
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-blue-300">
            Requests and decisions
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Leave Approval
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Review employee requests and record an approval or rejection with remarks.
          </p>
        </div>
        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => requestsQuery.refetch()}>
          Refresh
        </Button>
      </header>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <Select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <Select aria-label="Filter by month" value={month} onChange={(event) => setMonth(event.target.value)}>
            <option value="">All months</option>
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {new Date(2000, index).toLocaleString('en', { month: 'long' })}
              </option>
            ))}
          </Select>
          <input
            aria-label="Filter by year"
            type="number"
            min="2000"
            max="2100"
            value={year}
            onChange={(event) => setYear(event.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        {requestsQuery.isLoading ? (
          <SectionLoader
            operation="leave.history"
            label="Loading leave applications…"
            sublabel="Fetching pending and historical requests"
            tone="admin"
            rows={4}
          />
        ) : requestsQuery.isError ? (
          <div className="p-10 text-center text-sm text-rose-700 dark:text-rose-300">
            {requestsQuery.error?.normalized?.message || 'Unable to load leave requests.'}
          </div>
        ) : requests.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No leave applications found"
            description="Try a different status, month, or year filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  {['Employee', 'Leave type', 'Dates', 'Days', 'Reason', 'Status / decision', 'Actions'].map((label) => (
                    <th key={label} className="px-5 py-3.5 font-semibold">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {requests.map((request) => (
                  <tr key={request.application_id} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{request.employee_name || 'Employee'}</p>
                      <p className="mt-0.5 text-xs text-slate-500">#{request.employee_id} · {request.employee_code || '—'}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-700 dark:text-slate-200">{request.leave_type}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                      {displayDate(request.from_date)} – {displayDate(request.to_date)}
                    </td>
                    <td className="px-5 py-4 tabular-nums text-slate-700 dark:text-slate-200">{request.total_days}</td>
                    <td className="max-w-[260px] px-5 py-4 whitespace-normal text-slate-600 dark:text-slate-300">{request.reason}</td>
                    <td className="px-5 py-4">
                      <Badge variant={request.status === 'APPROVED' ? 'success' : request.status === 'REJECTED' ? 'danger' : request.status === 'PENDING' ? 'warning' : 'default'}>
                        {request.status}
                      </Badge>
                      {request.admin_remarks && (
                        <p className="mt-2 max-w-[220px] whitespace-normal text-xs text-slate-600 dark:text-slate-300">
                          {request.admin_remarks}
                        </p>
                      )}
                      {request.decided_at && (
                        <div className="mt-1 whitespace-nowrap text-xs text-slate-400">
                          <p>Decided {new Date(request.decided_at).toLocaleString()}</p>
                          {request.decided_by && <p>Admin #{request.decided_by}</p>}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {request.status === 'PENDING' ? (
                        <div className="flex flex-col gap-2">
                          <Button variant="primary" size="sm" icon={Check} onClick={() => openDecision(request, 'APPROVED')}>
                            Approve
                          </Button>
                          <Button variant="secondary" size="sm" icon={X} onClick={() => openDecision(request, 'REJECTED')}>
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Decision recorded</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(decisionRequest)}
        onClose={() => !decisionMutation.isPending && setDecisionRequest(null)}
        title={decisionRequest?.decision === 'APPROVED' ? 'Approve leave request' : 'Reject leave request'}
        description={decisionRequest ? `${decisionRequest.employee_name} · ${decisionRequest.leave_type}` : ''}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!decisionRequest) return;
            decisionMutation.mutate({
              applicationId: decisionRequest.application_id,
              decision: decisionRequest.decision,
              adminRemarks: remarks.trim(),
            });
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Decision remarks
            </span>
            <textarea
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Optional context for the employee"
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setDecisionRequest(null)} disabled={decisionMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={decisionMutation.isPending}>
              Confirm {decisionRequest?.decision === 'APPROVED' ? 'approval' : 'rejection'}
            </Button>
          </div>
        </form>
      </Modal>

      <ProcessingOverlay
        open={decisionMutation.isPending}
        operation="leave.decision"
        tone="admin"
        label={
          decisionRequest?.decision === 'APPROVED'
            ? 'Approving leave request…'
            : 'Recording leave rejection…'
        }
      />
    </div>
  );
}
