import './config/env.js';
import http from 'http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/database.js';
import { corsOptions } from './config/cors.js';
import { initSocket } from './sockets/socketHandler.js';
import { startDeadlineReminderScheduler } from './jobs/deadlineReminderJob.js';
import {
  startCloudinaryCleanupScheduler,
  stopCloudinaryCleanupScheduler,
} from './jobs/cloudinaryCleanupJob.js';

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Explicitly connect to database before accepting requests
    await connectDB();

    const server = http.createServer(app);

    // Initialize Socket.IO
    initSocket(server, corsOptions);

    // Start background job for deadline reminders
    startDeadlineReminderScheduler();

    // Start background job for retrying pending Cloudinary deletions
    startCloudinaryCleanupScheduler();

    server.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(`🚀 CrewWeave Server running on port ${PORT}`);
      console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🔗 REST API base: http://localhost:${PORT}/api/v1`);
      console.log(`===============================================`);
    });

    const gracefulShutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Closing gracefully...`);
      stopCloudinaryCleanupScheduler();
      server.close(async () => {
        await disconnectDB();
        console.log('[Server] Database disconnected. Process exiting.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (error) {
    console.error('[Server Error] Startup failed:', error.message);
    process.exit(1);
  }
};

startServer();
