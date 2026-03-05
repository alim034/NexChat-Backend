import { Server, Socket } from 'socket.io';
import { Types } from 'mongoose';
import { Conversation, User } from '../models/index.js';
import { messageService, userService, conversationService } from '../services/index.js';
import { getRedisClient, RedisKeys, isRedisAvailable } from '../config/redis.js';
import { messageRateLimiter, typingRateLimiter } from './middleware.js';
import {
  ServerToClientEvents,
  ClientToServerEvents,
  InterServerEvents,
  SocketData,
  SendMessagePayload,
  SocketResponse,
} from '../types/socket.types.js';

type SocketServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
type AuthenticatedSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

// Track typing timeouts for cleanup
const typingTimeouts = new Map<string, NodeJS.Timeout>();

/**
 * Register all socket event handlers
 */
export const registerSocketHandlers = (io: SocketServer, socket: AuthenticatedSocket): void => {
  const userId = socket.user.userId;
  const username = socket.user.username;

  // Initialize user connection
  handleUserConnection(io, socket, userId, username);

  // Message handlers
  socket.on('message:send', (data, callback) =>
    handleSendMessage(io, socket, data, callback)
  );
  socket.on('message:read', (data) => handleMessageRead(io, socket, data));
  socket.on('message:delivered', (data) => handleMessageDelivered(io, socket, data));
  socket.on('message:delete', (data, callback) => handleMessageDelete(io, socket, data, callback));

  // Typing handlers
  socket.on('typing:start', (data) => handleTypingStart(io, socket, data));
  socket.on('typing:stop', (data) => handleTypingStop(io, socket, data));

  // Conversation handlers
  socket.on('conversation:join', (conversationId) =>
    handleJoinConversation(socket, conversationId)
  );
  socket.on('conversation:leave', (conversationId) =>
    handleLeaveConversation(socket, conversationId)
  );

  // Presence sync
  socket.on('presence:sync', (callback) => handlePresenceSync(callback));

  // Disconnect handler
  socket.on('disconnect', (reason) => handleDisconnect(io, socket, userId, reason));
};

/**
 * Handle user connection - set online, join rooms, notify others
 */
async function handleUserConnection(
  io: SocketServer,
  socket: AuthenticatedSocket,
  userId: string,
  username: string
): Promise<void> {
  try {
    // Store socket ID mapping in Redis for multi-instance support
    if (isRedisAvailable()) {
      const redis = getRedisClient();
      await redis.sadd(RedisKeys.userSocket(userId), socket.id);
      await redis.sadd(RedisKeys.onlineUsers, userId);
    }

    // Update user online status in DB
    await userService.setOnlineStatus(userId, true);

    // Join all user's conversation rooms
    const conversations = await Conversation.find({
      participants: new Types.ObjectId(userId),
    }).select('_id');

    for (const conv of conversations) {
      socket.join(`conversation:${conv._id}`);
    }

    // Broadcast online status to all connected users
    socket.broadcast.emit('user:online', { userId, username });

  } catch (error) {
    console.error('Error handling user connection:', error);
    socket.emit('connection:error', { message: 'Failed to initialize connection' });
  }
}

/**
 * Handle sending a message
 */
async function handleSendMessage(
  io: SocketServer,
  socket: AuthenticatedSocket,
  data: SendMessagePayload,
  callback: (response: SocketResponse) => void
): Promise<void> {
  const userId = socket.user.userId;

  // Rate limiting
  if (!messageRateLimiter(socket.id)) {
    callback({
      success: false,
      error: 'Rate limit exceeded. Please slow down.',
    });
    return;
  }

  try {
    // Validate conversation access
    const conversation = await Conversation.findById(data.conversationId);

    if (!conversation) {
      callback({ success: false, error: 'Conversation not found' });
      return;
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId
    );

    if (!isParticipant) {
      callback({ success: false, error: 'Not a member of this conversation' });
      return;
    }

    // Create message
    const message = await messageService.sendMessage(
      data.conversationId,
      userId,
      {
        content: data.content,
        type: data.type,
        replyTo: data.replyTo,
        attachments: data.attachments,
      }
    );

    // Stop typing indicator since message was sent
    clearTypingTimeout(data.conversationId, userId);

    // Send confirmation to sender with temp ID for optimistic UI
    callback({
      success: true,
      data: { tempId: data.tempId, message },
    });

    // Broadcast to all participants in the room
    socket
      .to(`conversation:${data.conversationId}`)
      .emit('message:new', message);

  } catch (error) {
    console.error('Error sending message:', error);
    callback({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send message',
    });
  }
}

/**
 * Handle message read receipts
 */
async function handleMessageRead(
  io: SocketServer,
  socket: AuthenticatedSocket,
  data: { messageId: string; conversationId: string }
): Promise<void> {
  const userId = socket.user.userId;

  try {
    await messageService.markAsRead([data.messageId], userId);

    // Notify sender that message was read
    socket.to(`conversation:${data.conversationId}`).emit('message:read', {
      messageId: data.messageId,
      conversationId: data.conversationId,
      userId,
      readAt: new Date(),
    });
  } catch (error) {
    console.error('Error marking message as read:', error);
  }
}

/**
 * Handle message delivered status
 */
