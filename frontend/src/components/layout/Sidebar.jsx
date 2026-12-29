import { NavLink } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  UserCircle,
  CalendarCheck2,
  ClipboardList,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
  Users,
  Building2,
  ShieldCheck,
  WalletCards,
  Bell,
  BarChart3,
  ClipboardCheck,
  CalendarDays,
  LayoutGrid,
  CheckSquare,
  LifeBuoy,
  Clock,
  GraduationCap,
  MessageSquare,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import UserAvatar from '../ui/UserAvatar';
import CoreStaffLogo from '../brand/CoreStaffLogo';

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/profile', label: 'Profile', icon: UserCircle },
  { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
  { to: '/attendance', label: 'Attendance Management', icon: CalendarCheck2 },
  { to: '/leaves', label: 'Leave Management', icon: ClipboardList },
  { to: '/shifts', label: 'My Shifts', icon: Clock },
  { to: '/training', label: 'My Training', icon: GraduationCap },
  { to: '/helpdesk', label: 'Helpdesk', icon: LifeBuoy },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Overview', icon: LayoutGrid },
  { to: '/admin/employees', label: 'Employees', icon: Users },
  { to: '/admin/projects', label: 'Projects', icon: ClipboardList },
  { to: '/admin/tasks', label: 'Task Management', icon: CheckSquare },
  { to: '/admin/attendance', label: 'Attendance', icon: CalendarDays },
  { to: '/admin/leaves', label: 'Leave Approval', icon: ClipboardCheck },
  { to: '/admin/payroll', label: 'Payroll', icon: WalletCards },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/shifts', label: 'Shift Management', icon: Clock },
  { to: '/admin/training', label: 'Training', icon: GraduationCap },
  { to: '/admin/helpdesk', label: 'Helpdesk', icon: LifeBuoy },
  { to: '/admin/suggestions', label: 'Suggestions', icon: MessageSquare },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
];

export default function Sidebar({
  collapsed,
  isAdmin,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
  loggingOut,
}) {
  const mobileDialogRef = useRef(null);
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    if (mobileOpen) {
      mobileDialogRef.current
        ?.querySelector('button[aria-label="Close navigation menu"]')
        ?.focus();
    }
  }, [mobileOpen]);

  const renderNavItem = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={onCloseMobile}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          `group flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[var(--portal-accent)] ${
            isActive
              ? 'portal-nav-active'
              : 'text-[#c2c8d8] hover:bg-white/10 hover:text-white'
          } ${collapsed ? 'justify-center px-2.5' : ''}`
        }
      >
        <Icon className="h-4.5 w-4.5 shrink-0 transition-transform duration-150 group-hover:scale-105" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </NavLink>
    );
  };

  const sidebarContent = (isMobile = false) => (
    <div
      className={`portal-sidebar-surface flex h-full flex-col border transition-colors duration-200 ${
        isMobile ? 'rounded-r-3xl' : 'rounded-[26px]'
      }`}
    >
      {/* Brand header */}
      <div
        className={`flex h-16 items-center border-b border-white/8 px-4 ${
          collapsed && !isMobile ? 'justify-center' : 'justify-between'
        }`}
      >
        {(!collapsed || isMobile) ? (
          <CoreStaffLogo
            variant="full"
            size="md"
            surface="dark"
            subtitle={isAdmin ? 'Admin Command' : 'Employee Portal'}
          />
        ) : (
          <CoreStaffLogo variant="mark" size="sm" />
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          !collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-controls="primary-navigation"
              className="hidden lg:flex rounded-lg p-1.5 text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed on desktop */}
      {collapsed && !isMobile && (
        <div className="hidden lg:flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded="false"
            aria-controls="primary-navigation"
            className="rounded-lg p-1.5 text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Employee portal navigation */}
      <nav
        id="primary-navigation"
        className="flex-1 overflow-y-auto px-3 py-5 space-y-1.5"
        aria-label="Primary navigation"
      >
        {(!collapsed || isMobile) && (
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-300/90">
            {isAdmin ? 'Command center' : 'Your workspace'}
          </p>
        )}
        {(isAdmin ? ADMIN_NAV : PRIMARY_NAV).map(renderNavItem)}
        {isAdmin && (
          <>
            {(!collapsed || isMobile) && (
              <p className="mt-4 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-300/90">
                Organization
              </p>
            )}
            {[
              { to: '/admin/departments', label: 'Departments', icon: Building2 },
              { to: '/admin/roles', label: 'Roles & access', icon: ShieldCheck },
              { to: '/settings', label: 'Settings', icon: Settings },
            ].map(renderNavItem)}
          </>
        )}
      </nav>

      {/* Portal-specific Footer Card + Logout */}
      <div className="border-t border-white/8 p-3 space-y-2.5">
        {(!collapsed || isMobile) && (
          isAdmin ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-3 py-2">
                <div className="relative shrink-0">
                  <UserAvatar
                    user={user}
                    sizeClass="h-8 w-8 text-xs"
                    className="!bg-[var(--portal-accent)] !text-[var(--portal-accent-ink)]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--portal-sidebar)] bg-emerald-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">
                    {user?.full_name || 'Administrator'}
                  </p>
                  <p className="truncate text-xs font-medium text-emerald-400">Active</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => isDark && toggleTheme()}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    !isDark
                      ? 'bg-[var(--portal-accent)] text-[var(--portal-accent-ink)]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => !isDark && toggleTheme()}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-[var(--portal-accent)] text-[var(--portal-accent-ink)]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  Dark
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--portal-accent)] p-3.5 text-[var(--portal-accent-ink)] shadow-md dark:bg-[#232822] dark:text-[#e6efd8] dark:border dark:border-[#a3c962]/25">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider dark:text-[#a3c962]">
                  <Sparkles className="h-3 w-3" />
                  Active Session
                </span>
                <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-[#a3c962]" />
              </div>
              <p className="mt-1 truncate text-sm font-semibold">
                {user?.full_name || 'Employee'}
              </p>
              <p className="truncate text-xs opacity-90">
                {user?.department || 'CoreStaff Workspace'}
              </p>
            </div>
          )
        )}

        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          title={collapsed && !isMobile ? 'Logout' : undefined}
          className={`w-full flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium text-neutral-300 hover:bg-rose-500/15 hover:text-rose-300 transition-colors disabled:opacity-50 cursor-pointer ${
            collapsed && !isMobile ? 'justify-center px-2.5' : ''
          }`}
        >
          <LogOut className="h-4.5 w-4.5 shrink-0" />
          {(!collapsed || isMobile) && (
            <span>{loggingOut ? 'Signing out...' : 'Logout'}</span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop floating sidebar */}
      <aside
        className={`hidden lg:block shrink-0 p-3 pr-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[88px]' : 'w-[268px]'
        }`}
      >
        <div className="sticky top-3 h-[calc(100vh-1.5rem)]">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            className="relative w-72 max-w-[82vw] h-full z-10 shadow-2xl"
            ref={mobileDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Primary navigation"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                onCloseMobile();
                return;
              }
              if (event.key === 'Tab') {
                const focusable = mobileDialogRef.current?.querySelectorAll(
                  'a[href], button:not([disabled])'
                );
                if (!focusable?.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
