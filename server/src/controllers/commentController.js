import TaskComment from '../models/TaskComment.js';
import Task from '../models/Task.js';
import { ROLES } from '../models/WorkspaceMember.js';
import { checkProjectAccess } from '../utils/projectAuth.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';
import { broadcastProjectEvent } from '../sockets/socketHandler.js';

export const getComments = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const access = await checkProjectAccess(task.project, req.user._id, req.membership);
    if (!access.found) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to view comments for this project.',
      });
    }

    const comments = await TaskComment.find({ task: taskId })
      .populate('author', 'name email avatar')
      .populate('mentions', 'name email')
      .sort({ createdAt: 1 });

    res.json({
      success: true,
      data: comments,
    });
  } catch (error) {
    next(error);
  }
};

export const createComment = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { content, mentions, attachments } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const access = await checkProjectAccess(task.project, req.user._id, req.membership);
    if (!access.found) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to comment on tasks in this project.',
      });
    }

    if (access.membership.role === ROLES.VIEWER) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Viewers are not permitted to add comments.',
      });
    }

    const comment = await TaskComment.create({
      task: taskId,
      workspace: task.workspace,
      author: req.user._id,
      content,
      mentions: mentions || [],
      attachments: attachments || [],
    });

    const populatedComment = await comment.populate([
      { path: 'author', select: 'name email avatar' },
      { path: 'mentions', select: 'name email' },
    ]);

    // Send notifications to mentioned users
    if (mentions && mentions.length > 0) {
      for (const mentionedUserId of mentions) {
        if (mentionedUserId.toString() !== req.user._id.toString()) {
          await createNotification({
            recipient: mentionedUserId,
            workspace: task.workspace,
            type: 'comment_mention',
            title: 'You were mentioned in a comment',
            message: `${req.user.name} mentioned you on task "${task.title}".`,
            relatedEntity: {
              entityType: 'comment',
              entityId: comment._id,
              projectId: task.project,
              taskId: task._id,
            },
          });
        }
      }
    }

    // Notify task assignee if someone else commented
    if (task.assignee && task.assignee.toString() !== req.user._id.toString() && !mentions?.includes(task.assignee.toString())) {
      await createNotification({
        recipient: task.assignee,
        workspace: task.workspace,
        type: 'comment_added',
        title: 'New comment on your task',
        message: `${req.user.name} commented on "${task.title}".`,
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
      action: `commented on task "${task.title}"`,
      entityType: 'comment',
      entityId: comment._id,
    });

    broadcastProjectEvent(task.project.toString(), 'comment:created', {
      projectId: task.project,
      taskId: task._id,
      comment: populatedComment,
    });

    res.status(201).json({
      success: true,
      message: 'Comment posted successfully.',
      data: populatedComment,
    });
  } catch (error) {
    next(error);
  }
};

export const updateComment = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const { content } = req.body;

    const comment = await TaskComment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }

    const task = await Task.findById(comment.task);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Parent task not found.' });
    }

    const access = await checkProjectAccess(task.project, req.user._id, req.membership);
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to modify comments in this project.',
      });
    }

    if (comment.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'You can only edit your own comments.' });
    }

    comment.content = content;
    await comment.save();

    const populated = await comment.populate('author', 'name email avatar');

    res.json({
      success: true,
      message: 'Comment updated successfully.',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteComment = async (req, res, next) => {
  try {
    const { commentId } = req.params;

    const comment = await TaskComment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }

    const task = await Task.findById(comment.task);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Parent task not found.' });
    }

    const access = await checkProjectAccess(task.project, req.user._id, req.membership);
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have access to delete comments in this project.',
      });
    }

    const isAuthor = comment.author.toString() === req.user._id.toString();
    const isAdmin = [ROLES.OWNER, ROLES.ADMIN].includes(access.membership.role);

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the comment author or workspace administrators can delete this comment.',
      });
    }

    await TaskComment.deleteOne({ _id: commentId });

    broadcastProjectEvent(task.project.toString(), 'comment:deleted', {
      projectId: task.project,
      taskId: comment.task,
      commentId,
    });

    res.json({
      success: true,
      message: 'Comment deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
