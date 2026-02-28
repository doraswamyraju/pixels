// backend/processors/socialMediaProcessor.js
import ScheduledPost from '../models/ScheduledPost.js';
import SocialMediaAccount from '../models/SocialMediaAccount.js';
import PostAnalytics from '../models/PostAnalytics.js';
import instagramService from '../services/instagramService.js';
import facebookService from '../services/facebookService.js';
import gmbService from '../services/gmbService.js';
import fs from 'fs';
import path from 'path';

export const processSocialMediaPost = async (job) => {
  const { scheduledPostId } = job.data;

  try {
    console.log(`🚀 Processing scheduled post: ${scheduledPostId}`);

    // Get the scheduled post
    const scheduledPost = await ScheduledPost.findById(scheduledPostId);
    if (!scheduledPost) {
      throw new Error('Scheduled post not found');
    }

    // Update status to processing
    scheduledPost.status = 'processing';
    await scheduledPost.save();

    // Get social media account credentials
    const socialAccount = await SocialMediaAccount.findOne({
      userId: scheduledPost.userId,
      platform: scheduledPost.platform,
      isActive: true
    });

    if (!socialAccount) {
      throw new Error(`No active ${scheduledPost.platform} account found`);
    }

    const accessToken = socialAccount.decryptAccessToken();
    let result;

    // Process based on platform
    switch (scheduledPost.platform) {
      case 'instagram':
        result = await instagramService.uploadMedia(
          accessToken,
          socialAccount.accountId,
          scheduledPost.templateImagePath,
          scheduledPost.content.caption || scheduledPost.content.text
        );
        break;

      case 'facebook':
        result = await facebookService.createPost(
          accessToken,
          socialAccount.accountId,
          scheduledPost.templateImagePath,
          scheduledPost.content.text
        );
        break;

      case 'gmb':
        result = await gmbService.createPost(
          accessToken,
          socialAccount.accountId,
          scheduledPost.templateImagePath,
          scheduledPost.content.text,
          scheduledPost.content.postGmbType
        );
        break;

      default:
        throw new Error(`Unsupported platform: ${scheduledPost.platform}`);
    }

    if (result.success) {
      // Update scheduled post as posted
      scheduledPost.status = 'posted';
      scheduledPost.platformPostId = result.postId;
      scheduledPost.postedAt = new Date();
      await scheduledPost.save();

      // Delete the template image file
      if (fs.existsSync(scheduledPost.templateImagePath)) {
        fs.unlinkSync(scheduledPost.templateImagePath);
        console.log(`🗑️  Deleted template image: ${scheduledPost.templateImagePath}`);
      }

      // Create analytics record
      await PostAnalytics.create({
        scheduledPostId: scheduledPost._id,
        userId: scheduledPost.userId,
        platform: scheduledPost.platform,
        platformPostId: result.postId,
        metrics: {}
      });

      console.log(`✅ Successfully posted to ${scheduledPost.platform}: ${result.postId}`);
      return { success: true, postId: result.postId };
    } else {
      throw new Error('Post creation failed');
    }

  } catch (error) {
    console.error('❌ Social media post processing failed:', error.message);

    // Update scheduled post with error
    await ScheduledPost.findByIdAndUpdate(scheduledPostId, {
      status: 'failed',
      errorMessage: error.message,
      $inc: { retryCount: 1 }
    });

    throw error;
  }
};

export const processAnalyticsSync = async (job) => {
  const { analyticsId } = job.data;

  try {
    console.log(`📊 Syncing analytics: ${analyticsId}`);

    const analytics = await PostAnalytics.findById(analyticsId)
      .populate('scheduledPostId');

    if (!analytics) {
      throw new Error('Analytics record not found');
    }

    const socialAccount = await SocialMediaAccount.findOne({
      userId: analytics.userId,
      platform: analytics.platform,
      isActive: true
    });

    if (!socialAccount) {
      throw new Error(`No active ${analytics.platform} account found`);
    }

    const accessToken = socialAccount.decryptAccessToken();
    let metrics;

    // Get analytics based on platform
    switch (analytics.platform) {
      case 'instagram':
        metrics = await instagramService.getPostAnalytics(accessToken, analytics.platformPostId);
        break;

      case 'facebook':
        metrics = await facebookService.getPostAnalytics(accessToken, analytics.platformPostId);
        break;

      case 'gmb':
        metrics = await gmbService.getPostAnalytics(accessToken, analytics.platformPostId);
        break;

      default:
        throw new Error(`Unsupported platform: ${analytics.platform}`);
    }

    // Update analytics
    analytics.metrics = {
      ...analytics.metrics,
      likes: metrics.likes || metrics.post_reactions_like_total || 0,
      comments: metrics.comments || 0,
      shares: metrics.shares || 0,
      views: metrics.views || 0,
      impressions: metrics.impressions || metrics.post_impressions || 0,
      reach: metrics.reach || metrics.post_engaged_users || 0,
      engagement: metrics.engagement || 0
    };

    // Platform-specific metrics
    if (analytics.platform === 'instagram') {
      analytics.metrics.instagram = {
        saves: metrics.saves || 0,
        profile_visits: metrics.profile_visits || 0
      };
    } else if (analytics.platform === 'facebook') {
      analytics.metrics.facebook = {
        reactions: metrics.total_reactions || 0,
        post_clicks: metrics.post_clicks || 0
      };
    } else if (analytics.platform === 'gmb') {
      analytics.metrics.gmb = {
        calls: metrics.calls || 0,
        direction_requests: metrics.direction_requests || 0
      };
    }

    analytics.lastFetchedAt = new Date();
    await analytics.save();

    console.log(`📊 Analytics synced for ${analytics.platform}: ${analytics.platformPostId}`);
    return { success: true, metrics: analytics.metrics };

  } catch (error) {
    console.error('📊 Analytics sync failed:', error.message);
    throw error;
  }
};