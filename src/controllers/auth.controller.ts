import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/index.js';
import { authService } from '../services/index.js';
import { sendSuccess, sendCreated, sendNoContent } from '../utils/response.js';
import { config } from '../config/index.js';
import { getRefreshTokenExpiryMs } from '../utils/jwt.js';

/**
 * Register new user
 * POST /api/auth/register
 */
export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.register(req.body);

  // Set refresh token in HTTP-only cookie
  setRefreshTokenCookie(res, result.tokens.refreshToken);

  sendCreated(res, {
    user: result.user,
    accessToken: result.tokens.accessToken,
  }, 'Registration successful');
});

/**
 * Login user
 * POST /api/auth/login
 */
export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body);

  // Set refresh token in HTTP-only cookie
  setRefreshTokenCookie(res, result.tokens.refreshToken);

  sendSuccess(res, {
    user: result.user,
    accessToken: result.tokens.accessToken,
  }, 'Login successful');
});

/**
 * Refresh access token
 * POST /api/auth/refresh
 */
export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  // Get refresh token from cookie or body
  const refreshTokenValue = req.cookies?.refreshToken || req.body.refreshToken;

  if (!refreshTokenValue) {
    res.status(401).json({ success: false, message: 'Refresh token required' });
    return;
  }

  const tokens = await authService.refreshToken(refreshTokenValue);

  // Set new refresh token in cookie
  setRefreshTokenCookie(res, tokens.refreshToken);

  sendSuccess(res, { accessToken: tokens.accessToken }, 'Token refreshed');
});

/**
 * Logout user
 * POST /api/auth/logout
 */
export const logout = asyncHandler(async (req: Request, res: Response) => {
  const refreshTokenValue = req.cookies?.refreshToken;

  if (req.user?.userId) {
    await authService.logout(req.user.userId, refreshTokenValue);
  }

  // Clear refresh token cookie
  clearRefreshTokenCookie(res);

  sendNoContent(res);
});

/**
 * Get current user
 * GET /api/auth/me
 */
export const getCurrentUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.userId);
  sendSuccess(res, { user });
});

// Helper functions
function setRefreshTokenCookie(res: Response, token: string): void {
  res.cookie('refreshToken', token, {
    httpOnly: config.cookie.httpOnly,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    maxAge: getRefreshTokenExpiryMs(),
    path: '/api/auth',
  });
}

function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie('refreshToken', {
    httpOnly: config.cookie.httpOnly,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: '/api/auth',
  });
}
