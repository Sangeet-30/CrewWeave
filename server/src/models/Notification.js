import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'task_assigned',
        'task_reassigned',
        'task_updated',
        'task_deleted',
        'task_status_changed',
        'task_deadline_approaching',
        'task_overdue',
        'comment_added',
        'comment_mention',
        'workspace_invitation',
        'member_joined',
        'member_role_changed',
        'project_created',
        'project_deleted',
        'project_manager_added',
        'project_manager_removed',
        'project_member_added',
        'project_member_removed',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    relatedEntity: {
      entityType: {
        type: String,
        enum: ['workspace', 'project', 'task', 'comment', 'invitation'],
      },
      entityId: {
        type: mongoose.Schema.Types.ObjectId,
      },
      projectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project',
      },
      taskId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task',
      },
      invitationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invitation',
      },
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
