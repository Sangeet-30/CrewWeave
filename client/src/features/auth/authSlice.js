import { createSlice } from '@reduxjs/toolkit';

const token = localStorage.getItem('crewweave_token');
const currentWorkspaceId = localStorage.getItem('crewweave_active_workspace');

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    accessToken: token || null,
    isAuthenticated: Boolean(token),
    currentWorkspaceId: currentWorkspaceId || null,
    workspaces: [],
    isLoading: true,
  },
  reducers: {
    setCredentials: (state, action) => {
      const { user, accessToken, defaultWorkspaceId } = action.payload;
      if (user) state.user = user;
      if (accessToken) {
        state.accessToken = accessToken;
        state.isAuthenticated = true;
        localStorage.setItem('crewweave_token', accessToken);
      }
      if (defaultWorkspaceId) {
        state.currentWorkspaceId = defaultWorkspaceId;
        localStorage.setItem('crewweave_active_workspace', defaultWorkspaceId);
      }
      state.isLoading = false;
    },
    setCurrentWorkspace: (state, action) => {
      state.currentWorkspaceId = action.payload;
      localStorage.setItem('crewweave_active_workspace', action.payload);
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
      state.accessToken = null;
      state.isAuthenticated = false;
      state.currentWorkspaceId = null;
      state.workspaces = [];
      state.isLoading = false;
      localStorage.removeItem('crewweave_token');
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
