import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { setCredentials, logoutUser } from '../features/auth/authSlice';

function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

let inMemoryCsrfToken = null;

function getCsrfToken() {
  const cookieToken = getCookie('csrfToken');
  if (cookieToken) {
    inMemoryCsrfToken = cookieToken;
    return cookieToken;
  }
  return inMemoryCsrfToken;
}

function captureCsrfHeader(meta) {
  const headerToken = meta?.response?.headers?.get?.('x-csrf-token');
  if (headerToken) {
    inMemoryCsrfToken = headerToken;
  }
}

const baseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL || '/api/v1',
  prepareHeaders: (headers, { getState }) => {
    const currentWorkspaceId = getState().auth.currentWorkspaceId || localStorage.getItem('crewweave_active_workspace');
    if (currentWorkspaceId) {
      headers.set('X-Workspace-Id', currentWorkspaceId);
    }
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
    return headers;
  },
  credentials: 'include',
});

// Wrapper query with automatic refresh token handling via HTTP-only cookies
const baseQueryWithReauth = async (args, api, extraOptions) => {
  let result = await baseQuery(args, api, extraOptions);
  captureCsrfHeader(result.meta);

  if (result.error && result.error.status === 401 && result.error.data?.code === 'TOKEN_EXPIRED') {
    // Attempt automatic refresh token rotation
    const refreshResult = await baseQuery(
      { url: '/auth/refresh', method: 'POST' },
      api,
      extraOptions
    );
    captureCsrfHeader(refreshResult.meta);

    if (refreshResult.data?.success) {
      // Retry original request with fresh cookie credentials
      result = await baseQuery(args, api, extraOptions);
      captureCsrfHeader(result.meta);
    } else {
      api.dispatch(logoutUser());
    }
  }

  return result;
};

