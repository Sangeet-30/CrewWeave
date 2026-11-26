import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import themeReducer from '../features/theme/themeSlice';
import uiReducer from '../features/ui/uiSlice';
import { api } from '../services/api';
import CreateProjectModal from '../components/modals/CreateProjectModal/CreateProjectModal';

vi.mock('../services/api', async () => {
  const actual = await vi.importActual('../services/api');
  return {
    ...actual,
    useCreateProjectMutation: () => [vi.fn(), { isLoading: false }],
    useUploadFileMutation: () => [vi.fn(), { isLoading: false }],
    useGetMembersQuery: () => ({
      data: {
        success: true,
        data: [
          { _id: 'm1', role: 'Owner', user: { _id: 'u_owner', name: 'Sangeet', email: 'sangeet@crewweave.io' } },
          { _id: 'm2', role: 'Manager', user: { _id: 'u_mgr', name: 'Aman', email: 'aman@crewweave.io' } },
          { _id: 'm3', role: 'Team-leader', user: { _id: 'u_tl', name: 'Marcus', email: 'marcus@crewweave.io' } },
          { _id: 'm4', role: 'Member', user: { _id: 'u_mem', name: 'Mohan', email: 'mohan@crewweave.io' } },
        ],
      },
      isLoading: false,
    }),
  };
});

describe('CreateProjectModal Team Member Selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('excludes Workspace Owner from Assign Team Members options while keeping other workspace roles selectable', () => {
    const store = configureStore({
      reducer: {
        auth: authReducer,
        theme: themeReducer,
        ui: uiReducer,
        [api.reducerPath]: api.reducer,
      },
      preloadedState: {
        auth: {
          user: { _id: 'u_mgr', name: 'Aman', email: 'aman@crewweave.io' },
          isAuthenticated: true,
          currentWorkspaceId: 'ws_1',
          workspaces: [{ _id: 'ws_1', name: "Sangeet's Workspace", role: 'Manager' }],
          isLoading: false,
        },
        ui: {
          sidebarCollapsed: false,
          mobileSidebarOpen: false,
          searchModalOpen: false,
          selectedTaskId: null,
          isTaskDrawerOpen: false,
          activeModal: 'createProject',
          modalData: null,
          toasts: [],
        },
      },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
    });

    render(
      <Provider store={store}>
        <CreateProjectModal />
      </Provider>
    );

    expect(screen.getByText('Create New Project')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Sangeet \(Owner\)/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Aman \(Manager\)/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Marcus \(Team-leader\)/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Mohan \(Member\)/i })).toBeInTheDocument();
  });
});
