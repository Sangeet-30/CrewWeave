import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt.js';
import { validateRequestOriginPolicy } from '../config/cors.js';
import { checkProjectAccess } from '../utils/projectAuth.js';
import User from '../models/User.js';
import Project from '../models/Project.js';
import WorkspaceMember from '../models/WorkspaceMember.js';

let ioInstance = null;

const toIdStr = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
};

export function getCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

export const validateSocketOrigin = (req) => {
  return validateRequestOriginPolicy(req?.headers || {});
};

export const authenticateSocket = async (socket, next) => {
  try {
    // Explicitly reject token fallbacks in auth payloads or headers
    if (socket.handshake.auth?.token || socket.handshake.headers?.authorization) {
      return next(new Error('Socket token fallbacks are rejected. HTTP-only cookie authentication required.'));
    }

    const token = getCookie(socket.handshake.headers?.cookie, 'accessToken');
    if (!token) {
      return next(new Error('Socket authentication required: HTTP-only access cookie missing.'));
    }

    const decoded = verifyAccessToken(token);
    if (!decoded || !decoded.userId) {
      return next(new Error('Invalid socket authentication token.'));
    }

    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive || user.isDeleted) {
      return next(new Error('User inactive or not found.'));
    }

    socket.userId = user._id.toString();
    socket.user = user;
    next();
  } catch (err) {
    next(new Error('Invalid socket authentication token'));
  }
};

