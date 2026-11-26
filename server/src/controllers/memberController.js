import crypto from 'crypto';
import WorkspaceMember, { ROLES, ROLE_RANKS } from '../models/WorkspaceMember.js';
import Invitation from '../models/Invitation.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import Task from '../models/Task.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';
import { hashToken } from '../utils/jwt.js';
import {
  broadcastProjectListUpdate,
  revokeUserWorkspaceSocketAccess,
  syncUserWorkspaceProjectRooms,
} from '../sockets/socketHandler.js';

export const getMembers = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;

    const members = await WorkspaceMember.find({ workspace: workspaceId })
      .populate('user', 'name email avatar bio isActive isDeleted')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: 1 });

    const memberStats = await Promise.all(
      members.map(async (m) => {
        if (!m.user) return null;
        const assignedTasksCount = await Task.countDocuments({
          workspace: workspaceId,
          assignee: m.user._id,
        });

        const userObj = m.user.toObject ? m.user.toObject() : { ...m.user };
        if (userObj.email && userObj.email.startsWith('deleted_')) {
          userObj.email = userObj.originalEmail || userObj.email.replace(/^deleted_[^_]+_/, '');
        }

        return {
          _id: m._id,
          user: userObj,
          role: m.role,
          joinedAt: m.joinedAt,
          invitedBy: m.invitedBy,
          assignedTasksCount,
        };
      })
    );

    res.json({
      success: true,
      data: memberStats.filter(Boolean),
    });
  } catch (error) {
    next(error);
  }
};

export const inviteMember = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { email, role } = req.body;

    const requesterRole = req.membership?.role;
    const requesterRank = ROLE_RANKS[requesterRole] || 0;
    const targetRoleRank = ROLE_RANKS[role] || 0;

    if (requesterRank < ROLE_RANKS[ROLES.MANAGER]) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to invite workspace members.',
      });
    }

    // Role assignment is strictly downward:
    // - Owner / Admin (Rank 5) cannot invite Admin or Owner (Rank 5)
    // - Manager (Rank 4) cannot invite Manager, Admin, or Owner
    if (targetRoleRank >= requesterRank) {
      return res.status(403).json({
        success: false,
        message: 'You can only invite members with a role below your level.',
      });
    }

    // Check if user is already a member
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      const alreadyMember = await WorkspaceMember.findOne({
        workspace: workspaceId,
        user: existingUser._id,
      });

      if (alreadyMember) {
        return res.status(409).json({
          success: false,
          message: 'This user is already a member of this workspace.',
        });
      }
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // Revoke any pending invitations for the same email in this workspace
    await Invitation.updateMany(
      { workspace: workspaceId, email, status: 'pending' },
      { status: 'revoked' }
    );

    const invitation = await Invitation.create({
      workspace: workspaceId,
      email,
      role: role || ROLES.MEMBER,
      tokenHash,
      invitedBy: req.user._id,
      expiresAt,
    });

    // If existing user, create an in-app notification directly
    if (existingUser) {
      await createNotification({
        recipient: existingUser._id,
        workspace: workspaceId,
        type: 'workspace_invitation',
        title: 'New Workspace Invitation',
        message: `${req.user.name} invited you to join "${req.workspace.name}" as ${role || 'Member'}.`,
        relatedEntity: {
          entityType: 'invitation',
          entityId: workspaceId,
          invitationId: invitation._id,
        },
      });
    }

    await logActivity({
      workspace: workspaceId,
      actor: req.user._id,
      action: `invited ${email} to the workspace as ${role}`,
      entityType: 'invitation',
      entityId: invitation._id,
      metadata: { email, role },
    });

    res.status(201).json({
      success: true,
      message: `Invitation successfully sent to ${email}`,
      data: {
        invitation,
        inviteLink: `/join/${rawToken}`,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateMemberRole = async (req, res, next) => {
  try {
    const { workspaceId, memberId } = req.params;
    const { role } = req.body;

    const targetMember = await WorkspaceMember.findOne({
      _id: memberId,
      workspace: workspaceId,
    }).populate('user', 'name email');

    if (!targetMember) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    const requesterRole = req.membership?.role;
    const requesterRank = ROLE_RANKS[requesterRole] || 0;
    const targetRank = ROLE_RANKS[targetMember.role] || 0;
    const newRoleRank = ROLE_RANKS[role] || 0;
    const isSelf = targetMember.user?._id?.toString() === req.user._id.toString();

    // 1. Cannot change your own role
    if (isSelf) {
      return res.status(403).json({
        success: false,
        message: 'You cannot change your own role.',
      });
    }

    // 2. Minimum rank to manage roles is Manager (Rank 4)
    if (requesterRank < ROLE_RANKS[ROLES.MANAGER]) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to modify member roles.',
      });
    }

    // 3. Admin and Owner are the same (Rank 5). Role modification is strictly downward:
    // - Owner / Admin (5) can only modify members below Rank 5 (Manager, Team-leader, Member, Viewer)
    // - Manager (4) can only modify members below Rank 4 (Team-leader, Member, Viewer)
    if (targetRank >= requesterRank) {
      return res.status(403).json({
        success: false,
        message: 'You can only change roles for members below your level.',
      });
    }

    // 4. Role assignment is strictly downward (newRoleRank < requesterRank):
    // - Owner / Admin (5) cannot assign Admin or Owner (5) -> "admin can't make admin to anyone remove that"
    // - Manager (4) cannot assign Manager, Admin, or Owner -> "manager can't assign manager remove that from manager"
    if (newRoleRank >= requesterRank) {
      return res.status(403).json({
        success: false,
        message: 'You can only assign roles below your level.',
      });
    }

    // 5. Protect last owner
    if (targetMember.role === ROLES.OWNER && role !== ROLES.OWNER) {
      const ownerCount = await WorkspaceMember.countDocuments({
        workspace: workspaceId,
        role: ROLES.OWNER,
      });
      if (ownerCount <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Cannot demote the only workspace owner.',
        });
      }
    }

    const previousRole = targetMember.role;
    targetMember.role = role;
    await targetMember.save();

    await syncUserWorkspaceProjectRooms(targetMember.user._id, workspaceId, targetMember);

    broadcastProjectListUpdate([targetMember.user._id], {
      workspaceId,
      action: 'role_changed',
    });

    await logActivity({
      workspace: workspaceId,
      actor: req.user._id,
      action: `changed ${targetMember.user.name}'s role from ${previousRole} to ${role}`,
      entityType: 'member',
      entityId: targetMember._id,
    });

    await createNotification({
      recipient: targetMember.user._id,
      workspace: workspaceId,
      type: 'member_role_changed',
      title: 'Workspace Role Updated',
      message: `Your role in "${req.workspace.name}" has been updated to ${role}.`,
      relatedEntity: { entityType: 'workspace', entityId: workspaceId },
    });

    res.json({
      success: true,
      message: 'Member role updated successfully.',
      data: targetMember,
    });
  } catch (error) {
    next(error);
  }
};

