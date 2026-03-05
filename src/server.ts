import { createServer } from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { getRedisClient, disconnectRedis } from './config/redis.js';
import { initializeSocketServer } from './sockets/index.js';
import fs from 'fs';
import path from 'path';

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), config.upload.uploadDir);
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

/**
 * Start the server
 */
async function startServer(): Promise<void> {
  try {
    // Connect to MongoDB
    await connectDatabase();
    console.log('✅ Database connection established');

    // Connect to Redis (optional for development)
    let redisAvailable = false;
    try {
      const redis = getRedisClient();
      await redis.connect();
      redisAvailable = true;
      console.log('✅ Redis connection established');
    } catch (redisError) {
      console.warn('⚠️ Redis not available - running without Redis (single-instance mode)');
      console.warn('   Some features like presence tracking may be limited');
    }

    // Create Express app
    const app = createApp();

    // Create HTTP server
    const httpServer = createServer(app);

    // Initialize Socket.IO
    await initializeSocketServer(httpServer);
    console.log('✅ Socket.IO server initialized');

    // Start server
    httpServer.listen(config.port, () => {
      console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   🚀 Real-Time Chat Server is running!                     ║
║                                                            ║
║   Environment: ${config.nodeEnv.padEnd(40)}║
║   Port: ${String(config.port).padEnd(47)}║
║   API: http://localhost:${config.port}/api${' '.repeat(30)}║
║   Redis: ${(redisAvailable ? 'Connected' : 'Not available').padEnd(45)}║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
      `);
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      console.log(`\n${signal} received. Starting graceful shutdown...`);

      // Close HTTP server
      httpServer.close(() => {
        console.log('HTTP server closed');
      });

      // Close database connection
      await disconnectDatabase();
      console.log('Database connection closed');

      // Close Redis connection
      await disconnectRedis();
      console.log('Redis connection closed');

      process.exit(0);
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error: Error) => {
      console.error('Uncaught Exception:', error);
      process.exit(1);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason: unknown, promise: Promise<unknown>) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });

  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();
