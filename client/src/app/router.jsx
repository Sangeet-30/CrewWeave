import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import AppLayout from '../layouts/AppLayout';

// Public Pages
import LandingPage from '../pages/public/LandingPage/LandingPage';
import LoginPage from '../pages/public/Auth/LoginPage';
import RegisterPage from '../pages/public/Auth/RegisterPage';
import ForgotPasswordPage from '../pages/public/Auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/public/Auth/ResetPasswordPage';
import OnboardingPage from '../pages/public/Onboarding/OnboardingPage';
import JoinWorkspacePage from '../pages/public/JoinWorkspace/JoinWorkspacePage';
import NotFoundPage from '../pages/public/NotFound/NotFoundPage';

// Authenticated Application Pages
import DashboardPage from '../pages/app/Dashboard/DashboardPage';
import MyTasksPage from '../pages/app/MyTasks/MyTasksPage';
import WorkspacesPage from '../pages/app/Workspaces/WorkspacesPage';
import WorkspaceDetailPage from '../pages/app/Workspaces/WorkspaceDetailPage';
import ProjectsPage from '../pages/app/Projects/ProjectsPage';
import ProjectDetailPage from '../pages/app/Projects/ProjectDetailPage';
import KanbanBoardPage from '../pages/app/Kanban/KanbanBoardPage';
import CalendarPage from '../pages/app/Calendar/CalendarPage';
import MembersPage from '../pages/app/Members/MembersPage';
import AnalyticsPage from '../pages/app/Analytics/AnalyticsPage';
import NotificationsPage from '../pages/app/Notifications/NotificationsPage';
import SettingsPage from '../pages/app/Settings/SettingsPage';

export const router = createBrowserRouter([
  // Public Routes
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password/:token', element: <ResetPasswordPage /> },
      { path: 'join/:token', element: <JoinWorkspacePage /> },
    ],
  },
  // Onboarding Guided Route
  {
    path: '/onboarding',
    element: <OnboardingPage />,
  },
  // Authenticated Application Routes (/app/*)
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/app/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'my-tasks', element: <MyTasksPage /> },
      { path: 'workspaces', element: <WorkspacesPage /> },
      { path: 'workspaces/:workspaceId', element: <WorkspaceDetailPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/:projectId', element: <ProjectDetailPage /> },
      { path: 'projects/:projectId/board', element: <KanbanBoardPage /> },
      { path: 'calendar', element: <CalendarPage /> },
      { path: 'members', element: <MembersPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
  // 404 Catch-All
  {
    path: '*',
    element: <NotFoundPage />,
  },
]);

export default router;
