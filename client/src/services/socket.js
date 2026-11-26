import { io } from 'socket.io-client';
import { api } from './api';
import { addToast } from '../features/ui/uiSlice';

let socket = null;
let disconnectTimer = null;
let desiredWorkspaceId = null;
let confirmedWorkspaceId = null;
const activeProjectRefs = new Map();

function subscribeQueuedProjects(targetSocket) {
  if (!targetSocket || !targetSocket.connected || !confirmedWorkspaceId || confirmedWorkspaceId !== desiredWorkspaceId) {
    return;
  }

  for (const projectId of Array.from(activeProjectRefs.keys())) {
    targetSocket.emit('join_project', projectId, (ack) => {
      if (ack && ack.ok === false) {
        activeProjectRefs.delete(projectId);
      }
    });
  }
}

function emitWorkspaceJoin(targetSocket, wsId) {
  if (!targetSocket || !targetSocket.connected || !wsId) return;

  targetSocket.emit('join_workspace', wsId, (ack) => {
    if (targetSocket !== socket || !targetSocket.connected || desiredWorkspaceId !== wsId) {
      return;
    }

    if (ack && ack.ok === false) {
      if (ack.stale) {
        return;
      }
      desiredWorkspaceId = null;
      confirmedWorkspaceId = null;
      activeProjectRefs.clear();
      return;
    }

    confirmedWorkspaceId = wsId;
    subscribeQueuedProjects(targetSocket);
  });
}

function syncRoomSubscriptions(targetSocket) {
  if (!targetSocket || !targetSocket.connected) return;
  confirmedWorkspaceId = null;
  if (desiredWorkspaceId) {
    emitWorkspaceJoin(targetSocket, desiredWorkspaceId);
  }
}

export const initSocketClient = (dispatch) => {
  if (disconnectTimer) {
    clearTimeout(disconnectTimer);
    disconnectTimer = null;
  }

  if (socket) {
    return socket;
  }

  const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;

  socket = io(socketUrl, {
    withCredentials: true,
    transports: ['polling', 'websocket'],
  });

  socket.on('connect', () => {
    // Restore only currently active workspace & project subscriptions after connect / reconnect
    syncRoomSubscriptions(socket);
  });

  socket.on('connect_error', () => {
    // Handled gracefully when auth session refreshes or offline
  });

  // Real-time task events (project room scoped)
  socket.on('task:created', () => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  socket.on('task:updated', () => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  socket.on('task:moved', () => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  socket.on('task:deleted', () => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Analytics', 'Activity']));
  });

  // Real-time comments (project room scoped)
  socket.on('comment:created', () => {
    dispatch(api.util.invalidateTags(['Comment', 'Task', 'Activity']));
  });

  socket.on('comment:deleted', () => {
    dispatch(api.util.invalidateTags(['Comment', 'Task', 'Activity']));
  });

  // Real-time dependencies (project room scoped)
  socket.on('dependency:created', () => {
    dispatch(api.util.invalidateTags(['Dependency', 'Task', 'Activity']));
  });

  socket.on('dependency:deleted', () => {
    dispatch(api.util.invalidateTags(['Dependency', 'Task']));
  });

  // Real-time activity feed
  socket.on('activity:created', () => {
    dispatch(api.util.invalidateTags(['Activity']));
  });

  // Real-time projects
  socket.on('project:created', () => {
    dispatch(api.util.invalidateTags(['Project', 'Activity', 'Workspace', 'Analytics']));
  });

  socket.on('projects:list_updated', () => {
    dispatch(api.util.invalidateTags(['Project', 'Workspace', 'Analytics']));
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

  socket.on('project:deleted', () => {
    dispatch(api.util.invalidateTags(['Project', 'Task', 'Analytics', 'Activity', 'Workspace']));
  });

  socket.on('tasks:bulk_completed', () => {
    dispatch(api.util.invalidateTags(['Task', 'Project', 'Activity', 'Analytics']));
  });

  // Personal user notifications
  socket.on('notification:new', (notification) => {
    const tags = ['Notification'];
    if (notification?.type === 'workspace_invitation') {
      tags.push('Invitation', 'Workspace');
    } else if (notification?.type === 'member_joined' || notification?.type === 'member_role_changed') {
      tags.push('Workspace', 'Member');
    } else if (
      [
        'project_deleted',
        'project_member_added',
        'project_member_removed',
        'project_manager_added',
        'project_manager_removed',
      ].includes(notification?.type)
    ) {
      tags.push('Project', 'Task', 'Analytics', 'Activity', 'Workspace');
    } else if (notification?.type?.startsWith('task_')) {
      tags.push('Task', 'Project', 'Analytics');
    } else if (notification?.type?.startsWith('comment_')) {
      tags.push('Comment', 'Task');
    }

    dispatch(api.util.invalidateTags(tags));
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
  if (!workspaceId) return;
  const wsId = String(workspaceId);
  if (desiredWorkspaceId === wsId && confirmedWorkspaceId === wsId) return;
  if (desiredWorkspaceId && desiredWorkspaceId !== wsId) {
    activeProjectRefs.clear();
  }
  desiredWorkspaceId = wsId;
  confirmedWorkspaceId = null;
  if (socket && socket.connected) {
    emitWorkspaceJoin(socket, wsId);
  }
};

export const leaveWorkspaceRoom = (workspaceId) => {
  if (!workspaceId) return;
  const wsId = String(workspaceId);
  if (desiredWorkspaceId === wsId) {
    desiredWorkspaceId = null;
    confirmedWorkspaceId = null;
    activeProjectRefs.clear();
  }
  if (socket && socket.connected) {
    socket.emit('leave_workspace', wsId);
  }
};

export const joinProjectRoom = (projectId) => {
  if (!projectId) return;
  const pid = String(projectId);
  const currentCount = activeProjectRefs.get(pid) || 0;
  activeProjectRefs.set(pid, currentCount + 1);

  if (
    currentCount === 0 &&
    socket &&
    socket.connected &&
    confirmedWorkspaceId &&
    confirmedWorkspaceId === desiredWorkspaceId
  ) {
    socket.emit('join_project', pid, (ack) => {
      if (ack && ack.ok === false) {
        activeProjectRefs.delete(pid);
      }
    });
  }
};

export const leaveProjectRoom = (projectId) => {
  if (!projectId) return;
  const pid = String(projectId);
  const currentCount = activeProjectRefs.get(pid) || 0;
  if (currentCount <= 1) {
    activeProjectRefs.delete(pid);
    if (socket && socket.connected) {
      socket.emit('leave_project', pid);
    }
  } else {
    activeProjectRefs.set(pid, currentCount - 1);
  }
};

export const getActiveSocketSubscriptions = () => ({
  connected: Boolean(socket?.connected),
  workspaceId: desiredWorkspaceId,
  confirmedWorkspaceId,
  projectIds: Array.from(activeProjectRefs.keys()),
});

export const disconnectSocket = (immediate = false) => {
  const performDisconnect = () => {
    disconnectTimer = null;
    desiredWorkspaceId = null;
    confirmedWorkspaceId = null;
    activeProjectRefs.clear();
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
      socket = null;
    }
  };

  if (disconnectTimer) {
    clearTimeout(disconnectTimer);
    disconnectTimer = null;
  }

  if (immediate) {
    performDisconnect();
    return;
  }

  disconnectTimer = setTimeout(performDisconnect, 150);
};
