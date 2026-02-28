// backend/server.js - COMPLETE UPDATED VERSION WITH SOCIAL MEDIA ROUTES

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import session from 'express-session';
import passport from 'passport';
import { fileURLToPath } from 'url';
import connectDB from './config/db.js';

// Import all route files
import adminRoutes from './routes/admin.js';
import frameRouter from './routes/frame.js';
import categoryRouter from './routes/category.js';
import publicCategoryRouter from './routes/publicCategories.js';
import authRoutes from './routes/auth.js';
import publicTemplatesRouter from './routes/publicTemplates.js';
import publicFramesRouter from './routes/publicFrames.js';
import designRouter from './routes/design.js';
import userRoutes from './routes/userRoutes.js';
import userFrameRouter from './routes/userFrame.js';
import tutorialRouter from './routes/tutorial.js';
import promotionRoutes from './routes/promotionRoutes.js';
import popupRoutes from './routes/popupRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import socialMediaRoutes from './routes/socialMediaRoutes.js';
import oauthRoutes from './routes/oauthRoutes.js';
import { serverAdapter } from './config/queue.js';
//import './workers/index.js';
import './services/schedulerService.js';

dotenv.config();
const app = express();
const httpServer = createServer(app);

// Fix for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// CORS Configuration
const corsOptions = {
 origin: [
   'http://localhost:5173',
   'http://pixels.sriddha.com',
   'https://pixels.sriddha.com',
   'http://www.pixels.sriddha.com',
   'https://www.pixels.sriddha.com'
 ],
 methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
 credentials: true,
 allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
 exposedHeaders: ['Content-Length', 'X-JSON'],
 maxAge: 86400 // 24 hours
};

// Middleware
app.use(cors(corsOptions));
app.use(helmet({
 crossOriginResourcePolicy: { policy: "cross-origin" },
 contentSecurityPolicy: {
   directives: {
     defaultSrc: ["'self'"],
     imgSrc: ["'self'", "data:", "https:", "http:"],
     scriptSrc: ["'self'", "'unsafe-inline'"],
     styleSrc: ["'self'", "'unsafe-inline'"],
     connectSrc: ["'self'", "https:", "http:"]
   }
 }
}));
app.use(morgan('combined'));

// Session configuration for Passport OAuth
app.use(session({
 secret: process.env.JWT_SECRET || 'sriddha_pixels_secret_2025',
 resave: false,
 saveUninitialized: false,
 cookie: {
   secure: process.env.NODE_ENV === 'production',
   maxAge: 24 * 60 * 60 * 1000, // 24 hours
   httpOnly: true,
   sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
 }
}));

// Initialize Passport middleware
app.use(passport.initialize());
app.use(passport.session());

// Body parsing middleware - INCREASED LIMITS FOR LARGE BASE64 IMAGES
app.use(express.json({
 limit: '100mb',
 verify: (req, res, buf) => {
   req.rawBody = buf;
 }
}));
app.use(express.urlencoded({
 extended: true,
 limit: '100mb',
 parameterLimit: 50000
}));

// Request timeout for uploads and social media operations
app.use((req, res, next) => {
 if (req.path.includes('/upload') ||
     req.path.includes('/templates') ||
     req.path.includes('/schedule') ||
     req.path.includes('/social-media')) {
   req.setTimeout(300000); // 5 minutes
   res.setTimeout(300000);
 }
 next();
});

// Create upload directories
const uploadDirs = [
 'uploads',
 'uploads/users',
 'uploads/designs',
 'uploads/tutorials',
 'uploads/popups',
 'uploads/websites',
 'uploads/templates',
 'uploads/scheduled-posts'
];

uploadDirs.forEach(dir => {
 if (!fs.existsSync(dir)) {
   fs.mkdirSync(dir, { recursive: true });
   console.log(`📁 Created directory: ${dir}`);
 }
});

// Serve static files with proper headers
app.use('/uploads', (req, res, next) => {
 res.header('Access-Control-Allow-Origin', '*');
 res.header('Cross-Origin-Resource-Policy', 'cross-origin');
 next();
}, express.static(path.join(__dirname, 'uploads')));

