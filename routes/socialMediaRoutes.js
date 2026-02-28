// backend/routes/socialMediaRoutes.js - ADD IMAGE UPLOAD ROUTE

import express from 'express';
import { protect } from '../middleware/auth.js';
import {
  initiateOAuth,
  handleFacebookCallback,
} from '../controllers/socialMediaOAuthController.js';
import {
  postToInstagram,
  postToFacebook,
  getInstagramAnalytics,
  getFacebookAnalytics,
  getInstagramComments,
  replyToInstagramComment,
  getFacebookComments,
  replyToFacebookComment,
  getSocialMediaStatus,
  disconnectAccount
} from '../controllers/socialMediaController.js';
import { upload, uploadSocialImage } from '../controllers/imageUploadController.js';
import {
  schedulePost,
  getScheduledPosts,
  cancelScheduledPost,
  updateScheduledPost,
  retryScheduledPost
} from '../controllers/scheduledPostController.js';

const router = express.Router();

// OAuth flow routes
router.get('/auth/:platform', protect, initiateOAuth);
router.get('/auth/facebook/callback', handleFacebookCallback);

// Image upload route
router.post('/upload-image', protect, upload.single('image'), uploadSocialImage);

// Posting routes
router.post('/post/instagram', protect, postToInstagram);
router.post('/post/facebook', protect, postToFacebook);

// Analytics routes
router.get('/instagram/analytics', protect, getInstagramAnalytics);
router.get('/facebook/analytics', protect, getFacebookAnalytics);

// Comment management routes
router.get('/instagram/comments/:mediaId', protect, getInstagramComments);
router.post('/instagram/reply', protect, replyToInstagramComment);
router.get('/facebook/comments', protect, getFacebookComments);
router.post('/facebook/reply', protect, replyToFacebookComment);

router.get('/status', protect, getSocialMediaStatus);

router.post('/schedule-post', protect, schedulePost);
router.get('/scheduled-posts', protect, getScheduledPosts);
router.delete('/scheduled-posts/:postId', protect, cancelScheduledPost);
router.put('/scheduled-posts/:postId', protect, updateScheduledPost);
router.post('/retry-post/:postId', protect, retryScheduledPost);

// Account management
router.post('/disconnect', protect, disconnectAccount);

export default router;