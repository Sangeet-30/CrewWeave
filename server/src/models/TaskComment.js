import mongoose from 'mongoose';

const commentAttachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    size: { type: Number, default: 0 },
  },
  { _id: true }
);

const taskCommentSchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: [true, 'Comment content is required'],
      trim: true,
      maxlength: 3000,
    },
    mentions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    attachments: [commentAttachmentSchema],
    isSystem: {
      type: Boolean,
      default: false,
    },
    systemAction: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

taskCommentSchema.index({ task: 1, createdAt: 1 });

const TaskComment = mongoose.model('TaskComment', taskCommentSchema);
export default TaskComment;
