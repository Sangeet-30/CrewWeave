import express from 'express';
import {
  getMyWorkspaces,
  createWorkspace,
  getWorkspaceDetails,
  updateWorkspace,
  deleteWorkspace,
} from '../controllers/workspaceController.js';
import {
  getMembers,
  inviteMember,
  updateMemberRole,
  removeMember,
  getWorkspaceInvitations,
  revokeInvitation,
  resendInvitation,
} from '../controllers/memberController.js';
import { getProjects, createProject } from '../controllers/projectController.js';
import { getWorkspaceActivity } from '../controllers/activityController.js';
import { authenticate } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../models/WorkspaceMember.js';
import {
  workspaceCreateSchema,
  workspaceUpdateSchema,
  inviteMemberSchema,
  updateMemberRoleSchema,
  projectCreateSchema,
} from '../validators/schemas.js';

const router = express.Router();

router.use(authenticate);

// Workspaces list and creation
router.get('/', getMyWorkspaces);
router.post('/', validate(workspaceCreateSchema), createWorkspace);

// Specific workspace routes
router.get('/:workspaceId', requireWorkspaceRole(ROLES.VIEWER), getWorkspaceDetails);
router.patch('/:workspaceId', requireWorkspaceRole(ROLES.ADMIN), validate(workspaceUpdateSchema), updateWorkspace);
router.delete('/:workspaceId', requireWorkspaceRole(ROLES.OWNER), deleteWorkspace);

// Members and invitations nested under workspace
router.get('/:workspaceId/members', requireWorkspaceRole(ROLES.VIEWER), getMembers);
router.get('/:workspaceId/invitations', requireWorkspaceRole(ROLES.MANAGER), getWorkspaceInvitations);
router.post('/:workspaceId/invitations', requireWorkspaceRole(ROLES.MANAGER), validate(inviteMemberSchema), inviteMember);
router.delete('/:workspaceId/invitations/:invitationId', requireWorkspaceRole(ROLES.MANAGER), revokeInvitation);
router.post('/:workspaceId/invitations/:invitationId/resend', requireWorkspaceRole(ROLES.MANAGER), resendInvitation);
router.patch('/:workspaceId/members/:memberId', requireWorkspaceRole(ROLES.MANAGER), validate(updateMemberRoleSchema), updateMemberRole);
router.delete('/:workspaceId/members/:memberId', requireWorkspaceRole(ROLES.MANAGER), removeMember);

// Projects nested under workspace
router.get('/:workspaceId/projects', requireWorkspaceRole(ROLES.VIEWER), getProjects);
router.post('/:workspaceId/projects', requireWorkspaceRole(ROLES.MANAGER), validate(projectCreateSchema), createProject);

// Activity nested under workspace
router.get('/:workspaceId/activity', requireWorkspaceRole(ROLES.VIEWER), getWorkspaceActivity);

export default router;