export const initSocket = (httpServer, corsOptions) => {
  const io = new Server(httpServer, {
    cors: corsOptions,
    pingTimeout: 60000,
    // Explicitly validate Origin / Referer on both initial polling GETs and WebSocket upgrade handshakes
    allowRequest: (req, callback) => {
      const originCheck = validateSocketOrigin(req);
      if (!originCheck.allowed) {
        return callback(originCheck.message, false);
      }
      return callback(null, true);
    },
  });

  // Also enforce origin policy on follow-up sid polling/upgrade requests if Origin/Referer is sent
  io.engine.use((req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.searchParams.get('sid')) {
      return next();
    }
    const originCheck = validateSocketOrigin(req);
    if (!originCheck.allowed) {
      return next(new Error(originCheck.message));
    }
    return next();
  });

  // Authenticate socket connections exclusively via secure HTTP-only access cookie
  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    socket.activeWorkspaceId = null;
    socket.workspaceOpSeq = 0;
    socket.joinedProjects = new Map();

    // Join personal user room for direct user-scoped notifications
    socket.join(`user:${socket.userId}`);

    const leaveProjectRoomsForWorkspace = (workspaceIdStr) => {
      for (const [pid, wsId] of Array.from(socket.joinedProjects.entries())) {
        if (!workspaceIdStr || wsId === workspaceIdStr) {
          socket.leave(`project:${pid}`);
          socket.joinedProjects.delete(pid);
        }
      }
    };

    const leaveAllWorkspaceAndProjectRooms = () => {
      for (const roomName of Array.from(socket.rooms)) {
        if (roomName.startsWith('workspace:') || roomName.startsWith('project:')) {
          socket.leave(roomName);
        }
      }
      socket.joinedProjects.clear();
      socket.activeWorkspaceId = null;
    };

    // Join workspace room atomically via per-socket monotonic sequencing
    const handleJoinWorkspace = async (workspaceId, ack) => {
      const requestSeq = ++socket.workspaceOpSeq;
      try {
        if (typeof workspaceId !== 'string' || !mongoose.Types.ObjectId.isValid(workspaceId)) {
          if (requestSeq === socket.workspaceOpSeq) {
            leaveAllWorkspaceAndProjectRooms();
          }
          socket.emit('error', { message: 'Invalid workspace ID' });
          ack?.({ ok: false, error: 'Invalid workspace ID' });
          return;
        }

        const workspaceIdStr = workspaceId.trim();
        const isMember = await WorkspaceMember.findOne({
          workspace: workspaceIdStr,
          user: socket.userId,
        });

        // Ignore superseded / stale async lookups so older requests cannot overwrite newer workspace state
        if (requestSeq !== socket.workspaceOpSeq || socket.disconnected) {
          ack?.({ ok: false, stale: true, error: 'Superseded by a newer workspace request' });
          return;
        }

        if (!isMember) {
          leaveAllWorkspaceAndProjectRooms();
          socket.emit('error', { message: 'Not authorized for workspace room' });
          ack?.({ ok: false, error: 'Not authorized for workspace room' });
          return;
        }

        // Clean up prior workspace and its project subscriptions atomically on switch
        for (const roomName of Array.from(socket.rooms)) {
          if (roomName.startsWith('workspace:') && roomName !== `workspace:${workspaceIdStr}`) {
            socket.leave(roomName);
          }
        }
        for (const [pid, wsId] of Array.from(socket.joinedProjects.entries())) {
          if (wsId !== workspaceIdStr) {
            socket.leave(`project:${pid}`);
            socket.joinedProjects.delete(pid);
          }
        }

        socket.activeWorkspaceId = workspaceIdStr;
        const targetRoom = `workspace:${workspaceIdStr}`;
        if (!socket.rooms.has(targetRoom)) {
          socket.join(targetRoom);
        }
        ack?.({ ok: true, workspaceId: workspaceIdStr });
      } catch (err) {
        console.error('Socket join_workspace error:', err);
        if (requestSeq === socket.workspaceOpSeq) {
          leaveAllWorkspaceAndProjectRooms();
        }
        ack?.({ ok: false, error: 'Failed to join workspace room' });
      }
    };

    const handleLeaveWorkspace = (workspaceId, ack) => {
      socket.workspaceOpSeq += 1;
      if (typeof workspaceId === 'string' && workspaceId) {
        const workspaceIdStr = workspaceId.trim();
        socket.leave(`workspace:${workspaceIdStr}`);
        leaveProjectRoomsForWorkspace(workspaceIdStr);
        if (socket.activeWorkspaceId === workspaceIdStr) {
          socket.activeWorkspaceId = null;
        }
      }
      ack?.({ ok: true });
    };

    // Join project room strictly after verifying active workspace context, project access, and workspace stability
    const handleJoinProject = async (projectId, ack) => {
      try {
        if (typeof projectId !== 'string' || !mongoose.Types.ObjectId.isValid(projectId)) {
          socket.emit('error', { message: 'Invalid project ID' });
          ack?.({ ok: false, error: 'Invalid project ID' });
          return;
        }

        const projectIdStr = projectId.trim();
        const expectedWsSeq = socket.workspaceOpSeq;
        const expectedWorkspaceId = socket.activeWorkspaceId;

        if (!expectedWorkspaceId) {
          socket.leave(`project:${projectIdStr}`);
          socket.joinedProjects.delete(projectIdStr);
          socket.emit('error', { message: 'Active workspace required before joining project room' });
          ack?.({ ok: false, error: 'Active workspace required before joining project room' });
          return;
        }

        const access = await checkProjectAccess(projectIdStr, socket.userId);

        if (expectedWsSeq !== socket.workspaceOpSeq || socket.activeWorkspaceId !== expectedWorkspaceId || socket.disconnected) {
          socket.leave(`project:${projectIdStr}`);
          socket.joinedProjects.delete(projectIdStr);
          ack?.({ ok: false, stale: true, error: 'Workspace changed while joining project room' });
          return;
        }

        if (!access.found || !access.allowed) {
          socket.leave(`project:${projectIdStr}`);
          socket.joinedProjects.delete(projectIdStr);
          socket.emit('error', { message: 'Not authorized for project room' });
          ack?.({ ok: false, error: 'Not authorized for project room' });
          return;
        }

        const projectWorkspaceId = toIdStr(access.project.workspace);
        if (socket.activeWorkspaceId !== projectWorkspaceId) {
          socket.leave(`project:${projectIdStr}`);
          socket.joinedProjects.delete(projectIdStr);
          socket.emit('error', { message: 'Not authorized for project outside active workspace' });
          ack?.({ ok: false, error: 'Not authorized for project outside active workspace' });
          return;
        }

        const targetRoom = `project:${projectIdStr}`;
        if (!socket.rooms.has(targetRoom)) {
          socket.join(targetRoom);
        }
        socket.joinedProjects.set(projectIdStr, projectWorkspaceId);
        ack?.({ ok: true, projectId: projectIdStr, workspaceId: projectWorkspaceId });
      } catch (err) {
        console.error('Socket join_project error:', err);
        ack?.({ ok: false, error: 'Failed to join project room' });
      }
    };

    const handleLeaveProject = (projectId, ack) => {
      if (typeof projectId === 'string' && projectId) {
        const projectIdStr = projectId.trim();
        socket.leave(`project:${projectIdStr}`);
        socket.joinedProjects.delete(projectIdStr);
      }
      ack?.({ ok: true });
    };

    socket.on('join_workspace', handleJoinWorkspace);
    socket.on('leave_workspace', handleLeaveWorkspace);
    socket.on('join_project', handleJoinProject);
    socket.on('leave_project', handleLeaveProject);

    socket.on('disconnect', () => {
      socket.joinedProjects.clear();
      socket.off('join_workspace', handleJoinWorkspace);
      socket.off('leave_workspace', handleLeaveWorkspace);
      socket.off('join_project', handleJoinProject);
      socket.off('leave_project', handleLeaveProject);
      socket.removeAllListeners();
    });
  });

  ioInstance = io;
  return io;
};

export const getIO = () => {
  return ioInstance;
};

// Real-time workspace-wide event broadcaster (strictly for non-project-confidential events)
export const broadcastWorkspaceEvent = (workspaceId, event, data) => {
  const wsId = toIdStr(workspaceId);
  if (ioInstance && wsId) {
    ioInstance.to(`workspace:${wsId}`).emit(event, data);
  }
};

// Real-time project-scoped event broadcaster (reaches only verified project:<projectId> room members)
export const broadcastProjectEvent = (projectId, event, data) => {
  const pid = toIdStr(projectId);
  if (ioInstance && pid) {
    ioInstance.to(`project:${pid}`).emit(event, data);
  }
};

