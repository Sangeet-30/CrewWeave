import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { sendUserEvent } from '../sockets/socketHandler.js';

export const createNotification = async ({
  recipient,
  workspace,
  type,
  title,
  message,
  relatedEntity = {},
}) => {
  try {
    // Check recipient user notification preferences before dispatching
    const recipientUser = await User.findById(recipient).select('notificationPreferences isActive isDeleted');
    if (!recipientUser || recipientUser.isDeleted || recipientUser.isActive === false) {
      return null;
    }

    const prefs = recipientUser.notificationPreferences || {};

    // Check deadline reminder preferences
    if (['task_deadline_approaching', 'task_overdue'].includes(type)) {
      if (prefs.deadlineReminders === false) {
        return null;
      }
    }

    // Check general in-app notifications preference (invitations are always delivered)
    if (type !== 'workspace_invitation' && prefs.inAppNotifications === false) {
      return null;
    }

    const notification = await Notification.create({
      recipient,
      workspace,
      type,
      title,
      message,
      relatedEntity,
    });

    const populatedNotification = await notification.populate([
      { path: 'workspace', select: 'name logo description' },
      { path: 'relatedEntity.projectId', select: 'name' },
      { path: 'relatedEntity.taskId', select: 'title' },
      {
        path: 'relatedEntity.invitationId',
        populate: [
          { path: 'workspace', select: 'name logo description' },
          { path: 'invitedBy', select: 'name email avatar' },
        ],
      },
    ]);

    // Send real-time notification to user's personal room
    sendUserEvent(recipient.toString(), 'notification:new', populatedNotification);
    return populatedNotification;
  } catch (error) {
    console.error('[Notification Error]:', error.message);
    return null;
  }
};
