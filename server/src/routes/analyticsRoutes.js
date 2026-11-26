import express from 'express';
import {
  getDashboardMetrics,
  getWorkspaceAnalytics,
  getProjectAnalytics,
} from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { ROLES } from '../models/WorkspaceMember.js';

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', requireWorkspaceRole(ROLES.VIEWER), getDashboardMetrics);
router.get('/workspace/:workspaceId', requireWorkspaceRole(ROLES.VIEWER), getWorkspaceAnalytics);
router.get('/projects/:projectId', requireWorkspaceRole(ROLES.VIEWER), getProjectAnalytics);

export default router;