export const sendUserEvent = (userId, event, data) => {
  const uid = toIdStr(userId);
  if (ioInstance && uid) {
    ioInstance.to(`user:${uid}`).emit(event, data);
  }
};

// Lightweight project-list invalidation broadcaster scoped strictly to authorized users' user:<id> rooms
export const broadcastProjectListUpdate = (userIds = [], payload = {}) => {
  if (!ioInstance) return;
  const uniqueIds = new Set((Array.isArray(userIds) ? userIds : [userIds]).map(toIdStr).filter(Boolean));
  for (const uid of uniqueIds) {
    ioInstance.to(`user:${uid}`).emit('projects:list_updated', payload);
  }
};

// Evicts any socket in project:<projectId> that is no longer authorized by checkProjectAccess
export const syncProjectRoomAccess = async (projectOrId) => {
  if (!ioInstance || !projectOrId) return;
  const projectId = toIdStr(projectOrId._id || projectOrId);
  if (!projectId) return;

  const room = `project:${projectId}`;
  const sockets = await ioInstance.in(room).fetchSockets();
  if (!sockets || sockets.length === 0) return;

  await Promise.all(
    sockets.map(async (s) => {
      try {
        const access = await checkProjectAccess(projectOrId, s.userId);
        if (!access.found || !access.allowed) {
          s.leave(room);
          s.joinedProjects?.delete(projectId);
        }
      } catch {
        s.leave(room);
        s.joinedProjects?.delete(projectId);
      }
    })
  );
};

export const clearProjectRoom = async (projectId) => {
  const pid = toIdStr(projectId);
  if (!ioInstance || !pid) return;
  const room = `project:${pid}`;
  const sockets = await ioInstance.in(room).fetchSockets();
  for (const s of sockets) {
    s.leave(room);
    s.joinedProjects?.delete(pid);
  }
};

export const revokeUserWorkspaceSocketAccess = async (userId, workspaceId) => {
  if (!ioInstance || !userId || !workspaceId) return;
  const userIdStr = toIdStr(userId);
  const workspaceIdStr = toIdStr(workspaceId);
  const sockets = await ioInstance.in(`user:${userIdStr}`).fetchSockets();
  if (!sockets || sockets.length === 0) return;

  const workspaceProjectIds = new Set(
    (await Project.find({ workspace: workspaceIdStr }).distinct('_id')).map((id) => id.toString())
  );

  for (const s of sockets) {
    s.leave(`workspace:${workspaceIdStr}`);
    if (s.activeWorkspaceId === workspaceIdStr) {
      s.activeWorkspaceId = null;
    }
    for (const roomName of Array.from(s.rooms || [])) {
      if (!roomName.startsWith('project:')) continue;
      const pid = roomName.slice('project:'.length);
      if (s.joinedProjects?.get(pid) === workspaceIdStr || workspaceProjectIds.has(pid)) {
        s.leave(roomName);
        s.joinedProjects?.delete(pid);
      }
    }
  }
};

export const syncUserWorkspaceProjectRooms = async (userId, workspaceId, updatedMembership = null) => {
  if (!ioInstance || !userId || !workspaceId) return;
  const userIdStr = toIdStr(userId);
  const workspaceIdStr = toIdStr(workspaceId);
  const sockets = await ioInstance.in(`user:${userIdStr}`).fetchSockets();
  if (!sockets || sockets.length === 0) return;

  const workspaceProjectIds = new Set(
    (await Project.find({ workspace: workspaceIdStr }).distinct('_id')).map((id) => id.toString())
  );

  for (const s of sockets) {
    for (const roomName of Array.from(s.rooms || [])) {
      if (!roomName.startsWith('project:')) continue;
      const pid = roomName.slice('project:'.length);
      if (s.joinedProjects?.get(pid) !== workspaceIdStr && !workspaceProjectIds.has(pid)) continue;
      try {
        const access = await checkProjectAccess(pid, userIdStr, updatedMembership);
        if (!access.found || !access.allowed) {
          s.leave(roomName);
          s.joinedProjects?.delete(pid);
        }
      } catch {
        s.leave(roomName);
        s.joinedProjects?.delete(pid);
      }
    }
  }
};

export const clearWorkspaceAndProjectRooms = async (workspaceId, projectIds = []) => {
  if (!ioInstance || !workspaceId) return;
  const wsId = toIdStr(workspaceId);
  const wsSockets = await ioInstance.in(`workspace:${wsId}`).fetchSockets();
  for (const s of wsSockets) {
    s.leave(`workspace:${wsId}`);
    if (s.activeWorkspaceId === wsId) {
      s.activeWorkspaceId = null;
    }
  }
  for (const pid of projectIds) {
    await clearProjectRoom(pid);
  }
};

export const disconnectUserSockets = async (userId) => {
  const uid = toIdStr(userId);
  if (!ioInstance || !uid) return;
  const sockets = await ioInstance.in(`user:${uid}`).fetchSockets();
  for (const s of sockets) {
    s.disconnect(true);
  }
};
