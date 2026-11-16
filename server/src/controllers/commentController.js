import TaskComment from '../models/TaskComment.js';
import Task from '../models/Task.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';
import { broadcastWorkspaceEvent } from '../sockets/socketHandler.js';

export const getComments = async (req, res, next) => {
  try {
    const { taskId } = req.params;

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

    broadcastWorkspaceEvent(task.workspace.toString(), 'comment:created', {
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

    const isAuthor = comment.author.toString() === req.user._id.toString();
    const isAdmin = ['Owner', 'Admin'].includes(req.membership?.role);

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this comment.' });
    }

    await TaskComment.deleteOne({ _id: commentId });

    broadcastWorkspaceEvent(comment.workspace.toString(), 'comment:deleted', {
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
