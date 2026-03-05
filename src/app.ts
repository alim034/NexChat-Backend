import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'path';
import { config } from './config/index.js';
import { apiRouter } from './routes/index.js';
import { errorHandler, notFoundHandler, globalRateLimiter } from './middleware/index.js';

/**
 * Create and configure Express application
 */
export const createApp = (): Application => {
  const app = express();

  // ===========================================
  // Security Middleware
  // ===========================================
  
  // Helmet security headers
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: config.isProduction ? undefined : false,
  }));

  // CORS configuration
  app.use(cors({
    origin: config.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  // ===========================================
  // General Middleware
  // ===========================================
  
  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  
  // Cookie parsing
  app.use(cookieParser());
  
  // Compression
  app.use(compression());
  
  // Rate limiting
  app.use('/api', globalRateLimiter);

  // ===========================================
  // Static Files
  // ===========================================
  
  // Serve uploaded files
  app.use('/uploads', express.static(path.join(process.cwd(), config.upload.uploadDir)));

  // ===========================================
  // Trust Proxy (for load balancer / reverse proxy)
  // ===========================================
  
  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  // ===========================================
  // Health Check
  // ===========================================
  
  app.get('/health', (req, res) => {
    res.status(200).json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  });

  // ===========================================
  // API Routes
  // ===========================================
  
  app.use('/api', apiRouter);

  // ===========================================
  // Error Handling
  // ===========================================
  
  // 404 handler
  app.use(notFoundHandler);
  
  // Global error handler
  app.use(errorHandler);

  return app;
};
