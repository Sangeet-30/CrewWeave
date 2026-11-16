import express from 'express';
import { uploadFile, deleteFile, uploadMiddleware } from '../controllers/uploadController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.post('/', uploadMiddleware.single('file'), uploadFile);
router.delete('/:publicId', deleteFile);

export default router;
