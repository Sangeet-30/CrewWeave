import path from 'path';
import multer from 'multer';
import mongoose from 'mongoose';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';
import Upload from '../models/Upload.js';
import Task from '../models/Task.js';
import WorkspaceMember, { ROLES } from '../models/WorkspaceMember.js';
import { checkProjectAccess } from '../utils/projectAuth.js';
import {
  destroyCloudinaryAsset,
  inferResourceType,
  isAssetStillReferenced,
} from '../services/cloudinaryCleanupService.js';

// Multer memory storage with 10MB limit
const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'application/zip',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.pdf',
  '.txt',
  '.zip',
]);

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.svg' || file.mimetype === 'image/svg+xml') {
      return cb(new Error('SVG uploads are prohibited for security reasons. Please use PNG, JPEG, or WebP.'));
    }
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error(`File extension "${ext}" is not permitted.`));
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error(`MIME type "${file.mimetype}" is not permitted.`));
    }
    cb(null, true);
  },
});

const validateFileSignature = (buffer, mimeType, extension) => {
  if (!buffer || buffer.length < 4) return false;

  // SVG uploads are rejected
  if (mimeType === 'image/svg+xml' || extension === '.svg') {
    return false;
  }

  // JPEG: FF D8 FF
  if (mimeType === 'image/jpeg' || ['.jpg', '.jpeg'].includes(extension)) {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  // PNG: 89 50 4E 47
  if (mimeType === 'image/png' || extension === '.png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  // GIF: 47 49 46 38
  if (mimeType === 'image/gif' || extension === '.gif') {
    return buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38;
  }
  // WebP: RIFF .... WEBP
  if (mimeType === 'image/webp' || extension === '.webp') {
    if (buffer.length < 12) return false;
    const riff = buffer.toString('ascii', 0, 4);
    const webp = buffer.toString('ascii', 8, 12);
    return riff === 'RIFF' && webp === 'WEBP';
  }
  // PDF: %PDF
  if (mimeType === 'application/pdf' || extension === '.pdf') {
    return buffer.toString('ascii', 0, 4) === '%PDF';
  }
  // ZIP: PK (50 4B)
  if (mimeType === 'application/zip' || extension === '.zip') {
    return buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  // TXT: plain text UTF-8 without binary null bytes
  if (mimeType === 'text/plain' || extension === '.txt') {
    return !buffer.includes(0x00);
  }

  return false;
};

// Controlled Cloudinary folders
const CONTROLLED_FOLDERS = {
  avatar: 'crewweave/avatars',
  avatars: 'crewweave/avatars',
  cover: 'crewweave/covers',
  covers: 'crewweave/covers',
  attachment: 'crewweave/attachments',
  attachments: 'crewweave/attachments',
  default: 'crewweave/attachments',
};

function resolveUploadTarget(req) {
  let target = req.params.id || req.params.publicId || req.params[0] || '';
  if (!target && req.path) {
    target = req.path.replace(/^\//, '');
  }
  return decodeURIComponent(target);
}

async function findUploadByTarget(target) {
  const query = mongoose.Types.ObjectId.isValid(target)
    ? { $or: [{ _id: target }, { publicId: target }] }
    : { publicId: target };
  return Upload.findOne(query);
}

export const uploadFile = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded.' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const isValidSignature = validateFileSignature(req.file.buffer, req.file.mimetype, ext);

    if (!isValidSignature) {
      return res.status(400).json({
        success: false,
        message: 'File content does not match its reported type or contains prohibited executable code.',
      });
    }

    // Determine target controlled folder safely
    const requestedType = (req.body.type || req.body.folder || 'attachment').toLowerCase().trim();
    const targetFolder = CONTROLLED_FOLDERS[requestedType] || CONTROLLED_FOLDERS.default;

    // Resolve optional task/project/workspace scope and verify authorization BEFORE uploading externally
    let verifiedWorkspaceId = req.body.workspaceId || req.body.workspace || req.headers['x-workspace-id'] || null;
    let verifiedProjectId = req.body.projectId || req.body.project || null;
    let verifiedTaskId = req.body.taskId || req.body.task || null;

    if (verifiedTaskId) {
      const taskDoc = await Task.findById(verifiedTaskId);
      if (!taskDoc) {
        return res.status(404).json({ success: false, message: 'Target task not found.' });
      }
      verifiedProjectId = taskDoc.project.toString();
      verifiedWorkspaceId = taskDoc.workspace.toString();
    }

    if (verifiedProjectId) {
      const access = await checkProjectAccess(verifiedProjectId, req.user._id);
      if (!access.found) {
        return res.status(404).json({ success: false, message: 'Target project not found.' });
      }
      if (!access.allowed) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have access to upload files for this project.',
        });
      }
      if (access.membership?.role === ROLES.VIEWER) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Viewers are not permitted to upload project or task files.',
        });
      }
      verifiedWorkspaceId = access.project.workspace.toString();
    } else if (verifiedWorkspaceId) {
      const membership = await WorkspaceMember.findOne({
        workspace: verifiedWorkspaceId,
        user: req.user._id,
      });

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You are not an active member of the specified workspace.',
        });
      }

      if (membership.role === ROLES.VIEWER && targetFolder === 'crewweave/attachments') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Viewers are not permitted to upload project or task attachments.',
        });
      }
    }

    if (!isCloudinaryConfigured) {
      return res.status(503).json({
        success: false,
        code: 'CLOUDINARY_NOT_CONFIGURED',
        message: 'Cloudinary storage service is not configured. Please set Cloudinary credentials in server environment.',
      });
    }

    const expectedResourceType = inferResourceType(req.file.mimetype);
    let fileUrl = '';
    let publicId = '';
    let uploadedResourceType = expectedResourceType;

    try {
      const result = await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: targetFolder,
            resource_type: expectedResourceType === 'raw' ? 'raw' : 'auto',
          },
          (error, uploadResult) => {
            if (error) reject(error);
            else resolve(uploadResult);
          }
        );
        uploadStream.on('error', reject);
        uploadStream.end(req.file.buffer);
      });

      if (!result || !result.secure_url || !result.public_id) {
        throw new Error('Incomplete upload response from Cloudinary.');
      }

      fileUrl = result.secure_url;
      publicId = result.public_id;
      uploadedResourceType = result.resource_type || expectedResourceType;
    } catch (uploadErr) {
      console.error('[Upload] Cloudinary upload failed:', uploadErr?.message || 'Unknown error');
      return res.status(502).json({
        success: false,
        code: 'CLOUDINARY_UPLOAD_FAILED',
        message: uploadErr?.message || 'Failed to upload file to Cloudinary.',
      });
    }

    // Persist metadata in MongoDB; if DB persistence fails, roll back Cloudinary asset cleanly
    let uploadDoc;
    try {
      uploadDoc = await Upload.create({
        uploader: req.user._id,
        workspace: verifiedWorkspaceId || undefined,
        project: verifiedProjectId || undefined,
        task: verifiedTaskId || undefined,
        publicId,
        url: fileUrl,
        name: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
        resourceType: uploadedResourceType,
        folder: targetFolder,
        status: 'active',
      });
    } catch (dbError) {
      console.error('[Upload] MongoDB persistence failed after Cloudinary upload. Rolling back Cloudinary asset:', dbError.message);
      const cleanup = await destroyCloudinaryAsset({ publicId, resourceType: uploadedResourceType });
      if (!cleanup.ok) {
        console.error(`[Upload] Compensation cleanup failed for ${publicId}:`, cleanup.error);
      }
      return res.status(500).json({
        success: false,
        code: 'UPLOAD_PERSISTENCE_FAILED',
        message: 'Failed to save upload metadata. Upload was rolled back.',
      });
    }

    res.status(201).json({
      success: true,
      message: 'File uploaded successfully.',
      data: {
        id: uploadDoc._id,
        url: fileUrl,
        publicId,
        name: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
        resourceType: uploadedResourceType,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getFileMetadata = async (req, res, next) => {
  try {
    const target = resolveUploadTarget(req);
    const uploadDoc = await findUploadByTarget(target);

    if (!uploadDoc) {
      return res.status(404).json({
        success: false,
        message: 'Upload not found.',
      });
    }

    const isUploader = uploadDoc.uploader.toString() === req.user._id.toString();

    if (uploadDoc.project) {
      const access = await checkProjectAccess(uploadDoc.project, req.user._id);
      if (!access.allowed) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have access to this project file.',
        });
      }
    } else if (uploadDoc.workspace) {
      const membership = await WorkspaceMember.findOne({
        workspace: uploadDoc.workspace,
        user: req.user._id,
      });
      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have access to this workspace file.',
        });
      }
    } else if (!isUploader) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to this file.',
      });
    }

    res.json({
      success: true,
      data: uploadDoc,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteFile = async (req, res, next) => {
  try {
    const target = resolveUploadTarget(req);
    const uploadDoc = await findUploadByTarget(target);

    if (!uploadDoc) {
      return res.status(404).json({
        success: false,
        message: 'File not found or unauthorized to delete.',
      });
    }

    const isUploader = uploadDoc.uploader.toString() === req.user._id.toString();
    let isWorkspaceAdmin = false;
    let hasProjectPermission = true;

    if (uploadDoc.workspace) {
      const membership = await WorkspaceMember.findOne({
        workspace: uploadDoc.workspace,
        user: req.user._id,
      });
      if (membership && [ROLES.OWNER, ROLES.ADMIN].includes(membership.role)) {
        isWorkspaceAdmin = true;
      }
    }

    if (uploadDoc.project && !isWorkspaceAdmin) {
      const access = await checkProjectAccess(uploadDoc.project, req.user._id);
      hasProjectPermission = access.allowed && access.membership?.role !== ROLES.VIEWER;
    }

    if ((!isUploader && !isWorkspaceAdmin) || (!hasProjectPermission && !isWorkspaceAdmin)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to delete this file.',
      });
    }

    const targetPublicId = uploadDoc.publicId;
    const resourceType = inferResourceType(uploadDoc.mimeType, uploadDoc.url, uploadDoc.resourceType);

    if (targetPublicId && !targetPublicId.startsWith('local_')) {
      const stillReferenced = await isAssetStillReferenced({
        url: uploadDoc.url,
        publicId: targetPublicId,
      });

      if (!stillReferenced) {
        const destroyResult = await destroyCloudinaryAsset({
          publicId: targetPublicId,
          resourceType,
        });

        if (!destroyResult.ok) {
          uploadDoc.status = 'pending_deletion';
          uploadDoc.deleteError = String(destroyResult.error || 'Cloudinary deletion failed').slice(0, 500);
          await uploadDoc.save();

          return res.status(502).json({
            success: false,
            code: 'CLOUDINARY_DELETE_FAILED',
            message: 'Failed to delete asset from Cloudinary. Database record preserved for retry.',
          });
        }
      }
    }

    await Upload.deleteOne({ _id: uploadDoc._id });

    res.json({
      success: true,
      message: 'File deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
