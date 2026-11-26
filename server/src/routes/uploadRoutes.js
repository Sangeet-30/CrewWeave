import express from 'express';
import { uploadFile, getFileMetadata, deleteFile, uploadMiddleware } from '../controllers/uploadController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.post('/', uploadMiddleware.single('file'), uploadFile);
router.get('/:id', getFileMetadata);
router.get('/*', getFileMetadata);
router.delete('/:id', deleteFile);
router.delete('/*', deleteFile);

export default router;
