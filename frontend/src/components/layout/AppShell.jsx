import { useRef, useState } from 'react';
import { Suspense } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import ConfirmDialog from '../ui/ConfirmDialog';
import DailyWorkReportModal from '../DailyWorkReportModal';
import { PageLoader } from '../loaders';

export default function AppShell() {
  const { logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const mobileMenuButtonRef = useRef(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [dailyReportOpen, setDailyReportOpen] = useState(false);

  const handleLogout = () => {
    if (isAdmin) {
      setLogoutConfirmOpen(true);
    } else {
      setDailyReportOpen(true);
    }
  };

  const confirmLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    const loginAfterLogout = isAdmin ? '/login/admin' : '/login';
    try {
      await logout();
      setLogoutConfirmOpen(false);
      toast.success('Signed out and session closed');
      navigate(loginAfterLogout, { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    mobileMenuButtonRef.current?.focus();
  };

  const submitReportAndLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    const loginAfterLogout = '/login';
    try {
      await logout();
      setDailyReportOpen(false);
      toast.success('Daily Work Report submitted. Signed out successfully.');
      navigate(loginAfterLogout, { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      className={`portal-app-shell ${isAdmin ? 'portal-admin-shell' : 'portal-employee-shell'} min-h-screen flex text-slate-900 dark:text-slate-100 transition-colors duration-200`}
      data-portal={isAdmin ? 'admin' : 'employee'}
    >
      <a
        href="#main-content"
        className="fixed left-4 top-2 z-[60] -translate-y-20 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-900 shadow-lg transition-transform focus:translate-y-0 dark:bg-slate-900 dark:text-blue-100"
      >
        Skip to content
      </a>
      <Sidebar
        isAdmin={isAdmin}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={closeMobileMenu}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <div
        className={`flex-1 flex flex-col min-w-0 ${
          isAdmin
            ? 'portal-admin-workspace-sheet lg:my-3 lg:mr-3 lg:rounded-[28px] lg:overflow-hidden lg:shadow-2xl'
            : ''
        }`}
      >
        <Topbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          mobileMenuButtonRef={mobileMenuButtonRef}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />
        <main
          id="main-content"
          key={location.pathname}
          tabIndex={-1}
          className={`portal-content animate-page-enter flex-1 px-4 py-6 sm:px-6 lg:px-8 w-full mx-auto ${
            isAdmin ? 'portal-admin-content' : 'portal-employee-content'
          }`}
        >
          <Suspense
            fallback={
              <PageLoader
                operation="page.transition"
                tone={isAdmin ? 'admin' : 'employee'}
              />
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
      <ConfirmDialog
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
        title="Sign out?"
        message="This will close your active attendance session and record your check-out."
        confirmLabel="Sign out"
        loading={loggingOut}
      />
      {!isAdmin && (
        <DailyWorkReportModal
          isOpen={dailyReportOpen}
          onClose={() => setDailyReportOpen(false)}
          onSubmitted={submitReportAndLogout}
          loggingOut={loggingOut}
        />
      )}
    </div>
  );
}
