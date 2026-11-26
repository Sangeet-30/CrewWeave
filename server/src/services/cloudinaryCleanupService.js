import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';
import Upload from '../models/Upload.js';
import User from '../models/User.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import TaskComment from '../models/TaskComment.js';

const RAW_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/octet-stream',
]);

export function inferResourceType(mimeType = '', url = '', explicitType = '') {
  if (explicitType === 'raw' || explicitType === 'image' || explicitType === 'video') {
    return explicitType;
  }
  if (RAW_MIME_TYPES.has(mimeType)) {
    return 'raw';
  }
  if (typeof url === 'string') {
    if (url.includes('/raw/upload/')) return 'raw';
    if (url.includes('/video/upload/')) return 'video';
  }
  return 'image';
}

/**
 * Safely parses a Cloudinary secure_url belonging to CrewWeave folders
 * and extracts its { publicId, resourceType }. Returns null for non-CrewWeave/external URLs.
 */
export function extractCloudinaryAssetInfo(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('http')) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'res.cloudinary.com') {
      return null;
    }
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (cloudName && segments[0] !== cloudName) {
      return null;
    }

    const resourceType = ['image', 'raw', 'video'].includes(segments[1]) ? segments[1] : 'image';
    const match = parsed.pathname.match(/\/upload\/(?:v\d+\/)?(crewweave\/(?:avatars|covers|attachments)\/.+)$/);
    if (!match || !match[1]) {
      return null;
    }

    let publicId = decodeURIComponent(match[1]);
    // For image/video, Cloudinary public_id excludes the trailing format extension
    if (resourceType !== 'raw') {
      publicId = publicId.replace(/\.[a-zA-Z0-9]+$/, '');
    }

    return { publicId, resourceType };
  } catch (_) {
    return null;
  }
}

/**
 * Checks whether an asset URL or publicId is still actively referenced elsewhere in MongoDB.
 */
export async function isAssetStillReferenced({
  url,
  publicId,
  excludeUserId = null,
  excludeProjectId = null,
  excludeTaskId = null,
} = {}) {
  const candidates = [url].filter(Boolean);
  if (candidates.length === 0 && !publicId) return false;

  if (candidates.length > 0) {
    const userQuery = { avatar: { $in: candidates } };
    if (excludeUserId) userQuery._id = { $ne: excludeUserId };
    if (await User.exists(userQuery)) return true;

    const projectQuery = { coverImage: { $in: candidates } };
    if (excludeProjectId) projectQuery._id = { $ne: excludeProjectId };
    if (await Project.exists(projectQuery)) return true;

    const taskQuery = { 'attachments.url': { $in: candidates } };
    if (excludeTaskId) taskQuery._id = { $ne: excludeTaskId };
    if (await Task.exists(taskQuery)) return true;

    const commentQuery = { 'attachments.url': { $in: candidates } };
    if (excludeTaskId) commentQuery.task = { $ne: excludeTaskId };
    if (await TaskComment.exists(commentQuery)) return true;
  }

  if (publicId) {
    const taskPubQuery = { 'attachments.publicId': publicId };
    if (excludeTaskId) taskPubQuery._id = { $ne: excludeTaskId };
    if (await Task.exists(taskPubQuery)) return true;

    const commentPubQuery = { 'attachments.publicId': publicId };
    if (excludeTaskId) commentPubQuery.task = { $ne: excludeTaskId };
    if (await TaskComment.exists(commentPubQuery)) return true;
  }

  return false;
}

/**
 * Destroys an asset on Cloudinary safely and handles already-missing assets ('not found') cleanly.
 */
