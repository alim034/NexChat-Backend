import { Types } from 'mongoose';
import { User } from '../models/index.js';
import { NotFoundError, ConflictError } from '../utils/errors.js';
import { UpdateProfileInput } from '../validators/index.js';
import { getRedisClient, RedisKeys, isRedisAvailable } from '../config/redis.js';

export class UserService {
  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<any> {
    const user = await User.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user.toJSON();
  }

  /**
   * Get user by username
   */
  async getUserByUsername(username: string): Promise<any> {
    const user = await User.findOne({ username });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user.toJSON();
  }

  /**
   * Search users by username or email
   */
  async searchUsers(
    query: string,
    currentUserId: string,
    limit = 20
  ): Promise<any[]> {
    const users = await User.find({
      _id: { $ne: currentUserId },
      $or: [
        { username: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
      ],
    })
      .limit(limit)
      .select('username email avatar isOnline lastSeen');

    return users;
  }

  /**
   * Update user profile
   */
  async updateProfile(userId: string, input: UpdateProfileInput): Promise<any> {
    const { username, avatar } = input;

    // Check if username is taken
    if (username) {
      const existingUser = await User.findOne({
        username,
        _id: { $ne: userId },
      });

      if (existingUser) {
        throw new ConflictError('Username already taken');
      }
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: { ...(username && { username }), ...(avatar && { avatar }) } },
      { new: true, runValidators: true }
    );

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user.toJSON();
  }

  /**
   * Update user avatar
   */
  async updateAvatar(userId: string, avatarUrl: string): Promise<any> {
    const user = await User.findByIdAndUpdate(
      userId,
      { $set: { avatar: avatarUrl } },
      { new: true }
    );

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user.toJSON();
  }

  /**
   * Get online status of multiple users
   */
  async getOnlineStatus(userIds: string[]): Promise<Map<string, boolean>> {
    // Skip Redis if not available, fallback to database
    if (!isRedisAvailable()) {
      const users = await User.find({
        _id: { $in: userIds.map((id) => new Types.ObjectId(id)) },
      }).select('isOnline');

      const statusMap = new Map<string, boolean>();
      for (const user of users) {
        statusMap.set(user._id.toString(), user.isOnline);
      }

      return statusMap;
    }

    try {
      const redis = getRedisClient();
      const statusMap = new Map<string, boolean>();

      // Get online users set
      const onlineUsers = await redis.smembers(RedisKeys.onlineUsers);
      const onlineSet = new Set(onlineUsers);

      for (const userId of userIds) {
        statusMap.set(userId, onlineSet.has(userId));
      }

      return statusMap;
    } catch (error) {
      console.error('Redis online status error:', error);
      // Fallback to database
      const users = await User.find({
        _id: { $in: userIds.map((id) => new Types.ObjectId(id)) },
      }).select('isOnline');

      const statusMap = new Map<string, boolean>();
      for (const user of users) {
        statusMap.set(user._id.toString(), user.isOnline);
      }

      return statusMap;
    }
  }

  /**
   * Get all online users
   */
  async getOnlineUsers(): Promise<string[]> {
    // Skip Redis if not available, fallback to database
    if (!isRedisAvailable()) {
      const users = await User.find({ isOnline: true }).select('_id');
      return users.map((u) => u._id.toString());
    }

    try {
      const redis = getRedisClient();
      return await redis.smembers(RedisKeys.onlineUsers);
    } catch (error) {
      console.error('Redis get online users error:', error);
      // Fallback to database
      const users = await User.find({ isOnline: true }).select('_id');
      return users.map((u) => u._id.toString());
    }
  }

  /**
   * Update user online status
   */
  async setOnlineStatus(
    userId: string,
    isOnline: boolean
  ): Promise<void> {
    const updateData: Record<string, unknown> = { isOnline };
    
    if (!isOnline) {
      updateData.lastSeen = new Date();
    }

    await User.findByIdAndUpdate(userId, { $set: updateData });

    // Update Redis only if available
    if (isRedisAvailable()) {
      try {
        const redis = getRedisClient();
        const presenceKey = RedisKeys.userPresence(userId);

        if (isOnline) {
          await redis.set(
            presenceKey,
            JSON.stringify({ isOnline: true, timestamp: Date.now() }),
            'EX',
            3600 // 1 hour expiry
          );
          await redis.sadd(RedisKeys.onlineUsers, userId);
        } else {
          await redis.del(presenceKey);
          await redis.srem(RedisKeys.onlineUsers, userId);
        }
      } catch (error) {
        console.error('Redis presence update error:', error);
      }
    }
  }
}

export const userService = new UserService();
