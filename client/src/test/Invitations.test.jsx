import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import authReducer from '../features/auth/authSlice';
import themeReducer from '../features/theme/themeSlice';
import uiReducer from '../features/ui/uiSlice';
import { api } from '../services/api';
import JoinWorkspacePage from '../pages/public/JoinWorkspace/JoinWorkspacePage';
import NotificationsPage from '../pages/app/Notifications/NotificationsPage';

const mockNavigate = vi.fn();
const mockLogoutTrigger = vi.fn();
const mockAcceptByTokenTrigger = vi.fn();
const mockAcceptByIdTrigger = vi.fn();
const mockRejectByIdTrigger = vi.fn();
const mockMarkReadTrigger = vi.fn();

const mockState = {
  invitation: {
    email: 'aman@gmail.com',
    role: 'Manager',
    workspace: { name: "Sangeet's Workspace", description: 'Team space' },
    invitedBy: { name: 'Sangeet' },
  },
  notifications: [],
  receivedInvitations: [],
  workspaces: [{ _id: 'ws_mohan', name: "Mohan's Workspace" }],
};

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../services/api', async () => {
  const actual = await vi.importActual('../services/api');
  return {
    ...actual,
    useGetInvitationQuery: () => ({
      data: { success: true, data: mockState.invitation },
      isLoading: false,
    }),
    useAcceptInvitationMutation: () => [
      (...args) => ({ unwrap: () => mockAcceptByTokenTrigger(...args) }),
      { isLoading: false },
    ],
    useLogoutMutation: () => [
      (...args) => ({ unwrap: () => mockLogoutTrigger(...args) }),
      { isLoading: false },
    ],
    useGetNotificationsQuery: () => ({
      data: {
        success: true,
        data: {
          notifications: mockState.notifications,
          unreadCount: mockState.notifications.filter((n) => !n.isRead).length,
          totalUnread: mockState.notifications.filter((n) => !n.isRead).length,
        },
      },
      isLoading: false,
    }),
    useGetReceivedInvitationsQuery: () => ({
      data: { success: true, data: mockState.receivedInvitations },
      isLoading: false,
    }),
    useGetMyWorkspacesQuery: () => ({
      data: { success: true, data: mockState.workspaces },
      isLoading: false,
    }),
    useMarkNotificationAsReadMutation: () => [
      (...args) => {
        mockMarkReadTrigger(...args);
        return { unwrap: () => Promise.resolve({ success: true }) };
      },
      { isLoading: false },
    ],
    useMarkAllNotificationsAsReadMutation: () => [
      () => ({ unwrap: () => Promise.resolve({ success: true }) }),
      { isLoading: false },
    ],
    useDeleteNotificationMutation: () => [
      () => ({ unwrap: () => Promise.resolve({ success: true }) }),
      { isLoading: false },
    ],
    useDeleteAllNotificationsMutation: () => [
      () => ({ unwrap: () => Promise.resolve({ success: true }) }),
      { isLoading: false },
    ],
    useAcceptInvitationByIdMutation: () => [
      (...args) => ({ unwrap: () => mockAcceptByIdTrigger(...args) }),
      { isLoading: false },
    ],
    useRejectInvitationByIdMutation: () => [
      (...args) => ({ unwrap: () => mockRejectByIdTrigger(...args) }),
      { isLoading: false },
    ],
  };
});

