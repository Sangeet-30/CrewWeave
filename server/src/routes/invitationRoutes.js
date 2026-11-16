import express from 'express';
import {
  getInvitationByToken,
  acceptInvitation,
  getReceivedInvitations,
  acceptInvitationById,
  rejectInvitationById,
} from '../controllers/memberController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// Specific routes first to avoid catching by :token
router.get('/received', authenticate, getReceivedInvitations);
router.post('/id/:invitationId/accept', authenticate, acceptInvitationById);
router.post('/id/:invitationId/reject', authenticate, rejectInvitationById);

// Token-based invite link routes
router.get('/:token', getInvitationByToken);
router.post('/:token/accept', authenticate, acceptInvitation);

export default router;
