import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Workspace name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    description: {
      type: String,
      default: '',
      maxlength: 500,
    },
    logo: {
      type: String,
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    settings: {
      brandColor: {
        type: String,
        default: '#6847E8',
      },
      defaultRole: {
        type: String,
        enum: ['Admin', 'Manager', 'Member', 'Viewer'],
        default: 'Member',
      },
      allowMemberInvites: {
        type: Boolean,
        default: true,
      },
      isPublic: {
        type: Boolean,
        default: false,
      },
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    demoIdentifier: {
      type: String,
      default: null,
      sparse: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

workspaceSchema.index({ name: 'text', description: 'text' });

const Workspace = mongoose.model('Workspace', workspaceSchema);
export default Workspace;
