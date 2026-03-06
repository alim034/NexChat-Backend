import Redis from 'ioredis';
import { config } from './index.js';

let redisAvailable = false;

// Create Redis client for general operations
export const createRedisClient = (): Redis => {
  // Use URL if provided, otherwise use host/port/password
  const client = config.redis.url
    ? new Redis(config.redis.url, {
        retryStrategy: (times) => {
          if (times > 3) {
            return null;
          }
          const delay = Math.min(times * 50, 2000);
          return delay;
        },
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        lazyConnect: true,
      })
    : new Redis({
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password || undefined,
        retryStrategy: (times) => {
          if (times > 3) {
            return null;
          }
          const delay = Math.min(times * 50, 2000);
          return delay;
        },
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        lazyConnect: true,
      });

  client.on('connect', () => {
    console.log('🔴 Redis client connecting...');
  });

  client.on('ready', () => {
    redisAvailable = true;
    console.log('🔴 Redis client ready');
  });

  client.on('error', (err) => {
    if (redisAvailable) {
      console.error('Redis client error:', err.message);
    }
  });

  client.on('close', () => {
    redisAvailable = false;
  });

  return client;
};

// Singleton Redis client instance
let redisClient: Redis | null = null;

export const getRedisClient = (): Redis => {
  if (!redisClient) {
    redisClient = createRedisClient();
  }
  return redisClient;
};

// Create pub/sub clients for Socket.IO adapter
export const createPubSubClients = (): { pubClient: Redis; subClient: Redis } => {
  const pubClient = createRedisClient();
  const subClient = createRedisClient();
  return { pubClient, subClient };
};

// Redis keys helper
export const RedisKeys = {
  userSocket: (userId: string) => `user:socket:${userId}`,
  userPresence: (userId: string) => `user:presence:${userId}`,
  conversationMembers: (conversationId: string) => `conversation:members:${conversationId}`,
  typingUsers: (conversationId: string) => `typing:${conversationId}`,
  rateLimitKey: (identifier: string) => `ratelimit:${identifier}`,
  onlineUsers: 'online:users',
} as const;

// Check if Redis is available
export const isRedisAvailable = (): boolean => redisAvailable;

// Cleanup function
export const disconnectRedis = async (): Promise<void> => {
  if (redisClient && redisAvailable) {
    try {
      await redisClient.quit();
    } catch (err) {
      // Ignore errors during cleanup
    }
    redisClient = null;
    redisAvailable = false;
  }
};
