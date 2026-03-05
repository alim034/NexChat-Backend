import { Response } from 'express';
import { ApiResponse, PaginationInfo } from '../types/index.js';

/**
 * Send success response
 */
export const sendSuccess = <T>(
  res: Response,
  data?: T,
  message?: string,
  statusCode = 200,
  pagination?: PaginationInfo
): Response<ApiResponse<T>> => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    pagination,
  });
};

/**
 * Send error response
 */
export const sendError = (
  res: Response,
  message: string,
  statusCode = 400,
  error?: string
): Response<ApiResponse> => {
  return res.status(statusCode).json({
    success: false,
    message,
    error,
  });
};

/**
 * Send created response (201)
 */
export const sendCreated = <T>(
  res: Response,
  data: T,
  message = 'Created successfully'
): Response<ApiResponse<T>> => {
  return sendSuccess(res, data, message, 201);
};

/**
 * Send no content response (204)
 */
export const sendNoContent = (res: Response): Response => {
  return res.status(204).send();
};

/**
 * Send not found response (404)
 */
export const sendNotFound = (
  res: Response,
  message = 'Resource not found'
): Response<ApiResponse> => {
  return sendError(res, message, 404);
};

/**
 * Send unauthorized response (401)
 */
export const sendUnauthorized = (
  res: Response,
  message = 'Unauthorized'
): Response<ApiResponse> => {
  return sendError(res, message, 401);
};

/**
 * Send forbidden response (403)
 */
export const sendForbidden = (
  res: Response,
  message = 'Forbidden'
): Response<ApiResponse> => {
  return sendError(res, message, 403);
};

/**
 * Send validation error response (422)
 */
export const sendValidationError = (
  res: Response,
  message: string,
  errors?: string
): Response<ApiResponse> => {
  return sendError(res, message, 422, errors);
};

/**
 * Send server error response (500)
 */
export const sendServerError = (
  res: Response,
  message = 'Internal server error',
  error?: Error
): Response<ApiResponse> => {
  console.error('Server Error:', error);
  return sendError(res, message, 500, error?.message);
};

/**
 * Send rate limit error response (429)
 */
export const sendRateLimitError = (
  res: Response,
  message = 'Too many requests, please try again later'
): Response<ApiResponse> => {
  return sendError(res, message, 429);
};