export const api = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    'User',
    'Workspace',
    'Member',
    'Invitation',
    'Project',
    'Task',
    'Comment',
    'Dependency',
    'Notification',
    'Analytics',
    'Activity',
  ],
  endpoints: (builder) => ({
    // Auth endpoints
    login: builder.mutation({
      query: (credentials) => ({
        url: '/auth/login',
        method: 'POST',
        body: credentials,
      }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(api.util.resetApiState());
        } catch {
          // Failed login preserves current state
        }
      },
    }),
    register: builder.mutation({
      query: (userData) => ({
        url: '/auth/register',
        method: 'POST',
        body: userData,
      }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(api.util.resetApiState());
        } catch {
          // Failed registration preserves current state
        }
      },
    }),
    logout: builder.mutation({
      query: () => ({
        url: '/auth/logout',
        method: 'POST',
      }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          // Ignore server logout failure and still clear client session
        } finally {
          dispatch(logoutUser());
          dispatch(api.util.resetApiState());
        }
      },
    }),
    getMe: builder.query({
      query: () => '/auth/me',
      providesTags: ['User', 'Workspace'],
    }),
    forgotPassword: builder.mutation({
      query: (body) => ({
        url: '/auth/forgot-password',
        method: 'POST',
        body,
      }),
    }),
    resetPassword: builder.mutation({
      query: ({ token, password }) => ({
        url: `/auth/reset-password/${token}`,
        method: 'POST',
        body: { password },
      }),
    }),
    updateProfile: builder.mutation({
      query: (data) => ({
        url: '/auth/profile',
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: ['User', 'Member'],
    }),
    updatePassword: builder.mutation({
      query: (data) => ({
        url: '/auth/password',
        method: 'PATCH',
        body: data,
      }),
    }),
    completeOnboarding: builder.mutation({
      query: (data) => ({
        url: '/auth/onboarding',
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: ['User'],
    }),
    deleteAccount: builder.mutation({
      query: (data) => ({
        url: '/auth/account',
        method: 'DELETE',
        body: data,
      }),
      invalidatesTags: ['User', 'Workspace', 'Member', 'Invitation'],
    }),

    // Workspaces
    getMyWorkspaces: builder.query({
      query: () => '/workspaces',
      providesTags: ['Workspace'],
    }),
    getWorkspace: builder.query({
      query: (workspaceId) => `/workspaces/${workspaceId}`,
      providesTags: (result, error, id) => [{ type: 'Workspace', id }],
    }),
    createWorkspace: builder.mutation({
      query: (body) => ({
        url: '/workspaces',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Workspace'],
    }),
    updateWorkspace: builder.mutation({
      query: ({ workspaceId, ...body }) => ({
        url: `/workspaces/${workspaceId}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (result, error, { workspaceId }) => [
        { type: 'Workspace', id: workspaceId },
        'Workspace',
      ],
    }),
    deleteWorkspace: builder.mutation({
      query: (arg) => {
        const workspaceId = typeof arg === 'string' ? arg : arg.workspaceId;
        const body = typeof arg === 'object' && arg.password ? { password: arg.password } : undefined;
        return {
          url: `/workspaces/${workspaceId}`,
          method: 'DELETE',
          body,
        };
      },
      invalidatesTags: ['Workspace'],
    }),

    // Members & Invitations
    getMembers: builder.query({
      query: (workspaceId) => `/workspaces/${workspaceId}/members`,
      providesTags: ['Member'],
    }),
    getWorkspaceInvitations: builder.query({
      query: (arg) => {
        const workspaceId = typeof arg === 'string' ? arg : arg?.workspaceId;
        const scope = typeof arg === 'object' ? arg?.scope : undefined;
        return `/workspaces/${workspaceId}/invitations${scope ? `?scope=${scope}` : ''}`;
      },
      providesTags: ['Invitation'],
    }),
    inviteMember: builder.mutation({
      query: ({ workspaceId, ...body }) => ({
        url: `/workspaces/${workspaceId}/invitations`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Member', 'Activity', 'Invitation'],
    }),
    revokeInvitation: builder.mutation({
      query: ({ workspaceId, invitationId }) => ({
        url: `/workspaces/${workspaceId}/invitations/${invitationId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Invitation', 'Activity'],
    }),
    resendInvitation: builder.mutation({
      query: ({ workspaceId, invitationId }) => ({
        url: `/workspaces/${workspaceId}/invitations/${invitationId}/resend`,
        method: 'POST',
      }),
      invalidatesTags: ['Invitation', 'Activity'],
    }),
    updateMemberRole: builder.mutation({
      query: ({ workspaceId, memberId, role }) => ({
        url: `/workspaces/${workspaceId}/members/${memberId}`,
        method: 'PATCH',
        body: { role },
      }),
      invalidatesTags: ['Member', 'Activity'],
    }),
    removeMember: builder.mutation({
      query: ({ workspaceId, memberId }) => ({
        url: `/workspaces/${workspaceId}/members/${memberId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Member', 'Activity', 'Task'],
    }),
    getInvitation: builder.query({
      query: (token) => `/invitations/${token}`,
    }),
    acceptInvitation: builder.mutation({
      query: (token) => ({
        url: `/invitations/${token}/accept`,
        method: 'POST',
      }),
      invalidatesTags: ['Workspace', 'Member'],
    }),
    getReceivedInvitations: builder.query({
      query: () => '/invitations/received',
      providesTags: ['Invitation', 'Workspace'],
    }),
    acceptInvitationById: builder.mutation({
      query: (invitationId) => ({
        url: `/invitations/id/${invitationId}/accept`,
        method: 'POST',
      }),
      invalidatesTags: ['Workspace', 'Member', 'Invitation', 'Notification'],
    }),
    rejectInvitationById: builder.mutation({
      query: (invitationId) => ({
        url: `/invitations/id/${invitationId}/reject`,
        method: 'POST',
      }),
      invalidatesTags: ['Invitation', 'Notification'],
    }),

    // Projects
    getProjects: builder.query({
      query: ({ workspaceId, status, search, archived }) => {
        const params = new URLSearchParams();
        if (status) params.append('status', status);
        if (search) params.append('search', search);
        if (archived) params.append('archived', archived);
        return `/workspaces/${workspaceId}/projects?${params.toString()}`;
      },
      providesTags: ['Project'],
    }),
    getProject: builder.query({
      query: (projectId) => `/projects/${projectId}`,
      providesTags: (result, error, id) => [{ type: 'Project', id }],
    }),
    createProject: builder.mutation({
      query: ({ workspaceId, ...body }) => ({
        url: `/workspaces/${workspaceId}/projects`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Project', 'Activity', 'Analytics', 'Workspace'],
    }),
    updateProject: builder.mutation({
      query: ({ projectId, ...body }) => ({
        url: `/projects/${projectId}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (result, error, { projectId }) => [
        { type: 'Project', id: projectId },
        'Project',
        'Task',
        'Activity',
        'Analytics',
      ],
    }),
    deleteProject: builder.mutation({
      query: (projectId) => ({
        url: `/projects/${projectId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Project', 'Task', 'Activity', 'Analytics', 'Workspace'],
    }),

    // Tasks
    getTasksByProject: builder.query({
      query: ({ projectId, search, priority, assignee, status }) => {
        const params = new URLSearchParams();
        if (search) params.append('search', search);
        if (priority) params.append('priority', priority);
        if (assignee) params.append('assignee', assignee);
        if (status) params.append('status', status);
        return `/projects/${projectId}/tasks?${params.toString()}`;
      },
      providesTags: ['Task'],
    }),
    getMyTasks: builder.query({
      query: ({ workspaceId, filter, status, priority, search }) => {
        const params = new URLSearchParams();
        if (workspaceId) params.append('workspaceId', workspaceId);
        if (filter) params.append('filter', filter);
        if (status) params.append('status', status);
        if (priority) params.append('priority', priority);
        if (search) params.append('search', search);
        return `/tasks/my?${params.toString()}`;
      },
      providesTags: ['Task'],
    }),
    getTask: builder.query({
      query: (taskId) => `/tasks/${taskId}`,
      providesTags: (result, error, id) => [{ type: 'Task', id }, 'Comment', 'Dependency'],
    }),
    createTask: builder.mutation({
      query: ({ projectId, ...body }) => ({
        url: `/projects/${projectId}/tasks`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Task', 'Project', 'Activity', 'Analytics'],
    }),
    updateTask: builder.mutation({
      query: ({ taskId, ...body }) => ({
        url: `/tasks/${taskId}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (result, error, { taskId }) => [
        { type: 'Task', id: taskId },
        'Task',
        'Project',
        'Activity',
        'Analytics',
      ],
    }),
    moveTask: builder.mutation({
      query: ({ taskId, status, order }) => ({
        url: `/tasks/${taskId}/move`,
        method: 'PATCH',
        body: { status, order },
      }),
      invalidatesTags: ['Task', 'Project', 'Activity', 'Analytics'],
    }),
    deleteTask: builder.mutation({
      query: (taskId) => ({
        url: `/tasks/${taskId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Task', 'Project', 'Activity', 'Analytics'],
    }),

    // Comments
    getComments: builder.query({
      query: (taskId) => `/tasks/${taskId}/comments`,
      providesTags: ['Comment'],
    }),
    addComment: builder.mutation({
      query: ({ taskId, ...body }) => ({
        url: `/tasks/${taskId}/comments`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Comment', 'Task', 'Activity'],
    }),
    deleteComment: builder.mutation({
      query: (commentId) => ({
        url: `/comments/${commentId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Comment', 'Task'],
    }),

    // Dependencies
    getDependencies: builder.query({
      query: (taskId) => `/tasks/${taskId}/dependencies`,
      providesTags: ['Dependency'],
    }),
    addDependency: builder.mutation({
      query: ({ taskId, ...body }) => ({
        url: `/tasks/${taskId}/dependencies`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Dependency', 'Task'],
    }),
    deleteDependency: builder.mutation({
      query: (dependencyId) => ({
        url: `/dependencies/${dependencyId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Dependency', 'Task'],
    }),

    // Notifications
    getNotifications: builder.query({
      query: ({ unreadOnly, page = 1, workspaceId } = {}) => {
        const params = new URLSearchParams({ page: String(page) });
        if (unreadOnly) params.append('unreadOnly', 'true');
        if (workspaceId) params.append('workspaceId', workspaceId);
        return `/notifications?${params.toString()}`;
      },
      providesTags: ['Notification'],
    }),
    markNotificationAsRead: builder.mutation({
      query: (notificationId) => ({
        url: `/notifications/${notificationId}/read`,
        method: 'PATCH',
      }),
      invalidatesTags: ['Notification'],
    }),
    markAllNotificationsAsRead: builder.mutation({
      query: (workspaceId) => ({
        url: '/notifications/read-all',
        method: 'PATCH',
        body: { workspaceId },
      }),
      invalidatesTags: ['Notification'],
    }),
    deleteNotification: builder.mutation({
      query: (notificationId) => ({
        url: `/notifications/${notificationId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Notification'],
    }),
    deleteAllNotifications: builder.mutation({
      query: (body = {}) => ({
        url: '/notifications',
        method: 'DELETE',
        body,
      }),
      invalidatesTags: ['Notification'],
    }),

    // Analytics
    getDashboardMetrics: builder.query({
      query: (workspaceId) => `/analytics/dashboard?workspaceId=${workspaceId}`,
      providesTags: ['Analytics'],
    }),
    getWorkspaceAnalytics: builder.query({
      query: (workspaceId) => `/analytics/workspace/${workspaceId}`,
      providesTags: ['Analytics'],
    }),
    getProjectAnalytics: builder.query({
      query: (projectId) => `/analytics/projects/${projectId}`,
      providesTags: ['Analytics'],
    }),

    // Activity
    getWorkspaceActivity: builder.query({
      query: ({ workspaceId, page = 1 }) => `/workspaces/${workspaceId}/activity?page=${page}`,
      providesTags: ['Activity'],
    }),
    getProjectActivity: builder.query({
      query: ({ projectId, page = 1 }) => `/projects/${projectId}/activity?page=${page}`,
      providesTags: ['Activity'],
    }),

    // Upload
    uploadFile: builder.mutation({
      query: (formData) => ({
        url: '/uploads',
        method: 'POST',
        body: formData,
      }),
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useGetMeQuery,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useUpdateProfileMutation,
  useUpdatePasswordMutation,
  useCompleteOnboardingMutation,
  useDeleteAccountMutation,

  useGetMyWorkspacesQuery,
  useGetWorkspaceQuery,
  useCreateWorkspaceMutation,
  useUpdateWorkspaceMutation,
  useDeleteWorkspaceMutation,

  useGetMembersQuery,
  useGetWorkspaceInvitationsQuery,
  useInviteMemberMutation,
  useRevokeInvitationMutation,
  useResendInvitationMutation,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useGetInvitationQuery,
  useAcceptInvitationMutation,
  useGetReceivedInvitationsQuery,
  useAcceptInvitationByIdMutation,
  useRejectInvitationByIdMutation,

  useGetProjectsQuery,
  useGetProjectQuery,
  useCreateProjectMutation,
  useUpdateProjectMutation,
  useDeleteProjectMutation,

  useGetTasksByProjectQuery,
  useGetMyTasksQuery,
  useGetTaskQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useMoveTaskMutation,
  useDeleteTaskMutation,

  useGetCommentsQuery,
  useAddCommentMutation,
  useDeleteCommentMutation,

  useGetDependenciesQuery,
  useAddDependencyMutation,
  useDeleteDependencyMutation,

  useGetNotificationsQuery,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,
  useDeleteNotificationMutation,
  useDeleteAllNotificationsMutation,

  useGetDashboardMetricsQuery,
  useGetWorkspaceAnalyticsQuery,
  useGetProjectAnalyticsQuery,

  useGetWorkspaceActivityQuery,
  useGetProjectActivityQuery,

  useUploadFileMutation,
} = api;
