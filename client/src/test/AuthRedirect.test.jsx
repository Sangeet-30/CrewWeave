import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import authReducer, { setCredentials, setCurrentWorkspace, logoutUser } from '../features/auth/authSlice';
import themeReducer from '../features/theme/themeSlice';
import uiReducer, { openTaskDrawer, openModal } from '../features/ui/uiSlice';
import { api } from '../services/api';
import LoginPage from '../pages/public/Auth/LoginPage';

const mockNavigate = vi.fn();
const mockLoginTrigger = vi.fn();
let mockLocationState = null;

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: '/login', state: mockLocationState }),
  };
});

vi.mock('../services/api', async () => {
  const actual = await vi.importActual('../services/api');
  return {
    ...actual,
    useLoginMutation: () => [
      (...args) => ({ unwrap: () => mockLoginTrigger(...args) }),
      { isLoading: false },
    ],
  };
});

function createStore(preloadedState = {}) {
  return configureStore({
    reducer: {
      auth: authReducer,
      theme: themeReducer,
      ui: uiReducer,
      [api.reducerPath]: api.reducer,
    },
    preloadedState,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
  });
}

describe('Login Redirect, Workspace Isolation & UI Stabilization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockLocationState = null;
  });

  it('redirects relogin directly to /app/dashboard instead of stale project/task from.pathname and resets stale overlays/workspace', async () => {
    mockLocationState = {
      from: { pathname: '/app/projects/old_proj_999' },
    };

    mockLoginTrigger.mockResolvedValue({
      success: true,
      data: {
        user: { _id: 'user_new', name: 'Aman', email: 'aman@gmail.com' },
        workspaces: [{ _id: 'ws_aman', name: "Aman's Workspace" }],
        defaultWorkspaceId: 'ws_aman',
      },
    });

    const store = createStore({
      auth: {
        user: { _id: 'user_old', name: 'Mohan', email: 'mohan@gmail.com' },
        isAuthenticated: true,
        currentWorkspaceId: 'ws_mohan',
        workspaces: [{ _id: 'ws_mohan', name: "Mohan's Workspace" }],
        isLoading: false,
      },
      ui: {
        sidebarCollapsed: false,
        mobileSidebarOpen: false,
        searchModalOpen: true,
        selectedTaskId: 'old_task_123',
        isTaskDrawerOpen: true,
        activeModal: 'createTask',
        modalData: { projectId: 'old_proj_999' },
        toasts: [],
      },
    });

    render(
      <Provider store={store}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </Provider>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'aman@gmail.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    // Immediately after login mutation resolves, UI overlays and workspace reset while stabilizing pause runs
    await waitFor(() => {
      expect(mockLoginTrigger).toHaveBeenCalledTimes(1);
      expect(store.getState().auth.currentWorkspaceId).toBe('ws_aman');
      expect(store.getState().ui.isTaskDrawerOpen).toBe(false);
      expect(store.getState().ui.selectedTaskId).toBeNull();
      expect(store.getState().ui.activeModal).toBeNull();
    });

    // After stabilization pause, navigates to /app/dashboard rather than /app/projects/old_proj_999
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/app/dashboard', { replace: true });
    });
  });

  it('closes task drawer and modals automatically on workspace switch and logout', () => {
    const store = createStore();
    store.dispatch(setCredentials({
      user: { _id: 'u1', name: 'Tester', email: 'tester@crewweave.io' },
      defaultWorkspaceId: 'ws_one',
    }));
    store.dispatch(openTaskDrawer('task_ws_one'));
    store.dispatch(openModal({ modal: 'editProject', data: { id: 'p1' } }));

    expect(store.getState().ui.isTaskDrawerOpen).toBe(true);
    expect(store.getState().ui.selectedTaskId).toBe('task_ws_one');
    expect(store.getState().ui.activeModal).toBe('editProject');

    // Switching workspace closes drawers and modals
    store.dispatch(setCurrentWorkspace('ws_two'));
    expect(store.getState().auth.currentWorkspaceId).toBe('ws_two');
    expect(store.getState().ui.isTaskDrawerOpen).toBe(false);
    expect(store.getState().ui.selectedTaskId).toBeNull();
    expect(store.getState().ui.activeModal).toBeNull();

    // Logout also closes drawers and clears workspace
    store.dispatch(openTaskDrawer('task_ws_two'));
    store.dispatch(logoutUser());
    expect(store.getState().ui.isTaskDrawerOpen).toBe(false);
    expect(store.getState().ui.selectedTaskId).toBeNull();
    expect(store.getState().auth.currentWorkspaceId).toBeNull();
    expect(store.getState().auth.hasLoggedOut).toBe(true);

    // Subsequent login resets hasLoggedOut cleanly
    store.dispatch(setCredentials({
      user: { _id: 'u1', name: 'Tester', email: 'tester@crewweave.io' },
      defaultWorkspaceId: 'ws_one',
    }));
    expect(store.getState().auth.hasLoggedOut).toBe(false);
  });
});
