import { io } from 'socket.io-client';
import { api } from './api';
import { addToast } from '../features/ui/uiSlice';

let socket = null;

export const initSocketClient = (token, dispatch) => {
  if (socket) {
    socket.disconnect();
  }

  const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;

  socket = io(socketUrl, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    // Connected to server
  });

  // Real-time task events
  socket.on('task:created', (data) => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  socket.on('task:updated', (data) => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  socket.on('task:moved', (data) => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  socket.on('task:deleted', (data) => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  // Real-time comments
  socket.on('comment:created', (data) => {
    dispatch(api.util.invalidateTags(['Comment', 'Task', 'Activity']));
  });

  // Real-time projects
  socket.on('project:created', () => {
    dispatch(api.util.invalidateTags(['Project', 'Activity', 'Workspace']));
  });

  socket.on('project:updated', () => {
    dispatch(api.util.invalidateTags(['Project', 'Task', 'Activity', 'Analytics']));
  });

  socket.on('project:completed', () => {
    dispatch(api.util.invalidateTags(['Project', 'Task', 'Activity', 'Analytics']));
  });

  socket.on('project:reopened', () => {
    dispatch(api.util.invalidateTags(['Project', 'Task', 'Activity', 'Analytics']));
  });

  socket.on('tasks:bulk_completed', () => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Activity', 'Analytics']));
  });

  // Personal user notifications
  socket.on('notification:new', (notification) => {
    dispatch(api.util.invalidateTags(['Notification']));
    dispatch(
      addToast({
        type: 'info',
        title: notification.title,
        message: notification.message,
      })
    );
  });

  return socket;
};

export const joinWorkspaceRoom = (workspaceId) => {
  if (socket && workspaceId) {
    socket.emit('join_workspace', workspaceId);
  }
};

export const leaveWorkspaceRoom = (workspaceId) => {
  if (socket && workspaceId) {
    socket.emit('leave_workspace', workspaceId);
  }
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
