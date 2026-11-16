#!/usr/bin/env node

/**
 * CrewWeave - Single-Command Development Process Launcher
 * "Work Together. Move Forward."
 *
 * Spawns the Express backend server and the Vite React frontend client concurrently
 * with colorized prefixes, graceful shutdown handlers, and exit code forwarding.
 */

import concurrently from 'concurrently';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the environment configuration from server/.env
dotenv.config({ path: path.resolve(__dirname, 'server/.env') });

const SERVER_PORT = process.env.PORT || 5000;
const CLIENT_PORT = process.env.CLIENT_PORT || 5173;
const DB_NAME = process.env.MONGODB_DB_NAME || 'CrewWeave';

console.log('╔════════════════════════════════════════════════════════════╗');
console.log('║                      CREWWEAVE SaaS                        ║');
console.log('║              Work Together. Move Forward.                  ║');
console.log('╚════════════════════════════════════════════════════════════╝');
console.log(`📡 Backend API:     http://localhost:${SERVER_PORT}/api/v1`);
console.log(`💻 Frontend Client: http://localhost:${CLIENT_PORT}`);
console.log(`🗄️ Database:        ${DB_NAME}`);
console.log('──────────────────────────────────────────────────────────────');
console.log('⚡ Launching Server and Client concurrently...\n');

const { result, commands } = concurrently(
  [
    {
      command: 'npm --prefix server run dev',
      name: 'server',
      prefixColor: 'magenta.bold',
      env: { ...process.env, FORCE_COLOR: '1' },
    },
    {
      command: 'npm --prefix client run dev',
      name: 'client',
      prefixColor: 'cyan.bold',
      env: { ...process.env, FORCE_COLOR: '1' },
    },
  ],
  {
    prefix: '[{name}]',
    killOthers: ['failure'],
    restartTries: 0,
  }
);

// Graceful shutdown handling for SIGINT and SIGTERM
const shutdown = (signal) => {
  console.log(`\n[CrewWeave Launcher] Received ${signal}. Terminating child processes...`);
  commands.forEach((cmd) => {
    try {
      cmd.kill(signal);
    } catch {
      // Process might already be stopping
    }
  });
  setTimeout(() => process.exit(0), 1000);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

result.then(
  () => {
    console.log('[CrewWeave Launcher] All processes finished cleanly.');
    process.exit(0);
  },
  (failures) => {
    // If stopped by user (SIGINT/SIGTERM), exit cleanly
    if (Array.isArray(failures) && failures.every((f) => f.exitCode === 0 || f.exitCode === 130 || f.exitCode === 143)) {
      process.exit(0);
    }
    console.error('[CrewWeave Launcher] One or more processes exited with failure.');
    process.exit(1);
  }
);
