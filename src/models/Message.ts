import mongoose, { Schema } from 'mongoose';
import { IMessage, MessageType, MessageStatus, IReadReceipt, IAttachment } from '../types/index.js';

const readReceiptSchema = new Schema<IReadReceipt>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    readAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const attachmentSchema = new Schema<IAttachment>(
  {
    url: {
      type: String,
      required: true,
    },
    filename: {
      type: String,
      required: true,
    },
    mimetype: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
  },
  { _id: false }
);

const messageSchema = new Schema<IMessage>(
  {
    conversation: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: function(this: IMessage) {
        return this.type === MessageType.TEXT;
      },
      maxlength: [4000, 'Message cannot exceed 4000 characters'],
    },
    type: {
      type: String,
      enum: Object.values(MessageType),
      default: MessageType.TEXT,
    },
    status: {
      type: String,
      enum: Object.values(MessageStatus),
      default: MessageStatus.SENT,
    },
    readBy: {
      type: [readReceiptSchema],
      default: [],
    },
    replyTo: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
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

// Compound indexes for efficient message queries
// 1. Cursor-based pagination for conversation messages
messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });

// 2. Find messages by sender
messageSchema.index({ sender: 1, createdAt: -1 });

// 3. Search messages by content (text index)
messageSchema.index({ content: 'text' });

// 4. Unread messages query
messageSchema.index({ conversation: 1, 'readBy.user': 1 });

// Static method for cursor-based pagination
messageSchema.statics.getMessagesByCursor = async function(
  conversationId: mongoose.Types.ObjectId,
  cursor?: string,
  limit: number = 50
) {
  const query: Record<string, unknown> = { 
    conversation: conversationId,
    isDeleted: false,
  };
  
  if (cursor) {
    // Cursor is the _id of the last message
    const cursorMessage = await this.findById(cursor);
    if (cursorMessage) {
      query.$or = [
        { createdAt: { $lt: cursorMessage.createdAt } },
        { createdAt: cursorMessage.createdAt, _id: { $lt: cursor } },
      ];
    }
  }
  
  const messages = await this.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate('sender', 'username avatar')
    .populate('replyTo', 'content sender')
    .lean();
  
  const hasMore = messages.length > limit;
  if (hasMore) messages.pop();
  
  return {
    messages: messages.reverse(), // Return in chronological order
    hasMore,
    nextCursor: messages.length > 0 ? messages[0]._id.toString() : undefined,
  };
};

// Static method to mark messages as read
messageSchema.statics.markAsRead = async function(
  messageIds: mongoose.Types.ObjectId[],
  userId: mongoose.Types.ObjectId
) {
  const readReceipt = {
    user: userId,
    readAt: new Date(),
  };

  return this.updateMany(
    {
      _id: { $in: messageIds },
      'readBy.user': { $ne: userId },
    },
    {
      $push: { readBy: readReceipt },
      $set: { status: MessageStatus.READ },
    }
  );
};

// Static method to get unread count
messageSchema.statics.getUnreadCount = async function(
  conversationId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId
) {
  return this.countDocuments({
    conversation: conversationId,
    sender: { $ne: userId },
    'readBy.user': { $ne: userId },
    isDeleted: false,
  });
};

export const Message = mongoose.model<IMessage>('Message', messageSchema);
