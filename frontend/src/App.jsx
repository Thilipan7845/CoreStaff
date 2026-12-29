import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './routes/ProtectedRoute';
import AdminRoute from './routes/AdminRoute';
import AppShell from './components/layout/AppShell';
import { PageLoader } from './components/loaders';

const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const AdminRegisterPage = lazy(() => import('./pages/auth/AdminRegisterPage'));
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'));
const MyTasksPage = lazy(() => import('./pages/tasks/MyTasksPage'));
const AttendancePage = lazy(() => import('./pages/attendance/AttendancePage'));
const LeavePage = lazy(() => import('./pages/leave/LeavePage'));
const MyShiftsPage = lazy(() => import('./pages/shifts/MyShiftsPage'));
const MyTrainingPage = lazy(() => import('./pages/training/MyTrainingPage'));
const HelpdeskPage = lazy(() => import('./pages/helpdesk/HelpdeskPage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const EmployeesPage = lazy(() => import('./pages/admin/EmployeesPage'));
const DepartmentsPage = lazy(() => import('./pages/admin/DepartmentsPage'));
const RolesPage = lazy(() => import('./pages/admin/RolesPage'));
const PayrollReportsPage = lazy(() => import('./pages/admin/PayrollReportsPage'));
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminProjectsPage = lazy(() => import('./pages/admin/AdminProjectsPage'));
const AdminTasksPage = lazy(() => import('./pages/admin/AdminTasksPage'));
const AdminAttendancePage = lazy(() => import('./pages/admin/AdminAttendancePage'));
const AdminLeavePage = lazy(() => import('./pages/admin/AdminLeavePage'));
const AdminNotificationsPage = lazy(() => import('./pages/admin/AdminNotificationsPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminHelpdeskPage = lazy(() => import('./pages/admin/AdminHelpdeskPage'));
const AdminShiftsPage = lazy(() => import('./pages/admin/AdminShiftsPage'));
const AdminTrainingPage = lazy(() => import('./pages/admin/AdminTrainingPage'));
const AdminSuggestionsPage = lazy(() => import('./pages/admin/AdminSuggestionsPage'));

export default function App() {
  return (
    <Suspense
      fallback={
        <PageLoader
          fullScreen
          operation="page.transition"
          label="Loading CoreStaff Portal…"
          sublabel="Preparing workspace"
        />
      }
    >
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login/admin" element={<LoginPage adminOnly />} />
        <Route path="/admin/login" element={<LoginPage adminOnly />} />
        <Route path="/admin/register" element={<AdminRegisterPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/tasks" element={<MyTasksPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/leaves" element={<LeavePage />} />
            <Route path="/shifts" element={<MyShiftsPage />} />
            <Route path="/training" element={<MyTrainingPage />} />
            <Route path="/helpdesk" element={<HelpdeskPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="/admin/dashboard" element={<AdminOverviewPage />} />
              <Route path="/admin/employees" element={<EmployeesPage />} />
              <Route path="/admin/projects" element={<AdminProjectsPage />} />
              <Route path="/admin/tasks" element={<AdminTasksPage />} />
              <Route path="/admin/attendance" element={<AdminAttendancePage />} />
              <Route path="/admin/leaves" element={<AdminLeavePage />} />
              <Route path="/admin/departments" element={<DepartmentsPage />} />
              <Route path="/admin/roles" element={<RolesPage />} />
              <Route path="/admin/payroll" element={<PayrollReportsPage />} />
              <Route path="/admin/notifications" element={<AdminNotificationsPage />} />
              <Route path="/admin/reports" element={<AdminReportsPage />} />
              <Route path="/admin/helpdesk" element={<AdminHelpdeskPage />} />
              <Route path="/admin/shifts" element={<AdminShiftsPage />} />
              <Route path="/admin/training" element={<AdminTrainingPage />} />
              <Route path="/admin/suggestions" element={<AdminSuggestionsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
