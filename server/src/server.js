import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import app from './app.js';
import { connectDB, disconnectDB } from './config/database.js';
import { corsOptions } from './config/cors.js';
import { initSocket } from './sockets/socketHandler.js';
import { startDeadlineReminderScheduler } from './jobs/deadlineReminderJob.js';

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

    server.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(`🚀 CrewWeave Server running on port ${PORT}`);
      console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🔗 REST API base: http://localhost:${PORT}/api/v1`);
      console.log(`===============================================`);
    });

    const gracefulShutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Closing gracefully...`);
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
