import { createSlice } from '@reduxjs/toolkit';
import { logoutUser, setCurrentWorkspace } from '../auth/authSlice';

const clearOverlayState = (state) => {
  state.selectedTaskId = null;
  state.isTaskDrawerOpen = false;
  state.activeModal = null;
  state.modalData = null;
  state.searchModalOpen = false;
  state.mobileSidebarOpen = false;
};

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    sidebarCollapsed: false,
    mobileSidebarOpen: false,
    searchModalOpen: false,
    selectedTaskId: null,
    isTaskDrawerOpen: false,
    activeModal: null, // 'createTask', 'createProject', 'createWorkspace', 'inviteMember', 'editProject', etc.
    modalData: null,
    toasts: [],
  },
  reducers: {
    toggleSidebar: (state) => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setSidebarCollapsed: (state, action) => {
      state.sidebarCollapsed = action.payload;
    },
    toggleMobileSidebar: (state) => {
      state.mobileSidebarOpen = !state.mobileSidebarOpen;
    },
    setMobileSidebarOpen: (state, action) => {
      state.mobileSidebarOpen = action.payload;
    },
    setSearchModalOpen: (state, action) => {
      state.searchModalOpen = action.payload;
    },
    openTaskDrawer: (state, action) => {
      state.selectedTaskId = action.payload;
      state.isTaskDrawerOpen = true;
    },
    closeTaskDrawer: (state) => {
      state.selectedTaskId = null;
      state.isTaskDrawerOpen = false;
    },
    openModal: (state, action) => {
      state.activeModal = action.payload.modal;
      state.modalData = action.payload.data || null;
    },
    closeModal: (state) => {
      state.activeModal = null;
      state.modalData = null;
    },
    addToast: (state, action) => {
      const id = Date.now() + Math.random().toString(36).substring(2, 9);
      state.toasts.push({
        id,
        type: action.payload.type || 'info', // 'success' | 'error' | 'warning' | 'info'
        title: action.payload.title || '',
        message: action.payload.message,
        duration: action.payload.duration || 4000,
      });
    },
    removeToast: (state, action) => {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    resetUiOverlays: (state) => {
      clearOverlayState(state);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(logoutUser, clearOverlayState)
      .addCase(setCurrentWorkspace, clearOverlayState);
  },
});

export const {
  toggleSidebar,
  setSidebarCollapsed,
  toggleMobileSidebar,
  setMobileSidebarOpen,
  setSearchModalOpen,
  openTaskDrawer,
  closeTaskDrawer,
  openModal,
  closeModal,
  addToast,
  removeToast,
  resetUiOverlays,
} = uiSlice.actions;

export default uiSlice.reducer;
