import { Router } from 'express';
import { authenticate, validateBody, uploadSingle } from '../middleware/index.js';
import {
  markAsRead,
  deleteMessage,
  editMessage,
  getUnreadCount,
  uploadImage,
} from '../controllers/index.js';
import { markAsReadSchema } from '../validators/index.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Get total unread count
router.get('/unread-count', getUnreadCount);

// Upload image
router.post('/upload-image', uploadSingle('image'), uploadImage);

// Mark messages as read
router.post('/read', validateBody(markAsReadSchema), markAsRead);

// Edit message
router.patch('/:messageId', editMessage);

// Delete message
router.delete('/:messageId', deleteMessage);

export const messageRouter = router;
