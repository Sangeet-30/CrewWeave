import Notification from '../models/Notification.js';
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
  }
};
