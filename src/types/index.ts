import { Types } from 'mongoose';

// User related types
export interface IUser {
  _id: Types.ObjectId;
  username: string;
  email: string;
  password: string;
  avatar?: string;
  isOnline: boolean;
  lastSeen: Date;
  refreshTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
  toJSON(): Omit<IUser, 'password' | 'refreshTokens'>;
}

export type UserDocument = IUser & IUserMethods;

// Conversation related types
export enum ConversationType {
  PRIVATE = 'private',
  GROUP = 'group',
}

export interface IConversation {
  _id: Types.ObjectId;
  type: ConversationType;
  name?: string; // For group chats
  avatar?: string; // For group chats
  participants: Types.ObjectId[];
  admins: Types.ObjectId[]; // For group chats
  lastMessage?: Types.ObjectId;
  lastMessageAt?: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ConversationDocument = IConversation;

// Message related types
export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  FILE = 'file',
  SYSTEM = 'system',
}

export enum MessageStatus {
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
}

export interface IReadReceipt {
  user: Types.ObjectId;
  readAt: Date;
}

export interface IMessage {
  _id: Types.ObjectId;
  conversation: Types.ObjectId;
  sender: Types.ObjectId;
  content: string;
  type: MessageType;
  status: MessageStatus;
  readBy: IReadReceipt[];
  replyTo?: Types.ObjectId;
  attachments: IAttachment[];
  isEdited: boolean;
  editedAt?: Date;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IAttachment {
  url: string;
  filename: string;
  mimetype: string;
  size: number;
}

export type MessageDocument = IMessage;

// API Response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  pagination?: PaginationInfo;
}

export interface PaginationInfo {
  cursor?: string;
  hasMore: boolean;
  total?: number;
}

// Auth types
export interface JwtPayload {
  userId: string;
  email: string;
  username: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

// Request types
export interface AuthenticatedRequest extends Express.Request {
  user?: JwtPayload;
}

// Socket types
export interface SocketUser {
  socketId: string;
  userId: string;
  username: string;
}

export interface TypingEvent {
  conversationId: string;
  userId: string;
  username: string;
  isTyping: boolean;
}

export interface PresenceEvent {
  userId: string;
  isOnline: boolean;
  lastSeen?: Date;
}
