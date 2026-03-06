import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { config } from '../config/index.js';
import { sendRateLimitError } from '../utils/response.js';

// Generic rate limiter
export const createRateLimiter = (
  windowMs: number,
  max: number,
  message = 'Too many requests, please try again later'
) => {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req: Request, res: Response) => {
      sendRateLimitError(res, message);
    },
    keyGenerator: (req: Request) => {
      // Use user ID if authenticated, otherwise use IP
      return req.user?.userId || req.ip || 'unknown';
    },
  });
};

// Global rate limiter for all requests
export const globalRateLimiter = createRateLimiter(
  config.rateLimit.windowMs,
  config.rateLimit.maxRequests,
  'Too many requests from this IP, please try again later'
);

// Rate limiter for auth endpoints - more lenient in development
const isDevelopment = config.nodeEnv === 'development';
export const authRateLimiter = createRateLimiter(
  isDevelopment ? 60 * 1000 : 15 * 60 * 1000, // 1 min dev, 15 min prod
  isDevelopment ? 1000 : 10, // 1000 dev, 10 prod - very lenient in dev
  'Too many authentication attempts, please try again later'
);

// Message sending rate limiter
export const messageRateLimiter = createRateLimiter(
  60 * 1000, // 1 minute
  60, // 60 messages per minute
  'Message rate limit exceeded, please slow down'
);

// Search rate limiter
export const searchRateLimiter = createRateLimiter(
  60 * 1000, // 1 minute
  30, // 30 searches per minute
  'Search rate limit exceeded, please try again later'
);

// File upload rate limiter
export const uploadRateLimiter = createRateLimiter(
  60 * 1000, // 1 minute
  10, // 10 uploads per minute
  'Upload rate limit exceeded, please try again later'
);
