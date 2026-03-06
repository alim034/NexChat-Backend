import mongoose from 'mongoose';
import dns from 'dns';
import { config } from './index.js';

// Force Node.js to use IPv4 first (fixes Atlas connection issues on some networks)
dns.setDefaultResultOrder('ipv4first');

export const connectDatabase = async (): Promise<void> => {
  try {
    mongoose.set('strictQuery', true);
    
    // Check if using MongoDB Atlas (SRV connection string)
    const isAtlas = config.mongodb.uri.includes('mongodb+srv://') || config.mongodb.uri.includes('mongodb.net');
    
    const connectionOptions: mongoose.ConnectOptions = {
      dbName: config.mongodb.dbName,
      maxPoolSize: isAtlas ? 5 : 10, // Lower pool size for Atlas free tier
      serverSelectionTimeoutMS: isAtlas ? 30000 : 5000, // Longer timeout for Atlas (30s)
      socketTimeoutMS: 45000,
      connectTimeoutMS: 30000, // Connection timeout
      heartbeatFrequencyMS: 10000, // Heartbeat frequency
      // Force IPv4 for Atlas connections
      family: 4,
      // Atlas-specific options
      retryWrites: true,
      w: 'majority',
    };

    console.log(`🔄 Connecting to MongoDB${isAtlas ? ' Atlas' : ''}...`);
    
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

  } catch (error: any) {
    // Provide helpful error messages based on the error type
    if (error.name === 'MongoServerError' && error.message?.includes('bad auth')) {
      console.error('❌ MongoDB Authentication Failed!');
      console.error('   Please verify your MongoDB Atlas credentials:');
      console.error('   1. Go to MongoDB Atlas > Database Access');
      console.error('   2. Check that the username and password in MONGODB_URI are correct');
      console.error('   3. Ensure the password is URL-encoded if it contains special characters');
    } else if (error.name === 'MongooseServerSelectionError') {
      console.error('❌ MongoDB Connection Failed!');
      console.error('   Please check:');
      console.error('   1. Your IP is whitelisted in MongoDB Atlas > Network Access');
      console.error('   2. Your internet connection is working');
      console.error('   3. The cluster name in MONGODB_URI is correct');
    } else {
      console.error('Database connection failed:', error);
    }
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
