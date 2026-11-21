import Project, { PROJECT_STATUS } from '../models/Project.js';
import Task, { TASK_STATUS } from '../models/Task.js';
import TaskComment from '../models/TaskComment.js';
import TaskDependency from '../models/TaskDependency.js';
import { logActivity } from '../services/activityService.js';
import { broadcastWorkspaceEvent } from '../sockets/socketHandler.js';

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

    const query = {
      workspace: workspaceId,
      isArchived: archived === 'true',
    };

    if (status && Object.values(PROJECT_STATUS).includes(status)) {
      query.status = status;
    }

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const projects = await Project.find(query)
      .populate('owner', 'name email avatar')
      .populate('members', 'name email avatar')
      .sort({ updatedAt: -1 });

    // Aggregate task stats for each project
    const projectsWithProgress = await Promise.all(
      projects.map(async (project) => {
        const [totalTasks, completedTasks] = await Promise.all([
          Task.countDocuments({ project: project._id }),
          Task.countDocuments({ project: project._id, status: TASK_STATUS.COMPLETED }),
        ]);

        const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

        return {
          ...project.toObject(),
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
    const { name, description, coverImage, priority, status, members, startDate, dueDate } = req.body;

    if (dueDate && isPastDate(dueDate)) {
      return res.status(400).json({
        success: false,
        message: 'Target due date cannot be in the past. Please select today or a future date.',
      });
    }

    const projectMembers = Array.from(new Set([req.user._id.toString(), ...(members || [])]));

    const project = await Project.create({
      workspace: workspaceId,
      name,
      description,
      coverImage: coverImage || '',
      owner: req.user._id,
      members: projectMembers,
      priority: priority || 'medium',
      status: status || PROJECT_STATUS.IN_PROGRESS,
      startDate: startDate || new Date(),
      dueDate: dueDate || null,
    });

    const populatedProject = await project.populate([
      { path: 'owner', select: 'name email avatar' },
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

    broadcastWorkspaceEvent(workspaceId, 'project:created', populatedProject);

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
      .populate('members', 'name email avatar');

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

    const [totalTasks, todoTasks, inProgressTasks, inReviewTasks, completedTasks] = await Promise.all([
      Task.countDocuments({ project: projectId }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.TODO }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.IN_PROGRESS }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.IN_REVIEW }),
      Task.countDocuments({ project: projectId, status: TASK_STATUS.COMPLETED }),
    ]);

    const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    res.json({
      success: true,
      data: {
        ...project.toObject(),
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

    const projectOwnerId = (project.owner?._id || project.owner)?.toString();
    const isCreator = Boolean(projectOwnerId) && projectOwnerId === req.user._id.toString();

    // Strict Rule: Only the project creator can edit this project (including details, complete, or reopen)
    if (!isCreator) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the project creator can edit this project.',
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

    const fields = ['name', 'description', 'coverImage', 'status', 'priority', 'startDate', 'dueDate', 'members', 'isArchived'];
    fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        project[field] = req.body[field];
      }
    });

    await project.save();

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

      broadcastWorkspaceEvent(project.workspace.toString(), 'project:completed', {
        projectId: project._id,
        completedAt: new Date(),
      });
      broadcastWorkspaceEvent(project.workspace.toString(), 'tasks:bulk_completed', {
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

      broadcastWorkspaceEvent(project.workspace.toString(), 'project:reopened', {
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
      { path: 'members', select: 'name email avatar' },
    ]);

    broadcastWorkspaceEvent(project.workspace.toString(), 'project:updated', updatedProject);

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

    const workspaceId = project.workspace;

    // Delete tasks, comments, dependencies
    const tasks = await Task.find({ project: projectId }).select('_id');
    const taskIds = tasks.map((t) => t._id);

    await Promise.all([
      Project.deleteOne({ _id: projectId }),
      Task.deleteMany({ project: projectId }),
      TaskComment.deleteMany({ task: { $in: taskIds } }),
      TaskDependency.deleteMany({ $or: [{ task: { $in: taskIds } }, { dependsOnTask: { $in: taskIds } }] }),
    ]);

    await logActivity({
      workspace: workspaceId,
      actor: req.user._id,
      action: `deleted project "${project.name}"`,
      entityType: 'project',
      entityId: projectId,
    });

    broadcastWorkspaceEvent(workspaceId.toString(), 'project:deleted', { projectId });

    res.json({
      success: true,
      message: 'Project and all associated tasks deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
