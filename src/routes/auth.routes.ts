import { Router } from 'express';
import { authenticate, validateBody, authRateLimiter } from '../middleware/index.js';
import {
  register,
  login,
  refreshToken,
  logout,
  getCurrentUser,
} from '../controllers/index.js';
import { registerSchema, loginSchema } from '../validators/index.js';

const router = Router();

// Public routes
router.post('/register', authRateLimiter, validateBody(registerSchema), register);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.post('/refresh', refreshToken);

// Protected routes
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getCurrentUser);

export const authRouter = router;
