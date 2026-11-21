import Task, { TASK_STATUS } from '../models/Task.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import TaskComment from '../models/TaskComment.js';
import TaskDependency from '../models/TaskDependency.js';
import WorkspaceMember, { ROLES, ROLE_RANKS } from '../models/WorkspaceMember.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';
import { broadcastWorkspaceEvent } from '../sockets/socketHandler.js';
import { runDeadlineReminderCheck } from '../jobs/deadlineReminderJob.js';

const isPastDate = (dateVal) => {
  if (!dateVal) return false;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return target < today;
};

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

    if (project.status === 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Cannot create tasks in a completed project. Reopen the project first.',
      });
    }

    const { title, description, status, priority, assignee, labels, startDate, dueDate } = req.body;

    if (dueDate && isPastDate(dueDate)) {
      return res.status(400).json({
        success: false,
        message: 'Due date cannot be in the past. Please select today or a future date.',
      });
    }

    const finalAssignee = assignee || req.user._id;

    // Hierarchy Check: Cannot assign task to someone with the same or higher post (must be lower post, unless self-assigning)
    if (finalAssignee) {
      const assigneeMembership = await WorkspaceMember.findOne({
        workspace: project.workspace,
        user: finalAssignee,
      }).populate('user', 'name isDeleted isActive');

      if (assigneeMembership) {
        if (assigneeMembership.user?.isDeleted || assigneeMembership.user?.isActive === false) {
          return res.status(400).json({
            success: false,
            message: 'Cannot assign tasks to a deactivated or deleted user account.',
          });
        }

        const assigneeRank = ROLE_RANKS[assigneeMembership.role] || 2;
        const creatorRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
        const isSelf = finalAssignee.toString() === req.user._id.toString();

        if (!isSelf && assigneeRank >= creatorRank) {
          return res.status(403).json({
            success: false,
            message: `Forbidden: You cannot assign a task to someone with the same or higher post (${assigneeMembership.role}). Tasks can only be assigned to members with a lower post.`,
          });
        }
      }
    }

    // Get max order in the destination status column
    const highestOrderTask = await Task.findOne({
      project: projectId,
      status: TASK_STATUS.TODO,
    }).sort({ order: -1 });

    const nextOrder = highestOrderTask ? highestOrderTask.order + 1 : 0;
    const computedDueDate = dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const task = await Task.create({
      workspace: project.workspace,
      project: projectId,
      title,
      description: description || '',
      status: TASK_STATUS.TODO,
      priority: priority || 'medium',
      assignee: finalAssignee,
      reporter: req.user._id,
      labels: labels || [],
      startDate: startDate || null,
      dueDate: computedDueDate,
      order: nextOrder,
      completedAt: null,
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

    runDeadlineReminderCheck().catch(() => {});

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

    const projectDoc = await Project.findById(task.project);
    if (projectDoc && projectDoc.status === 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: This task belongs to a completed project and is locked. Reopen the project to make changes.',
      });
    }

    if (req.body.dueDate && isPastDate(req.body.dueDate)) {
      return res.status(400).json({
        success: false,
        message: 'Due date cannot be in the past. Please select today or a future date.',
      });
    }

    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    const isCreator = task.reporter && task.reporter.toString() === req.user._id.toString();
    const isCurrentAssignee = task.assignee && task.assignee.toString() === req.user._id.toString();
    const isLeadership = userRank >= (ROLE_RANKS[ROLES.MANAGER] || 4);

    // Status permission: Assignee and Creator can ALWAYS update status; workspace members (rank >= 2) can also update
    if (req.body.status !== undefined && req.body.status !== task.status) {
      if (!isCurrentAssignee && !isCreator && userRank < 2) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You do not have permission to change the status of this task.',
        });
      }
    }

    // Assignee strict rule: If user is the assignee and not the creator, only status and labels updates are permitted
    if (isCurrentAssignee && !isCreator) {
      const forbiddenFieldsForAssignee = ['title', 'description', 'priority', 'assignee', 'dueDate', 'startDate', 'attachments']
        .filter((f) => req.body[f] !== undefined);
      if (forbiddenFieldsForAssignee.length > 0) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: As the assignee, you can only update task status and labels. ${forbiddenFieldsForAssignee.join(', ')} can only be modified by the task creator.`,
        });
      }
    }

    // Priority permission: Priority can ONLY be changed by the task creator (or Owner/Admin rank >= 5 if creator account was removed)
    if (req.body.priority !== undefined && req.body.priority !== task.priority) {
      if (!isCreator && userRank < 5) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Only the task creator can change the task priority.',
        });
      }
    }

    // Due Date permission: Due date can ONLY be changed by the task creator (or Owner/Admin rank >= 5)
    if (req.body.dueDate !== undefined && String(req.body.dueDate) !== String(task.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : '')) {
      if (!isCreator && userRank < 5) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Due date can only be changed by the task creator.',
        });
      }
    }

    // Role Limitation: Members can only update task status and labels
    if (userRank < 3 && !isCreator) {
      const disallowed = ['title', 'description', 'priority', 'startDate', 'dueDate', 'attachments', 'assignee']
        .filter((f) => req.body[f] !== undefined);
      if (disallowed.length > 0) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Members can only update task status and labels.',
        });
      }
    }

    const oldAssignee = task.assignee?.toString();
    const oldStatus = task.status;

    // Check reassignment permissions:
    // Only the creator or leadership can change the assignee; assignees cannot reassign tasks
    if (req.body.assignee !== undefined && String(req.body.assignee) !== String(oldAssignee)) {
      if (!req.body.assignee) {
        return res.status(400).json({
          success: false,
          message: 'Tasks cannot be unassigned. An assignee is required.',
        });
      }

      if (isCurrentAssignee && !isCreator) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Assignees cannot reassign tasks. Only the task creator can reassign this task.',
        });
      }

      if (!isCreator && !isLeadership) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Only the task creator can reassign this task.',
        });
      }

      const assigneeMembership = await WorkspaceMember.findOne({
        workspace: task.workspace,
        user: req.body.assignee,
      }).populate('user', 'name isDeleted isActive');

      if (!assigneeMembership) {
        return res.status(404).json({
          success: false,
          message: 'Target assignee is not a member of this workspace.',
        });
      }

      if (assigneeMembership.user?.isDeleted || assigneeMembership.user?.isActive === false) {
        return res.status(400).json({
          success: false,
          message: 'Cannot assign tasks to a deactivated or deleted user account.',
        });
      }

      const targetRank = ROLE_RANKS[assigneeMembership.role] || 2;
      const isSelf = req.body.assignee.toString() === req.user._id.toString();

      // Creator assigning: cannot assign to someone with the same or higher post (must be lower post, unless self-assigning)
      if (!isSelf && targetRank >= userRank) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: You cannot assign a task to someone with the same or higher post (${assigneeMembership.role}). Tasks can only be assigned to members with a lower post.`,
        });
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

    const statusLabels = {
      todo: 'To Do',
      in_progress: 'In Progress',
      in_review: 'In Review',
      completed: 'Completed',
    };

    // If status changed, post a system comment and notify assignee & reporter
    if (req.body.status && req.body.status !== oldStatus) {
      const fromLabel = statusLabels[oldStatus] || oldStatus || 'To Do';
      const toLabel = statusLabels[req.body.status] || req.body.status || 'To Do';

      const statusComment = await TaskComment.create({
        task: task._id,
        workspace: task.workspace,
        author: req.user._id,
        content: `changed status from "${fromLabel}" to "${toLabel}"`,
        isSystem: true,
        systemAction: 'status_changed',
      });

      const populatedComment = await statusComment.populate([
        { path: 'author', select: 'name email avatar' },
      ]);

      broadcastWorkspaceEvent(task.workspace.toString(), 'comment:created', {
        taskId: task._id,
        comment: populatedComment,
      });

      // Send status change notification to assignee and reporter
      const assigneeId = (task.assignee?._id || task.assignee)?.toString();
      const reporterId = (task.reporter?._id || task.reporter)?.toString();
      const currentUserId = req.user._id.toString();

      const notifyRecipients = new Set();
      if (assigneeId && assigneeId !== currentUserId) {
        notifyRecipients.add(assigneeId);
      }
      if (reporterId && reporterId !== currentUserId) {
        notifyRecipients.add(reporterId);
      }

      const actorName = req.user?.name || 'A teammate';
      const taskTitle = task.title || 'task';

      for (const recipientId of notifyRecipients) {
        await createNotification({
          recipient: recipientId,
          workspace: task.workspace,
          type: 'task_status_changed',
          title: 'Task Status Updated',
          message: `${actorName} moved "${taskTitle}" to ${toLabel}.`,
          relatedEntity: {
            entityType: 'task',
            entityId: task._id,
            projectId: task.project._id || task.project,
            taskId: task._id,
          },
        });
      }
    }

    // Handle reassignment notification & system comment
    if (req.body.assignee !== undefined && String(req.body.assignee) !== String(oldAssignee)) {
      if (task.assignee) {
        const targetUserId = task.assignee?._id || task.assignee;
        const newAssigneeUser = await User.findById(targetUserId).select('name');
        const newAssigneeName = newAssigneeUser?.name || 'a teammate';

        const reassignComment = await TaskComment.create({
          task: task._id,
          workspace: task.workspace,
          author: req.user._id,
          content: `reassigned task to ${newAssigneeName}`,
          isSystem: true,
          systemAction: 'reassigned',
        });

        const populatedReassignComment = await reassignComment.populate([
          { path: 'author', select: 'name email avatar' },
        ]);

        broadcastWorkspaceEvent(task.workspace.toString(), 'comment:created', {
          taskId: task._id,
          comment: populatedReassignComment,
        });

        if (targetUserId.toString() !== req.user._id.toString()) {
          const actorName = req.user?.name || 'A teammate';
          const taskTitle = task.title || 'task';
          await createNotification({
            recipient: targetUserId,
            workspace: task.workspace,
            type: 'task_assigned',
            title: 'Task Assigned',
            message: `${actorName} assigned you to "${taskTitle}".`,
            relatedEntity: {
              entityType: 'task',
              entityId: task._id,
              projectId: task.project._id || task.project,
              taskId: task._id,
            },
          });
        }
      }
    }

    await logActivity({
      workspace: task.workspace,
      project: task.project._id || task.project,
      actor: req.user._id,
      action: `updated task "${task.title}"`,
      entityType: 'task',
      entityId: task._id,
    });

    broadcastWorkspaceEvent(task.workspace.toString(), 'task:updated', updatedTask);

    runDeadlineReminderCheck().catch(() => {});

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

    const project = await Project.findById(task.project);
    if (project && project.status === 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: This task belongs to a completed project and cannot be moved. Reopen the project to make changes.',
      });
    }

    const isCreator = task.reporter && task.reporter.toString() === req.user._id.toString();
    const isAssignee = task.assignee && task.assignee.toString() === req.user._id.toString();
    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;

    if (!isAssignee && !isCreator && userRank < 2) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to move this task.',
      });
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
      const statusLabels = {
        todo: 'To Do',
        in_progress: 'In Progress',
        in_review: 'In Review',
        completed: 'Completed',
      };
      const fromLabel = statusLabels[previousStatus] || previousStatus || 'To Do';
      const toLabel = statusLabels[status] || status || 'To Do';

      // Create system comment documenting status change
      const comment = await TaskComment.create({
        task: task._id,
        workspace: task.workspace,
        author: req.user._id,
        content: `changed status from "${fromLabel}" to "${toLabel}"`,
        isSystem: true,
        systemAction: 'status_changed',
      });

      const populatedComment = await comment.populate([
        { path: 'author', select: 'name email avatar' },
      ]);

      broadcastWorkspaceEvent(task.workspace.toString(), 'comment:created', {
        taskId: task._id,
        comment: populatedComment,
      });

      // Send status change notifications
      const assigneeId = (task.assignee?._id || task.assignee)?.toString();
      const reporterId = (task.reporter?._id || task.reporter)?.toString();
      const currentUserId = req.user._id.toString();

      const notifyRecipients = new Set();
      if (assigneeId && assigneeId !== currentUserId) {
        notifyRecipients.add(assigneeId);
      }
      if (reporterId && reporterId !== currentUserId) {
        notifyRecipients.add(reporterId);
      }

      const actorName = req.user?.name || 'A teammate';
      const taskTitle = task.title || 'task';

      for (const recipientId of notifyRecipients) {
        await createNotification({
          recipient: recipientId,
          workspace: task.workspace,
          type: 'task_status_changed',
          title: 'Task Status Updated',
          message: `${actorName} moved "${taskTitle}" to ${toLabel}.`,
          relatedEntity: {
            entityType: 'task',
            entityId: task._id,
            projectId: task.project._id || task.project,
            taskId: task._id,
          },
        });
      }

      await logActivity({
        workspace: task.workspace,
        project: task.project,
        actor: req.user._id,
        action: `moved task "${task.title}" to ${toLabel}`,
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

    const projectDoc = await Project.findById(task.project);
    if (projectDoc && projectDoc.status === 'completed') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: This task belongs to a completed project and is locked. Reopen the project to make changes.',
      });
    }

    const isCreator = task.reporter && task.reporter.toString() === req.user._id.toString();
    const isAssignee = task.assignee && task.assignee.toString() === req.user._id.toString();
    const userRank = req.membership?.role ? (ROLE_RANKS[req.membership.role] || 2) : 2;
    const isOwnerOrAdmin = userRank >= (ROLE_RANKS[ROLES.OWNER] || 5);

    // An assignee cannot delete the task; only the creator (or Owner/Admin if not the assignee) can delete
    if (isAssignee && !isCreator) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Assignees cannot delete tasks. Only the task creator can delete this task.',
      });
    }

    if (!isCreator && !isOwnerOrAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the task creator can delete this task.',
      });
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
