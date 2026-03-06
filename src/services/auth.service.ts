import { Types } from 'mongoose';
import { User } from '../models/index.js';
import { JwtPayload, TokenPair } from '../types/index.js';
import {
  generateTokenPair,
  verifyRefreshToken,
  getRefreshTokenExpiryMs,
} from '../utils/jwt.js';
import {
  UnauthorizedError,
  ConflictError,
  NotFoundError,
} from '../utils/errors.js';
import { RegisterInput, LoginInput } from '../validators/index.js';
import { getRedisClient, RedisKeys, isRedisAvailable } from '../config/redis.js';

export class AuthService {
  /**
   * Register a new user
   */
  async register(input: RegisterInput): Promise<{ user: any; tokens: TokenPair }> {
    const { username, email, password } = input;

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email }, { username }],
    });

    if (existingUser) {
      if (existingUser.email === email) {
        throw new ConflictError('Email already registered');
      }
      throw new ConflictError('Username already taken');
    }

    // Create new user
    const user = new User({
      username,
      email,
      password,
    });

    // Generate tokens
    const payload: JwtPayload = {
      userId: user._id.toString(),
      email: user.email,
      username: user.username,
    };

    const tokens = generateTokenPair(payload);

    // Store refresh token
    user.refreshTokens = [tokens.refreshToken];
    await user.save();

    return {
      user: user.toJSON(),
      tokens,
    };
  }

  /**
   * Login user
   */
  async login(input: LoginInput): Promise<{ user: any; tokens: TokenPair }> {
    const { email, password } = input;

    // Find user and include password for comparison
    const user = await User.findOne({ email }).select('+password +refreshTokens');

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    // Generate tokens
    const payload: JwtPayload = {
      userId: user._id.toString(),
      email: user.email,
      username: user.username,
    };

    const tokens = generateTokenPair(payload);

    // Add refresh token to user's token list (keep last 5)
    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), tokens.refreshToken];
    user.isOnline = true;
    user.lastSeen = new Date();
    await user.save();

    // Update Redis presence
    await this.updateUserPresence(user._id.toString(), true);

    return {
      user: user.toJSON(),
      tokens,
    };
  }

  /**
   * Refresh access token
   */
  async refreshToken(refreshToken: string): Promise<TokenPair> {
    const payload = verifyRefreshToken(refreshToken);

    if (!payload) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Find user and check if refresh token exists
    const user = await User.findById(payload.userId).select('+refreshTokens');

    if (!user || !user.refreshTokens?.includes(refreshToken)) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Generate new tokens
    const newPayload: JwtPayload = {
      userId: user._id.toString(),
      email: user.email,
      username: user.username,
    };

    const tokens = generateTokenPair(newPayload);

    // Use atomic update to avoid VersionError
    // Pull the old token and push new one in a single operation
    await User.findByIdAndUpdate(
      payload.userId,
      {
        $pull: { refreshTokens: refreshToken },
      },
      { new: true }
    );

    await User.findByIdAndUpdate(
      payload.userId,
      {
        $push: {
          refreshTokens: {
            $each: [tokens.refreshToken],
            $slice: -5, // Keep only last 5 tokens
          },
        },
      },
      { new: true }
    );

    return tokens;
  }

  /**
   * Logout user
   */
  async logout(userId: string, refreshToken?: string): Promise<void> {
    const user = await User.findById(userId).select('+refreshTokens');

    if (!user) {
      throw new NotFoundError('User not found');
    }

    if (refreshToken) {
      // Remove specific refresh token
      user.refreshTokens = (user.refreshTokens || []).filter(
        (t) => t !== refreshToken
      );
    } else {
      // Remove all refresh tokens (logout from all devices)
      user.refreshTokens = [];
    }

    user.isOnline = false;
    user.lastSeen = new Date();
    await user.save();

    // Update Redis presence
    await this.updateUserPresence(userId, false);
  }

  /**
   * Update user presence in Redis
   */
  private async updateUserPresence(userId: string, isOnline: boolean): Promise<void> {
    // Skip Redis operations if Redis is not available
    if (!isRedisAvailable()) {
      return;
    }

    try {
      const redis = getRedisClient();
      const presenceKey = RedisKeys.userPresence(userId);

      if (isOnline) {
        // Set presence with expiry (cleaned up if server crashes)
        await redis.set(
          presenceKey,
          JSON.stringify({ isOnline: true, lastSeen: new Date() }),
          'EX',
          getRefreshTokenExpiryMs() / 1000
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

  /**
   * Get current user
   */
  async getCurrentUser(userId: string): Promise<any> {
    const user = await User.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user.toJSON();
  }
}

export const authService = new AuthService();
