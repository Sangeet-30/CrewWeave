import express from 'express';
import {
  getProjectDetails,
  updateProject,
  deleteProject,
} from '../controllers/projectController.js';
import { getTasksByProject, createTask } from '../controllers/taskController.js';
import { getProjectActivity } from '../controllers/activityController.js';
import { authenticate } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../models/WorkspaceMember.js';
import { projectUpdateSchema, taskCreateSchema } from '../validators/schemas.js';

const router = express.Router();

router.use(authenticate);

router.get('/:projectId', requireWorkspaceRole(ROLES.VIEWER), getProjectDetails);
router.patch('/:projectId', requireWorkspaceRole(ROLES.MANAGER), validate(projectUpdateSchema), updateProject);
router.delete('/:projectId', requireWorkspaceRole(ROLES.ADMIN), deleteProject);

// Tasks nested under project
router.get('/:projectId/tasks', requireWorkspaceRole(ROLES.VIEWER), getTasksByProject);
router.post('/:projectId/tasks', requireWorkspaceRole(ROLES.TEAM_LEADER), validate(taskCreateSchema), createTask);

// Activity nested under project
router.get('/:projectId/activity', requireWorkspaceRole(ROLES.VIEWER), getProjectActivity);

export default router;
