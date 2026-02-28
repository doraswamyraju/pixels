// // backend/routes/socialMedia.js - ADD NEW ROUTES
// import express from 'express';
// import { protect } from '../middleware/auth.js';
// import {
//   connectSocialAccount,
//   getSocialAccounts,
//   schedulePost,
//   getScheduledPosts,
//   getPostAnalytics,
//   getAnalyticsDashboard,
//   disconnectSocialAccount,
//   templateUpload,
//   retryPost,
//   syncPostAnalytics,
//   cancelPost
// } from '../controllers/socialMediaController.js';

// const router = express.Router();

// // Protect all routes
// router.use(protect);

// // Social media account management
// router.post('/connect', connectSocialAccount);
// router.get('/accounts', getSocialAccounts);
// router.delete('/accounts/:platform', disconnectSocialAccount);

// // Post scheduling and management
// router.post('/schedule', templateUpload.single('templateImage'), schedulePost);
// router.get('/posts', getScheduledPosts);
// router.post('/posts/:postId/retry', retryPost);
// router.post('/posts/:postId/sync-analytics', syncPostAnalytics);
// router.delete('/posts/:postId', cancelPost);

// // Analytics
// router.get('/analytics/dashboard', getAnalyticsDashboard);
// router.get('/analytics/:postId', getPostAnalytics);

// export default router;