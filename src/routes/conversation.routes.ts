import { Router } from 'express';
import { authenticate, validateBody, validateQuery } from '../middleware/index.js';
import {
  getConversations,
  getConversation,
  createPrivateConversation,
  createGroupConversation,
  updateGroup,
  addParticipants,
  removeParticipant,
  leaveGroup,
} from '../controllers/index.js';
import {
  getMessages,
  sendMessage,
} from '../controllers/index.js';
import {
  createPrivateConversationSchema,
  createGroupConversationSchema,
  updateGroupSchema,
  addParticipantsSchema,
  sendMessageSchema,
  paginationSchema,
} from '../validators/index.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Get all conversations
router.get('/', validateQuery(paginationSchema), getConversations);

// Create private conversation
router.post('/private', validateBody(createPrivateConversationSchema), createPrivateConversation);

// Create group conversation
router.post('/group', validateBody(createGroupConversationSchema), createGroupConversation);

// Get single conversation
router.get('/:conversationId', getConversation);

// Update group
router.patch('/:conversationId', validateBody(updateGroupSchema), updateGroup);

// Leave group
router.post('/:conversationId/leave', leaveGroup);

// Add participants
router.post(
  '/:conversationId/participants',
  validateBody(addParticipantsSchema),
  addParticipants
);

// Remove participant
router.delete('/:conversationId/participants/:participantId', removeParticipant);

// Messages routes (nested under conversations)
router.get('/:conversationId/messages', validateQuery(paginationSchema), getMessages);
router.post('/:conversationId/messages', validateBody(sendMessageSchema), sendMessage);

export const conversationRouter = router;
