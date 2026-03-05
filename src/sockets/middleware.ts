import { Socket } from 'socket.io';
import { verifyAccessToken, extractTokenFromHeader } from '../utils/jwt.js';
import { JwtPayload } from '../types/index.js';
import {
  AuthenticatedSocket,
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from '../types/socket.types.js';

// Extend Socket type
declare module 'socket.io' {
  interface Socket {
    user: JwtPayload;
  }
}

/**
 * Socket authentication middleware
 * Validates JWT token from handshake
 */
export const socketAuthMiddleware = (
  socket: Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>,
  next: (err?: Error) => void
): void => {
  try {
    // Get token from handshake auth or query
    const token = 
      socket.handshake.auth?.token ||
      extractTokenFromHeader(socket.handshake.headers.authorization) ||
      socket.handshake.query?.token as string;

    if (!token) {
      return next(new Error('Authentication required'));
    }

    // Verify token
    const payload = verifyAccessToken(token);

    if (!payload) {
      return next(new Error('Invalid or expired token'));
    }

    // Attach user to socket
    socket.user = payload;
    socket.data.user = payload;

    next();
  } catch (error) {
    next(new Error('Authentication failed'));
  }
};

/**
 * Rate limiting middleware for socket events
 * Prevents spam/abuse by limiting event frequency
 */
export const createRateLimiter = (
  maxRequests: number,
  windowMs: number
) => {
  const requests = new Map<string, { count: number; resetTime: number }>();

  return (socketId: string): boolean => {
    const now = Date.now();
    const userRequests = requests.get(socketId);

    if (!userRequests || now > userRequests.resetTime) {
      requests.set(socketId, { count: 1, resetTime: now + windowMs });
      return true;
    }

    if (userRequests.count >= maxRequests) {
      return false;
    }

    userRequests.count++;
    return true;
  };
};

// Pre-configured rate limiters
export const messageRateLimiter = createRateLimiter(60, 60 * 1000); // 60 messages per minute
export const typingRateLimiter = createRateLimiter(10, 1000); // 10 typing events per second
