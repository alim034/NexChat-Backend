import { Socket } from 'socket.io';
import { JwtPayload } from './index.js';

// Extend Socket type to include authenticated user
export interface AuthenticatedSocket extends Socket {
  user: JwtPayload;
}

// Socket event payloads
export interface ServerToClientEvents {
  // Connection events
  'connection:error': (error: { message: string }) => void;

  // User presence events
  'user:online': (data: { userId: string; username: string }) => void;
  'user:offline': (data: { userId: string; lastSeen: Date }) => void;

  // Message events
  'message:new': (message: ClientMessage) => void;
  'message:sent': (data: { tempId: string; message: ClientMessage }) => void;
  'message:delivered': (data: { messageId: string; conversationId: string }) => void;
  'message:read': (data: { messageId: string; conversationId: string; userId: string; readAt: Date }) => void;
  'message:error': (error: { tempId?: string; message: string }) => void;
  'message:deleted': (data: { messageId: string; conversationId: string }) => void;

  // Typing events
  'typing:start': (data: { conversationId: string; userId: string; username: string }) => void;
  'typing:stop': (data: { conversationId: string; userId: string }) => void;

  // Conversation events
  'conversation:created': (conversation: ClientConversation) => void;
  'conversation:updated': (conversation: ClientConversation) => void;
  'conversation:deleted': (data: { conversationId: string }) => void;
  'conversation:member_added': (data: { conversationId: string; userId: string; username: string }) => void;
  'conversation:member_removed': (data: { conversationId: string; userId: string }) => void;
}

export interface ClientToServerEvents {
  // Message events
  'message:send': (data: SendMessagePayload, callback: (response: SocketResponse) => void) => void;
  'message:read': (data: { messageId: string; conversationId: string }) => void;
  'message:delivered': (data: { messageId: string; conversationId: string }) => void;
  'message:delete': (data: { messageId: string; conversationId: string }, callback: (response: SocketResponse) => void) => void;

  // Typing events
  'typing:start': (data: { conversationId: string }) => void;
  'typing:stop': (data: { conversationId: string }) => void;

  // Conversation events
  'conversation:join': (conversationId: string) => void;
  'conversation:leave': (conversationId: string) => void;

  // Presence sync
  'presence:sync': (callback: (onlineUsers: string[]) => void) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  user: JwtPayload;
}

// Payload types
export interface SendMessagePayload {
  tempId: string; // Client-generated temporary ID for optimistic updates
  conversationId: string;
  content: string;
  type: 'text' | 'image' | 'file';
  replyTo?: string;
  attachments?: {
    url: string;
    filename: string;
    mimetype: string;
    size: number;
  }[];
}

export interface SocketResponse {
  success: boolean;
  message?: string;
  data?: unknown;
  error?: string;
}

// Client-side data types
export interface ClientMessage {
  _id: string;
  conversation: string;
  sender: {
    _id: string;
    username: string;
    avatar?: string;
  };
  content: string;
  type: string;
  status: string;
  readBy: { user: string; readAt: string }[];
  replyTo?: {
    _id: string;
    content: string;
    sender: { _id: string; username: string };
  };
  attachments: {
    url: string;
    filename: string;
    mimetype: string;
    size: number;
  }[];
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClientConversation {
  _id: string;
  type: 'private' | 'group';
  name?: string;
  avatar?: string;
  participants: {
    _id: string;
    username: string;
    avatar?: string;
    isOnline: boolean;
  }[];
  lastMessage?: ClientMessage;
  lastMessageAt?: string;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}
