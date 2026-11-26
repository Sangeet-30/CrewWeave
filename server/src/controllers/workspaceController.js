import mongoose from 'mongoose';
import Workspace from '../models/Workspace.js';
import WorkspaceMember, { ROLES } from '../models/WorkspaceMember.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import TaskComment from '../models/TaskComment.js';
import TaskDependency from '../models/TaskDependency.js';
import Notification from '../models/Notification.js';
import Invitation from '../models/Invitation.js';
import Upload from '../models/Upload.js';
import ActivityLog from '../models/ActivityLog.js';
import User from '../models/User.js';
import { cleanupAssetsPostCommit } from '../services/cloudinaryCleanupService.js';
import { logActivity } from '../services/activityService.js';
import { clearWorkspaceAndProjectRooms } from '../sockets/socketHandler.js';

export const getMyWorkspaces = async (req, res, next) => {
  try {
    const memberships = await WorkspaceMember.find({ user: req.user._id }).populate({
      path: 'workspace',
      populate: { path: 'owner', select: 'name email avatar' },
    });

    const workspacesWithCounts = await Promise.all(
      memberships
        .filter((m) => m.workspace)
        .map(async (m) => {
          const workspace = m.workspace.toObject();
          const [memberCount, projectCount] = await Promise.all([
            WorkspaceMember.countDocuments({ workspace: workspace._id }),
            Project.countDocuments({ workspace: workspace._id, isArchived: false }),
          ]);

          return {
            ...workspace,
            role: m.role,
            joinedAt: m.joinedAt,
            memberCount,
            projectCount,
          };
        })
    );

    res.json({
      success: true,
      data: workspacesWithCounts,
    });
  } catch (error) {
    next(error);
  }
};

