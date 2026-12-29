import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  Sun,
  Moon,
  User,
  Settings,
  LogOut,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import Badge from '../ui/Badge';
import UserAvatar from '../ui/UserAvatar';

const ROUTE_META = {
  '/dashboard': { title: 'Dashboard', crumbs: ['Portal', 'Dashboard'] },
  '/profile': { title: 'Profile', crumbs: ['Portal', 'Profile'] },
  '/tasks': { title: 'My Tasks', crumbs: ['Portal', 'My Tasks'] },
  '/attendance': { title: 'Attendance Management', crumbs: ['Portal', 'Attendance Management'] },
  '/leaves': { title: 'Leave Management', crumbs: ['Portal', 'Leave Management'] },
  '/shifts': { title: 'My Shifts', crumbs: ['Portal', 'My Shifts'] },
  '/training': { title: 'My Training', crumbs: ['Portal', 'My Training'] },
  '/helpdesk': { title: 'Helpdesk', crumbs: ['Portal', 'Helpdesk'] },
  '/settings': { title: 'Settings', crumbs: ['Portal', 'Settings'] },
  '/admin/dashboard': { title: 'Admin Overview', crumbs: ['Administration', 'Overview'] },
  '/admin/employees': { title: 'Employee Management', crumbs: ['Administration', 'Employees'] },
  '/admin/projects': { title: 'Project Management', crumbs: ['Administration', 'Projects'] },
  '/admin/tasks': { title: 'Task Management', crumbs: ['Administration', 'Tasks'] },
  '/admin/attendance': { title: 'Attendance Management', crumbs: ['Administration', 'Attendance'] },
  '/admin/leaves': { title: 'Leave Approval', crumbs: ['Administration', 'Leave Approval'] },
  '/admin/departments': { title: 'Departments', crumbs: ['Administration', 'Departments'] },
  '/admin/roles': { title: 'Roles', crumbs: ['Administration', 'Roles'] },
  '/admin/payroll': { title: 'Payroll Management', crumbs: ['Administration', 'Payroll'] },
  '/admin/notifications': { title: 'Notifications', crumbs: ['Administration', 'Notifications'] },
  '/admin/shifts': { title: 'Shift Management', crumbs: ['Administration', 'Shifts'] },
  '/admin/training': { title: 'Training & Skills', crumbs: ['Administration', 'Training'] },
  '/admin/helpdesk': { title: 'Helpdesk Queue', crumbs: ['Administration', 'Helpdesk'] },
  '/admin/suggestions': { title: 'Suggestions Review', crumbs: ['Administration', 'Suggestions'] },
  '/admin/reports': { title: 'Reports & Analytics', crumbs: ['Administration', 'Reports'] },
};

export default function Topbar({
  onOpenMobileMenu,
  mobileMenuButtonRef,
  onLogout,
  loggingOut,
}) {
  const { user, isAdmin } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);
  const menuPanelRef = useRef(null);
  const initialMenuKeyRef = useRef('ArrowDown');

  const meta = ROUTE_META[location.pathname] || {
    title: 'Employee Portal',
    crumbs: ['Portal'],
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (menuOpen) {
      const target =
        initialMenuKeyRef.current === 'ArrowUp'
          ? menuPanelRef.current?.querySelector('[role="menuitem"]:last-child')
          : menuPanelRef.current?.querySelector('[role="menuitem"]');
      target?.focus();
      initialMenuKeyRef.current = 'ArrowDown';
    }
  }, [menuOpen]);

  return (
    <header className="portal-topbar sticky top-3 z-30 mx-4 mt-3 sm:mx-6 lg:mx-8 h-16 rounded-2xl border transition-colors duration-200">
      <div className="flex h-full items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
        {/* Left: Mobile drawer trigger + Breadcrumb & Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            ref={mobileMenuButtonRef}
            onClick={onOpenMobileMenu}
            className="lg:hidden rounded-full p-2 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              {meta.crumbs.map((crumb, index) => (
                <span key={crumb} className="flex items-center gap-1">
                  {index > 0 && <ChevronRight className="h-3 w-3" />}
                  <span
                    className={
                      index === meta.crumbs.length - 1
                        ? 'text-neutral-800 dark:text-neutral-200 font-semibold'
                        : ''
                    }
                  >
                    {crumb}
                  </span>
                </span>
              ))}
            </div>
            <h1 className="text-[15px] sm:text-lg font-semibold tracking-tight text-neutral-950 dark:text-white truncate">
              {meta.title}
            </h1>
          </div>
        </div>

        {/* Right: Theme Switcher + User Account Menu */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9.5 w-9.5 items-center justify-center rounded-full border border-[var(--portal-line)] bg-[var(--portal-surface)] text-neutral-700 dark:text-neutral-200 hover:bg-[var(--portal-surface-soft)] transition-colors cursor-pointer shadow-xs"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              ref={menuButtonRef}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-full border border-[var(--portal-line)] bg-[var(--portal-surface)] pl-1.5 pr-3 py-1 hover:bg-[var(--portal-surface-soft)] transition-colors cursor-pointer shadow-xs"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-controls="account-menu"
              aria-label={`Account menu for ${user?.full_name || 'Employee'}`}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  initialMenuKeyRef.current = event.key;
                  setMenuOpen(true);
                }
              }}
            >
              <UserAvatar user={user} sizeClass="h-7 w-7 text-xs" />
              <div className="hidden sm:block text-left max-w-[150px]">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user?.full_name || 'Employee'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {user?.role || 'Employee'}
                </p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 hidden sm:block" />
            </button>

            {menuOpen && (
              <div
                id="account-menu"
                ref={menuPanelRef}
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-surface)] shadow-xl py-2 z-50 animate-modal-enter"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    setMenuOpen(false);
                    menuButtonRef.current?.focus();
                    return;
                  }
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    const items = [...menuPanelRef.current.querySelectorAll('[role="menuitem"]')];
                    const current = items.indexOf(document.activeElement);
                    const direction = event.key === 'ArrowDown' ? 1 : -1;
                    const next = current < 0
                      ? (direction > 0 ? 0 : items.length - 1)
                      : (current + direction + items.length) % items.length;
                    items[next]?.focus();
                  } else if (event.key === 'Home' || event.key === 'End') {
                    event.preventDefault();
                    const items = menuPanelRef.current.querySelectorAll('[role="menuitem"]');
                    (event.key === 'Home' ? items[0] : items[items.length - 1])?.focus();
                  }
                }}
              >
                <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {user?.full_name}
                    </p>
                    <Badge variant={isAdmin ? 'admin' : 'info'}>
                      {user?.role || 'Employee'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    {user?.email}
                  </p>
                </div>

                <div className="py-1.5 px-1.5 space-y-0.5">
                  <Link
                    to="/profile"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <User className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    Profile
                  </Link>
                  <Link
                    to="/settings"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    Settings
                  </Link>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5 px-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loggingOut}
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    {loggingOut ? 'Signing out...' : 'Sign out'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
