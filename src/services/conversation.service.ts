import { Types } from 'mongoose';
import { Conversation, Message, User } from '../models/index.js';
import { ConversationType } from '../types/index.js';
import {
  NotFoundError,
  ForbiddenError,
  ConflictError,
} from '../utils/errors.js';
import {
  CreateGroupConversationInput,
  UpdateGroupInput,
} from '../validators/index.js';

export class ConversationService {
  /**
   * Get or create private conversation between two users
   */
  async getOrCreatePrivateConversation(
    currentUserId: string,
    participantId: string
  ): Promise<any> {
    const currentUserObjId = new Types.ObjectId(currentUserId);
    const participantObjId = new Types.ObjectId(participantId);

    // Verify participant exists
    const participant = await User.findById(participantId);
    if (!participant) {
      throw new NotFoundError('User not found');
    }

    // Check if conversation already exists
    let conversation = await Conversation.findOne({
      type: ConversationType.PRIVATE,
      participants: { $all: [currentUserObjId, participantObjId], $size: 2 },
    })
      .populate('participants', 'username avatar isOnline lastSeen')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'username avatar' },
      });

    if (conversation) {
      return this.formatConversation(conversation, currentUserId);
    }

    // Create new conversation
    conversation = new Conversation({
      type: ConversationType.PRIVATE,
      participants: [currentUserObjId, participantObjId],
      createdBy: currentUserObjId,
    });

    await conversation.save();

    // Populate participants
    await conversation.populate('participants', 'username avatar isOnline lastSeen');

    return this.formatConversation(conversation, currentUserId);
  }

  /**
   * Create group conversation
   */
  async createGroupConversation(
    currentUserId: string,
    input: CreateGroupConversationInput
  ): Promise<any> {
    const { name, participantIds, avatar } = input;
    const currentUserObjId = new Types.ObjectId(currentUserId);

    // Add current user to participants
    const allParticipantIds = [...new Set([currentUserId, ...participantIds])];

    // Verify all participants exist
    const validUsers = await User.find({
      _id: { $in: allParticipantIds.map((id) => new Types.ObjectId(id)) },
    }).select('_id');

    if (validUsers.length !== allParticipantIds.length) {
      throw new NotFoundError('One or more users not found');
    }

    // Create conversation
    const conversation = new Conversation({
      type: ConversationType.GROUP,
      name,
      avatar,
      participants: allParticipantIds.map((id) => new Types.ObjectId(id)),
      admins: [currentUserObjId],
      createdBy: currentUserObjId,
    });

    await conversation.save();

    // Populate participants
    await conversation.populate('participants', 'username avatar isOnline lastSeen');

    return this.formatConversation(conversation, currentUserId);
  }

  /**
   * Get conversations for user with cursor-based pagination
   */
  async getConversations(
    userId: string,
    cursor?: string,
    limit = 20
  ): Promise<{ conversations: any[]; hasMore: boolean; nextCursor?: string }> {
    const userObjId = new Types.ObjectId(userId);

    const query: Record<string, unknown> = { participants: userObjId };

    if (cursor) {
      // Cursor is the lastMessageAt timestamp
      query.lastMessageAt = { $lt: new Date(cursor) };
    }

    const conversations = await Conversation.find(query)
      .sort({ lastMessageAt: -1, createdAt: -1 })
      .limit(limit + 1)
      .populate('participants', 'username avatar isOnline lastSeen')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'username avatar' },
      });

    const hasMore = conversations.length > limit;
    if (hasMore) conversations.pop();

    // Get unread counts for each conversation
    const formattedConversations = await Promise.all(
      conversations.map(async (conv) => {
        const unreadCount = await this.getUnreadCount(
          conv._id.toString(),
          userId
        );
        return {
          ...this.formatConversation(conv, userId),
          unreadCount,
        };
      })
    );

    return {
      conversations: formattedConversations,
      hasMore,
      nextCursor: hasMore && conversations.length > 0
        ? conversations[conversations.length - 1].lastMessageAt?.toISOString()
        : undefined,
    };
  }

  /**
   * Get single conversation by ID
   */
  async getConversationById(
    conversationId: string,
    userId: string
  ): Promise<any> {
    const conversation = await Conversation.findById(conversationId)
      .populate('participants', 'username avatar isOnline lastSeen')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'username avatar' },
      });

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    // Check if user is a participant
    const isParticipant = conversation.participants.some(
      (p) => p._id.toString() === userId
    );

    if (!isParticipant) {
      throw new ForbiddenError('You are not a member of this conversation');
    }

    const unreadCount = await this.getUnreadCount(conversationId, userId);

    return {
      ...this.formatConversation(conversation, userId),
      unreadCount,
    };
  }

  /**
   * Update group conversation
   */
  async updateGroup(
    conversationId: string,
    userId: string,
    input: UpdateGroupInput
  ): Promise<any> {
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    if (conversation.type !== ConversationType.GROUP) {
      throw new ForbiddenError('Cannot update a private conversation');
    }

    // Check if user is admin
    const isAdmin = conversation.admins.some((a) => a.toString() === userId);
    if (!isAdmin) {
      throw new ForbiddenError('Only admins can update the group');
    }

    const { name, avatar } = input;

    if (name) conversation.name = name;
    if (avatar) conversation.avatar = avatar;

    await conversation.save();
    await conversation.populate('participants', 'username avatar isOnline lastSeen');

    return this.formatConversation(conversation, userId);
  }

  /**
   * Add participants to group
   */
  async addParticipants(
    conversationId: string,
    userId: string,
    participantIds: string[]
  ): Promise<any> {
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    if (conversation.type !== ConversationType.GROUP) {
      throw new ForbiddenError('Cannot add participants to a private conversation');
    }

    // Check if user is admin
    const isAdmin = conversation.admins.some((a) => a.toString() === userId);
    if (!isAdmin) {
      throw new ForbiddenError('Only admins can add participants');
    }

    // Verify new participants exist
    const validUsers = await User.find({
      _id: { $in: participantIds.map((id) => new Types.ObjectId(id)) },
    }).select('_id');

    // Add new participants
    const newParticipantIds = validUsers.map((u) => u._id);
    conversation.participants = [
      ...new Set([
        ...conversation.participants.map((p) => p.toString()),
        ...newParticipantIds.map((p) => p.toString()),
      ]),
    ].map((id) => new Types.ObjectId(id));

    await conversation.save();
    await conversation.populate('participants', 'username avatar isOnline lastSeen');

    return this.formatConversation(conversation, userId);
  }

  /**
   * Remove participant from group
   */
  async removeParticipant(
    conversationId: string,
    userId: string,
    participantId: string
  ): Promise<any> {
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    if (conversation.type !== ConversationType.GROUP) {
      throw new ForbiddenError('Cannot remove participants from a private conversation');
    }

    // Check if user is admin or removing themselves
    const isAdmin = conversation.admins.some((a) => a.toString() === userId);
    const isSelf = userId === participantId;

    if (!isAdmin && !isSelf) {
      throw new ForbiddenError('Only admins can remove other participants');
    }

    // Remove participant
    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== participantId
    );

    // Also remove from admins if applicable
    conversation.admins = conversation.admins.filter(
      (a) => a.toString() !== participantId
    );

    // Must have at least 2 participants
    if (conversation.participants.length < 2) {
      // Delete the conversation
      await Conversation.findByIdAndDelete(conversationId);
      return { deleted: true };
    }

    await conversation.save();
    await conversation.populate('participants', 'username avatar isOnline lastSeen');

    return this.formatConversation(conversation, userId);
  }

  /**
   * Leave group conversation
   */
  async leaveGroup(conversationId: string, userId: string): Promise<void> {
    await this.removeParticipant(conversationId, userId, userId);
  }

  /**
   * Get unread message count for a conversation
   */
  async getUnreadCount(conversationId: string, userId: string): Promise<number> {
    return Message.countDocuments({
      conversation: new Types.ObjectId(conversationId),
      sender: { $ne: new Types.ObjectId(userId) },
      'readBy.user': { $ne: new Types.ObjectId(userId) },
      isDeleted: false,
    });
  }

  /**
   * Format conversation for client
   */
  private formatConversation(conversation: any, currentUserId: string): any {
    const conv = conversation.toObject ? conversation.toObject() : conversation;

    return {
      _id: conv._id.toString(),
      type: conv.type,
      name: conv.name,
      avatar: conv.avatar,
      participants: conv.participants.map((p: any) => ({
        _id: p._id.toString(),
        username: p.username,
        avatar: p.avatar,
        isOnline: p.isOnline,
        lastSeen: p.lastSeen,
      })),
      admins: conv.admins ? conv.admins.map((a: any) => a.toString()) : [],
      lastMessage: conv.lastMessage
        ? {
          _id: conv.lastMessage._id.toString(),
          content: conv.lastMessage.content,
          type: conv.lastMessage.type,
          sender: conv.lastMessage.sender
            ? {
              _id: conv.lastMessage.sender._id.toString(),
              username: conv.lastMessage.sender.username,
            }
            : null,
          createdAt: conv.lastMessage.createdAt,
        }
        : null,
      lastMessageAt: conv.lastMessageAt,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
    };
  }
}

export const conversationService = new ConversationService();