function createTestStore(preloadedAuth) {
  return configureStore({
    reducer: {
      auth: authReducer,
      theme: themeReducer,
      ui: uiReducer,
      [api.reducerPath]: api.reducer,
    },
    preloadedState: {
      auth: {
        user: null,
        isAuthenticated: false,
        currentWorkspaceId: 'ws_mohan',
        workspaces: [],
        ...preloadedAuth,
      },
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
  });
}

describe('Invitation Mismatch & Notifications Invite Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLogoutTrigger.mockResolvedValue({ success: true });
    mockAcceptByIdTrigger.mockResolvedValue({
      success: true,
      data: { workspaceId: 'ws_sangeet' },
    });
    mockRejectByIdTrigger.mockResolvedValue({
      success: true,
      data: { invitationId: 'inv_1' },
    });
    mockState.receivedInvitations = [];
    mockState.workspaces = [{ _id: 'ws_mohan', name: "Mohan's Workspace" }];
    mockState.notifications = [];
  });

  it('keeps the primary Switch Account to Accept button clickable on account mismatch and navigates to /login', async () => {
    const store = createTestStore({
      isAuthenticated: true,
      user: { _id: 'u_mohan', name: 'Mohan', email: 'mohan@gmail.com' },
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/join/test-token-123']}>
          <Routes>
            <Route path="/join/:token" element={<JoinWorkspacePage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText(/Account Mismatch Detected/i)).toBeInTheDocument();

    const primarySwitchBtn = screen.getByRole('button', { name: /Switch Account to Accept/i });
    expect(primarySwitchBtn).toBeEnabled();

    fireEvent.click(primarySwitchBtn);

    await waitFor(() => {
      expect(mockLogoutTrigger).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith('/login', {
        state: {
          returnTo: '/join/test-token-123',
          prefilledEmail: 'aman@gmail.com',
        },
      });
    });
  });

  it('renders Accept and Decline buttons (not Handled) on pending workspace invitation notifications even if receivedInvitations cache is empty', async () => {
    const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    mockState.receivedInvitations = [];
    mockState.notifications = [
      {
        _id: 'notif_resent',
        type: 'workspace_invitation',
        title: 'Workspace Invitation Resent',
        message: 'Aman resent your invitation to join "Sangeet\'s Workspace" as Member.',
        isRead: true,
        createdAt: new Date().toISOString(),
        workspace: {
          _id: 'ws_sangeet',
          name: "Sangeet's Workspace",
          description: 'Personal collaborative workspace in CrewWeave.',
        },
        relatedEntity: {
          entityType: 'invitation',
          invitationId: {
            _id: 'inv_1',
            role: 'Member',
            status: 'pending',
            expiresAt: futureDate,
            workspace: {
              _id: 'ws_sangeet',
              name: "Sangeet's Workspace",
              description: 'Personal collaborative workspace in CrewWeave.',
            },
          },
        },
      },
      {
        _id: 'notif_initial',
        type: 'workspace_invitation',
        title: 'New Workspace Invitation',
        message: 'Aman invited you to join "Sangeet\'s Workspace" as Member.',
        isRead: true,
        createdAt: new Date().toISOString(),
        workspace: {
          _id: 'ws_sangeet',
          name: "Sangeet's Workspace",
          description: 'Personal collaborative workspace in CrewWeave.',
        },
        relatedEntity: {
          entityType: 'invitation',
          invitationId: {
            _id: 'inv_1',
            role: 'Member',
            status: 'pending',
            expiresAt: futureDate,
            workspace: {
              _id: 'ws_sangeet',
              name: "Sangeet's Workspace",
              description: 'Personal collaborative workspace in CrewWeave.',
            },
          },
        },
      },
    ];

    const store = createTestStore({
      isAuthenticated: true,
      user: { _id: 'u_mohan', name: 'Mohan', email: 'mohan@gmail.com' },
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/app/notifications']}>
          <NotificationsPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.queryByText('Handled')).not.toBeInTheDocument();

    const acceptButtons = screen.getAllByRole('button', { name: /^Accept$/i });
    const declineButtons = screen.getAllByRole('button', { name: /^Decline$/i });
    expect(acceptButtons).toHaveLength(2);
    expect(declineButtons).toHaveLength(2);

    fireEvent.click(acceptButtons[0]);
    await waitFor(() => {
      expect(mockAcceptByIdTrigger).toHaveBeenCalledWith('inv_1');
    });

    fireEvent.click(declineButtons[0]);
    await waitFor(() => {
      expect(mockRejectByIdTrigger).toHaveBeenCalledWith('inv_1');
    });
  });

  it('renders Joined Workspace badge when user is already a member and Invitation Declined when rejected', () => {
    mockState.workspaces = [
      { _id: 'ws_mohan', name: "Mohan's Workspace" },
      { _id: 'ws_sangeet', name: "Sangeet's Workspace" },
    ];
    mockState.notifications = [
      {
        _id: 'notif_joined',
        type: 'workspace_invitation',
        title: 'New Workspace Invitation',
        message: 'Invited to Sangeet\'s Workspace',
        isRead: true,
        createdAt: new Date().toISOString(),
        workspace: { _id: 'ws_sangeet', name: "Sangeet's Workspace" },
        relatedEntity: {
          invitationId: { _id: 'inv_joined', role: 'Member', status: 'accepted' },
        },
      },
      {
        _id: 'notif_rejected',
        type: 'workspace_invitation',
        title: 'New Workspace Invitation',
        message: 'Invited to Other Workspace',
        isRead: true,
        createdAt: new Date().toISOString(),
        workspace: { _id: 'ws_other', name: 'Other Workspace' },
        relatedEntity: {
          invitationId: { _id: 'inv_rejected', role: 'Member', status: 'rejected' },
        },
      },
    ];

    const store = createTestStore({
      isAuthenticated: true,
      user: { _id: 'u_mohan', name: 'Mohan', email: 'mohan@gmail.com' },
    });

    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/app/notifications']}>
          <NotificationsPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('Joined Workspace')).toBeInTheDocument();
    expect(screen.getByText('Invitation Declined')).toBeInTheDocument();
  });
});
