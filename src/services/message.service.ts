import { Types } from 'mongoose';
import { Message, Conversation } from '../models/index.js';
import { MessageType, MessageStatus } from '../types/index.js';
import { NotFoundError, ForbiddenError } from '../utils/errors.js';
import { SendMessageInput } from '../validators/index.js';

export class MessageService {
  /**
   * Send a message
   */
  async sendMessage(
    conversationId: string,
    senderId: string,
    input: SendMessageInput
  ): Promise<any> {
    const conversationObjId = new Types.ObjectId(conversationId);
    const senderObjId = new Types.ObjectId(senderId);

    // Verify conversation exists and user is a participant
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === senderId
    );

    if (!isParticipant) {
      throw new ForbiddenError('You are not a member of this conversation');
    }

    // Create message
    const message = new Message({
      conversation: conversationObjId,
      sender: senderObjId,
      content: input.content,
      type: input.type as MessageType || MessageType.TEXT,
      status: MessageStatus.SENT,
      replyTo: input.replyTo ? new Types.ObjectId(input.replyTo) : undefined,
      attachments: input.attachments || [],
      readBy: [{ user: senderObjId, readAt: new Date() }], // Sender has read their own message
    });

    await message.save();

    // Update conversation's last message
    conversation.lastMessage = message._id;
    conversation.lastMessageAt = message.createdAt;
    await conversation.save();

    // Populate sender info
    await message.populate('sender', 'username avatar');

    // Populate reply if exists
    if (message.replyTo) {
      await message.populate({
        path: 'replyTo',
        populate: { path: 'sender', select: 'username' },
      });
    }

    return this.formatMessage(message);
  }

  /**
   * Get messages for a conversation with cursor-based pagination
   */
  async getMessages(
    conversationId: string,
    userId: string,
    cursor?: string,
    limit = 50
  ): Promise<{ messages: any[]; hasMore: boolean; nextCursor?: string }> {
    const conversationObjId = new Types.ObjectId(conversationId);

    // Verify conversation exists and user is a participant
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId
    );

    if (!isParticipant) {
      throw new ForbiddenError('You are not a member of this conversation');
    }

    // Build query
    const query: Record<string, unknown> = {
      conversation: conversationObjId,
      isDeleted: false,
    };

    if (cursor) {
      // Cursor is the message ID - get messages older than cursor
      const cursorMessage = await Message.findById(cursor);
      if (cursorMessage) {
        query.$or = [
          { createdAt: { $lt: cursorMessage.createdAt } },
          {
            createdAt: cursorMessage.createdAt,
            _id: { $lt: new Types.ObjectId(cursor) },
          },
        ];
      }
    }

    // Fetch messages (newest first for infinite scroll)
    const messages = await Message.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate('sender', 'username avatar')
      .populate({
        path: 'replyTo',
        populate: { path: 'sender', select: 'username' },
      });

    const hasMore = messages.length > limit;
    if (hasMore) messages.pop();

    // Reverse to get chronological order
    const chronologicalMessages = messages.reverse();

    return {
      messages: chronologicalMessages.map((m) => this.formatMessage(m)),
      hasMore,
      nextCursor:
        hasMore && messages.length > 0
          ? messages[0]._id.toString() // First message after reverse is the oldest
          : undefined,
    };
  }

  /**
   * Mark messages as read
   */
  async markAsRead(
    messageIds: string[],
    userId: string
  ): Promise<{ modifiedCount: number }> {
    const userObjId = new Types.ObjectId(userId);

    const result = await Message.updateMany(
      {
        _id: { $in: messageIds.map((id) => new Types.ObjectId(id)) },
        'readBy.user': { $ne: userObjId },
        sender: { $ne: userObjId }, // Don't mark own messages
      },
      {
        $push: {
          readBy: { user: userObjId, readAt: new Date() },
        },
        $set: { status: MessageStatus.READ },
      }
    );

    return { modifiedCount: result.modifiedCount };
  }

  /**
   * Mark message as delivered
   */
  async markAsDelivered(
    messageId: string,
    userId: string
  ): Promise<void> {
    const userObjId = new Types.ObjectId(userId);

    await Message.updateOne(
      {
        _id: new Types.ObjectId(messageId),
        sender: { $ne: userObjId },
        status: MessageStatus.SENT,
      },
      { $set: { status: MessageStatus.DELIVERED } }
    );
  }

  /**
   * Delete message (soft delete)
   */
  async deleteMessage(messageId: string, userId: string): Promise<void> {
    const message = await Message.findById(messageId);

    if (!message) {
      throw new NotFoundError('Message not found');
    }

    if (message.sender.toString() !== userId) {
      throw new ForbiddenError('You can only delete your own messages');
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.content = 'This message was deleted';
    await message.save();
  }

  /**
   * Edit message
   */
  async editMessage(
    messageId: string,
    userId: string,
    newContent: string
  ): Promise<any> {
    const message = await Message.findById(messageId);

    if (!message) {
      throw new NotFoundError('Message not found');
    }

    if (message.sender.toString() !== userId) {
      throw new ForbiddenError('You can only edit your own messages');
    }

    if (message.type !== MessageType.TEXT) {
      throw new ForbiddenError('Only text messages can be edited');
    }

    message.content = newContent;
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    await message.populate('sender', 'username avatar');

    return this.formatMessage(message);
  }

  /**
   * Get unread messages count across all conversations for a user
   */
  async getTotalUnreadCount(userId: string): Promise<number> {
    const userObjId = new Types.ObjectId(userId);

    // Get all conversations the user is part of
    const conversations = await Conversation.find({
      participants: userObjId,
    }).select('_id');

    const conversationIds = conversations.map((c) => c._id);

    // Count unread messages
    return Message.countDocuments({
      conversation: { $in: conversationIds },
      sender: { $ne: userObjId },
      'readBy.user': { $ne: userObjId },
      isDeleted: false,
    });
  }

  /**
   * Format message for client
   */
  private formatMessage(message: any): any {
    const msg = message.toObject ? message.toObject() : message;

    return {
      _id: msg._id.toString(),
      conversation: msg.conversation.toString(),
      sender: msg.sender
        ? {
            _id: msg.sender._id.toString(),
            username: msg.sender.username,
            avatar: msg.sender.avatar,
          }
        : null,
      content: msg.content,
      type: msg.type,
      status: msg.status,
      readBy: msg.readBy.map((r: any) => ({
        user: r.user.toString(),
        readAt: r.readAt,
      })),
      replyTo: msg.replyTo
        ? {
            _id: msg.replyTo._id.toString(),
            content: msg.replyTo.content,
            sender: msg.replyTo.sender
              ? {
                  _id: msg.replyTo.sender._id.toString(),
                  username: msg.replyTo.sender.username,
                }
              : null,
          }
        : null,
      attachments: msg.attachments,
      isEdited: msg.isEdited,
      isDeleted: msg.isDeleted,
      createdAt: msg.createdAt,
      updatedAt: msg.updatedAt,
    };
  }
}

export const messageService = new MessageService();
