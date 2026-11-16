import express from 'express';
import { deleteDependency } from '../controllers/dependencyController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.delete('/:dependencyId', deleteDependency);

export default router;
