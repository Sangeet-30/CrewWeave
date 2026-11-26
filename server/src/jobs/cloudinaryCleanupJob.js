import mongoose from 'mongoose';
import { isCloudinaryConfigured } from '../config/cloudinary.js';
import { retryPendingCloudinaryDeletions } from '../services/cloudinaryCleanupService.js';

export const DEFAULT_CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
export const MIN_CLEANUP_INTERVAL_MS = 30 * 1000; // 30 seconds
export const MAX_CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 60 minutes

let cleanupIntervalHandle = null;
let initialTimerHandle = null;
let isCleanupJobRunning = false;

/**
 * Bounds configured interval between 30 seconds and 60 minutes.
 */
export function getBoundedCleanupIntervalMs(intervalMs = DEFAULT_CLEANUP_INTERVAL_MS) {
  const numeric = Number(intervalMs);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return DEFAULT_CLEANUP_INTERVAL_MS;
  }
  return Math.max(MIN_CLEANUP_INTERVAL_MS, Math.min(MAX_CLEANUP_INTERVAL_MS, Math.round(numeric)));
}

/**
 * Executes a single pending-deletion cleanup pass with concurrency protection
 * so overlapping scheduled ticks cannot run duplicate retries concurrently.
 */
export async function runCloudinaryCleanupJob({
  respectBackoff = true,
  filter = {},
  retryRunner = retryPendingCloudinaryDeletions,
} = {}) {
  if (isCleanupJobRunning) {
    return { skipped: true, reason: 'already_running', succeeded: 0, failed: 0 };
  }

  if (mongoose.connection.readyState !== 1) {
    return { skipped: true, reason: 'db_not_connected', succeeded: 0, failed: 0 };
  }

  if (!isCloudinaryConfigured) {
    return { skipped: true, reason: 'cloudinary_not_configured', succeeded: 0, failed: 0 };
  }

  isCleanupJobRunning = true;
  try {
    const result = await retryRunner(filter, { respectBackoff });
    if (result.succeeded > 0 || result.failed > 0) {
      console.log(
        `[Cloudinary Cleanup Job] Completed retry sweep: succeeded=${result.succeeded}, failed=${result.failed}`
      );
    }
    return { skipped: false, ...result };
  } catch (error) {
    console.error('[Cloudinary Cleanup Job Error]:', error?.message || 'Unknown error');
    return { skipped: false, succeeded: 0, failed: 0, error: error?.message || 'Unknown error' };
  } finally {
    isCleanupJobRunning = false;
  }
}

/**
 * Starts the singleton scheduled Cloudinary pending-deletion retry job once per process.
 */
export function startCloudinaryCleanupScheduler(
  intervalMs = DEFAULT_CLEANUP_INTERVAL_MS,
  { initialDelayMs = 15000 } = {}
) {
  if (cleanupIntervalHandle || initialTimerHandle) {
    return {
      started: false,
      alreadyRunning: true,
      interval: cleanupIntervalHandle,
    };
  }

  const boundedIntervalMs = getBoundedCleanupIntervalMs(intervalMs);
  const boundedInitialDelayMs = Math.max(1000, Math.min(boundedIntervalMs, Number(initialDelayMs) || 15000));

  initialTimerHandle = setTimeout(() => {
    initialTimerHandle = null;
    runCloudinaryCleanupJob({ respectBackoff: true }).catch(() => {});
  }, boundedInitialDelayMs);
  initialTimerHandle.unref?.();

  cleanupIntervalHandle = setInterval(() => {
    runCloudinaryCleanupJob({ respectBackoff: true }).catch(() => {});
  }, boundedIntervalMs);
  cleanupIntervalHandle.unref?.();

  return {
    started: true,
    alreadyRunning: false,
    intervalMs: boundedIntervalMs,
    interval: cleanupIntervalHandle,
  };
}

export function stopCloudinaryCleanupScheduler() {
  if (initialTimerHandle) {
    clearTimeout(initialTimerHandle);
    initialTimerHandle = null;
  }
  if (cleanupIntervalHandle) {
    clearInterval(cleanupIntervalHandle);
    cleanupIntervalHandle = null;
  }
}

export function getCloudinarySchedulerStatus() {
  return {
    scheduled: Boolean(cleanupIntervalHandle || initialTimerHandle),
    running: isCleanupJobRunning,
  };
}
