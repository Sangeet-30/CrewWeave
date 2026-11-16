import mongoose from 'mongoose';

export const ROLES = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  TEAM_LEADER: 'Team-leader',
  MEMBER: 'Member',
  VIEWER: 'Viewer',
};

export const ROLE_RANKS = {
  [ROLES.OWNER]: 5,
  [ROLES.ADMIN]: 5,
  [ROLES.MANAGER]: 4,
  [ROLES.TEAM_LEADER]: 3,
  'Team Leader': 3,
  'Team-leader': 3,
  [ROLES.MEMBER]: 2,
  [ROLES.VIEWER]: 1,
};

const workspaceMemberSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['Owner', 'Admin', 'Manager', 'Team-leader', 'Team Leader', 'Member', 'Viewer'],
      default: ROLES.MEMBER,
      required: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Compound unique index ensuring a user can only have one membership per workspace
workspaceMemberSchema.index({ workspace: 1, user: 1 }, { unique: true });

const WorkspaceMember = mongoose.model('WorkspaceMember', workspaceMemberSchema);
export default WorkspaceMember;
