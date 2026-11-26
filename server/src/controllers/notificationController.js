import Notification from '../models/Notification.js';
import { runDeadlineReminderCheck } from '../jobs/deadlineReminderJob.js';

let lastReminderCheck = 0;

export const getNotifications = async (req, res, next) => {
  try {
    if (Date.now() - lastReminderCheck > 30000) {
      lastReminderCheck = Date.now();
      runDeadlineReminderCheck().catch(() => {});
    }

    const { unreadOnly, page = 1, limit = 20, workspaceId } = req.query;

    const query = { recipient: req.user._id };
    if (unreadOnly === 'true') {
      query.isRead = false;
    }
    if (workspaceId && workspaceId !== 'all') {
      query.$or = [{ workspace: workspaceId }, { type: 'workspace_invitation' }];
    }

    const skip = (Number(page) - 1) * Number(limit);

    const unreadQuery = { recipient: req.user._id, isRead: false };
    if (workspaceId && workspaceId !== 'all') {
      unreadQuery.$or = [{ workspace: workspaceId }, { type: 'workspace_invitation' }];
    }

    const [notifications, total, unreadCount, totalUnread] = await Promise.all([
      Notification.find(query)
        .populate('workspace', 'name logo description')
        .populate('relatedEntity.projectId', 'name')
        .populate('relatedEntity.taskId', 'title')
        .populate({
          path: 'relatedEntity.invitationId',
          populate: [
            { path: 'workspace', select: 'name logo description' },
            { path: 'invitedBy', select: 'name email avatar' },
          ],
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      Notification.countDocuments(query),
      Notification.countDocuments(unreadQuery),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);

    res.json({
      success: true,
      data: {
        notifications,
        unreadCount,
        totalUnread,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const markAsRead = async (req, res, next) => {
  try {
    const { notificationId } = req.params;

    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, recipient: req.user._id },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    res.json({
      success: true,
      message: 'Notification marked as read.',
      data: { notification, unreadCount },
    });
  } catch (error) {
    next(error);
  }
};

export const markAllAsRead = async (req, res, next) => {
  try {
    const { workspaceId } = req.body;
    const query = { recipient: req.user._id, isRead: false };
    if (workspaceId && workspaceId !== 'all') {
      query.workspace = workspaceId;
    }

    await Notification.updateMany(query, { isRead: true, readAt: new Date() });

    const remainingUnread = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
      ...(workspaceId && workspaceId !== 'all' ? { workspace: workspaceId } : {}),
    });

    res.json({
      success: true,
      message: 'All notifications marked as read.',
      data: { unreadCount: remainingUnread },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteNotification = async (req, res, next) => {
  try {
    const { notificationId } = req.params;

    const result = await Notification.deleteOne({
      _id: notificationId,
      recipient: req.user._id,
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    res.json({
      success: true,
      message: 'Notification deleted.',
      data: { unreadCount },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAllNotifications = async (req, res, next) => {
  try {
    const { workspaceId } = req.body || {};
    const query = { recipient: req.user._id };
    if (workspaceId && workspaceId !== 'all') {
      query.workspace = workspaceId;
    }

    const result = await Notification.deleteMany(query);

    const remainingUnread = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    res.json({
      success: true,
      message: 'All notifications deleted.',
      data: { deletedCount: result.deletedCount, unreadCount: remainingUnread },
    });
  } catch (error) {
    next(error);
  }
};
