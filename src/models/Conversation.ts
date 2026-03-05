import mongoose, { Schema } from 'mongoose';
import { IConversation, ConversationType } from '../types/index.js';

const conversationSchema = new Schema<IConversation>(
  {
    type: {
      type: String,
      enum: Object.values(ConversationType),
      required: true,
      default: ConversationType.PRIVATE,
    },
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Group name cannot exceed 100 characters'],
      // Required only for group chats
      required: function(this: IConversation) {
        return this.type === ConversationType.GROUP;
      },
    },
    avatar: {
      type: String,
      default: '',
    },
    participants: [{
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    }],
    admins: [{
      type: Schema.Types.ObjectId,
      ref: 'User',
    }],
    lastMessage: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
    },
    lastMessageAt: {
      type: Date,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc: any, ret: Record<string, any>) {
        ret.__v = undefined;
        return ret;
      },
    },
  }
);

// Indexes for efficient queries
// 1. Find all conversations for a user (sorted by last message)
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

// 2. Find private conversation between two users
conversationSchema.index({ type: 1, participants: 1 });

// 3. Cursor-based pagination on lastMessageAt
conversationSchema.index({ lastMessageAt: -1, _id: -1 });

// Ensure participants array has minimum members
conversationSchema.pre('save', function(next) {
  if (this.type === ConversationType.PRIVATE && this.participants.length !== 2) {
    return next(new Error('Private conversations must have exactly 2 participants'));
  }
  if (this.type === ConversationType.GROUP && this.participants.length < 2) {
    return next(new Error('Group conversations must have at least 2 participants'));
  }
  next();
});

// Static method to find private conversation between two users
conversationSchema.statics.findPrivateConversation = async function(
  userId1: mongoose.Types.ObjectId,
  userId2: mongoose.Types.ObjectId
) {
  return this.findOne({
    type: ConversationType.PRIVATE,
    participants: { $all: [userId1, userId2], $size: 2 },
  });
};

// Static method to get conversations for a user with last message
conversationSchema.statics.getConversationsForUser = async function(
  userId: mongoose.Types.ObjectId,
  cursor?: Date,
  limit: number = 20
) {
  const query: Record<string, unknown> = { participants: userId };
  
  if (cursor) {
    query.lastMessageAt = { $lt: cursor };
  }
  
  return this.find(query)
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate('participants', 'username avatar isOnline lastSeen')
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: 'username avatar' },
    });
};

export const Conversation = mongoose.model<IConversation>('Conversation', conversationSchema);
