// backend/services/backgroundJobs.js
import cron from 'node-cron';
import ScheduledPost from '../models/ScheduledPost.js';
import PostAnalytics from '../models/PostAnalytics.js';
import instagramService from './instagramService.js';
import facebookService from './facebookService.js';
import gmbService from './gmbService.js';
import fs from 'fs/promises';

class BackgroundJobService {
  constructor() {
    this.isRunning = false;
    this.jobs = [];
  }

  start() {
    if (this.isRunning) {
      console.log('Background jobs already running');
      return;
    }

    console.log('🚀 Starting background jobs...');
    this.isRunning = true;

    // Job 1: Process scheduled posts every minute
    const postProcessingJob = cron.schedule('* * * * *', async () => {
      await this.processScheduledPosts();
    }, {
      scheduled: false
    });

    // Job 2: Sync analytics every 5 minutes
    const analyticsJob = cron.schedule('*/5 * * * *', async () => {
      await this.syncAnalytics();
    }, {
      scheduled: false
    });

    // Job 3: Clean up old files every hour
    const cleanupJob = cron.schedule('0 * * * *', async () => {
      await this.cleanupOldFiles();
    }, {
      scheduled: false
    });

    // Start all jobs
    postProcessingJob.start();
    analyticsJob.start();
    cleanupJob.start();

    this.jobs.push(postProcessingJob, analyticsJob, cleanupJob);

    console.log('✅ Background jobs started successfully');
  }

  stop() {
    if (!this.isRunning) {
      console.log('Background jobs not running');
      return;
    }

    console.log('🛑 Stopping background jobs...');

    this.jobs.forEach(job => {
      job.stop();
    });

    this.jobs = [];
    this.isRunning = false;

    console.log('✅ Background jobs stopped');
  }

  async processScheduledPosts() {
    try {
      const now = new Date();

      // Find posts due for processing
      const duePosts = await ScheduledPost.find({
        status: 'scheduled',
        scheduledDateTime: { $lte: now }
      }).populate('userId', 'fullName email');

      if (duePosts.length === 0) {
        return; // No posts to process
      }

      console.log(`📝 Processing ${duePosts.length} scheduled posts...`);

      for (const post of duePosts) {
        await this.processIndividualPost(post);
      }

    } catch (error) {
      console.error('Process scheduled posts error:', error);
    }
  }

  async processIndividualPost(post) {
    try {
      console.log(`📮 Processing ${post.platform} post for user ${post.userId.fullName}`);

      // Update status to processing
      post.status = 'processing';
      post.processedAt = new Date();
      await post.save();

      let result;
      const imagePath = post.imageFilePath;

      // Route to appropriate service
      switch (post.platform) {
        case 'instagram':
          result = await instagramService.postToInstagram(
            post.userId._id,
            post,
            imagePath
          );
          break;

        case 'facebook':
          result = await facebookService.postToFacebook(
            post.userId._id,
            post,
            imagePath
          );
          break;

        case 'gmb':
          result = await gmbService.postToGMB(
            post.userId._id,
            post,
            imagePath
          );
          break;

        default:
          throw new Error(`Unsupported platform: ${post.platform}`);
      }

      if (result.success) {
        // Update post status
        post.status = 'posted';
        post.postedAt = new Date();
        post.socialMediaPostId = result.postId;
        post.socialMediaUrl = result.postUrl;
        await post.save();

        // Create analytics entry
        await PostAnalytics.create({
          postId: post._id,
          platform: post.platform,
          socialMediaPostId: result.postId,
          nextUpdate: new Date(Date.now() + 5 * 60 * 1000) // Next update in 5 minutes
        });

        // Clean up image file on success
        try {
          await fs.unlink(imagePath);
          console.log(`✅ Posted and cleaned up: ${post.platform} - ${result.postId}`);
        } catch (cleanupError) {
          console.error('File cleanup error:', cleanupError);
        }

      } else {
        throw new Error('Posting failed');
      }

    } catch (error) {
      console.error(`❌ Failed to process ${post.platform} post:`, error);

      // Update post status to failed
      post.status = 'failed';
      post.errorMessage = error.message;
      await post.save();

      // Don't clean up file on failure - keep for retry or manual review
    }
  }