// Database connection
connectDB();

// IMPORTANT: Mount OAuth routes FIRST (before other routes)
console.log('🔗 Mounting OAuth routes...');
app.use('/', oauthRoutes);

// Health check route
app.get('/', (req, res) => {
 res.json({
   status: 'success',
   message: 'Sriddha Pixels API is running!',
   timestamp: new Date().toISOString(),
   version: '1.0.0',
   oauth_status: {
     facebook: !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET),
     google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
   },
   available_routes: [
     '/api/auth',
     '/api/social-media',
     '/api/templates',
     '/api/frames',
     '/api/designs'
   ]
 });
});

// API Routes - Organized by priority
console.log('🔗 Mounting API routes...');

// Authentication routes (highest priority)
app.use('/api/auth', authRoutes);

// Social Media routes (new - high priority for debugging)
app.use('/api/social-media', (req, res, next) => {
 console.log(`📱 Social Media API: ${req.method} ${req.originalUrl}`);
 next();
}, socialMediaRoutes);

// Admin routes
app.use('/api/admin', adminRoutes);
app.use('/api/admin/frames', frameRouter);
app.use('/api/admin/categories', categoryRouter);
app.use('/api/admin/users', userRoutes);

// Public content routes
app.use('/api/categories', publicCategoryRouter);
app.use('/api/templates', publicTemplatesRouter);
app.use('/api/frames', publicFramesRouter);
app.use('/api/designs', designRouter);
app.use('/api/user-frames', userFrameRouter);
app.use('/api/tutorials', tutorialRouter);

// Business routes
app.use('/api/users', userRoutes);
app.use('/api', promotionRoutes);
app.use('/api', popupRoutes);
app.use('/api', paymentRoutes);

// Queue management (admin only)
app.use('/admin/queues', serverAdapter.getRouter());

// API route logging middleware for debugging
app.use('/api/*', (req, res, next) => {
 console.log(`🔍 API Request: ${req.method} ${req.originalUrl}`);
 console.log(`🔍 Headers:`, req.headers.authorization ? 'Authorization present' : 'No auth');
 if (req.body && Object.keys(req.body).length > 0) {
   console.log(`🔍 Body keys:`, Object.keys(req.body));
 }
 next();
});

// Error handling middleware
app.use((error, req, res, next) => {
 console.error('❌ Server error:', error);
 console.error('❌ Error stack:', error.stack);
 console.error('❌ Request URL:', req.originalUrl);
 console.error('❌ Request method:', req.method);

 // Handle specific error types
 if (error.code === 'LIMIT_FIELD_VALUE') {
   return res.status(413).json({
     status: 'error',
     message: 'Request data too large. Please try with a smaller image.',
     error: 'FIELD_VALUE_TOO_LARGE'
   });
 }

 if (error.code === 'LIMIT_FILE_SIZE') {
   return res.status(413).json({
     status: 'error',
     message: 'File size too large. Maximum allowed size is 10MB.',
     error: 'FILE_TOO_LARGE'
   });
 }

 if (error.name === 'ValidationError') {
   return res.status(400).json({
     status: 'error',
     message: 'Validation error',
     error: error.message
   });
 }

 if (error.name === 'CastError') {
   return res.status(400).json({
     status: 'error',
     message: 'Invalid ID format',
     error: 'INVALID_ID'
   });
 }

 if (error.code === 11000) {
   return res.status(409).json({
     status: 'error',
     message: 'Duplicate field value',
     error: 'DUPLICATE_FIELD'
   });
 }

 // JWT errors
 if (error.name === 'JsonWebTokenError') {
   return res.status(401).json({
     status: 'error',
     message: 'Invalid token',
     error: 'INVALID_TOKEN'
   });
 }

 if (error.name === 'TokenExpiredError') {
   return res.status(401).json({
     status: 'error',
     message: 'Token expired',
     error: 'TOKEN_EXPIRED'
   });
 }

 // Default server error
 res.status(500).json({
   status: 'error',
   message: 'Internal server error',
   error: process.env.NODE_ENV === 'development' ? error.message : 'INTERNAL_ERROR',
   ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
 });
});

