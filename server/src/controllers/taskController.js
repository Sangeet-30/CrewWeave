import Task, { TASK_STATUS } from '../models/Task.js';
import Project from '../models/Project.js';
import TaskComment from '../models/TaskComment.js';
import TaskDependency from '../models/TaskDependency.js';
import WorkspaceMember, { ROLE_RANKS } from '../models/WorkspaceMember.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';
import { broadcastWorkspaceEvent } from '../sockets/socketHandler.js';

export const getTasksByProject = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const { search, priority, assignee, status } = req.query;

    const query = { project: projectId };

    if (status && Object.values(TASK_STATUS).includes(status)) {
      query.status = status;
    }
    if (priority) {
      query.priority = priority;
    }
    if (assignee) {
      query.assignee = assignee === 'unassigned' ? null : assignee;
    }
    if (search) {
      query.title = { $regex: search, $options: 'i' };
    }

    const tasks = await Task.find(query)
      .populate('assignee', 'name email avatar isActive isDeleted')
      .populate('reporter', 'name email avatar isActive isDeleted')
      .sort({ order: 1, createdAt: -1 });

    // Fetch comment count and dependencies for each task
    const taskIds = tasks.map((t) => t._id);
    const [commentCounts, dependencies] = await Promise.all([
      TaskComment.aggregate([
        { $match: { task: { $in: taskIds } } },
        { $group: { _id: '$task', count: { $sum: 1 } } },
      ]),
      TaskDependency.find({
        $or: [{ task: { $in: taskIds } }, { dependsOnTask: { $in: taskIds } }],
      }),
    ]);

    const commentMap = commentCounts.reduce((acc, curr) => {
      acc[curr._id.toString()] = curr.count;
      return acc;
    }, {});

    const enrichedTasks = tasks.map((t) => {
      const tObj = t.toObject();
      const hasDependencies = dependencies.some(
        (d) => d.task.toString() === t._id.toString() || d.dependsOnTask.toString() === t._id.toString()
      );
      return {
        ...tObj,
        commentCount: commentMap[t._id.toString()] || 0,
        hasDependencies,
      };
    });

    res.json({
      success: true,
      data: enrichedTasks,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyTasks = async (req, res, next) => {
  try {
    const { workspaceId, filter, status, priority, search } = req.query;

    const query = {};
    if (workspaceId) {
      query.workspace = workspaceId;
    }

    if (filter === 'created') {
      query.reporter = req.user._id;
    } else {
      // Default: assigned to logged in user
      query.assignee = req.user._id;
    }

    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (search) query.title = { $regex: search, $options: 'i' };

    const tasks = await Task.find(query)
      .populate('project', 'name coverImage status')
      .populate('assignee', 'name email avatar isActive isDeleted')
      .populate('reporter', 'name email avatar isActive isDeleted')
      .sort({ dueDate: 1, priority: -1, createdAt: -1 });

    res.json({
      success: true,
      data: tasks,
    });
  } catch (error) {
    next(error);
  }
};

export const createTask = async (req, res, next) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

    const { title, description, status, priority, assignee, labels, startDate, dueDate } = req.body;

    // Hierarchy Check: Cannot assign task to someone with a higher post
    if (assignee) {
      const assigneeMembership = await WorkspaceMember.findOne({
        workspace: project.workspace,
        user: assignee,
      });

      if (assigneeMembership) {
        const assigneeRank = ROLE_RANKS[assigneeMembership.role] || 2;
        const creatorRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;

        if (assigneeRank > creatorRank) {
          return res.status(403).json({
            success: false,
            message: `Forbidden: You cannot assign a task to someone with a higher post (${assigneeMembership.role}).`,
          });
        }
      }
    }

    // Get max order in the destination status column
    const highestOrderTask = await Task.findOne({
      project: projectId,
      status: status || TASK_STATUS.TODO,
    }).sort({ order: -1 });

    const nextOrder = highestOrderTask ? highestOrderTask.order + 1 : 0;

    const task = await Task.create({
      workspace: project.workspace,
      project: projectId,
      title,
      description: description || '',
      status: status || TASK_STATUS.TODO,
      priority: priority || 'medium',
      assignee: assignee || null,
      reporter: req.user._id,
      labels: labels || [],
      startDate: startDate || null,
      dueDate: dueDate || null,
      order: nextOrder,
      completedAt: status === TASK_STATUS.COMPLETED ? new Date() : null,
    });

    const populatedTask = await task.populate([
      { path: 'assignee', select: 'name email avatar' },
      { path: 'reporter', select: 'name email avatar' },
      { path: 'project', select: 'name' },
    ]);

    // Notify assignee if not the reporter
    if (assignee && assignee.toString() !== req.user._id.toString()) {
      await createNotification({
        recipient: assignee,
        workspace: project.workspace,
        type: 'task_assigned',
        title: 'New Task Assigned',
        message: `${req.user.name} assigned you to task "${task.title}".`,
        relatedEntity: {
          entityType: 'task',
          entityId: task._id,
          projectId: project._id,
          taskId: task._id,
        },
      });
    }

    await logActivity({
      workspace: project.workspace,
      project: project._id,
      actor: req.user._id,
      action: `created task "${task.title}"`,
      entityType: 'task',
      entityId: task._id,
      metadata: { title: task.title, status: task.status },
    });

    broadcastWorkspaceEvent(project.workspace.toString(), 'task:created', {
      ...populatedTask.toObject(),
      commentCount: 0,
      hasDependencies: false,
    });

    res.status(201).json({
      success: true,
      message: 'Task created successfully.',
      data: {
        ...populatedTask.toObject(),
        commentCount: 0,
        hasDependencies: false,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getTaskDetails = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    const task = await Task.findById(taskId)
      .populate('project', 'name coverImage status members')
      .populate('assignee', 'name email avatar isActive isDeleted')
      .populate('reporter', 'name email avatar isActive isDeleted');

    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const [comments, dependencies] = await Promise.all([
      TaskComment.find({ task: taskId })
        .populate('author', 'name email avatar')
        .sort({ createdAt: 1 }),
      TaskDependency.find({
        $or: [{ task: taskId }, { dependsOnTask: taskId }],
      })
        .populate({ path: 'task', select: 'title status priority' })
        .populate({ path: 'dependsOnTask', select: 'title status priority' }),
    ]);

    res.json({
      success: true,
      data: {
        ...task.toObject(),
        comments,
        dependencies,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    // Role Limitation: Members can only update task status. Modifying title, description, priority, assignee, dates, or labels requires Team-leader or above.
    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    if (userRank < 3) {
      const disallowed = ['title', 'description', 'priority', 'assignee', 'startDate', 'dueDate', 'labels'].filter(
        (f) => req.body[f] !== undefined
      );
      if (disallowed.length > 0) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Members can only update task status. Modifying task specifications requires Team-leader or above.',
        });
      }
    }

    const oldAssignee = task.assignee?.toString();
    const oldStatus = task.status;

    // Hierarchy Check: Cannot assign or reassign task to someone with a higher post
    if (req.body.assignee) {
      const assigneeMembership = await WorkspaceMember.findOne({
        workspace: task.workspace,
        user: req.body.assignee,
      });

      if (assigneeMembership) {
        const assigneeRank = ROLE_RANKS[assigneeMembership.role] || 2;
        if (assigneeRank > userRank) {
          return res.status(403).json({
            success: false,
            message: `Forbidden: You cannot assign a task to someone with a higher post (${assigneeMembership.role}).`,
          });
        }
      }
    }

    const fields = ['title', 'description', 'status', 'priority', 'assignee', 'labels', 'startDate', 'dueDate', 'attachments'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        task[f] = req.body[f];
      }
    });

    if (task.status === TASK_STATUS.COMPLETED && oldStatus !== TASK_STATUS.COMPLETED) {
      task.completedAt = new Date();
    } else if (task.status !== TASK_STATUS.COMPLETED) {
      task.completedAt = null;
    }

    await task.save();

    const updatedTask = await task.populate([
      { path: 'assignee', select: 'name email avatar' },
      { path: 'reporter', select: 'name email avatar' },
      { path: 'project', select: 'name' },
    ]);

    // Handle reassignment notification
    if (task.assignee && task.assignee.toString() !== oldAssignee && task.assignee.toString() !== req.user._id.toString()) {
      await createNotification({
        recipient: task.assignee,
        workspace: task.workspace,
        type: 'task_assigned',
        title: 'Task Assigned',
        message: `${req.user.name} assigned you to "${task.title}".`,
        relatedEntity: {
          entityType: 'task',
          entityId: task._id,
          projectId: task.project,
          taskId: task._id,
        },
      });
    }

    await logActivity({
      workspace: task.workspace,
      project: task.project,
      actor: req.user._id,
      action: `updated task "${task.title}"`,
      entityType: 'task',
      entityId: task._id,
    });

    broadcastWorkspaceEvent(task.workspace.toString(), 'task:updated', updatedTask);

    res.json({
      success: true,
      message: 'Task updated successfully.',
      data: updatedTask,
    });
  } catch (error) {
    next(error);
  }
};

export const moveTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { status, order } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const previousStatus = task.status;
    task.status = status;
    task.order = order;

    if (status === TASK_STATUS.COMPLETED && previousStatus !== TASK_STATUS.COMPLETED) {
      task.completedAt = new Date();
    } else if (status !== TASK_STATUS.COMPLETED) {
      task.completedAt = null;
    }

    await task.save();

    const populatedTask = await task.populate([
      { path: 'assignee', select: 'name email avatar' },
      { path: 'reporter', select: 'name email avatar' },
    ]);

    if (previousStatus !== status) {
      await logActivity({
        workspace: task.workspace,
        project: task.project,
        actor: req.user._id,
        action: `moved task "${task.title}" to ${status.replace('_', ' ')}`,
        entityType: 'task',
        entityId: task._id,
        metadata: { from: previousStatus, to: status },
      });
    }

    broadcastWorkspaceEvent(task.workspace.toString(), 'task:moved', {
      taskId: task._id,
      projectId: task.project,
      status: task.status,
      order: task.order,
      completedAt: task.completedAt,
    });

    res.json({
      success: true,
      message: 'Task moved successfully.',
      data: populatedTask,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const { workspace, project, title } = task;

    await Promise.all([
      Task.deleteOne({ _id: taskId }),
      TaskComment.deleteMany({ task: taskId }),
      TaskDependency.deleteMany({ $or: [{ task: taskId }, { dependsOnTask: taskId }] }),
    ]);

    await logActivity({
      workspace,
      project,
      actor: req.user._id,
      action: `deleted task "${title}"`,
      entityType: 'task',
      entityId: taskId,
    });

    broadcastWorkspaceEvent(workspace.toString(), 'task:deleted', {
      taskId,
      projectId: project,
    });

    res.json({
      success: true,
      message: 'Task deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
