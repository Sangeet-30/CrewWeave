import WorkspaceMember, { ROLES, ROLE_RANKS } from '../models/WorkspaceMember.js';
import Workspace from '../models/Workspace.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';

export const requireWorkspaceRole = (minRole = ROLES.VIEWER) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
      }

      let workspaceId = req.params.workspaceId;

      // If workspaceId is not provided directly in params, resolve from taskId or projectId first
      if (!workspaceId && req.params.taskId) {
        const task = await Task.findById(req.params.taskId).select('workspace');
        if (task) {
          workspaceId = task.workspace.toString();
        }
      } else if (!workspaceId && req.params.projectId) {
        const project = await Project.findById(req.params.projectId).select('workspace');
        if (project) {
          workspaceId = project.workspace.toString();
        }
      }

      // If still not resolved, check body, query, or X-Workspace-Id header
      if (!workspaceId) {
        workspaceId = req.body?.workspaceId || req.query?.workspaceId || req.headers['x-workspace-id'];
      }

      if (!workspaceId) {
        return res.status(400).json({
          success: false,
          message: 'Workspace context is required for this operation.',
        });
      }

      // Check membership
      const membership = await WorkspaceMember.findOne({
        workspace: workspaceId,
        user: req.user._id,
      });

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You are not a member of this workspace.',
        });
      }

      const userRank = ROLE_RANKS[membership.role] || 0;
      const requiredRank = ROLE_RANKS[minRole] || 1;

      if (userRank < requiredRank) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: Action requires at least ${minRole} permissions. Your role is ${membership.role}.`,
        });
      }

      const workspace = await Workspace.findById(workspaceId);
      if (!workspace) {
        return res.status(404).json({
          success: false,
          message: 'Workspace not found.',
        });
      }

      req.workspaceId = workspaceId;
      req.workspace = workspace;
      req.membership = membership;
      next();
    } catch (error) {
      next(error);
    }
  };
};
