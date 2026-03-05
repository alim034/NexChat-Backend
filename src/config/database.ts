import mongoose from 'mongoose';
import { config } from './index.js';

export const connectDatabase = async (): Promise<void> => {
  try {
    mongoose.set('strictQuery', true);
    
    // Check if using MongoDB Atlas (SRV connection string)
    const isAtlas = config.mongodb.uri.includes('mongodb+srv://') || config.mongodb.uri.includes('mongodb.net');
    
    const connectionOptions: mongoose.ConnectOptions = {
      dbName: config.mongodb.dbName,
      maxPoolSize: isAtlas ? 5 : 10, // Lower pool size for Atlas free tier
      serverSelectionTimeoutMS: isAtlas ? 10000 : 5000, // Longer timeout for Atlas
      socketTimeoutMS: 45000,
      // Atlas-specific options
      retryWrites: true,
      w: 'majority',
    };

    const conn = await mongoose.connect(config.mongodb.uri, connectionOptions);

    console.log(`📦 MongoDB Connected: ${conn.connection.host} (${isAtlas ? 'Atlas' : 'Local'})`);

    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected. Attempting to reconnect...');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('MongoDB reconnected');
    });

  } catch (error) {
    console.error('Database connection failed:', error);
    process.exit(1);
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connection.close();
    console.log('MongoDB connection closed');
  } catch (error) {
    console.error('Error closing database connection:', error);
  }
};
