import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import authReducer from '../features/auth/authSlice';
import themeReducer from '../features/theme/themeSlice';
import uiReducer from '../features/ui/uiSlice';
import { api } from '../services/api';

import LandingPage from '../pages/public/LandingPage/LandingPage';
import LoginPage from '../pages/public/Auth/LoginPage';
import RegisterPage from '../pages/public/Auth/RegisterPage';
import ForgotPasswordPage from '../pages/public/Auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/public/Auth/ResetPasswordPage';
import OnboardingPage from '../pages/public/Onboarding/OnboardingPage';
import DashboardPage from '../pages/app/Dashboard/DashboardPage';
import ProjectsPage from '../pages/app/Projects/ProjectsPage';
import MyTasksPage from '../pages/app/MyTasks/MyTasksPage';
import CalendarPage from '../pages/app/Calendar/CalendarPage';
import MembersPage from '../pages/app/Members/MembersPage';
import AnalyticsPage from '../pages/app/Analytics/AnalyticsPage';
import WorkspacesPage from '../pages/app/Workspaces/WorkspacesPage';
import NotificationsPage from '../pages/app/Notifications/NotificationsPage';
import SettingsPage from '../pages/app/Settings/SettingsPage';
import ProjectDetailPage from '../pages/app/Projects/ProjectDetailPage';
import KanbanBoardPage from '../pages/app/Kanban/KanbanBoardPage';
import WorkspaceDetailPage from '../pages/app/Workspaces/WorkspaceDetailPage';
import Topbar from '../components/navigation/Topbar/Topbar';
import Sidebar from '../components/navigation/Sidebar/Sidebar';
import TaskDetailDrawer from '../components/tasks/TaskDetailDrawer/TaskDetailDrawer';
import CreateTaskModal from '../components/modals/CreateTaskModal/CreateTaskModal';
import CreateProjectModal from '../components/modals/CreateProjectModal/CreateProjectModal';
import SearchModal from '../components/modals/SearchModal/SearchModal';

vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div style={{ width: 600, height: 300 }}>{children}</div>,
  };
});