  async syncAnalytics() {
    try {
      // Find analytics entries that need updating
      const now = new Date();
      const analyticsToUpdate = await PostAnalytics.find({
        nextUpdate: { $lte: now }
      }).populate('postId');

      if (analyticsToUpdate.length === 0) {
        return; // No analytics to update
      }

      console.log(`📊 Syncing analytics for ${analyticsToUpdate.length} posts...`);

      for (const analytics of analyticsToUpdate) {
        await this.syncIndividualAnalytics(analytics);
      }

    } catch (error) {
      console.error('Sync analytics error:', error);
    }
  }

  async syncIndividualAnalytics(analytics) {
    try {
      const post = analytics.postId;

      // Get access token for the user's account
      const SocialMediaAccount = (await import('../models/SocialMediaAccount.js')).default;
      const account = await SocialMediaAccount.findOne({
        userId: post.userId,
        platform: analytics.platform,
        isConnected: true
      });

      if (!account) {
        console.log(`No connected account found for analytics: ${analytics._id}`);
        return;
      }

      const credentials = account.decryptCredentials(account.credentials);
      let newMetrics = {};

      // Fetch metrics from appropriate service
      switch (analytics.platform) {
        case 'instagram':
          newMetrics = await instagramService.getPostAnalytics(
            analytics.socialMediaPostId,
            credentials.accessToken
          );
          break;

        case 'facebook':
          newMetrics = await facebookService.getPostAnalytics(
            analytics.socialMediaPostId,
            credentials.accessToken
          );
          break;

        case 'gmb':
          newMetrics = await gmbService.getPostAnalytics(
            analytics.socialMediaPostId,
            credentials.accessToken
          );
          break;

        default:
          console.log(`Unsupported platform for analytics: ${analytics.platform}`);
          return;
      }

      // Update analytics
      if (Object.keys(newMetrics).length > 0) {
        // Store historical data
        analytics.metricsHistory.push({
          date: new Date(),
          metrics: { ...newMetrics }
        });

        // Keep only last 30 data points
        if (analytics.metricsHistory.length > 30) {
          analytics.metricsHistory = analytics.metricsHistory.slice(-30);
        }

        // Update current metrics
        analytics.metrics = { ...analytics.metrics, ...newMetrics };
        analytics.lastUpdated = new Date();

        // Schedule next update (every 30 minutes for active posts, 2 hours for older posts)
        const postAge = Date.now() - new Date(post.createdAt).getTime();
        const nextUpdateDelay = postAge < 24 * 60 * 60 * 1000 ? 30 * 60 * 1000 : 2 * 60 * 60 * 1000; // 30 min or 2 hours
        analytics.nextUpdate = new Date(Date.now() + nextUpdateDelay);

        await analytics.save();

        console.log(`📈 Updated analytics for ${analytics.platform} post: ${analytics.socialMediaPostId}`);
      }

    } catch (error) {
      console.error(`Analytics sync error for ${analytics._id}:`, error);

      // Schedule retry in 1 hour
      analytics.nextUpdate = new Date(Date.now() + 60 * 60 * 1000);
      await analytics.save();
    }
  }

  async cleanupOldFiles() {
    try {
      console.log('🧹 Starting file cleanup...');

      // Find failed posts older than 24 hours
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const oldFailedPosts = await ScheduledPost.find({
        status: 'failed',
        createdAt: { $lt: oneDayAgo },
        imageFilePath: { $exists: true, $ne: null }
      });

      let cleanedCount = 0;

      for (const post of oldFailedPosts) {
        try {
          await fs.unlink(post.imageFilePath);

          // Clear the file path from database
          post.imageFilePath = null;
          await post.save();

          cleanedCount++;
        } catch (fileError) {
          // File might already be deleted, just clear the path
          if (fileError.code === 'ENOENT') {
            post.imageFilePath = null;
            await post.save();
            cleanedCount++;
          } else {
            console.error(`Failed to cleanup file: ${post.imageFilePath}`, fileError);
          }
        }
      }

      if (cleanedCount > 0) {
        console.log(`✅ Cleaned up ${cleanedCount} old files`);
      }

    } catch (error) {
      console.error('File cleanup error:', error);
    }
  }
}

export default new BackgroundJobService();