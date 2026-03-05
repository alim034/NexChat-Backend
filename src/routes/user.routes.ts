import { Router } from 'express';
import {
  authenticate,
  validateBody,
  validateQuery,
  searchRateLimiter,
  uploadAvatar as uploadAvatarMiddleware,
} from '../middleware/index.js';
import {
  getUserById,
  searchUsers,
  updateProfile,
  uploadAvatar,
  getOnlineUsers,
  getOnlineStatus,
} from '../controllers/index.js';
import { updateProfileSchema, searchUsersSchema } from '../validators/index.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Search users
router.get('/search', searchRateLimiter, validateQuery(searchUsersSchema), searchUsers);

// Get online users
router.get('/online', getOnlineUsers);

// Get online status for specific users
router.post('/online-status', getOnlineStatus);

// Update profile
router.patch('/profile', validateBody(updateProfileSchema), updateProfile);

// Upload avatar
router.post('/avatar', uploadAvatarMiddleware, uploadAvatar);

// Get user by ID
router.get('/:userId', getUserById);

export const userRouter = router;
