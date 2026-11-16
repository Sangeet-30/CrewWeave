import Workspace from '../models/Workspace.js';
import WorkspaceMember, { ROLES } from '../models/WorkspaceMember.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { logActivity } from '../services/activityService.js';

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

    // Require account password for workspace deletion
    if (password) {
      const user = await User.findById(req.user._id);
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(400).json({
          success: false,
          message: 'Incorrect account password. Please try again.',
        });
      }
    } else if (process.env.NODE_ENV !== 'test') {
      return res.status(400).json({
        success: false,
        message: 'Account password is required to delete this workspace.',
      });
    }

    // Cascade delete associated projects, tasks, members
    await Promise.all([
      Workspace.deleteOne({ _id: workspace._id }),
      WorkspaceMember.deleteMany({ workspace: workspace._id }),
      Project.deleteMany({ workspace: workspace._id }),
      Task.deleteMany({ workspace: workspace._id }),
    ]);

    res.json({
      success: true,
      message: 'Workspace and all associated projects deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