export const removeMember = async (req, res, next) => {
  try {
    const { workspaceId, memberId } = req.params;

    const targetMember = await WorkspaceMember.findOne({
      _id: memberId,
      workspace: workspaceId,
    }).populate('user', 'name email');

    if (!targetMember) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    if (targetMember.role === ROLES.OWNER) {
      return res.status(400).json({
        success: false,
        message: 'Cannot remove the workspace owner.',
      });
    }

    const requesterRole = req.membership?.role;
    const requesterRank = ROLE_RANKS[requesterRole] || 0;
    const targetRank = ROLE_RANKS[targetMember.role] || 0;
    const isSelf = targetMember.user?._id?.toString() === req.user._id.toString();

    if (isSelf) {
      return res.status(400).json({
        success: false,
        message: 'You cannot remove yourself from the workspace here.',
      });
    }

    if (requesterRank < ROLE_RANKS[ROLES.MANAGER]) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to remove workspace members.',
      });
    }

    // Strict downward member removal (targetRank < requesterRank):
    // - Owner / Admin (5) can remove Manager (4), Team-leader (3), Member (2), Viewer (1)
    // - Manager (4) can remove Team-leader (3), Member (2), Viewer (1)
    if (targetRank >= requesterRank) {
      return res.status(403).json({
        success: false,
        message: 'You can only remove members below your level.',
      });
    }

    await WorkspaceMember.deleteOne({ _id: memberId });

    // Unassign tasks assigned to removed member and strip removed user from workspace projects
    await Task.updateMany(
      { workspace: workspaceId, assignee: targetMember.user._id },
      { $unset: { assignee: '' } }
    );

    // Immediately evict removed user's sockets from workspace and project rooms
    await revokeUserWorkspaceSocketAccess(targetMember.user._id, workspaceId);

    broadcastProjectListUpdate([targetMember.user._id], {
      workspaceId,
      action: 'workspace_membership_removed',
    });

    await logActivity({
      workspace: workspaceId,
      actor: req.user._id,
      action: `removed ${targetMember.user.name} from the workspace`,
      entityType: 'member',
      entityId: targetMember._id,
    });

    res.json({
      success: true,
      message: 'Member removed from workspace successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const getInvitationByToken = async (req, res, next) => {
  try {
    const { token } = req.params;
    const invitation = await Invitation.findOne({
      tokenHash: hashToken(token),
      status: 'pending',
      expiresAt: { $gt: new Date() },
    })
      .populate('workspace', 'name description logo')
      .populate('invitedBy', 'name email avatar');

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: 'Invalid or expired invitation.',
      });
    }

    res.json({
      success: true,
      data: invitation,
    });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (req, res, next) => {
  try {
    const { token } = req.params;
    const invitation = await Invitation.findOne({
      tokenHash: hashToken(token),
      status: 'pending',
      expiresAt: { $gt: new Date() },
    });

    if (!invitation) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired invitation link.',
      });
    }

    // Strict validation: Only the invited email address can accept this invitation
    if (req.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        code: 'EMAIL_MISMATCH',
        message: `This invitation was issued specifically for ${invitation.email}. You are currently signed in as ${req.user.email}. Please switch to the invited account to accept.`,
      });
      // The invitation status and expiresAt remain unchanged so the intended recipient can accept later.
    }

    // Check if user is already a member
    let member = await WorkspaceMember.findOne({
      workspace: invitation.workspace,
      user: req.user._id,
    });

    if (!member) {
      member = await WorkspaceMember.create({
        workspace: invitation.workspace,
        user: req.user._id,
        role: invitation.role,
        invitedBy: invitation.invitedBy,
      });
    }

    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    await invitation.save();

    // Mark related notifications as read
    await Notification.updateMany(
      {
        recipient: req.user._id,
        type: 'workspace_invitation',
        $or: [
          { 'relatedEntity.invitationId': invitation._id },
          { workspace: invitation.workspace },
        ],
      },
      { isRead: true, readAt: new Date() }
    );

    await logActivity({
      workspace: invitation.workspace,
      actor: req.user._id,
      action: 'joined the workspace',
      entityType: 'member',
      entityId: member._id,
    });

    res.json({
      success: true,
      message: 'Successfully joined the workspace!',
      data: { workspaceId: invitation.workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const getReceivedInvitations = async (req, res, next) => {
  try {
    const userEmail = (req.user.email || '').toLowerCase().trim();
    const invitations = await Invitation.find({
      email: userEmail,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    })
      .populate('workspace', 'name description logo')
      .populate('invitedBy', 'name email avatar')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: invitations,
    });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitationById = async (req, res, next) => {
  try {
    const { invitationId } = req.params;
    const invitation = await Invitation.findById(invitationId)
      .populate('workspace', 'name description logo');

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: 'Invitation not found.',
      });
    }

    if (invitation.status !== 'pending' || invitation.expiresAt < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'This invitation is no longer valid or has expired.',
      });
    }

    if (req.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        code: 'EMAIL_MISMATCH',
        message: `This invitation was issued for ${invitation.email}. You are logged in as ${req.user.email}.`,
      });
    }

    let member = await WorkspaceMember.findOne({
      workspace: invitation.workspace._id,
      user: req.user._id,
    });

    if (!member) {
      member = await WorkspaceMember.create({
        workspace: invitation.workspace._id,
        user: req.user._id,
        role: invitation.role,
        invitedBy: invitation.invitedBy,
      });
    }

    invitation.status = 'accepted';
    invitation.acceptedAt = new Date();
    await invitation.save();

    // Mark related notifications as read
    await Notification.updateMany(
      {
        recipient: req.user._id,
        type: 'workspace_invitation',
        $or: [
          { 'relatedEntity.invitationId': invitation._id },
          { workspace: invitation.workspace._id },
        ],
      },
      { isRead: true, readAt: new Date() }
    );

    await logActivity({
      workspace: invitation.workspace._id,
      actor: req.user._id,
      action: 'joined the workspace',
      entityType: 'member',
      entityId: member._id,
    });

    res.json({
      success: true,
      message: `Successfully joined ${invitation.workspace.name}!`,
      data: {
        workspaceId: invitation.workspace._id,
        workspace: invitation.workspace,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const rejectInvitationById = async (req, res, next) => {
  try {
    const { invitationId } = req.params;
    const invitation = await Invitation.findById(invitationId)
      .populate('workspace', 'name');

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: 'Invitation not found.',
      });
    }

    if (invitation.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'This invitation has already been handled or has expired.',
      });
    }

    if (req.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        code: 'EMAIL_MISMATCH',
        message: 'You cannot decline an invitation issued for another email address.',
      });
    }

    invitation.status = 'rejected';
    await invitation.save();

    // Mark related notifications as read
    await Notification.updateMany(
      {
        recipient: req.user._id,
        type: 'workspace_invitation',
        $or: [
          { 'relatedEntity.invitationId': invitation._id },
          { workspace: invitation.workspace?._id || invitation.workspace },
        ],
      },
      { isRead: true, readAt: new Date() }
    );

    res.json({
      success: true,
      message: `Invitation to join ${invitation.workspace?.name || 'the workspace'} declined.`,
      data: { invitationId: invitation._id },
    });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceInvitations = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { scope } = req.query; // 'me' | 'all'

    const query = { workspace: workspaceId };
    if (scope === 'me') {
      query.invitedBy = req.user._id;
    }

    const invitations = await Invitation.find(query)
      .populate('invitedBy', 'name email avatar isActive isDeleted')
      .sort({ createdAt: -1 });

    const now = new Date();
    const inviteeEmails = invitations.map((inv) => inv.email.toLowerCase());
    const existingUsers = await User.find(
      {
        $or: [
          { email: { $in: inviteeEmails } },
          { originalEmail: { $in: inviteeEmails } },
        ],
      },
      'email originalEmail isDeleted isActive'
    );
    // Determine which emails have an active user vs only a deleted user
    const activeEmails = new Set(
      existingUsers
        .filter((u) => !u.isDeleted && u.isActive)
        .map((u) => (u.email || '').toLowerCase())
    );

    const deletedUserEmails = new Set();
    existingUsers.forEach((u) => {
      const cleanEmail = (u.originalEmail || (u.email && u.email.startsWith('deleted_') ? u.email.replace(/^deleted_[^_]+_/, '') : u.email) || '').toLowerCase();
      // Only flag as deleted if there is NO active user with this email
      if ((u.isDeleted || !u.isActive) && !activeEmails.has(cleanEmail)) {
        deletedUserEmails.add(cleanEmail);
      }
    });

    const formatted = invitations.map((inv) => {
      let status = inv.status;
      if (status === 'pending' && inv.expiresAt < now) {
        status = 'expired';
      }
      const isInviteeDeleted = deletedUserEmails.has(inv.email.toLowerCase());
      const isInvitedByMe = inv.invitedBy?._id
        ? inv.invitedBy._id.toString() === req.user._id.toString()
        : inv.invitedBy?.toString() === req.user._id.toString();

      return {
        _id: inv._id,
        email: inv.email,
        role: inv.role,
        status,
        isInviteeDeleted,
        isInvitedByMe,
        expiresAt: inv.expiresAt,
        acceptedAt: inv.acceptedAt,
        createdAt: inv.createdAt,
        invitedBy: inv.invitedBy,
      };
    });

    res.json({
      success: true,
      data: formatted,
    });
  } catch (error) {
    next(error);
  }
};