export async function destroyCloudinaryAsset({ publicId, resourceType = 'image' }) {
  if (!publicId || publicId.startsWith('local_')) {
    return { ok: true, result: 'skipped' };
  }
  if (!isCloudinaryConfigured) {
    return { ok: false, error: 'Cloudinary is not configured.' };
  }

  try {
    const res = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true,
    });

    if (res && (res.result === 'ok' || res.result === 'not found')) {
      return { ok: true, result: res.result };
    }

    return {
      ok: false,
      error: `Unexpected Cloudinary destroy response: ${res?.result || 'unknown'}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Cloudinary deletion request failed.',
    };
  }
}

const MIN_RETRY_DELAY_MS = 60 * 1000; // 1 minute
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000; // 60 minutes

/**
 * Computes bounded exponential backoff delay (1m -> 2m -> 4m ... capped at 60m).
 */
export function computeCloudinaryRetryDelayMs(retryCount = 0) {
  const safeCount = Math.max(0, Number(retryCount) || 0);
  return Math.min(MAX_RETRY_DELAY_MS, MIN_RETRY_DELAY_MS * Math.pow(2, Math.min(safeCount, 10)));
}

/**
 * Strips any credentials/secrets before saving or logging cleanup error messages.
 */
export function sanitizeCleanupError(errorMessage) {
  return String(errorMessage || 'Cloudinary deletion failed')
    .replace(/([a-z]+:\/\/[^:\s/]+:)[^@\s]+(@)/gi, '$1****$2')
    .replace(/(api_secret|api_key|secret|token|signature)=([^\s&]+)/gi, '$1=****')
    .slice(0, 500);
}

/**
 * Marks or updates an Upload document when Cloudinary deletion fails so cleanup can be retried later.
 */
async function preservePendingDeletion({ publicId, url, resourceType, errorMessage, uploader }) {
  if (!publicId) return;
  const safeError = sanitizeCleanupError(errorMessage);
  try {
    const existing = await Upload.findOne({ publicId });
    if (existing) {
      existing.status = 'pending_deletion';
      existing.deleteError = safeError;
      existing.retryCount = existing.retryCount || 0;
      existing.nextRetryAt = null;
      await existing.save();
    } else if (uploader) {
      await Upload.create({
        uploader,
        publicId,
        url: url || publicId,
        name: publicId.split('/').pop() || 'pending-cleanup',
        size: 0,
        mimeType: resourceType === 'raw' ? 'application/octet-stream' : 'image/png',
        resourceType: resourceType || 'image',
        folder: publicId.split('/').slice(0, 2).join('/') || 'crewweave/attachments',
        status: 'pending_deletion',
        deleteError: safeError,
        retryCount: 0,
        nextRetryAt: null,
      });
    }
  } catch (dbErr) {
    console.error(`[Cloudinary Cleanup] Failed to record pending_deletion for ${publicId}:`, dbErr.message);
  }
}

/**
 * Cleans up an old asset when replaced (e.g., profile avatar or project cover image).
 */
export async function cleanupReplacedAsset({
  oldUrl,
  ownerUserId,
  excludeUserId = null,
  excludeProjectId = null,
}) {
  if (!oldUrl) return { skipped: true };

  const uploadDoc = await Upload.findOne({ url: oldUrl });
  const parsedInfo = extractCloudinaryAssetInfo(oldUrl);
  const publicId = uploadDoc?.publicId || parsedInfo?.publicId;
  const resourceType = uploadDoc
    ? inferResourceType(uploadDoc.mimeType, uploadDoc.url, uploadDoc.resourceType)
    : parsedInfo?.resourceType || 'image';

  if (!publicId || publicId.startsWith('local_')) {
    return { skipped: true };
  }

  const stillUsed = await isAssetStillReferenced({
    url: oldUrl,
    publicId,
    excludeUserId,
    excludeProjectId,
  });

  if (stillUsed) {
    return { skipped: true, reason: 'still_referenced' };
  }

  const result = await destroyCloudinaryAsset({ publicId, resourceType });
  if (result.ok) {
    if (uploadDoc) {
      await Upload.deleteOne({ _id: uploadDoc._id });
    }
    return { ok: true, publicId, result: result.result };
  }

  await preservePendingDeletion({
    publicId,
    url: oldUrl,
    resourceType,
    errorMessage: result.error,
    uploader: uploadDoc?.uploader || ownerUserId,
  });
  return { ok: false, publicId, error: result.error };
}

/**
 * Executes deduplicated post-commit Cloudinary cleanup for cascade deletions (project/workspace/task/user).
 * If Cloudinary fails for any asset, preserves/records a pending_deletion Upload document for retry.
 */
export async function cleanupAssetsPostCommit(targets = [], fallbackUploaderId = null) {
  const deduped = new Map();

  for (const target of targets) {
    if (!target) continue;
    let publicId = target.publicId || '';
    let resourceType = target.resourceType || '';

    if (!publicId && target.url) {
      const info = extractCloudinaryAssetInfo(target.url);
      if (info) {
        publicId = info.publicId;
        resourceType = resourceType || info.resourceType;
      }
    }

    if (!publicId || publicId.startsWith('local_')) continue;
    if (!deduped.has(publicId)) {
      deduped.set(publicId, {
        publicId,
        url: target.url || '',
        resourceType: inferResourceType(target.mimeType, target.url, resourceType),
        uploadDocId: target.uploadDocId || null,
        uploader: target.uploader || fallbackUploaderId,
      });
    }
  }

  const summary = { deleted: [], failed: [], skippedReferenced: [] };

  for (const item of deduped.values()) {
    const stillUsed = await isAssetStillReferenced({
      url: item.url,
      publicId: item.publicId,
    });

    if (stillUsed) {
      summary.skippedReferenced.push(item.publicId);
      continue;
    }

    const res = await destroyCloudinaryAsset({
      publicId: item.publicId,
      resourceType: item.resourceType,
    });

    if (res.ok) {
      await Upload.deleteOne({ publicId: item.publicId });
      summary.deleted.push(item.publicId);
    } else {
      await preservePendingDeletion({
        publicId: item.publicId,
        url: item.url,
        resourceType: item.resourceType,
        errorMessage: res.error,
        uploader: item.uploader,
      });
      summary.failed.push({ publicId: item.publicId, error: res.error });
    }
  }

  return summary;
}

/**
 * Retries Upload documents stuck in status='pending_deletion'.
 * When respectBackoff is true (used by the scheduled background job), skips docs
 * whose nextRetryAt timestamp is still in the future.
 */
export async function retryPendingCloudinaryDeletions(filter = {}, { respectBackoff = false } = {}) {
  const query = { status: 'pending_deletion', ...filter };
  if (respectBackoff) {
    const now = new Date();
    query.$or = [{ nextRetryAt: null }, { nextRetryAt: { $exists: false } }, { nextRetryAt: { $lte: now } }];
  }

  const pendingDocs = await Upload.find(query);
  const results = { succeeded: 0, failed: 0, attempted: pendingDocs.length };

  for (const doc of pendingDocs) {
    const res = await destroyCloudinaryAsset({
      publicId: doc.publicId,
      resourceType: inferResourceType(doc.mimeType, doc.url, doc.resourceType),
    });

    if (res.ok) {
      await Upload.deleteOne({ _id: doc._id });
      results.succeeded += 1;
    } else {
      const nextRetryCount = (doc.retryCount || 0) + 1;
      const delayMs = computeCloudinaryRetryDelayMs(nextRetryCount - 1);
      doc.status = 'pending_deletion';
      doc.retryCount = nextRetryCount;
      doc.lastRetryAt = new Date();
      doc.nextRetryAt = new Date(Date.now() + delayMs);
      doc.deleteError = sanitizeCleanupError(res.error || 'Retry failed');
      await doc.save();
      results.failed += 1;
    }
  }

  return results;
}
