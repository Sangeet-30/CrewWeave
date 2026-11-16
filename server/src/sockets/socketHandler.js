import { Server } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt.js';
import WorkspaceMember from '../models/WorkspaceMember.js';

let ioInstance = null;

export const initSocket = (httpServer, corsOptions) => {
  const io = new Server(httpServer, {
    cors: corsOptions,
    pingTimeout: 60000,
  });

  // Authenticate socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const decoded = verifyAccessToken(token);
      socket.userId = decoded.userId;
      next();
    } catch (err) {
      next(new Error('Invalid socket authentication token'));
    }
  });

  io.on('connection', (socket) => {
    // Join personal user room for direct notifications
    socket.join(`user:${socket.userId}`);

    // Join workspace room after verifying membership
    socket.on('join_workspace', async (workspaceId) => {
      try {
        const isMember = await WorkspaceMember.findOne({
          workspace: workspaceId,
          user: socket.userId,
        });

        if (isMember) {
          socket.join(`workspace:${workspaceId}`);
        } else {
          socket.emit('error', { message: 'Not authorized for workspace room' });
        }
      } catch (err) {
        console.error('Socket join_workspace error:', err);
      }
    });

    socket.on('leave_workspace', (workspaceId) => {
      socket.leave(`workspace:${workspaceId}`);
    });

    socket.on('disconnect', () => {
      // Disconnected
    });
  });

  ioInstance = io;
  return io;
};

export const getIO = () => {
  return ioInstance;
};

// Real-time notification and event broadcaster
export const broadcastWorkspaceEvent = (workspaceId, event, data) => {
  if (ioInstance) {
    ioInstance.to(`workspace:${workspaceId}`).emit(event, data);
  }
};

export const sendUserEvent = (userId, event, data) => {
  if (ioInstance) {
    ioInstance.to(`user:${userId}`).emit(event, data);
  }
};
