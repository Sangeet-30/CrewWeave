import { createSlice } from '@reduxjs/toolkit';

const currentWorkspaceId = localStorage.getItem('crewweave_active_workspace');

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    isAuthenticated: false,
    hasLoggedOut: false,
    currentWorkspaceId: currentWorkspaceId || null,
    workspaces: [],
    isLoading: true,
  },
  reducers: {
    setCredentials: (state, action) => {
      const { user, defaultWorkspaceId, forceWorkspaceReset = false } = action.payload || {};
      const nextUserId = user?._id || user?.id;
      const prevUserId = state.user?._id || state.user?.id;
      const isDifferentUser = Boolean(nextUserId && prevUserId && String(nextUserId) !== String(prevUserId));

      if (user) {
        state.user = user;
        state.isAuthenticated = true;
        state.hasLoggedOut = false;
      }

      if (forceWorkspaceReset || isDifferentUser) {
        state.currentWorkspaceId = defaultWorkspaceId || null;
        if (isDifferentUser) {
          state.workspaces = [];
        }
        if (defaultWorkspaceId) {
          localStorage.setItem('crewweave_active_workspace', defaultWorkspaceId);
        } else {
          localStorage.removeItem('crewweave_active_workspace');
        }
      } else if (defaultWorkspaceId && !state.currentWorkspaceId) {
        state.currentWorkspaceId = defaultWorkspaceId;
        localStorage.setItem('crewweave_active_workspace', defaultWorkspaceId);
      }
      state.isLoading = false;
    },
    setCurrentWorkspace: (state, action) => {
      state.currentWorkspaceId = action.payload || null;
      if (action.payload) {
        localStorage.setItem('crewweave_active_workspace', action.payload);
      } else {
        localStorage.removeItem('crewweave_active_workspace');
      }
    },
    setWorkspaces: (state, action) => {
      state.workspaces = action.payload;
      // If current workspace is not set or not in user's accessible list, default to first available
      if (action.payload?.length > 0) {
        const exists = action.payload.some((w) => String(w._id) === String(state.currentWorkspaceId));
        if (!exists || !state.currentWorkspaceId) {
          state.currentWorkspaceId = action.payload[0]._id;
          localStorage.setItem('crewweave_active_workspace', action.payload[0]._id);
        }
      }
    },
    updateUser: (state, action) => {
      state.user = { ...state.user, ...action.payload };
    },
    logoutUser: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.hasLoggedOut = true;
      state.currentWorkspaceId = null;
      state.workspaces = [];
      state.isLoading = false;
      localStorage.removeItem('crewweave_active_workspace');
    },
    setAuthLoading: (state, action) => {
      state.isLoading = action.payload;
    },
  },
});

export const {
  setCredentials,
  setCurrentWorkspace,
  setWorkspaces,
  updateUser,
  logoutUser,
  setAuthLoading,
} = authSlice.actions;

export default authSlice.reducer;
