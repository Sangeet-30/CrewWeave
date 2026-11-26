import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/database.js';
import { cloudinary } from '../config/cloudinary.js';
import User from '../models/User.js';
import Upload from '../models/Upload.js';
import {
  retryPendingCloudinaryDeletions,
  computeCloudinaryRetryDelayMs,
  sanitizeCleanupError,
} from '../services/cloudinaryCleanupService.js';
import {
  runCloudinaryCleanupJob,
  startCloudinaryCleanupScheduler,
  stopCloudinaryCleanupScheduler,
  getCloudinarySchedulerStatus,
  getBoundedCleanupIntervalMs,
  MIN_CLEANUP_INTERVAL_MS,
  MAX_CLEANUP_INTERVAL_MS,
} from '../jobs/cloudinaryCleanupJob.js';

describe('Cloudinary Pending-Deletion Retry & Scheduler Reliability', () => {
  let testUser;
  let originalDestroy;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await connectDB();
    originalDestroy = cloudinary.uploader.destroy;
    testUser = await User.create({
      name: 'Cleanup Scheduler Tester',
      email: 'cleanup-job@test.io',
      passwordHash: await User.hashPassword('Password123!'),
    });
  }, 60000);

  afterEach(async () => {
    stopCloudinaryCleanupScheduler();
    cloudinary.uploader.destroy = originalDestroy;
    await Upload.deleteMany({ uploader: testUser._id });
  });

  afterAll(async () => {
    stopCloudinaryCleanupScheduler();
    cloudinary.uploader.destroy = originalDestroy;
    await User.deleteOne({ _id: testUser._id });
    await disconnectDB();
  }, 30000);

  const createPendingUpload = (suffix, overrides = {}) =>
    Upload.create({
      uploader: testUser._id,
      publicId: `crewweave/attachments/retry_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      url: `https://res.cloudinary.com/bg0ctnke/image/upload/v1/crewweave/attachments/retry_${suffix}.png`,
      name: `retry_${suffix}.png`,
      size: 512,
      mimeType: 'image/png',
      resourceType: 'image',
      folder: 'crewweave/attachments',
      status: 'pending_deletion',
      deleteError: 'Initial failure',
      ...overrides,
    });

  it('retries and removes Upload record when Cloudinary deletion succeeds, skipping active records', async () => {
    const pendingDoc = await createPendingUpload('ok');
    const activeDoc = await createPendingUpload('active', { status: 'active', deleteError: '' });

    const destroySpy = vi.fn().mockResolvedValue({ result: 'ok' });
    cloudinary.uploader.destroy = destroySpy;

    const result = await retryPendingCloudinaryDeletions({ uploader: testUser._id });

    expect(result.succeeded).toBe(1);
    expect(result.failed).toBe(0);
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(destroySpy).toHaveBeenCalledWith(pendingDoc.publicId, expect.objectContaining({ invalidate: true }));
    expect(await Upload.findById(pendingDoc._id)).toBeNull();
    expect(await Upload.findById(activeDoc._id)).not.toBeNull();
  });

  it('cleans up MongoDB metadata when Cloudinary confirms asset is already missing ("not found")', async () => {
    const missingDoc = await createPendingUpload('notfound');
    cloudinary.uploader.destroy = vi.fn().mockResolvedValue({ result: 'not found' });

    const result = await retryPendingCloudinaryDeletions({ _id: missingDoc._id });

    expect(result.succeeded).toBe(1);
    expect(result.failed).toBe(0);
    expect(await Upload.findById(missingDoc._id)).toBeNull();
  });

  it('preserves metadata, increments retryCount, masks secrets in errors, and enforces backoff across repeated failures', async () => {
    const failDoc = await createPendingUpload('repeatfail');

    cloudinary.uploader.destroy = vi.fn().mockRejectedValue(
      new Error('Cloudinary timeout https://user:supersecret@api.cloudinary.com api_key=12345 api_secret=topsecret')
    );

    // Failure attempt #1
    const res1 = await retryPendingCloudinaryDeletions({ _id: failDoc._id });
    expect(res1.succeeded).toBe(0);
    expect(res1.failed).toBe(1);

    const afterFail1 = await Upload.findById(failDoc._id);
    expect(afterFail1).not.toBeNull();
    expect(afterFail1.status).toBe('pending_deletion');
    expect(afterFail1.retryCount).toBe(1);
    expect(afterFail1.lastRetryAt).toBeInstanceOf(Date);
    expect(afterFail1.nextRetryAt.getTime()).toBeGreaterThan(Date.now());
    expect(afterFail1.deleteError).not.toContain('supersecret');
    expect(afterFail1.deleteError).not.toContain('topsecret');

    // Scheduled backoff check: when nextRetryAt is in the future, respectBackoff=true skips immediate retry
    const skippedDueToBackoff = await retryPendingCloudinaryDeletions({ _id: failDoc._id }, { respectBackoff: true });
    expect(skippedDueToBackoff.attempted).toBe(0);

    // Exponential backoff delay is bounded cleanly
    expect(computeCloudinaryRetryDelayMs(0)).toBe(60 * 1000);
    expect(computeCloudinaryRetryDelayMs(2)).toBe(4 * 60 * 1000);
    expect(computeCloudinaryRetryDelayMs(20)).toBe(60 * 60 * 1000);
    expect(sanitizeCleanupError('api_secret=abc123')).toBe('api_secret=****');

    // Failure attempt #2 (direct retry)
    const res2 = await retryPendingCloudinaryDeletions({ _id: failDoc._id });
    expect(res2.failed).toBe(1);

    const afterFail2 = await Upload.findById(failDoc._id);
    expect(afterFail2).not.toBeNull();
    expect(afterFail2.status).toBe('pending_deletion');
    expect(afterFail2.retryCount).toBe(2);

    // Eventual recovery removes document cleanly once Cloudinary succeeds
    cloudinary.uploader.destroy = vi.fn().mockResolvedValue({ result: 'ok' });
    const res3 = await retryPendingCloudinaryDeletions({ _id: failDoc._id });
    expect(res3.succeeded).toBe(1);
    expect(await Upload.findById(failDoc._id)).toBeNull();
  });

  it('prevents duplicate scheduler startup and concurrent overlapping cleanup runs', async () => {
    expect(getBoundedCleanupIntervalMs(1000)).toBe(MIN_CLEANUP_INTERVAL_MS);
    expect(getBoundedCleanupIntervalMs(24 * 60 * 60 * 1000)).toBe(MAX_CLEANUP_INTERVAL_MS);

    const firstStart = startCloudinaryCleanupScheduler(60000, { initialDelayMs: 60000 });
    expect(firstStart.started).toBe(true);
    expect(firstStart.alreadyRunning).toBe(false);
    expect(getCloudinarySchedulerStatus().scheduled).toBe(true);

    // Duplicate start attempt returns alreadyRunning=true without creating another scheduler
    const duplicateStart = startCloudinaryCleanupScheduler(60000, { initialDelayMs: 60000 });
    expect(duplicateStart.started).toBe(false);
    expect(duplicateStart.alreadyRunning).toBe(true);

    // Concurrent execution lock prevents overlapping cleanup runs
    let releaseFirstRun;
    const gate = new Promise((resolve) => {
      releaseFirstRun = resolve;
    });
    let runnerCalls = 0;
    const slowRunner = async () => {
      runnerCalls += 1;
      await gate;
      return { succeeded: 1, failed: 0 };
    };

    const firstJobPromise = runCloudinaryCleanupJob({ retryRunner: slowRunner });
    const overlappingJobResult = await runCloudinaryCleanupJob({ retryRunner: slowRunner });

    expect(overlappingJobResult.skipped).toBe(true);
    expect(overlappingJobResult.reason).toBe('already_running');
    expect(runnerCalls).toBe(1);

    releaseFirstRun();
    const firstJobResult = await firstJobPromise;
    expect(firstJobResult.skipped).toBe(false);
    expect(firstJobResult.succeeded).toBe(1);

    stopCloudinaryCleanupScheduler();
    expect(getCloudinarySchedulerStatus().scheduled).toBe(false);
  });
});
