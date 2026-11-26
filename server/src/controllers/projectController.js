import mongoose from 'mongoose';
import Project, { PROJECT_STATUS } from '../models/Project.js';
import Task, { TASK_STATUS } from '../models/Task.js';
import TaskComment from '../models/TaskComment.js';
import TaskDependency from '../models/TaskDependency.js';
import Notification from '../models/Notification.js';
import ActivityLog from '../models/ActivityLog.js';
import Upload from '../models/Upload.js';
import WorkspaceMember, { ROLE_RANKS, ROLES } from '../models/WorkspaceMember.js';
import { logActivity } from '../services/activityService.js';
import {
  broadcastProjectEvent,
  broadcastProjectListUpdate,
  sendUserEvent,
  syncProjectRoomAccess,
  clearProjectRoom,
} from '../sockets/socketHandler.js';
import { createNotification } from '../services/notificationService.js';
import { escapeRegex } from '../utils/regex.js';
import {
  checkProjectAccess,
  getAccessibleProjectIds,
  getAuthorizedProjectViewerIds,
} from '../utils/projectAuth.js';
import { cleanupReplacedAsset, cleanupAssetsPostCommit } from '../services/cloudinaryCleanupService.js';

const isPastDate = (dateVal) => {
  if (!dateVal) return false;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return target < today;
};

export const getProjects = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { status, search, archived } = req.query;

    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;

    const query = {
      workspace: workspaceId,
      isArchived: archived === 'true',
    };

    if (status && Object.values(PROJECT_STATUS).includes(status)) {
      query.status = status;
    }

    if (search) {
      query.name = { $regex: escapeRegex(search), $options: 'i' };
    }

    const accessibleProjectIds = await getAccessibleProjectIds(workspaceId, req.user._id, userRank, {
      includeArchived: archived === 'true',
    });
    if (accessibleProjectIds !== null) {
      query._id = { $in: accessibleProjectIds };
    }

    const projects = await Project.find(query)
      .populate('owner', 'name email avatar')
      .populate('manager', 'name email avatar')
      .populate('managers', 'name email avatar')
      .populate('members', 'name email avatar')
      .sort({ updatedAt: -1 });

    // Fetch all members of this workspace to know their roles accurately
    const workspaceMembers = await WorkspaceMember.find({ workspace: workspaceId });
    const strictManagerUserIds = new Set(
      workspaceMembers
        .filter((m) => m.role === 'Manager')
        .map((m) => m.user.toString())
    );

    // Aggregate task stats for each project
    const projectsWithProgress = await Promise.all(
      projects.map(async (project) => {
        const [totalTasks, completedTasks] = await Promise.all([
          Task.countDocuments({ project: project._id }),
          Task.countDocuments({ project: project._id, status: TASK_STATUS.COMPLETED }),
        ]);

        const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

        // Consolidate managers for projects
        let effectiveManagers = Array.isArray(project.managers) && project.managers.length > 0
          ? [...project.managers]
          : [];

        if (project.manager) {
          const mgrId = (project.manager._id || project.manager).toString();
          const ownerId = (project.owner?._id || project.owner)?.toString();
          const isOwnerManager = strictManagerUserIds.has(ownerId);
          if (mgrId !== ownerId || isOwnerManager) {
            if (!effectiveManagers.some((m) => (m._id || m).toString() === mgrId)) {
              effectiveManagers.push(project.manager);
            }
          }
        }

        const projectOwnerId = (project.owner?._id || project.owner)?.toString();
        if (projectOwnerId && strictManagerUserIds.has(projectOwnerId)) {
          if (!effectiveManagers.some((m) => (m._id || m).toString() === projectOwnerId)) {
            effectiveManagers.unshift(project.owner);
          }
        }

        return {
          ...project.toObject(),
          managers: effectiveManagers,
          totalTasks,
          completedTasks,
          progress,
        };
      })
    );

    res.json({
      success: true,
      data: projectsWithProgress,
    });
  } catch (error) {
    next(error);
  }
};

