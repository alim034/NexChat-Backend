import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/index.js';
import { messageService } from '../services/index.js';
import { sendSuccess, sendCreated, sendNoContent, sendError } from '../utils/response.js';
import { AppError } from '../utils/errors.js';
import { config } from '../config/index.js';

/**
 * Upload an image for a message
 * GET /api/conversations/:conversationId/messages?cursor=xxx&limit=50
 */
export const getMessages = asyncHandler(async (req: Request, res: Response) => {
  const { cursor, limit } = req.query;

  const result = await messageService.getMessages(
    req.params.conversationId,
    req.user!.userId,
    cursor as string,
    Number(limit) || 50
  );

  sendSuccess(
    res,
    { messages: result.messages },
    undefined,
    200,
    { cursor: result.nextCursor, hasMore: result.hasMore }
  );
});

/**
 * Send a message (REST fallback - prefer WebSocket)
 * POST /api/conversations/:conversationId/messages
 */
export const sendMessage = asyncHandler(async (req: Request, res: Response) => {
  const message = await messageService.sendMessage(
    req.params.conversationId,
    req.user!.userId,
    req.body
  );

  sendCreated(res, { message }, 'Message sent');
});

/**
 * Mark messages as read
 * POST /api/messages/read
 */
export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
  const { messageIds } = req.body;

  const result = await messageService.markAsRead(messageIds, req.user!.userId);

  sendSuccess(res, result, 'Messages marked as read');
});

/**
 * Delete a message
 * DELETE /api/messages/:messageId
 */
export const deleteMessage = asyncHandler(async (req: Request, res: Response) => {
  await messageService.deleteMessage(req.params.messageId, req.user!.userId);
  sendNoContent(res);
});

/**
 * Edit a message
 * PATCH /api/messages/:messageId
 */
export const editMessage = asyncHandler(async (req: Request, res: Response) => {
  const { content } = req.body;

  const message = await messageService.editMessage(
    req.params.messageId,
    req.user!.userId,
    content
  );

  sendSuccess(res, { message }, 'Message edited');
});

/**
 * Get total unread count for current user
 * GET /api/messages/unread-count
 */
export const getUnreadCount = asyncHandler(async (req: Request, res: Response) => {
  const count = await messageService.getTotalUnreadCount(req.user!.userId);
  sendSuccess(res, { count });
});

/**
 * Upload an image
 * POST /api/messages/upload-image
 */
export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('No image uploaded', 400);
  }

  // File is saved by multer. We just need to return the URL.
  // The client can use this URL to send a message with type 'image'
  const imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;

  sendSuccess(res, {
    url: imageUrl,
    filename: req.file.originalname,
    mimetype: req.file.mimetype,
    size: req.file.size
  }, 'Image uploaded successfully');
});
