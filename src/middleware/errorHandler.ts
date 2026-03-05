import { Request, Response, NextFunction } from 'express';
import { AppError, isAppError } from '../utils/errors.js';
import { sendError, sendServerError } from '../utils/response.js';
import { config } from '../config/index.js';

/**
 * Global error handler middleware
 */
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  // Handle Zod validation errors
  if (err.name === 'ZodError') {
    sendError(res, 'Validation failed', 422, err.message);
    return;
  }

  // Handle mongoose validation errors
  if (err.name === 'ValidationError') {
    sendError(res, 'Validation failed', 422, err.message);
    return;
  }

  // Handle mongoose cast errors (invalid ObjectId)
  if (err.name === 'CastError') {
    sendError(res, 'Invalid ID format', 400);
    return;
  }

  // Handle mongoose duplicate key errors
  if ((err as { code?: number }).code === 11000) {
    sendError(res, 'Duplicate field value entered', 409);
    return;
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    sendError(res, 'Invalid token', 401);
    return;
  }

  if (err.name === 'TokenExpiredError') {
    sendError(res, 'Token expired', 401);
    return;
  }

  // Handle application errors
  if (isAppError(err)) {
    sendError(res, err.message, err.statusCode);
    return;
  }

  // Log unhandled errors in development
  if (config.isDevelopment) {
    console.error('Unhandled Error:', err);
  }

  // Send generic error in production
  sendServerError(res, 'Something went wrong', err);
};

/**
 * 404 handler for unknown routes
 */
export const notFoundHandler = (
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  sendError(res, `Route ${req.originalUrl} not found`, 404);
};

/**
 * Async handler wrapper to catch errors
 */
export const asyncHandler = <T>(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<T>
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
