import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/index.js';
import { userService } from '../services/index.js';
import { sendSuccess } from '../utils/response.js';

/**
 * Get user by ID
 * GET /api/users/:userId
 */
export const getUserById = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.getUserById(req.params.userId);
  sendSuccess(res, { user });
});

/**
 * Search users
 * GET /api/users/search?query=xxx&limit=20
 */
export const searchUsers = asyncHandler(async (req: Request, res: Response) => {
  const { query, limit } = req.query;

  const users = await userService.searchUsers(
    (query as string) || '',
    req.user!.userId,
    Number(limit) || 20
  );

  sendSuccess(res, { users });
});

/**
 * Update current user profile
 * PATCH /api/users/profile
 */
export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.updateProfile(req.user!.userId, req.body);
  sendSuccess(res, { user }, 'Profile updated successfully');
});

/**
 * Upload avatar
 * POST /api/users/avatar
 */
export const uploadAvatar = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ success: false, message: 'No file uploaded' });
    return;
  }

  // Construct the avatar URL
  const avatarUrl = `/uploads/${req.file.filename}`;

  const user = await userService.updateAvatar(req.user!.userId, avatarUrl);
  sendSuccess(res, { user }, 'Avatar updated successfully');
});

/**
 * Get online users
 * GET /api/users/online
 */
export const getOnlineUsers = asyncHandler(async (req: Request, res: Response) => {
  const onlineUserIds = await userService.getOnlineUsers();
  sendSuccess(res, { onlineUserIds });
});

/**
 * Get online status for specific users
 * POST /api/users/online-status
 */
export const getOnlineStatus = asyncHandler(async (req: Request, res: Response) => {
  const { userIds } = req.body;

  const statusMap = await userService.getOnlineStatus(userIds);

  // Convert Map to object for JSON serialization
  const status: Record<string, boolean> = {};
  statusMap.forEach((value, key) => {
    status[key] = value;
  });

  sendSuccess(res, { status });
});