export const revokeInvitation = async (req, res, next) => {
  try {
    const { workspaceId, invitationId } = req.params;
    const invitation = await Invitation.findOne({
      _id: invitationId,
      workspace: workspaceId,
    });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: 'Invitation not found.',
      });
    }

    invitation.status = 'revoked';
    await invitation.save();

    res.json({
      success: true,
      message: 'Invitation revoked successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const resendInvitation = async (req, res, next) => {
  try {
    const { workspaceId, invitationId } = req.params;
    const invitation = await Invitation.findOne({
      _id: invitationId,
      workspace: workspaceId,
    });

    if (!invitation) {
      return res.status(404).json({
        success: false,
        message: 'Invitation not found.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    invitation.tokenHash = hashToken(rawToken);
    invitation.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
    invitation.status = 'pending';
    invitation.invitedBy = req.user._id;
    await invitation.save();

    // If recipient is an existing user, trigger notification
    const existingUser = await User.findOne({ email: invitation.email });
    if (existingUser) {
      await createNotification({
        recipient: existingUser._id,
        workspace: workspaceId,
        type: 'workspace_invitation',
        title: 'Workspace Invitation Resent',
        message: `${req.user.name} resent your invitation to join "${req.workspace?.name || 'Workspace'}" as ${invitation.role}.`,
        relatedEntity: {
          entityType: 'invitation',
          entityId: workspaceId,
          invitationId: invitation._id,
        },
      });
    }

    res.json({
      success: true,
      message: `Invitation resent to ${invitation.email}`,
      data: {
        inviteLink: `/join/${rawToken}`,
      },
    });
  } catch (error) {
    next(error);
  }
};
