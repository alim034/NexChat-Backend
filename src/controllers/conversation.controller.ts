import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/index.js';
import { conversationService } from '../services/index.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

/**
 * Get all conversations for current user
 * GET /api/conversations?cursor=xxx&limit=20
 */
export const getConversations = asyncHandler(async (req: Request, res: Response) => {
  const { cursor, limit } = req.query;
  
  const result = await conversationService.getConversations(
    req.user!.userId,
    cursor as string,
    Number(limit) || 20
  );

  sendSuccess(
    res,
    { conversations: result.conversations },
    undefined,
    200,
    { cursor: result.nextCursor, hasMore: result.hasMore }
  );
});

/**
 * Get single conversation by ID
 * GET /api/conversations/:conversationId
 */
export const getConversation = asyncHandler(async (req: Request, res: Response) => {
  const conversation = await conversationService.getConversationById(
    req.params.conversationId,
    req.user!.userId
  );

  sendSuccess(res, { conversation });
});

/**
 * Create or get private conversation
 * POST /api/conversations/private
 */
export const createPrivateConversation = asyncHandler(async (req: Request, res: Response) => {
  const { participantId } = req.body;
  
  const conversation = await conversationService.getOrCreatePrivateConversation(
    req.user!.userId,
    participantId
  );

  // Use 200 if conversation already existed, 201 if created
  sendSuccess(res, { conversation });
});

/**
 * Create group conversation
 * POST /api/conversations/group
 */
export const createGroupConversation = asyncHandler(async (req: Request, res: Response) => {
  const conversation = await conversationService.createGroupConversation(
    req.user!.userId,
    req.body
  );

  sendCreated(res, { conversation }, 'Group created successfully');
});

/**
 * Update group conversation
 * PATCH /api/conversations/:conversationId
 */
export const updateGroup = asyncHandler(async (req: Request, res: Response) => {
  const conversation = await conversationService.updateGroup(
    req.params.conversationId,
    req.user!.userId,
    req.body
  );

  sendSuccess(res, { conversation }, 'Group updated successfully');
});

/**
 * Add participants to group
 * POST /api/conversations/:conversationId/participants
 */
export const addParticipants = asyncHandler(async (req: Request, res: Response) => {
  const { participantIds } = req.body;
  
  const conversation = await conversationService.addParticipants(
    req.params.conversationId,
    req.user!.userId,
    participantIds
  );

  sendSuccess(res, { conversation }, 'Participants added successfully');
});

/**
 * Remove participant from group
 * DELETE /api/conversations/:conversationId/participants/:participantId
 */
export const removeParticipant = asyncHandler(async (req: Request, res: Response) => {
  const result = await conversationService.removeParticipant(
    req.params.conversationId,
    req.user!.userId,
    req.params.participantId
  );

  if (result.deleted) {
    sendSuccess(res, { deleted: true }, 'Conversation deleted');
    return;
  }

  sendSuccess(res, { conversation: result }, 'Participant removed successfully');
});

/**
 * Leave group conversation
 * POST /api/conversations/:conversationId/leave
 */
export const leaveGroup = asyncHandler(async (req: Request, res: Response) => {
  await conversationService.leaveGroup(
    req.params.conversationId,
    req.user!.userId
  );

  sendSuccess(res, null, 'Left the group successfully');
});
