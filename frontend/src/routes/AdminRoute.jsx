import { Link, Outlet } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';

export default function AdminRoute() {
  const { isAdmin, isInitializing } = useAuth();

  if (isInitializing) {
    return null;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
            HTTP 403 · Access Restricted
          </p>
          <h2 className="mt-2 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            Administrator Access Required
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Your account has the standard Employee role and does not have permission to view or
            manage organization-wide administrative records.
          </p>
          <div className="mt-6 flex justify-center">
            <Link to="/dashboard">
              <Button variant="primary" icon={ArrowLeft}>
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