vi.mock('../services/api', async () => {
  const actual = await vi.importActual('../services/api');
  const noopMut = () => [vi.fn(() => ({ unwrap: () => Promise.resolve({ success: true }) })), { isLoading: false }];

  const workspacesRes = {
    data: { success: true, data: [{ _id: 'ws_1', name: 'CrewWeave HQ', role: 'Owner' }] },
    isLoading: false,
  };
  const workspaceRes = {
    data: { success: true, data: { _id: 'ws_1', name: 'CrewWeave HQ', currentUserRole: 'Owner' } },
    isLoading: false,
  };
  const dashboardRes = {
    data: {
      success: true,
      data: {
        summary: { totalProjects: 2, activeProjects: 1, totalTasks: 4, completedTasks: 1, overdueTasks: 0, myTasksCount: 2, completionRate: 25 },
        weeklyCompletion: [{ _id: '2026-W47', completed: 1 }],
        statusDistribution: [{ name: 'To Do', status: 'todo', value: 2 }, { name: 'Completed', status: 'completed', value: 1 }],
        upcomingDeadlines: [],
        teamWorkload: [{ _id: 'u_1', name: 'Alex Rivera', pendingTasks: 1, completedTasks: 1 }],
        recentActivity: [],
      },
    },
    isLoading: false,
  };
  const projectsRes = {
    data: {
      success: true,
      data: [
        {
          _id: 'p_1',
          name: 'CrewWeave Web Platform',
          status: 'in_progress',
          priority: 'high',
          progress: 50,
          totalTasks: 2,
          completedTasks: 1,
          owner: { _id: 'u_1', name: 'Alex Rivera' },
          managers: [],
          members: [],
        },
      ],
    },
    isLoading: false,
  };
  const projectRes = {
    data: {
      success: true,
      data: {
        _id: 'p_1',
        workspace: 'ws_1',
        name: 'CrewWeave Web Platform',
        status: 'in_progress',
        priority: 'high',
        owner: { _id: 'u_1', name: 'Alex Rivera' },
        managers: [],
        members: [],
        stats: { total: 1, todo: 1, inProgress: 0, inReview: 0, completed: 0 },
      },
    },
    isLoading: false,
  };
  const tasksRes = {
    data: {
      success: true,
      data: [
        {
          _id: 't_1',
          title: 'Sample Task',
          status: 'todo',
          priority: 'high',
          dueDate: new Date(Date.now() + 86400000).toISOString(),
          project: { _id: 'p_1', name: 'CrewWeave Web Platform', status: 'in_progress' },
          assignee: { _id: 'u_1', name: 'Alex Rivera' },
          reporter: { _id: 'u_1', name: 'Alex Rivera' },
        },
      ],
    },
    isLoading: false,
  };
  const taskRes = {
    data: {
      success: true,
      data: {
        _id: 't_1',
        title: 'Sample Task',
        status: 'todo',
        priority: 'high',
        project: { _id: 'p_1', name: 'CrewWeave Web Platform', status: 'in_progress' },
        assignee: { _id: 'u_1', name: 'Alex Rivera' },
        reporter: { _id: 'u_1', name: 'Alex Rivera' },
        labels: [],
        attachments: [],
        comments: [],
        dependencies: [],
      },
    },
    isLoading: false,
  };
  const membersRes = {
    data: {
      success: true,
      data: [{ _id: 'm_1', role: 'Owner', user: { _id: 'u_1', name: 'Alex Rivera', email: 'alex@crewweave.io' } }],
    },
    isLoading: false,
  };
  const emptyListRes = {
    data: { success: true, data: [] },
    isLoading: false,
  };
  const analyticsRes = {
    data: {
      success: true,
      data: {
        totalTasks: 4,
        completedTasks: 1,
        pendingTasks: 3,
        completionRate: 25,
        monthlyProductivity: [{ _id: '2026-11', created: 4, completed: 1 }],
        statusBreakdown: [{ status: 'todo', count: 2 }, { status: 'completed', count: 1 }],
        priorityBreakdown: [{ priority: 'high', count: 2 }],
        teamWorkload: [{ name: 'Alex Rivera', pendingTasks: 1, completedTasks: 1 }],
        projectDelivery: [{ name: 'CrewWeave Web Platform', totalTasks: 4, completedTasks: 1 }],
      },
    },
    isLoading: false,
  };
  const notificationsRes = {
    data: { success: true, data: { notifications: [], unreadCount: 0, totalUnread: 0 } },
    isLoading: false,
  };

  return {
    ...actual,
    useLoginMutation: noopMut,
    useRegisterMutation: noopMut,
    useForgotPasswordMutation: noopMut,
    useResetPasswordMutation: noopMut,
    useUpdateProfileMutation: noopMut,
    useUpdatePasswordMutation: noopMut,
    useCompleteOnboardingMutation: noopMut,
    useDeleteAccountMutation: noopMut,
    useCreateWorkspaceMutation: noopMut,
    useUpdateWorkspaceMutation: noopMut,
    useDeleteWorkspaceMutation: noopMut,
    useCreateProjectMutation: noopMut,
    useUpdateProjectMutation: noopMut,
    useDeleteProjectMutation: noopMut,
    useCreateTaskMutation: noopMut,
    useUpdateTaskMutation: noopMut,
    useDeleteTaskMutation: noopMut,
    useMoveTaskMutation: noopMut,
    useInviteMemberMutation: noopMut,
    useUpdateMemberRoleMutation: noopMut,
    useRemoveMemberMutation: noopMut,
    useRevokeInvitationMutation: noopMut,
    useResendInvitationMutation: noopMut,
    useAcceptInvitationByIdMutation: noopMut,
    useRejectInvitationByIdMutation: noopMut,
    useMarkNotificationAsReadMutation: noopMut,
    useMarkAllNotificationsAsReadMutation: noopMut,
    useDeleteNotificationMutation: noopMut,
    useDeleteAllNotificationsMutation: noopMut,
    useUploadFileMutation: noopMut,
    useAddCommentMutation: noopMut,
    useDeleteCommentMutation: noopMut,
    useAddDependencyMutation: noopMut,
    useDeleteDependencyMutation: noopMut,
    useGetMyWorkspacesQuery: () => workspacesRes,
    useGetWorkspaceQuery: () => workspaceRes,
    useGetDashboardMetricsQuery: () => dashboardRes,
    useGetProjectsQuery: () => projectsRes,
    useGetProjectQuery: () => projectRes,
    useGetMyTasksQuery: () => tasksRes,
    useGetTasksByProjectQuery: () => tasksRes,
    useGetTaskQuery: () => taskRes,
    useGetMembersQuery: () => membersRes,
    useGetWorkspaceInvitationsQuery: () => emptyListRes,
    useGetReceivedInvitationsQuery: () => emptyListRes,
    useGetWorkspaceAnalyticsQuery: () => analyticsRes,
    useGetNotificationsQuery: () => notificationsRes,
  };
});

function createAuditStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      theme: themeReducer,
      ui: uiReducer,
      [api.reducerPath]: api.reducer,
    },
    preloadedState: {
      auth: {
        user: {
          _id: 'u_1',
          name: 'Alex Rivera',
          email: 'alex@crewweave.io',
          notificationPreferences: { emailNotifications: true, inAppNotifications: true, deadlineReminders: true },
        },
        isAuthenticated: true,
        currentWorkspaceId: 'ws_1',
        workspaces: [{ _id: 'ws_1', name: 'CrewWeave HQ', role: 'Owner' }],
        isLoading: false,
      },
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
  });
}

describe('Zero Console Error Render Audit Across Pages', () => {
  let errorSpy;
  let warnSpy;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('renders public and authenticated pages and components with zero console.error or console.warn messages', () => {
    const pages = [
      <LandingPage />,
      <LoginPage />,
      <RegisterPage />,
      <ForgotPasswordPage />,
      <ResetPasswordPage />,
      <OnboardingPage />,
      <DashboardPage />,
      <ProjectsPage />,
      <MyTasksPage />,
      <CalendarPage />,
      <MembersPage />,
      <AnalyticsPage />,
      <WorkspacesPage />,
      <WorkspaceDetailPage />,
      <ProjectDetailPage />,
      <KanbanBoardPage />,
      <NotificationsPage />,
      <SettingsPage />,
      <Topbar />,
      <Sidebar />,
      <TaskDetailDrawer />,
      <CreateTaskModal />,
      <CreateProjectModal />,
      <SearchModal />,
    ];

    const store = createAuditStore();

    for (const page of pages) {
      const { unmount } = render(
        <Provider store={store}>
          <MemoryRouter>{page}</MemoryRouter>
        </Provider>
      );
      unmount();
    }

    expect(errorSpy.mock.calls).toEqual([]);
    expect(warnSpy.mock.calls).toEqual([]);
  });
});
