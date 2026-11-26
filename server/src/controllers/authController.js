import crypto from 'crypto';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import Workspace from '../models/Workspace.js';
import WorkspaceMember, { ROLES } from '../models/WorkspaceMember.js';
import Invitation from '../models/Invitation.js';
import Project from '../models/Project.js';
import Task from '../models/Task.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} from '../utils/jwt.js';
import { sendPasswordResetEmail, isEmailConfigured } from '../services/emailService.js';
import { cleanupReplacedAsset } from '../services/cloudinaryCleanupService.js';
import { disconnectUserSockets } from '../sockets/socketHandler.js';

// Cookie options for secure JWT storage
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

const CLEAR_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
};

const CSRF_COOKIE_OPTIONS = {
  httpOnly: false,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const DEMO_EMAILS = [
  'alex@crewweave.io',
  'sarah@crewweave.io',
  'jordan@crewweave.io',
  'marcus@crewweave.io',
  'elena@crewweave.io',
  'david@crewweave.io',
];

export const isDemoUser = (user) => {
  if (!user) return false;
  if (user.isDemo) return true;
  const email = (user.email || user.originalEmail || '').toLowerCase().trim();
  return DEMO_EMAILS.includes(email);
};

export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = (email || '').toLowerCase().trim();

    // Check if an existing account exists (active or previously deleted)
    const existingUser = await User.findOne({
      $or: [
        { email: normalizedEmail },
        { originalEmail: normalizedEmail },
        { email: new RegExp(`^deleted_.*_${normalizedEmail}$`, 'i') },
      ],
    });

    if (existingUser) {
      if (existingUser.isDeleted) {
        return res.status(409).json({
          success: false,
          code: 'EMAIL_PERMANENTLY_RESERVED',
          message: 'This email address was previously associated with a deleted account and cannot be reused. Please register with a different email address.',
        });
      }
      return res.status(409).json({
        success: false,
        code: 'EMAIL_EXISTS',
        message: 'An account with this email address already exists.',
      });
    }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
    });

    // Check if user has any pending invitations
    const pendingInvitations = await Invitation.find({
      email: normalizedEmail,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    });

    let primaryWorkspaceId = null;

    if (pendingInvitations.length > 0) {
      for (const inv of pendingInvitations) {
        await WorkspaceMember.create({
          workspace: inv.workspace,
          user: user._id,
          role: inv.role || ROLES.MEMBER,
          invitedBy: inv.invitedBy,
        });
        inv.status = 'accepted';
        inv.acceptedAt = new Date();
        await inv.save();
        if (!primaryWorkspaceId) primaryWorkspaceId = inv.workspace;
      }
    }

    // Auto-create a default personal workspace for user's own projects
    const defaultWorkspace = await Workspace.create({
      name: `${name.split(' ')[0]}'s Workspace`,
      description: 'Your default collaborative workspace in CrewWeave.',
      owner: user._id,
    });

    await WorkspaceMember.create({
      workspace: defaultWorkspace._id,
      user: user._id,
      role: ROLES.OWNER,
    });

    const activeWorkspaceId = primaryWorkspaceId || defaultWorkspace._id;

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    await RefreshToken.create({
      user: user._id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const csrfToken = crypto.randomBytes(24).toString('hex');
    res.cookie('accessToken', accessToken, { ...COOKIE_OPTIONS, maxAge: 15 * 60 * 1000 });
    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
    res.cookie('csrfToken', csrfToken, CSRF_COOKIE_OPTIONS);
    res.setHeader('X-CSRF-Token', csrfToken);

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        user,
        defaultWorkspaceId: activeWorkspaceId,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = (email || '').toLowerCase().trim();

    const user = await User.findOne({
      $or: [
        { email: normalizedEmail },
        { originalEmail: normalizedEmail },
        { email: new RegExp(`^deleted_.*_${normalizedEmail}$`, 'i') },
      ],
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (!user.isActive || user.isDeleted) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_DELETED',
        message: 'This account has been permanently deleted and cannot be accessed. If you wish to use CrewWeave, please register with a new email address.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    await RefreshToken.create({
      user: user._id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const csrfToken = crypto.randomBytes(24).toString('hex');
    res.cookie('accessToken', accessToken, { ...COOKIE_OPTIONS, maxAge: 15 * 60 * 1000 });
    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
    res.cookie('csrfToken', csrfToken, CSRF_COOKIE_OPTIONS);
    res.setHeader('X-CSRF-Token', csrfToken);

    // Fetch user's accessible workspaces
    const memberships = await WorkspaceMember.find({ user: user._id })
      .populate('workspace')
      .lean();

    const accessibleWorkspaces = memberships
      .filter((m) => m.workspace && !m.workspace.isArchived)
      .map((m) => ({
        ...m.workspace,
        role: m.role,
        joinedAt: m.joinedAt,
      }));

    const defaultWorkspaceId = accessibleWorkspaces.length > 0 ? accessibleWorkspaces[0]._id : null;

    res.json({
      success: true,
      message: 'Logged in successfully.',
      data: {
        user,
        defaultWorkspaceId,
        workspaces: accessibleWorkspaces,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (refreshToken) {
      await RefreshToken.deleteOne({ tokenHash: hashToken(refreshToken) });
    }

    res.clearCookie('accessToken', CLEAR_COOKIE_OPTIONS);
    res.clearCookie('refreshToken', CLEAR_COOKIE_OPTIONS);
    res.clearCookie('csrfToken', {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    });

    res.json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token not provided.',
      });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch (err) {
      res.clearCookie('accessToken', CLEAR_COOKIE_OPTIONS);
      res.clearCookie('refreshToken', CLEAR_COOKIE_OPTIONS);
      return res.status(401).json({
        success: false,
        code: 'TOKEN_INVALID',
        message: 'Invalid or expired refresh token.',
      });
    }

    const hashed = hashToken(token);

    // Check if token was already revoked (Reuse Detection)
    const revokedDoc = await RefreshToken.findOne({
      tokenHash: hashed,
      revokedAt: { $exists: true },
    });

    if (revokedDoc) {
      // Security warning: refresh token reuse detected! Invalidate all tokens for user.
      await RefreshToken.deleteMany({ user: decoded.userId });
      res.clearCookie('accessToken', CLEAR_COOKIE_OPTIONS);
      res.clearCookie('refreshToken', CLEAR_COOKIE_OPTIONS);
      return res.status(401).json({
        success: false,
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Security warning: Refresh token reuse detected. All active sessions have been revoked.',
      });
    }

    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      res.clearCookie('accessToken', CLEAR_COOKIE_OPTIONS);
      res.clearCookie('refreshToken', CLEAR_COOKIE_OPTIONS);
      return res.status(401).json({
        success: false,
        message: 'User no longer active.',
      });
    }

    // Atomic token rotation
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);
    const newHashed = hashToken(newRefreshToken);

    const tokenDoc = await RefreshToken.findOneAndUpdate(
      {
        tokenHash: hashed,
        revokedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          revokedAt: new Date(),
          replacedByTokenHash: newHashed,
        },
      },
      { new: false }
    );

    if (!tokenDoc) {
      res.clearCookie('accessToken', CLEAR_COOKIE_OPTIONS);
      res.clearCookie('refreshToken', CLEAR_COOKIE_OPTIONS);
      return res.status(401).json({
        success: false,
        code: 'TOKEN_INVALID',
        message: 'Refresh token is invalid or already consumed.',
      });
    }

    await RefreshToken.create({
      user: user._id,
      tokenHash: newHashed,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const csrfToken = crypto.randomBytes(24).toString('hex');
    res.cookie('accessToken', newAccessToken, { ...COOKIE_OPTIONS, maxAge: 15 * 60 * 1000 });
    res.cookie('refreshToken', newRefreshToken, COOKIE_OPTIONS);
    res.cookie('csrfToken', csrfToken, CSRF_COOKIE_OPTIONS);
    res.setHeader('X-CSRF-Token', csrfToken);

    res.json({
      success: true,
      message: 'Session refreshed successfully.',
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    // Return authenticated user along with their active workspaces
    const memberships = await WorkspaceMember.find({ user: req.user._id })
      .populate('workspace')
      .lean();

    const accessibleWorkspaces = memberships
      .filter((m) => m.workspace)
      .map((m) => ({
        ...m.workspace,
        role: m.role,
        joinedAt: m.joinedAt,
      }));

    res.json({
      success: true,
      data: {
        user: req.user,
        workspaces: accessibleWorkspaces,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const normalizedEmail = (email || '').toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    // Always return generic response to avoid user enumeration
    if (!user) {
      return res.json({
        success: true,
        message: 'If an account with that email exists, password reset instructions have been dispatched.',
      });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await RefreshToken.create({
      user: user._id,
      tokenHash: hashToken(resetToken),
      expiresAt: resetExpires,
    });

    const clientBaseUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
    const resetUrl = `${clientBaseUrl}/reset-password/${resetToken}`;

    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
    });

    const isDev = process.env.NODE_ENV !== 'production';

    res.json({
      success: true,
      message: 'If an account with that email exists, password reset instructions have been dispatched.',
      ...(!isEmailConfigured && isDev && {
        devResetLink: `/reset-password/${resetToken}`,
        devNotice: 'SMTP is unconfigured in development. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS in server/.env.',
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    const tokenDoc = await RefreshToken.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
      revokedAt: { $exists: false },
    });

    if (!tokenDoc) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired password reset token.',
      });
    }

    const user = await User.findById(tokenDoc.user);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    if (isDemoUser(user)) {
      return res.status(403).json({
        success: false,
        code: 'DEMO_USER_READONLY',
        message: 'Password reset is disabled for demo reviewer accounts.',
      });
    }

    user.passwordHash = await User.hashPassword(password);
    await user.save();

    // Invalidate the reset token and all active sessions
    tokenDoc.revokedAt = new Date();
    await tokenDoc.save();
    await RefreshToken.deleteMany({ user: user._id, _id: { $ne: tokenDoc._id } });

    res.json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    if (isDemoUser(req.user)) {
      if (req.body.name !== undefined && req.body.name.trim() !== req.user.name) {
        return res.status(403).json({
          success: false,
          code: 'DEMO_USER_READONLY',
          message: 'Demo user name cannot be modified to preserve shared demonstration access.',
        });
      }
      if (req.body.email !== undefined && req.body.email.toLowerCase().trim() !== req.user.email.toLowerCase()) {
        return res.status(403).json({
          success: false,
          code: 'DEMO_USER_READONLY',
          message: 'Demo user email cannot be modified.',
        });
      }
      if (req.body.bio !== undefined && req.body.bio.trim() !== (req.user.bio || '').trim()) {
        return res.status(403).json({
          success: false,
          code: 'DEMO_USER_READONLY',
          message: 'Demo user bio cannot be modified to preserve shared demonstration access.',
        });
      }
      if (req.body.avatar !== undefined && req.body.avatar !== req.user.avatar) {
        return res.status(403).json({
          success: false,
          code: 'DEMO_USER_READONLY',
          message: 'Demo user avatar cannot be modified to preserve shared demonstration access.',
        });
      }
      if (req.body.notificationPreferences !== undefined) {
        return res.status(403).json({
          success: false,
          code: 'DEMO_USER_READONLY',
          message: 'Demo user notification preferences cannot be modified to preserve shared demonstration access.',
        });
      }
    }

    const oldAvatar = req.user.avatar;
    const allowedUpdates = ['name', 'bio', 'avatar', 'preferences', 'notificationPreferences'];
    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        req.user.set(field, req.body[field]);
        req.user.markModified(field);
      }
    });

    await req.user.save();

    if (req.body.avatar !== undefined && oldAvatar && oldAvatar !== req.user.avatar) {
      await cleanupReplacedAsset({
        oldUrl: oldAvatar,
        ownerUserId: req.user._id,
        excludeUserId: req.user._id,
      });
    }

    res.json({
      success: true,
      message: 'Profile updated successfully.',
      data: req.user,
    });
  } catch (error) {
    next(error);
  }
};

export const updatePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (isDemoUser(req.user)) {
      return res.status(403).json({
        success: false,
        code: 'DEMO_USER_READONLY',
        message: 'Password changes are disabled for demo accounts to keep reviewer access open.',
      });
    }

    const isMatch = await req.user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    req.user.passwordHash = await User.hashPassword(newPassword);
    await req.user.save();

    // Invalidate other refresh tokens
    await RefreshToken.deleteMany({ user: req.user._id });

    res.json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const completeOnboarding = async (req, res, next) => {
  try {
    const { step, completed } = req.body;
    if (step) req.user.onboardingStep = step;
    if (completed !== undefined) req.user.onboardingCompleted = completed;
    await req.user.save();

    res.json({
      success: true,
      data: req.user,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAccount = async (req, res, next) => {
  try {
    const { password } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    if (isDemoUser(user)) {
      return res.status(403).json({
        success: false,
        code: 'DEMO_USER_READONLY',
        message: 'Demo accounts cannot be deleted to preserve reviewer access.',
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'Account password confirmation is required to delete your account.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Incorrect password confirmation.',
      });
    }

    // Mark account as deactivated & permanently deleted
    // Preserve clean email on document to permanently reserve it and prevent reuse/impersonation
    const oldAvatar = user.avatar;
    const cleanEmail = user.originalEmail || (user.email.startsWith('deleted_') ? user.email.replace(/^deleted_[^_]+_/, '') : user.email);
    user.email = cleanEmail.toLowerCase();
    user.originalEmail = null;
    user.avatar = '';
    user.isDeleted = true;
    user.isActive = false;
    user.deletedAt = new Date();
    await user.save();

    if (oldAvatar) {
      await cleanupReplacedAsset({
        oldUrl: oldAvatar,
        ownerUserId: user._id,
        excludeUserId: user._id,
      });
    }

    // Invalidate all active sessions for this user
    await RefreshToken.deleteMany({ user: user._id });

    // Safely unassign user from assigned tasks
    await Task.updateMany({ assignee: user._id }, { $set: { assignee: null } });

    // Remove user from project members and manager roles
    await Project.updateMany({ members: user._id }, { $pull: { members: user._id, managers: user._id } });
    await Project.updateMany({ manager: user._id }, { $unset: { manager: '' } });

    // Remove user from workspace memberships
    await WorkspaceMember.deleteMany({ user: user._id });

    // Revoke any pending invitations sent to this user email
    await Invitation.updateMany(
      { email: cleanEmail.toLowerCase(), status: 'pending' },
      { status: 'revoked' }
    );

    await disconnectUserSockets(user._id);

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');

    res.json({
      success: true,
      message: 'Account successfully deactivated and deleted.',
    });
  } catch (error) {
    next(error);
  }
};