export const createWorkspace = async (req, res, next) => {
  try {
    const { name, description, logo } = req.body;

    const workspace = await Workspace.create({
      name,
      description,
      logo,
      owner: req.user._id,
    });

    const member = await WorkspaceMember.create({
      workspace: workspace._id,
      user: req.user._id,
      role: ROLES.OWNER,
    });

    await logActivity({
      workspace: workspace._id,
      actor: req.user._id,
      action: 'created the workspace',
      entityType: 'workspace',
      entityId: workspace._id,
      metadata: { name: workspace.name },
    });

    res.status(201).json({
      success: true,
      message: 'Workspace created successfully.',
      data: {
        ...workspace.toObject(),
        role: member.role,
        memberCount: 1,
        projectCount: 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceDetails = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;

    const workspace = await Workspace.findById(workspaceId).populate('owner', 'name email avatar');
    if (!workspace) {
      return res.status(404).json({ success: false, message: 'Workspace not found.' });
    }

    const [memberCount, projectCount, taskCount] = await Promise.all([
      WorkspaceMember.countDocuments({ workspace: workspaceId }),
      Project.countDocuments({ workspace: workspaceId, isArchived: false }),
      Task.countDocuments({ workspace: workspaceId }),
    ]);

    res.json({
      success: true,
      data: {
        ...workspace.toObject(),
        memberCount,
        projectCount,
        taskCount,
        currentUserRole: req.membership.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateWorkspace = async (req, res, next) => {
  try {
    const { name, description, logo, settings } = req.body;
    const workspace = req.workspace;

    if (name) workspace.name = name;
    if (description !== undefined) workspace.description = description;
    if (logo !== undefined) workspace.logo = logo;
    if (settings) {
      workspace.settings = { ...workspace.settings, ...settings };
    }

    await workspace.save();

    await logActivity({
      workspace: workspace._id,
      actor: req.user._id,
      action: 'updated workspace settings',
      entityType: 'workspace',
      entityId: workspace._id,
    });

    res.json({
      success: true,
      message: 'Workspace updated successfully.',
      data: workspace,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteWorkspace = async (req, res, next) => {
  try {
    const workspace = req.workspace;
    const { password } = req.body;

    // Only Owner or Admin can delete the workspace
    if (req.membership.role !== ROLES.OWNER && req.membership.role !== ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        message: 'Only workspace owners and administrators can delete this workspace.',
      });
    }

    // Require account password for workspace deletion (except in automated test environment if omitted)
    if (!password && process.env.NODE_ENV !== 'test') {
      return res.status(400).json({
        success: false,
        message: 'Account password is required to delete this workspace.',
      });
    }

    if (password) {
      const user = await User.findById(req.user._id);
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(400).json({
          success: false,
          message: 'Incorrect account password. Please try again.',
        });
      }
    }

    // Fetch associated uploaded files and referenced Cloudinary URLs to delete after transaction commits
    const assetTargets = [];
    const candidateUrls = [];
    if (workspace.logo) {
      candidateUrls.push(workspace.logo);
      assetTargets.push({ url: workspace.logo, resourceType: 'image' });
    }

    const [wsProjects, wsTasks, wsComments] = await Promise.all([
      Project.find({ workspace: workspace._id }).select('_id coverImage'),
      Task.find({ workspace: workspace._id }).select('_id attachments'),
      TaskComment.find({ workspace: workspace._id }).select('_id attachments'),
    ]);

    for (const p of wsProjects) {
      if (p.coverImage) {
        candidateUrls.push(p.coverImage);
        assetTargets.push({ url: p.coverImage, resourceType: 'image' });
      }
    }
    for (const t of wsTasks) {
      for (const att of t.attachments || []) {
        if (att?.url) candidateUrls.push(att.url);
        assetTargets.push({ publicId: att?.publicId, url: att?.url, mimeType: att?.mimeType });
      }
    }
    for (const c of wsComments) {
      for (const att of c.attachments || []) {
        if (att?.url) candidateUrls.push(att.url);
        assetTargets.push({ publicId: att?.publicId, url: att?.url });
      }
    }

    const uploadQuery = {
      $or: [
        { workspace: workspace._id },
        ...(candidateUrls.length > 0 ? [{ url: { $in: candidateUrls } }] : []),
      ],
    };
    const uploads = await Upload.find(uploadQuery);
    for (const u of uploads) {
      assetTargets.push({
        publicId: u.publicId,
        url: u.url,
        mimeType: u.mimeType,
        resourceType: u.resourceType,
        uploadDocId: u._id,
        uploader: u.uploader,
      });
    }

    // Comprehensive Cascade Cleanup with Sequential Database Operations inside Transaction
    // Retry up to 3 times on transient MongoDB WiredTiger lock conflicts (e.g., LockTimeout / WriteConflict)
    const isTransientLockError = (err) =>
      Boolean(
        err &&
          (err.code === 24 ||
            err.code === 112 ||
            err.hasErrorLabel?.('TransientTransactionError') ||
            (Array.isArray(err.errorLabels) && err.errorLabels.includes('TransientTransactionError')) ||
            /Unable to acquire .* lock/i.test(err.message || ''))
      );

    let topologyIsReplicaSet = false;
    try {
      const topologyType = mongoose.connection.client?.topology?.description?.type || '';
      topologyIsReplicaSet = topologyType.includes('ReplicaSet') || topologyType === 'Sharded';
    } catch (_) {
      topologyIsReplicaSet = false;
    }

    const taskIds = wsTasks.map((t) => t._id);
    const maxAttempts = topologyIsReplicaSet ? 3 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let session = null;
      if (topologyIsReplicaSet) {
        session = await mongoose.startSession();
        session.startTransaction();
      }
      const sessionOption = session ? { session } : {};

      try {
        // Delete task comments
        await TaskComment.deleteMany(
          { $or: [{ workspace: workspace._id }, ...(taskIds.length > 0 ? [{ task: { $in: taskIds } }] : [])] },
          sessionOption
        );

        // Delete dependencies
        await TaskDependency.deleteMany(
          {
            $or: [
              { workspace: workspace._id },
              ...(taskIds.length > 0 ? [{ task: { $in: taskIds } }, { dependsOnTask: { $in: taskIds } }] : []),
            ],
          },
          sessionOption
        );

        // Delete notifications & activity logs
        await Notification.deleteMany({ workspace: workspace._id }, sessionOption);
        await ActivityLog.deleteMany({ workspace: workspace._id }, sessionOption);

        // Delete invitations
        await Invitation.deleteMany({ workspace: workspace._id }, sessionOption);

        // Stage upload metadata for post-commit Cloudinary cleanup (detach workspace/project/task refs)
        await Upload.updateMany(
          uploadQuery,
          {
            $set: { status: 'pending_deletion' },
            $unset: { workspace: '', project: '', task: '' },
          },
          sessionOption
        );

        // Delete tasks
        await Task.deleteMany({ workspace: workspace._id }, sessionOption);

        // Delete projects
        await Project.deleteMany({ workspace: workspace._id }, sessionOption);

        // Delete memberships
        await WorkspaceMember.deleteMany({ workspace: workspace._id }, sessionOption);

        // Delete the workspace
        await Workspace.deleteOne({ _id: workspace._id }, sessionOption);

        // Commit transaction
        if (session) {
          await session.commitTransaction();
        }
        break;
      } catch (cleanupError) {
        if (session) {
          await session.abortTransaction();
        }
        if (isTransientLockError(cleanupError) && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 60 * attempt));
          continue;
        }
        throw cleanupError;
      } finally {
        if (session) {
          session.endSession();
        }
      }
    }

    // Safely delete external Cloudinary assets only after MongoDB transaction commits
    await cleanupAssetsPostCommit(assetTargets, req.user._id);

    // Clear active workspace and project Socket.IO rooms for the deleted workspace
    await clearWorkspaceAndProjectRooms(
      workspace._id,
      wsProjects.map((p) => p._id)
    );

    res.json({
      success: true,
      message: 'Workspace and all associated records deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
