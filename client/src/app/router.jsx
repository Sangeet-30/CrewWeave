import React, { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import AppLayout from '../layouts/AppLayout';
import Skeleton from '../components/ui/Skeleton/Skeleton';

// Reusable suspense loader
const PageSuspense = ({ children }) => (
  <Suspense
    fallback={
      <div style={{ padding: '28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <Skeleton height="36px" width="240px" />
        <Skeleton height="180px" />
        <Skeleton height="260px" />
      </div>
    }
  >
    {children}
  </Suspense>
);

// Lazy Loaded Public Pages
const LandingPage = lazy(() => import('../pages/public/LandingPage/LandingPage'));
const LoginPage = lazy(() => import('../pages/public/Auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/public/Auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('../pages/public/Auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/public/Auth/ResetPasswordPage'));
const OnboardingPage = lazy(() => import('../pages/public/Onboarding/OnboardingPage'));
const JoinWorkspacePage = lazy(() => import('../pages/public/JoinWorkspace/JoinWorkspacePage'));
const NotFoundPage = lazy(() => import('../pages/public/NotFound/NotFoundPage'));

// Lazy Loaded Authenticated Application Pages
const DashboardPage = lazy(() => import('../pages/app/Dashboard/DashboardPage'));
const MyTasksPage = lazy(() => import('../pages/app/MyTasks/MyTasksPage'));
const WorkspacesPage = lazy(() => import('../pages/app/Workspaces/WorkspacesPage'));
const WorkspaceDetailPage = lazy(() => import('../pages/app/Workspaces/WorkspaceDetailPage'));
const ProjectsPage = lazy(() => import('../pages/app/Projects/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('../pages/app/Projects/ProjectDetailPage'));
const KanbanBoardPage = lazy(() => import('../pages/app/Kanban/KanbanBoardPage'));
const CalendarPage = lazy(() => import('../pages/app/Calendar/CalendarPage'));
const MembersPage = lazy(() => import('../pages/app/Members/MembersPage'));
const AnalyticsPage = lazy(() => import('../pages/app/Analytics/AnalyticsPage'));
const NotificationsPage = lazy(() => import('../pages/app/Notifications/NotificationsPage'));
const SettingsPage = lazy(() => import('../pages/app/Settings/SettingsPage'));

export const router = createBrowserRouter([
  // Public Routes
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <PageSuspense><LandingPage /></PageSuspense> },
      { path: 'login', element: <PageSuspense><LoginPage /></PageSuspense> },
      { path: 'register', element: <PageSuspense><RegisterPage /></PageSuspense> },
      { path: 'forgot-password', element: <PageSuspense><ForgotPasswordPage /></PageSuspense> },
      { path: 'reset-password/:token', element: <PageSuspense><ResetPasswordPage /></PageSuspense> },
      { path: 'join/:token', element: <PageSuspense><JoinWorkspacePage /></PageSuspense> },
    ],
  },
  // Onboarding Guided Route
  {
    path: '/onboarding',
    element: <PageSuspense><OnboardingPage /></PageSuspense>,
  },
  // Authenticated Application Routes (/app/*)
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/app/dashboard" replace /> },
      { path: 'dashboard', element: <PageSuspense><DashboardPage /></PageSuspense> },
      { path: 'my-tasks', element: <PageSuspense><MyTasksPage /></PageSuspense> },
      { path: 'workspaces', element: <PageSuspense><WorkspacesPage /></PageSuspense> },
      { path: 'workspaces/:workspaceId', element: <PageSuspense><WorkspaceDetailPage /></PageSuspense> },
      { path: 'projects', element: <PageSuspense><ProjectsPage /></PageSuspense> },
      { path: 'projects/:projectId', element: <PageSuspense><ProjectDetailPage /></PageSuspense> },
      { path: 'projects/:projectId/board', element: <PageSuspense><KanbanBoardPage /></PageSuspense> },
      { path: 'calendar', element: <PageSuspense><CalendarPage /></PageSuspense> },
      { path: 'members', element: <PageSuspense><MembersPage /></PageSuspense> },
      { path: 'analytics', element: <PageSuspense><AnalyticsPage /></PageSuspense> },
      { path: 'notifications', element: <PageSuspense><NotificationsPage /></PageSuspense> },
      { path: 'settings', element: <PageSuspense><SettingsPage /></PageSuspense> },
    ],
  },
  // 404 Catch-All
  {
    path: '*',
    element: <PageSuspense><NotFoundPage /></PageSuspense>,
  },
]);

export default router;