// 404 handler for API routes
app.use('/api/*', (req, res) => {
 console.log(`❌ 404 - API route not found: ${req.method} ${req.originalUrl}`);
 res.status(404).json({
   status: 'error',
   message: `API route ${req.originalUrl} not found`,
   error: 'ROUTE_NOT_FOUND',
   method: req.method,
   availableRoutes: [
     'GET /api/auth/me',
     'POST /api/social-media/upload-image',
     'POST /api/social-media/post/facebook',
     'POST /api/social-media/post/instagram',
     'GET /api/social-media/status'
   ]
 });
});

// Socket.IO setup for real-time features
const io = new Server(httpServer, {
 cors: corsOptions,
 transports: ['websocket', 'polling'],
 maxHttpBufferSize: 1e8, // 100MB for large data transfers
 pingTimeout: 60000,
 pingInterval: 25000
});

io.on('connection', (socket) => {
 console.log('🔌 WebSocket Connected:', socket.id);

 socket.on('disconnect', (reason) => {
   console.log('❌ WebSocket Disconnected:', socket.id, 'Reason:', reason);
 });

 socket.on('error', (error) => {
   console.error('❌ WebSocket Error:', error);
 });

 // Social media posting progress updates
 socket.on('join-posting-room', (userId) => {
   socket.join(`posting-${userId}`);
   console.log(`📱 User ${userId} joined posting room`);
 });
});

// Graceful shutdown
process.on('SIGTERM', () => {
 console.log('🛑 SIGTERM received, shutting down gracefully');
 httpServer.close(() => {
   console.log('💀 Process terminated');
 });
});

process.on('SIGINT', () => {
 console.log('🛑 SIGINT received, shutting down gracefully');
 httpServer.close(() => {
   console.log('💀 Process terminated');
 });
});

// Unhandled promise rejection handler
process.on('unhandledRejection', (err, promise) => {
 console.error('❌ Unhandled Promise Rejection:', err.message);
 console.error('❌ Stack:', err.stack);
 // Close server & exit process
 httpServer.close(() => {
   process.exit(1);
 });
});

// Uncaught exception handler
process.on('uncaughtException', (err) => {
 console.error('❌ Uncaught Exception:', err.message);
 console.error('❌ Stack:', err.stack);
 process.exit(1);
});

// Start server
const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
 console.log(`🚀 Server running on port ${PORT}`);
 console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
 console.log(`🔗 CORS origins: ${corsOptions.origin.join(', ')}`);
 console.log(`📊 Max field size: 100MB for base64 images`);
 console.log(`📁 Upload timeout: 5 minutes`);
 console.log(`🔒 Session secure: ${process.env.NODE_ENV === 'production'}`);

 // Feature status
 const facebookEnabled = !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);
 const googleEnabled = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
 console.log(`🔐 OAuth Status: Facebook ${facebookEnabled ? '✅' : '❌'}, Google ${googleEnabled ? '✅' : '❌'}`);

 // Available endpoints
 console.log(`📡 Available endpoints:`);
 console.log(`   🏠 Health: http://localhost:${PORT}/`);
 console.log(`   🔐 Auth: http://localhost:${PORT}/api/auth/*`);
 console.log(`   📱 Social: http://localhost:${PORT}/api/social-media/*`);

 if (facebookEnabled) {
   console.log(`   🔗 Facebook OAuth: http://localhost:${PORT}/auth/facebook`);
 }
 if (googleEnabled) {
   console.log(`   🔗 Google OAuth: http://localhost:${PORT}/auth/google`);
 }

 console.log(`   🧪 Test OAuth: http://localhost:${PORT}/auth/test`);
 console.log(`   📊 Queues (Admin): http://localhost:${PORT}/admin/queues`);

 console.log(`✅ Server initialization complete!`);
});

export default app;