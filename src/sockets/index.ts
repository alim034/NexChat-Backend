import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { config } from '../config/index.js';
import { createPubSubClients, getRedisClient, RedisKeys } from '../config/redis.js';
import { socketAuthMiddleware } from './middleware.js';
import { registerSocketHandlers } from './handlers.js';
import {
  ServerToClientEvents,
  ClientToServerEvents,
  InterServerEvents,
  SocketData,
} from '../types/socket.types.js';

let io: Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData> | null = null;

/**
 * Initialize Socket.IO server with Redis adapter for horizontal scaling
 */
export const initializeSocketServer = async (httpServer: HttpServer): Promise<Server> => {
  io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    httpServer,
    {
      cors: {
        origin: config.clientUrl,
        methods: ['GET', 'POST'],
        credentials: true,
      },
      pingTimeout: config.socket.pingTimeout,
      pingInterval: config.socket.pingInterval,
      transports: ['websocket', 'polling'],
      // Connection state recovery for handling temporary disconnections
      connectionStateRecovery: {
        maxDisconnectionDuration: 2 * 60 * 1000, // 2 minutes
        skipMiddlewares: true,
      },
    }
  );

  // Setup Redis adapter for multi-instance socket communication
  try {
    const { pubClient, subClient } = createPubSubClients();
    
    await Promise.all([pubClient.connect(), subClient.connect()]);
    
    io.adapter(createAdapter(pubClient, subClient));
    console.log('🔴 Socket.IO Redis adapter initialized');
  } catch (error) {
    console.warn('⚠️ Redis adapter not available, running in single-instance mode:', error);
  }

  // Apply authentication middleware
  io.use(socketAuthMiddleware);

  // Handle connections
  io.on('connection', async (socket) => {
    console.log(`🔌 User connected: ${socket.user.username} (${socket.id})`);

    // Register all event handlers
    registerSocketHandlers(io!, socket);
  });

  // Error handling
  io.engine.on('connection_error', (err) => {
    console.error('Socket.IO connection error:', err);
  });

  console.log('🔌 Socket.IO server initialized');
  
  return io;
};

/**
 * Get the Socket.IO server instance
 */
export const getSocketServer = (): Server | null => {
  return io;
};

/**
 * Emit event to specific user(s) by userId
 */
export const emitToUser = async (
  userId: string,
  event: keyof ServerToClientEvents,
  data: any
): Promise<void> => {
  if (!io) return;

  try {
    const redis = getRedisClient();
    const socketIds = await redis.smembers(RedisKeys.userSocket(userId));

    for (const socketId of socketIds) {
      io.to(socketId).emit(event, data);
    }
  } catch (error) {
    console.error('Error emitting to user:', error);
  }
};

/**
 * Emit event to all participants in a conversation
 */
export const emitToConversation = (
  conversationId: string,
  event: keyof ServerToClientEvents,
  data: any,
  excludeSocketId?: string
): void => {
  if (!io) return;

  const room = `conversation:${conversationId}`;
  
  if (excludeSocketId) {
    io.to(room).except(excludeSocketId).emit(event, data);
  } else {
    io.to(room).emit(event, data);
  }
};

/**
 * Broadcast to all connected clients
 */
export const broadcast = (
  event: keyof ServerToClientEvents,
  data: any
): void => {
  if (!io) return;
  io.emit(event, data);
};

/**
 * Get list of socket IDs connected to a room
 */
export const getRoomSockets = async (room: string): Promise<Set<string>> => {
  if (!io) return new Set();
  return io.in(room).allSockets();
};