export const createProject = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { name, description, coverImage, priority, status, members, manager, managers, startDate, dueDate } = req.body;

    if (dueDate && isPastDate(dueDate)) {
      return res.status(400).json({
        success: false,
        message: 'Target due date cannot be in the past. Please select today or a future date.',
      });
    }

    // Validate all supplied members belong to this workspace
    if (members && Array.isArray(members) && members.length > 0) {
      const validWorkspaceMembers = await WorkspaceMember.find({
        workspace: workspaceId,
        user: { $in: members },
      });
      if (validWorkspaceMembers.length !== members.length) {
        return res.status(400).json({
          success: false,
          message: 'All supplied project members must be active members of this workspace.',
        });
      }
    }

    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    let designatedManager = null;
    let projectManagers = [];

    // If Owner/Admin (rank >= 5) explicitly designates Manager(s):
    if (userRank >= 5) {
      const inputManagers = Array.isArray(managers) && managers.length > 0
        ? managers
        : (manager ? [manager] : []);

      if (inputManagers.length > 0) {
        const validMembers = await WorkspaceMember.find({
          workspace: workspaceId,
          user: { $in: inputManagers },
          role: 'Manager',
        });
        if (validMembers.length !== inputManagers.length) {
          return res.status(400).json({
            success: false,
            message: 'All designated project managers must be active workspace members with the Manager role.',
          });
        }
        projectManagers = validMembers.map((m) => m.user.toString());
        if (projectManagers.length > 0) {
          designatedManager = projectManagers[0];
        }
      }
    } else if (userRank === 4) {
      designatedManager = req.user._id;
      projectManagers = [req.user._id.toString()];
    }

    const projectMembers = Array.from(new Set([
      req.user._id.toString(),
      ...(designatedManager ? [designatedManager.toString()] : []),
      ...projectManagers,
      ...(members || []),
    ]));

    const project = await Project.create({
      workspace: workspaceId,
      name,
      description,
      coverImage: coverImage || '',
      owner: req.user._id,
      manager: designatedManager || undefined,
      managers: projectManagers,
      members: projectMembers,
      priority: priority || 'medium',
      status: status || PROJECT_STATUS.IN_PROGRESS,
      startDate: startDate || new Date(),
      dueDate: dueDate || null,
    });

    const populatedProject = await project.populate([
      { path: 'owner', select: 'name email avatar' },
      { path: 'manager', select: 'name email avatar' },
      { path: 'managers', select: 'name email avatar' },
      { path: 'members', select: 'name email avatar' },
    ]);

    await logActivity({
      workspace: workspaceId,
      project: project._id,
      actor: req.user._id,
      action: `created project "${project.name}"`,
      entityType: 'project',
      entityId: project._id,
      metadata: { name: project.name },
    });

    // Notify assigned managers
    const notifiedManagers = new Set();
    const allAssignedManagers = Array.from(new Set([
      ...(designatedManager ? [designatedManager.toString()] : []),
      ...projectManagers.map((m) => m.toString()),
    ]));

    for (const mgrId of allAssignedManagers) {
      if (mgrId !== req.user._id.toString() && !notifiedManagers.has(mgrId)) {
        notifiedManagers.add(mgrId);
        await createNotification({
          recipient: mgrId,
          workspace: workspaceId,
          type: 'project_manager_added',
          title: 'Added as Project Manager',
          message: `${req.user.name} assigned you as Project Manager for "${project.name}".`,
          relatedEntity: {
            entityType: 'project',
            entityId: project._id,
            projectId: project._id,
          },
        });
      }
    }

    // Notify assigned regular project members
    for (const memId of projectMembers) {
      const idStr = memId.toString();
      if (idStr !== req.user._id.toString() && !notifiedManagers.has(idStr)) {
        await createNotification({
          recipient: idStr,
          workspace: workspaceId,
          type: 'project_member_added',
          title: 'Added to Project',
          message: `${req.user.name} added you to project "${project.name}".`,
          relatedEntity: {
            entityType: 'project',
            entityId: project._id,
            projectId: project._id,
          },
        });
      }
    }

    // Notify only authorized project viewers (workspace Owner/Admin + assigned project leadership/members)
    const adminMembers = await WorkspaceMember.find({
      workspace: workspaceId,
      role: { $in: [ROLES.OWNER, ROLES.ADMIN] },
    }).select('user');

    const authorizedCreatedRecipients = new Set([
      ...adminMembers.map((m) => m.user.toString()),
      req.user._id.toString(),
      ...(designatedManager ? [designatedManager.toString()] : []),
      ...projectManagers.map((m) => m.toString()),
      ...projectMembers.map((m) => m.toString()),
    ]);

    const minimalProjectPayload = {
      _id: project._id,
      projectId: project._id,
      workspace: project.workspace,
      status: project.status,
    };

    for (const recipientId of authorizedCreatedRecipients) {
      sendUserEvent(recipientId, 'project:created', minimalProjectPayload);
    }
    broadcastProjectListUpdate(Array.from(authorizedCreatedRecipients), {
      workspaceId,
      projectId: project._id,
      action: 'created',
      status: project.status,
    });

    res.status(201).json({
      success: true,
      message: 'Project created successfully.',
      data: {
        ...populatedProject.toObject(),
        totalTasks: 0,
        completedTasks: 0,
        progress: 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getProjectDetails = async (req, res, next) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId)
      .populate('owner', 'name email avatar')
      .populate('manager', 'name email avatar')
      .populate('managers', 'name email avatar')
      .populate('members', 'name email avatar');

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

    const access = await checkProjectAccess(project, req.user._id, req.membership);
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to this project.',
      });
    }

    const [totalTasks, todoTasks, inProgressTasks, inReviewTasks, completedTasks] = await Promise.all([
      Task.countDocuments({ project: projectId }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.TODO }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.IN_PROGRESS }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.IN_REVIEW }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.COMPLETED }),
    ]);

    const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    // Fetch workspace members to know roles accurately
    const workspaceMembers = await WorkspaceMember.find({ workspace: project.workspace });
    const strictManagerUserIds = new Set(
      workspaceMembers
        .filter((m) => m.role === 'Manager')
        .map((m) => m.user.toString())
    );

    // Consolidate managers for existing projects where managers array is empty
    let effectiveManagers = Array.isArray(project.managers) && project.managers.length > 0
      ? [...project.managers]
      : [];

    if (project.manager) {
      const mgrId = (project.manager._id || project.manager).toString();
      const ownerId = (project.owner?._id || project.owner)?.toString();
      const isOwnerManager = strictManagerUserIds.has(ownerId);
      if (mgrId !== ownerId || isOwnerManager) {
        if (!effectiveManagers.some((m) => (m._id || m).toString() === mgrId)) {
          effectiveManagers.push(project.manager);
        }
      }
    }

    const projectOwnerId = (project.owner?._id || project.owner)?.toString();
    if (projectOwnerId && strictManagerUserIds.has(projectOwnerId)) {
      if (!effectiveManagers.some((m) => (m._id || m).toString() === projectOwnerId)) {
        effectiveManagers.unshift(project.owner);
      }
    }

    res.json({
      success: true,
      data: {
        ...project.toObject(),
        managers: effectiveManagers,
        stats: {
          total: totalTasks,
          todo: todoTasks,
          inProgress: inProgressTasks,
          inReview: inReviewTasks,
          completed: completedTasks,
          progress,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    const projectOwnerId = (project.owner?._id || project.owner)?.toString();
    const projectManagerId = (project.manager?._id || project.manager)?.toString();
    const isCreator = Boolean(projectOwnerId) && projectOwnerId === req.user._id.toString();
    const isDesignatedManager = Boolean(projectManagerId) && projectManagerId === req.user._id.toString();
    const isCoManager = project.managers?.some((m) => (m._id || m)?.toString() === req.user._id.toString());
    const isAdmin = userRank >= 5;

    // Strict Rule: Only project creator, designated manager, or workspace admin can edit this project
    if (!isCreator && !isDesignatedManager && !isCoManager && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the project creator, designated manager, or workspace admin can edit this project.',
      });
    }

    const previousStatus = project.status;
    const nextStatus = req.body.status;
    const isMarkingCompleted = nextStatus === PROJECT_STATUS.COMPLETED && previousStatus !== PROJECT_STATUS.COMPLETED;
    const isReopening = previousStatus === PROJECT_STATUS.COMPLETED && nextStatus && nextStatus !== PROJECT_STATUS.COMPLETED;

    // Completed project lock: cannot edit project details while completed unless reopening
    if (project.status === 'completed' && !isReopening) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: This project is completed and locked. Reopen the project to make changes.',
      });
    }

    if (req.body.dueDate && isPastDate(req.body.dueDate)) {
      return res.status(400).json({
        success: false,
        message: 'Target due date cannot be in the past. Please select today or a future date.',
      });
    }

    // Track previous managers and members for notifications
    const oldManagerIds = Array.from(new Set([
      ...(project.managers || []).map((m) => (m._id || m).toString()),
      ...(project.manager ? [(project.manager._id || project.manager).toString()] : []),
    ]));
    const oldMemberIds = (project.members || []).map((m) => (m._id || m).toString());

    // Checking manager modification permissions:
    if (req.body.managers !== undefined || req.body.manager !== undefined) {
      // Rule: "the creater manger and add manager cann't remove each other only owner can"
      if (!isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Only the workspace owner or admin can add or remove project managers.',
        });
      }

      // Check if creator of project is a Manager in this workspace
      const creatorMember = await WorkspaceMember.findOne({
        workspace: project.workspace,
        user: project.owner,
      });
      const isCreatorManager = creatorMember && creatorMember.role === 'Manager';

      let requestedManagers = [];
      if (Array.isArray(req.body.managers)) {
        requestedManagers = req.body.managers.map(String);
      } else if (req.body.manager) {
        requestedManagers = [String(req.body.manager)];
      }

      // Rule: "cann't remove the creater manger from it"
      if (isCreatorManager && !requestedManagers.includes(projectOwnerId)) {
        return res.status(400).json({
          success: false,
          message: 'Cannot remove the creator manager from the project.',
        });
      }

      // Validate all requested managers are valid workspace members with Manager role
      const validManagerMembers = await WorkspaceMember.find({
        workspace: project.workspace,
        user: { $in: requestedManagers },
        role: 'Manager',
      });

      if (validManagerMembers.length !== requestedManagers.length) {
        return res.status(400).json({
          success: false,
          message: 'All designated managers must be active workspace members with the Manager role.',
        });
      }

      const validManagerIds = validManagerMembers.map((m) => m.user.toString());
      if (isCreatorManager && !validManagerIds.includes(projectOwnerId)) {
        validManagerIds.unshift(projectOwnerId);
      }

      project.managers = validManagerIds;
      project.manager = validManagerIds[0] || undefined;

      // Add all managers to project.members
      const updatedMembers = Array.from(new Set([
        ...project.members.map((m) => (m._id || m).toString()),
        ...validManagerIds,
      ]));
      project.members = updatedMembers;

      // Notifications for added/removed managers
      const newManagerIds = Array.from(new Set([
        ...validManagerIds,
        ...(project.manager ? [project.manager.toString()] : []),
      ]));

      const addedManagers = newManagerIds.filter(
        (id) => !oldManagerIds.includes(id) && id !== req.user._id.toString()
      );
      const removedManagers = oldManagerIds.filter(
        (id) => !newManagerIds.includes(id) && id !== req.user._id.toString()
      );

      for (const mgrId of addedManagers) {
        await createNotification({
          recipient: mgrId,
          workspace: project.workspace,
          type: 'project_manager_added',
          title: 'Added as Project Manager',
          message: `${req.user.name} assigned you as Project Manager for "${project.name}".`,
          relatedEntity: {
            entityType: 'project',
            entityId: project._id,
            projectId: project._id,
          },
        });
      }

      for (const mgrId of removedManagers) {
        await createNotification({
          recipient: mgrId,
          workspace: project.workspace,
          type: 'project_manager_removed',
          title: 'Removed as Project Manager',
          message: `${req.user.name} removed you as Project Manager from "${project.name}".`,
          relatedEntity: {
            entityType: 'project',
            entityId: project._id,
            projectId: project._id,
          },
        });
      }
    }

    // Checking regular project members modification:
    if (req.body.members !== undefined) {
      const currentManagerIds = Array.from(new Set([
        ...(project.managers || []).map((m) => (m._id || m).toString()),
        ...(project.manager ? [(project.manager._id || project.manager).toString()] : []),
      ]));

      const rawNewMembers = Array.isArray(req.body.members)
        ? req.body.members.map((m) => (m._id || m).toString())
        : oldMemberIds;

      if (rawNewMembers.length > 0) {
        const validWorkspaceMembers = await WorkspaceMember.find({
          workspace: project.workspace,
          user: { $in: rawNewMembers },
        });
        if (validWorkspaceMembers.length !== rawNewMembers.length) {
          return res.status(400).json({
            success: false,
            message: 'All supplied project members must be active members of this workspace.',
          });
        }
      }

      // Ensure project owner and managers are always preserved in project.members
      const updatedMembers = Array.from(new Set([
        projectOwnerId,
        ...currentManagerIds,
        ...rawNewMembers,
      ]));
      project.members = updatedMembers;

      const addedMembers = updatedMembers.filter(
        (id) => !oldMemberIds.includes(id) && !currentManagerIds.includes(id) && id !== req.user._id.toString() && id !== projectOwnerId
      );
      const removedMembers = oldMemberIds.filter(
        (id) => !updatedMembers.includes(id) && !currentManagerIds.includes(id) && id !== req.user._id.toString() && id !== projectOwnerId
      );

      for (const memId of addedMembers) {
        await createNotification({
          recipient: memId,
          workspace: project.workspace,
          type: 'project_member_added',
          title: 'Added to Project',
          message: `${req.user.name} added you to project "${project.name}".`,
          relatedEntity: {
            entityType: 'project',
            entityId: project._id,
            projectId: project._id,
          },
        });
      }

      for (const memId of removedMembers) {
        await createNotification({
          recipient: memId,
          workspace: project.workspace,
          type: 'project_member_removed',
          title: 'Removed from Project',
          message: `${req.user.name} removed you from project "${project.name}".`,
          relatedEntity: {
            entityType: 'project',
            entityId: project._id,
            projectId: project._id,
          },
        });
      }
    }

    const oldCoverImage = project.coverImage;
    const fields = ['name', 'description', 'coverImage', 'status', 'priority', 'startDate', 'dueDate', 'isArchived'];
    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        project[field] = req.body[field];
      }
    });

    await project.save();

    if (req.body.coverImage !== undefined && oldCoverImage && oldCoverImage !== project.coverImage) {
      await cleanupReplacedAsset({
        oldUrl: oldCoverImage,
        ownerUserId: req.user._id,
        excludeProjectId: project._id,
      });
    }

    // Reconcile room memberships before broadcasting project updates so removed users do not receive them
    await syncProjectRoomAccess(project);

    const projectIdStr = project._id.toString();

    if (isMarkingCompleted) {
      // Automatically complete all tasks in this project
      await Task.updateMany(
        { project: project._id, status: { $ne: TASK_STATUS.COMPLETED } },
        { $set: { status: TASK_STATUS.COMPLETED, completedAt: new Date() } }
      );

      await logActivity({
        workspace: project.workspace,
        project: project._id,
        actor: req.user._id,
        action: `marked project "${project.name}" as completed and closed all tasks`,
        entityType: 'project',
        entityId: project._id,
        metadata: { status: PROJECT_STATUS.COMPLETED },
      });

      broadcastProjectEvent(projectIdStr, 'project:completed', {
        projectId: project._id,
        completedAt: new Date(),
      });
      broadcastProjectEvent(projectIdStr, 'tasks:bulk_completed', {
        projectId: project._id,
      });
    } else if (isReopening) {
      await logActivity({
        workspace: project.workspace,
        project: project._id,
        actor: req.user._id,
        action: `reopened project "${project.name}" (status: ${project.status})`,
        entityType: 'project',
        entityId: project._id,
        metadata: { status: project.status },
      });

      broadcastProjectEvent(projectIdStr, 'project:reopened', {
        projectId: project._id,
        status: project.status,
      });
    } else {
      await logActivity({
        workspace: project.workspace,
        project: project._id,
        actor: req.user._id,
        action: `updated project "${project.name}"`,
        entityType: 'project',
        entityId: project._id,
      });
    }

    const updatedProject = await project.populate([
      { path: 'owner', select: 'name email avatar' },
      { path: 'manager', select: 'name email avatar' },
      { path: 'managers', select: 'name email avatar' },
      { path: 'members', select: 'name email avatar' },
    ]);

    broadcastProjectEvent(projectIdStr, 'project:updated', updatedProject);

    const authorizedViewerIds = await getAuthorizedProjectViewerIds(project);
    broadcastProjectListUpdate(authorizedViewerIds, {
      workspaceId: project.workspace,
      projectId: project._id,
      action: isMarkingCompleted ? 'completed' : isReopening ? 'reopened' : 'updated',
      status: project.status,
    });

    res.json({
      success: true,
      message: isMarkingCompleted
        ? 'Project marked as completed! All tasks have been completed and locked.'
        : isReopening
        ? 'Project reopened successfully!'
        : 'Project updated successfully.',
      data: updatedProject,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

    const access = await checkProjectAccess(project, req.user._id, req.membership);
    if (!access.allowed || (access.userRank < 5 && !access.isProjectOwner && !access.isProjectManager)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to delete this project.',
      });
    }

    const workspaceId = project.workspace;
    const projectName = project.name;

    // Resolve authorized viewers prior to cascade deletion for post-commit project list invalidation
    const preDeleteViewerIds = await getAuthorizedProjectViewerIds(project);

    // Gather related entities and external Cloudinary asset references prior to DB transaction
    const tasks = await Task.find({ project: projectId }).select('_id assignee attachments');
    const taskIds = tasks.map((t) => t._id);
    const comments = taskIds.length > 0
      ? await TaskComment.find({ task: { $in: taskIds } }).select('_id attachments')
      : [];

    // Collect project stakeholders (owner, managers, members, task assignees, workspace owners) excluding deleter
    const deleterIdStr = req.user._id.toString();
    const candidateRecipientIds = new Set();
    const addCandidate = (idVal) => {
      if (!idVal) return;
      const str = (idVal._id || idVal).toString();
      if (str && str !== deleterIdStr) {
        candidateRecipientIds.add(str);
      }
    };

    addCandidate(project.owner);
    addCandidate(project.manager);
    (project.managers || []).forEach(addCandidate);
    (project.members || []).forEach(addCandidate);
    tasks.forEach((t) => addCandidate(t.assignee));

    const workspaceOwners = await WorkspaceMember.find({
      workspace: workspaceId,
      role: ROLES.OWNER,
    }).select('user');
    workspaceOwners.forEach((wo) => addCandidate(wo.user));

    const activeMemberRecipients = candidateRecipientIds.size > 0
      ? await WorkspaceMember.find({
          workspace: workspaceId,
          user: { $in: Array.from(candidateRecipientIds) },
        }).select('user')
      : [];
    const recipientIds = Array.from(
      new Set(activeMemberRecipients.map((m) => m.user.toString()))
    );

    const candidateUrls = [];
    const assetTargets = [];

    if (project.coverImage) {
      candidateUrls.push(project.coverImage);
      assetTargets.push({ url: project.coverImage, resourceType: 'image' });
    }

    for (const t of tasks) {
      for (const att of t.attachments || []) {
        if (att?.url) candidateUrls.push(att.url);
        assetTargets.push({
          publicId: att?.publicId,
          url: att?.url,
          mimeType: att?.mimeType,
        });
      }
    }

    for (const c of comments) {
      for (const att of c.attachments || []) {
        if (att?.url) candidateUrls.push(att.url);
        assetTargets.push({
          publicId: att?.publicId,
          url: att?.url,
        });
      }
    }

    const uploadQuery = {
      $or: [
        { project: projectId },
        ...(taskIds.length > 0 ? [{ task: { $in: taskIds } }] : []),
        ...(candidateUrls.length > 0 ? [{ url: { $in: candidateUrls } }] : []),
      ],
    };
    const relatedUploads = await Upload.find(uploadQuery);
    for (const u of relatedUploads) {
      assetTargets.push({
        publicId: u.publicId,
        url: u.url,
        mimeType: u.mimeType,
        resourceType: u.resourceType,
        uploadDocId: u._id,
        uploader: u.uploader,
      });
    }

    // Transaction-safe sequential deletion across all related MongoDB collections
    let session = null;
    try {
      const topologyType = mongoose.connection.client?.topology?.description?.type || '';
      const isReplicaSet = topologyType.includes('ReplicaSet') || topologyType === 'Sharded';
      if (isReplicaSet) {
        session = await mongoose.startSession();
        session.startTransaction();
      }
    } catch (_) {
      session = null;
    }

    const sessionOption = session ? { session } : {};

    try {
      // 1. Delete task comments sequentially
      if (taskIds.length > 0) {
        await TaskComment.deleteMany({ task: { $in: taskIds } }, sessionOption);
      }

      // 2. Delete task dependencies sequentially
      if (taskIds.length > 0) {
        await TaskDependency.deleteMany(
          { $or: [{ task: { $in: taskIds } }, { dependsOnTask: { $in: taskIds } }] },
          sessionOption
        );
      }

      // 3. Delete project/task-scoped notifications
      await Notification.deleteMany(
        {
          $or: [
            { 'relatedEntity.projectId': project._id },
            ...(taskIds.length > 0 ? [{ 'relatedEntity.taskId': { $in: taskIds } }] : []),
          ],
        },
        sessionOption
      );

      // 4. Delete project-scoped activity records
      await ActivityLog.deleteMany({ project: project._id }, sessionOption);

      // 5. Delete tasks
      await Task.deleteMany({ project: project._id }, sessionOption);

      // 6. Detach & stage Upload metadata for post-commit Cloudinary cleanup
      await Upload.updateMany(
        uploadQuery,
        {
          $set: { status: 'pending_deletion' },
          $unset: { project: '', task: '' },
        },
        sessionOption
      );

      // 7. Delete the project itself
      const deleteProjRes = await Project.deleteOne({ _id: project._id }, sessionOption);
      if (deleteProjRes.deletedCount === 0) {
        throw new Error('Failed to delete project record.');
      }

      // 8. Record workspace-level audit log of deletion inside transaction
      await ActivityLog.create(
        [
          {
            workspace: workspaceId,
            actor: req.user._id,
            action: `deleted project "${project.name}"`,
            entityType: 'project',
            entityId: project._id,
          },
        ],
        sessionOption
      );

      if (session) {
        await session.commitTransaction();
      }
    } catch (txError) {
      if (session) {
        await session.abortTransaction();
      }
      throw txError;
    } finally {
      if (session) {
        session.endSession();
      }
    }

    // Perform external Cloudinary asset cleanup strictly AFTER database commit
    const cleanupSummary = await cleanupAssetsPostCommit(assetTargets, req.user._id);

    // Notify project members, managers, and assignees post-commit (excluding deleter)
    for (const recipientId of recipientIds) {
      await createNotification({
        recipient: recipientId,
        workspace: workspaceId,
        type: 'project_deleted',
        title: 'Project Deleted',
        message: `Project "${projectName}" was deleted by ${req.user.name}.`,
        relatedEntity: {
          entityType: 'project',
          entityId: project._id,
        },
      });
    }

    broadcastProjectEvent(projectId.toString(), 'project:deleted', { projectId });
    await clearProjectRoom(projectId.toString());
    broadcastProjectListUpdate(preDeleteViewerIds, {
      workspaceId,
      projectId,
      action: 'deleted',
    });

    res.json({
      success: true,
      message: 'Project and all associated tasks deleted successfully.',
      cleanup: {
        deletedAssets: cleanupSummary.deleted.length,
        pendingRetryAssets: cleanupSummary.failed.length,
      },
    });
  } catch (error) {
    next(error);
  }
};
