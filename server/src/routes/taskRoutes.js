import express from 'express';
import {
  getMyTasks,
  getTaskDetails,
  updateTask,
  deleteTask,
  moveTask,
} from '../controllers/taskController.js';
import { getComments, createComment } from '../controllers/commentController.js';
import { getDependencies, createDependency } from '../controllers/dependencyController.js';
import { authenticate } from '../middleware/auth.js';
import { requireWorkspaceRole } from '../middleware/rbac.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../models/WorkspaceMember.js';
import {
  taskUpdateSchema,
  taskMoveSchema,
  commentCreateSchema,
  dependencyCreateSchema,
} from '../validators/schemas.js';

const router = express.Router();

router.use(authenticate);

// My tasks across current workspace
router.get('/my', getMyTasks);
router.get('/my-tasks', getMyTasks);

// Specific task routes
router.get('/:taskId', requireWorkspaceRole(ROLES.VIEWER), getTaskDetails);
router.patch('/:taskId', requireWorkspaceRole(ROLES.MEMBER), validate(taskUpdateSchema), updateTask);
router.delete('/:taskId', requireWorkspaceRole(ROLES.MEMBER), deleteTask);
router.patch('/:taskId/move', requireWorkspaceRole(ROLES.MEMBER), validate(taskMoveSchema), moveTask);

// Comments nested under task
router.get('/:taskId/comments', requireWorkspaceRole(ROLES.VIEWER), getComments);
router.post('/:taskId/comments', requireWorkspaceRole(ROLES.MEMBER), validate(commentCreateSchema), createComment);

// Dependencies nested under task
router.get('/:taskId/dependencies', requireWorkspaceRole(ROLES.VIEWER), getDependencies);
router.post('/:taskId/dependencies', requireWorkspaceRole(ROLES.VIEWER), validate(dependencyCreateSchema), createDependency);

export default router;
