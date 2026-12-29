import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Pencil, Trash2, Building2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { referenceApi } from '../../api/referenceApi';
import { useTheme } from '../../context/ThemeContext';
import { FIELD_LIMITS } from '../../utils/validators';
import { Card, CardContent } from '../../components/ui/Card';
import { SectionLoader } from '../../components/loaders';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';

export default function DepartmentsPage() {
  const { compactTables } = useTheme();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modalMode, setModalMode] = useState(null); // 'create' | 'edit' | null
  const [selectedDept, setSelectedDept] = useState(null);
  const [deletingDept, setDeletingDept] = useState(null);

  const searchTerm = searchParams.get('q') || '';

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['departments'],
    queryFn: referenceApi.getDepartments,
  });

  const departments = useMemo(() => data?.departments || [], [data]);

  const filteredDepartments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (d) =>
        d.department_name.toLowerCase().includes(q) ||
        String(d.department_id).includes(q)
    );
  }, [departments, searchTerm]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: { department_name: '' },
  });

  const openCreateModal = () => {
    setSelectedDept(null);
    reset({ department_name: '' });
    setModalMode('create');
  };

  const openEditModal = (dept) => {
    setSelectedDept(dept);
    reset({ department_name: dept.department_name });
    setModalMode('edit');
  };

  const createMutation = useMutation({
    mutationFn: (payload) => referenceApi.createDepartment(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Department created successfully');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      setModalMode(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to create department');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => referenceApi.updateDepartment(id, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Department updated successfully');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      setModalMode(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update department');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => referenceApi.deleteDepartment(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Department deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      setDeletingDept(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to delete department');
    },
  });

  const onSubmit = (values) => {
    const cleanName = values.department_name.trim();
    if (modalMode === 'create') {
      createMutation.mutate({ department_name: cleanName });
    } else if (modalMode === 'edit' && selectedDept) {
      updateMutation.mutate({
        id: selectedDept.department_id,
        payload: { department_name: cleanName },
      });
    }
  };

  const handleSearchChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const cellPadding = compactTables ? 'py-2.5 px-4' : 'py-3.5 px-5';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Departments
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Create, rename, and organize company departments ({departments.length} total).
          </p>
        </div>

        <Button variant="primary" icon={Plus} onClick={openCreateModal}>
          Add Department
        </Button>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="p-4">
          <div className="max-w-md">
            <Input
              icon={Search}
              type="search"
              placeholder="Search departments by name or ID..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <SectionLoader operation="org.departments" tone="admin" rows={4} />
        ) : isError ? (
          <div className="py-12 px-4 text-center flex flex-col items-center">
            <AlertCircle className="h-8 w-8 text-rose-500 mb-3" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {error?.normalized?.message || 'Failed to load departments'}
            </p>
            <Button variant="primary" size="sm" onClick={() => refetch()} className="mt-4">
              Retry
            </Button>
          </div>
        ) : filteredDepartments.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No departments found"
            description={
              departments.length === 0
                ? 'Add your first department to start organizing employees.'
                : 'No departments match your current search filter.'
            }
            action={
              departments.length === 0 ? (
                <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                  Add Department
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => handleSearchChange('')}>
                  Clear Search
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  <th className={cellPadding}>ID</th>
                  <th className={cellPadding}>Department Name</th>
                  <th className={`${cellPadding} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-sm">
                {filteredDepartments.map((dept) => (
                  <tr
                    key={dept.department_id}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors"
                  >
                    <td className={`${cellPadding} font-mono text-xs text-zinc-600 dark:text-zinc-300 w-24 tabular-nums`}>
                      #{dept.department_id}
                    </td>
                    <td className={`${cellPadding} font-medium text-zinc-900 dark:text-zinc-100`}>
                      {dept.department_name}
                    </td>
                    <td className={`${cellPadding} text-right whitespace-nowrap`}>
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(dept)}
                          className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          title="Edit department"
                          aria-label={`Edit ${dept.department_name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingDept(dept)}
                          className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                          title="Delete department"
                          aria-label={`Delete ${dept.department_name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Add Department' : 'Edit Department'}
        description={
          modalMode === 'create'
            ? 'Create a new organizational department.'
            : `Rename department #${selectedDept?.department_id}`
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Department Name"
            placeholder="e.g. Engineering, People Operations"
            required
            autoFocus
            error={errors.department_name?.message}
            {...register('department_name', {
              required: 'Department name is required',
              validate: (v) =>
                v.trim().length >= FIELD_LIMITS.departmentName.min ||
                `Department name must be at least ${FIELD_LIMITS.departmentName.min} characters`,
              maxLength: {
                value: FIELD_LIMITS.departmentName.max,
                message: `Department name cannot exceed ${FIELD_LIMITS.departmentName.max} characters`,
              },
            })}
          />

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setModalMode(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSaving}>
              {modalMode === 'create' ? 'Create Department' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deletingDept)}
        onClose={() => setDeletingDept(null)}
        onConfirm={() => deletingDept && deleteMutation.mutate(deletingDept.department_id)}
        title="Delete Department"
        message={
          deletingDept
            ? `Are you sure you want to delete "${deletingDept.department_name}"? Departments currently assigned to employees cannot be deleted.`
            : ''
        }
        confirmLabel="Delete Department"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
