import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Pencil, Trash2, ShieldCheck, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { referenceApi } from '../../api/referenceApi';
import { useTheme } from '../../context/ThemeContext';
import { FIELD_LIMITS } from '../../utils/validators';
import { Card, CardContent } from '../../components/ui/Card';
import { SectionLoader } from '../../components/loaders';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';

const PROTECTED_ROLES = ['Admin', 'Employee'];

export default function RolesPage() {
  const { compactTables } = useTheme();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [modalMode, setModalMode] = useState(null); // 'create' | 'edit' | null
  const [selectedRole, setSelectedRole] = useState(null);
  const [deletingRole, setDeletingRole] = useState(null);

  const searchTerm = searchParams.get('q') || '';

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['roles'],
    queryFn: referenceApi.getRoles,
  });

  const roles = useMemo(() => data?.roles || [], [data]);

  const filteredRoles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) => r.role_name.toLowerCase().includes(q) || String(r.role_id).includes(q)
    );
  }, [roles, searchTerm]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: { role_name: '' },
  });

  const openCreateModal = () => {
    setSelectedRole(null);
    reset({ role_name: '' });
    setModalMode('create');
  };

  const openEditModal = (role) => {
    setSelectedRole(role);
    reset({ role_name: role.role_name });
    setModalMode('edit');
  };

  const createMutation = useMutation({
    mutationFn: (payload) => referenceApi.createRole(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Role created successfully');
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      setModalMode(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to create role');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => referenceApi.updateRole(id, payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'Role updated successfully');
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setModalMode(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Failed to update role');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => referenceApi.deleteRole(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Role deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      setDeletingRole(null);
    },
    onError: (err) => {
      toast.error(err?.normalized?.message || 'Unable to delete role');
    },
  });

  const onSubmit = (values) => {
    const cleanName = values.role_name.trim();
    if (modalMode === 'create') {
      createMutation.mutate({ role_name: cleanName });
    } else if (modalMode === 'edit' && selectedRole) {
      updateMutation.mutate({
        id: selectedRole.role_id,
        payload: { role_name: cleanName },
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
            Roles &amp; Access Levels
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Manage employee roles ({roles.length} total). Default Admin and Employee roles are
            system-protected.
          </p>
        </div>

        <Button variant="primary" icon={Plus} onClick={openCreateModal}>
          Add Role
        </Button>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="p-4">
          <div className="max-w-md">
            <Input
              icon={Search}
              type="search"
              placeholder="Search roles by name or ID..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <SectionLoader operation="org.roles" tone="admin" rows={4} />
        ) : isError ? (
          <div className="py-12 px-4 text-center flex flex-col items-center">
            <AlertCircle className="h-8 w-8 text-rose-500 mb-3" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {error?.normalized?.message || 'Failed to load roles'}
            </p>
            <Button variant="primary" size="sm" onClick={() => refetch()} className="mt-4">
              Retry
            </Button>
          </div>
        ) : filteredRoles.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No roles found"
            description="No roles match your current search filter."
            action={
              <Button variant="secondary" size="sm" onClick={() => handleSearchChange('')}>
                Clear Search
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  <th className={cellPadding}>ID</th>
                  <th className={cellPadding}>Role Name</th>
                  <th className={cellPadding}>Type</th>
                  <th className={`${cellPadding} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-sm">
                {filteredRoles.map((role) => {
                  const isProtected = PROTECTED_ROLES.includes(role.role_name);
                  return (
                    <tr
                      key={role.role_id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors"
                    >
                      <td className={`${cellPadding} font-mono text-xs text-zinc-600 dark:text-zinc-300 w-24 tabular-nums`}>
                        #{role.role_id}
                      </td>
                      <td className={`${cellPadding} font-medium text-zinc-900 dark:text-zinc-100`}>
                        {role.role_name}
                      </td>
                      <td className={cellPadding}>
                        {isProtected ? (
                          <Badge variant="solid">System Default</Badge>
                        ) : (
                          <Badge variant="default">Custom</Badge>
                        )}
                      </td>
                      <td className={`${cellPadding} text-right whitespace-nowrap`}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(role)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Edit role"
                            aria-label={`Edit ${role.role_name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isProtected}
                            onClick={() => setDeletingRole(role)}
                            className="rounded-lg p-1.5 text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                            title={
                              isProtected
                                ? 'Default system roles cannot be deleted'
                                : 'Delete role'
                            }
                            aria-label={`Delete ${role.role_name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === 'create' ? 'Add Role' : 'Edit Role'}
        description={
          modalMode === 'create'
            ? 'Create a new custom role.'
            : `Rename role #${selectedRole?.role_id}`
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Role Name"
            placeholder="e.g. Team Lead, HR Specialist"
            required
            autoFocus
            error={errors.role_name?.message}
            {...register('role_name', {
              required: 'Role name is required',
              validate: (v) =>
                v.trim().length >= FIELD_LIMITS.roleName.min ||
                `Role name must be at least ${FIELD_LIMITS.roleName.min} characters`,
              maxLength: {
                value: FIELD_LIMITS.roleName.max,
                message: `Role name cannot exceed ${FIELD_LIMITS.roleName.max} characters`,
              },
            })}
          />

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setModalMode(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSaving}>
              {modalMode === 'create' ? 'Create Role' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deletingRole)}
        onClose={() => setDeletingRole(null)}
        onConfirm={() => deletingRole && deleteMutation.mutate(deletingRole.role_id)}
        title="Delete Role"
        message={
          deletingRole
            ? `Are you sure you want to delete the "${deletingRole.role_name}" role? Roles assigned to employees cannot be deleted.`
            : ''
        }
        confirmLabel="Delete Role"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
