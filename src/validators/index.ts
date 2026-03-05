import { z } from 'zod';

// ===========================================
// Auth Validators
// ===========================================
export const registerSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z
    .string()
    .email('Invalid email address')
    .toLowerCase()
    .trim(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address').toLowerCase().trim(),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

// ===========================================
// User Validators
// ===========================================
export const updateProfileSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores')
    .optional(),
  avatar: z.string().url('Invalid avatar URL').optional(),
});

export const searchUsersSchema = z.object({
  query: z.string().max(100).optional().default(''),
  limit: z.coerce.number().min(1).max(50).default(20),
});

// ===========================================
// Conversation Validators
// ===========================================
export const createPrivateConversationSchema = z.object({
  participantId: z.string().min(1, 'Participant ID is required'),
});

export const createGroupConversationSchema = z.object({
  name: z
    .string()
    .min(1, 'Group name is required')
    .max(100, 'Group name cannot exceed 100 characters'),
  participantIds: z
    .array(z.string())
    .min(1, 'At least one participant is required')
    .max(100, 'Group cannot exceed 100 participants'),
  avatar: z.string().url('Invalid avatar URL').optional(),
});

export const updateGroupSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  avatar: z.string().url('Invalid avatar URL').optional(),
});

export const addParticipantsSchema = z.object({
  participantIds: z
    .array(z.string())
    .min(1, 'At least one participant is required'),
});

export const removeParticipantSchema = z.object({
  participantId: z.string().min(1, 'Participant ID is required'),
});

// ===========================================
// Message Validators
// ===========================================
export const sendMessageSchema = z.object({
  content: z
    .string()
    .min(1, 'Message content is required')
    .max(4000, 'Message cannot exceed 4000 characters'),
  type: z.enum(['text', 'image', 'file']).default('text'),
  replyTo: z.string().optional(),
  attachments: z
    .array(
      z.object({
        url: z.string().url('Invalid attachment URL'),
        filename: z.string().min(1, 'Filename is required'),
        mimetype: z.string().min(1, 'Mimetype is required'),
        size: z.number().positive('File size must be positive'),
      })
    )
    .max(10, 'Cannot attach more than 10 files')
    .optional(),
});

export const getMessagesSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
});

export const markAsReadSchema = z.object({
  messageIds: z.array(z.string()).min(1, 'At least one message ID is required'),
});

// ===========================================
// Pagination Validators
// ===========================================
export const paginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
});

// Type exports
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type SearchUsersInput = z.infer<typeof searchUsersSchema>;
export type CreatePrivateConversationInput = z.infer<typeof createPrivateConversationSchema>;
export type CreateGroupConversationInput = z.infer<typeof createGroupConversationSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type GetMessagesInput = z.infer<typeof getMessagesSchema>;
export type PaginationInput = z.infer<typeof paginationSchema>;