async function handleMessageDelivered(
  io: SocketServer,
  socket: AuthenticatedSocket,
  data: { messageId: string; conversationId: string }
): Promise<void> {
  const userId = socket.user.userId;

  try {
    await messageService.markAsDelivered(data.messageId, userId);

    // Notify sender that message was delivered
    socket.to(`conversation:${data.conversationId}`).emit('message:delivered', {
      messageId: data.messageId,
      conversationId: data.conversationId,
    });
  } catch (error) {
    console.error('Error marking message as delivered:', error);
  }
}

/**
 * Handle message delete
 */
async function handleMessageDelete(
  io: SocketServer,
  socket: AuthenticatedSocket,
  data: { messageId: string; conversationId: string },
  callback: (response: SocketResponse) => void
): Promise<void> {
  const userId = socket.user.userId;

  try {
    await messageService.deleteMessage(data.messageId, userId);

    socket.to(`conversation:${data.conversationId}`).emit('message:deleted', {
      messageId: data.messageId,
      conversationId: data.conversationId,
    });

    callback({ success: true, message: 'Message deleted' });
  } catch (error) {
    console.error('Error deleting message:', error);
    callback({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete message',
    });
  }
}


/**
 * Handle typing start event
 */
async function handleTypingStart(
  io: SocketServer,
  socket: AuthenticatedSocket,
  data: { conversationId: string }
): Promise<void> {
  const userId = socket.user.userId;
  const username = socket.user.username;

  // Rate limiting for typing events
  if (!typingRateLimiter(socket.id)) {
    return;
  }

  // Clear existing timeout if any
  clearTypingTimeout(data.conversationId, userId);

  // Set timeout to auto-stop typing after 3 seconds
  const timeoutKey = `${data.conversationId}:${userId}`;
  const timeout = setTimeout(() => {
    socket.to(`conversation:${data.conversationId}`).emit('typing:stop', {
      conversationId: data.conversationId,
      userId,
    });
    typingTimeouts.delete(timeoutKey);
  }, 3000);

  typingTimeouts.set(timeoutKey, timeout);

  // Broadcast typing start
  socket.to(`conversation:${data.conversationId}`).emit('typing:start', {
    conversationId: data.conversationId,
    userId,
    username,
  });
}

/**
 * Handle typing stop event
 */
async function handleTypingStop(
  io: SocketServer,
  socket: AuthenticatedSocket,
  data: { conversationId: string }
): Promise<void> {
  const userId = socket.user.userId;

  clearTypingTimeout(data.conversationId, userId);

  socket.to(`conversation:${data.conversationId}`).emit('typing:stop', {
    conversationId: data.conversationId,
    userId,
  });
}

/**
 * Handle joining a conversation room
 */
async function handleJoinConversation(
  socket: AuthenticatedSocket,
  conversationId: string
): Promise<void> {
  const userId = socket.user.userId;

  try {
    // Verify user is a participant
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) return;

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId
    );

    if (isParticipant) {
      socket.join(`conversation:${conversationId}`);
    }
  } catch (error) {
    console.error('Error joining conversation:', error);
  }
}

/**
 * Handle leaving a conversation room
 */
function handleLeaveConversation(
  socket: AuthenticatedSocket,
  conversationId: string
): void {
  socket.leave(`conversation:${conversationId}`);
}

/**
 * Handle presence sync request - returns all online users
 */
async function handlePresenceSync(
  callback: (onlineUsers: string[]) => void
): Promise<void> {
  try {
    const onlineUsers = await userService.getOnlineUsers();
    callback(onlineUsers);
  } catch (error) {
    console.error('Error syncing presence:', error);
    callback([]);
  }
}

/**
 * Handle socket disconnect
 */
async function handleDisconnect(
  io: SocketServer,
  socket: AuthenticatedSocket,
  userId: string,
  reason: string
): Promise<void> {
  console.log(`🔌 User disconnected: ${socket.user.username} (${reason})`);

  try {
    let shouldMarkOffline = true;

    // Check Redis for other connected sockets (if available)
    if (isRedisAvailable()) {
      const redis = getRedisClient();
      await redis.srem(RedisKeys.userSocket(userId), socket.id);
      const remainingSockets = await redis.scard(RedisKeys.userSocket(userId));
      shouldMarkOffline = remainingSockets === 0;

      if (shouldMarkOffline) {
        await redis.srem(RedisKeys.onlineUsers, userId);
      }
    }

    if (shouldMarkOffline) {
      await userService.setOnlineStatus(userId, false);

      // Get last seen time
      const user = await User.findById(userId).select('lastSeen');

      // Broadcast offline status
      socket.broadcast.emit('user:offline', {
        userId,
        lastSeen: user?.lastSeen || new Date(),
      });
    }

    // Clean up typing timeouts for this user
    typingTimeouts.forEach((timeout, key) => {
      if (key.includes(userId)) {
        clearTimeout(timeout);
        typingTimeouts.delete(key);
      }
    });

  } catch (error) {
    console.error('Error handling disconnect:', error);
  }
}

/**
 * Clear typing timeout for a user in a conversation
 */
function clearTypingTimeout(conversationId: string, userId: string): void {
  const timeoutKey = `${conversationId}:${userId}`;
  const existingTimeout = typingTimeouts.get(timeoutKey);

  if (existingTimeout) {
    clearTimeout(existingTimeout);
    typingTimeouts.delete(timeoutKey);
  }
}
