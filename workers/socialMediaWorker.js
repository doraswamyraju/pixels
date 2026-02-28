// backend/workers/socialMediaWorker.js

import ScheduledPost from '../models/ScheduledPost.js';
import SocialMediaAccount from '../models/SocialMediaAccount.js';
import PostAnalytics from '../models/PostAnalytics.js';

import instagramService from '../services/instagramService.js';
import facebookService from '../services/facebookService.js';
import gmbService from '../services/gmbService.js';

import { analyticsQueue } from '../config/queue.js';

/**
 * Process a single scheduled post job
 * @param {Object} job - Bull job object containing data.scheduledPostId
 */
export const processPost = async (job) => {
  const { scheduledPostId } = job.data;
  console.log('🔄 Processing scheduled post:', scheduledPostId);

  try {
    // Mark as processing
    await ScheduledPost.findByIdAndUpdate(scheduledPostId, { status: 'processing' });

    const scheduledPost = await ScheduledPost.findById(scheduledPostId);
    if (!scheduledPost) throw new Error('Scheduled post not found');

    console.log(`📤 Processing ${scheduledPost.platform} post for user: ${scheduledPost.userId}`);

    // Find active social account for the user and platform
    const socialAccount = await SocialMediaAccount.findOne({
      userId: scheduledPost.userId,
      platform: scheduledPost.platform,
      isActive: true
    });
    if (!socialAccount) throw new Error(`${scheduledPost.platform} account not connected or inactive`);

    console.log(`✅ Social account found: ${socialAccount.accountName}`);

    let result;
    switch (scheduledPost.platform) {
      case 'instagram':
        result = await postToInstagram(scheduledPost, socialAccount);
        break;
      case 'facebook':
        result = await postToFacebook(scheduledPost, socialAccount);
        break;
      case 'gmb':
        result = await postToGMB(scheduledPost, socialAccount);
        break;
      default:
        throw new Error(`Unsupported platform: ${scheduledPost.platform}`);
    }

    // Update scheduled post as posted
    await ScheduledPost.findByIdAndUpdate(scheduledPostId, {
      status: 'posted',
      platformPostId: result.postId,
      postedAt: new Date(),
      errorMessage: null
    });

    // Create analytics record
    const analyticsRecord = await PostAnalytics.create({
      scheduledPostId,
      userId: scheduledPost.userId,
      platform: scheduledPost.platform,
      platformPostId: result.postId,
      metrics: {
        likes: 0,
        comments: 0,
        shares: 0,
        views: 0,
        impressions: 0,
        reach: 0
      }
    });

    // Queue analytics sync jobs at multiple intervals
    if (analyticsQueue) {
      await analyticsQueue.add('sync-analytics', { analyticsId: analyticsRecord._id }, { delay: 5 * 60 * 1000 }); // 5 minutes
      await analyticsQueue.add('sync-analytics', { analyticsId: analyticsRecord._id }, { delay: 60 * 60 * 1000 });   // 1 hour
      await analyticsQueue.add('sync-analytics', { analyticsId: analyticsRecord._id }, { delay: 6 * 60 * 60 * 1000 }); // 6 hours
      await analyticsQueue.add('sync-analytics', { analyticsId: analyticsRecord._id }, { delay: 24 * 60 * 60 * 1000 }); // 24 hours
    }

    console.log('✅ Post published successfully:', result.postId);
    console.log('📊 Analytics tracking set up');

    return {
      success: true,
      postId: result.postId,
      platform: scheduledPost.platform
    };

  } catch (error) {
    console.error('❌ Post processing failed:', error);

    // Mark post as failed with error
    await ScheduledPost.findByIdAndUpdate(scheduledPostId, {
      status: 'failed',
      errorMessage: error.message,
      failedAt: new Date()
    });

    // Re-throw for job queue handling
    throw error;
  }
};

/**
 * Post media content to Instagram Business Account
 * @param {Object} scheduledPost
 * @param {Object} socialAccount
 */
async function postToInstagram(scheduledPost, socialAccount) {
  console.log('📸 Posting to Instagram Business Account...');
  try {
    if (!socialAccount.instagramData?.instagramAccountId) {
      throw new Error('Instagram Business Account ID not found. This account may not have an Instagram Business Account connected to a Facebook Page.');
    }

    const pageAccessToken = socialAccount.decryptPageAccessToken();
    if (!pageAccessToken) {
      throw new Error('Page access token not found. Please reconnect your Instagram account.');
    }

    const instagramAccountId = socialAccount.instagramData.instagramAccountId;

    console.log('🏢 Using Instagram Business Account:', instagramAccountId);
    console.log('📄 Page Access Token:', pageAccessToken ? 'Present' : 'Missing');

    if (!scheduledPost.templateImagePath) {
      throw new Error('Template image path not found');
    }

    const caption = scheduledPost.content?.caption || scheduledPost.content?.text || '';
    console.log('📝 Caption length:', caption.length);
    console.log('🖼️ Image path:', scheduledPost.templateImagePath);

    const result = await instagramService.uploadMedia(
      pageAccessToken,
      instagramAccountId,
      scheduledPost.templateImagePath,
      caption
    );

    if (!result.success) {
      throw new Error('Instagram upload returned unsuccessful result');
    }

    console.log('✅ Instagram post successful. Post ID:', result.postId);

    return {
      postId: result.postId,
      containerId: result.containerId
    };
  } catch (error) {
    console.error('❌ Instagram posting error:', error);

    if (error.message.includes('Instagram Business Account ID not found')) {
      throw new Error('No Instagram Business Account connected. Please connect an Instagram Business Account to your Facebook Page.');
    }
    if (error.message.includes('Page access token not found')) {
      throw new Error('Instagram authorization expired. Please reconnect your Instagram account.');
    }
    if (error.message.includes('Template image path not found')) {
      throw new Error('Template image file not found. Please try scheduling the post again.');
    }
    throw error;
  }
}

/**
 * Post media content to Facebook Page
 * @param {Object} scheduledPost
 * @param {Object} socialAccount
 */
async function postToFacebook(scheduledPost, socialAccount) {
  console.log('📘 Posting to Facebook Page...');
  try {
    const accessToken = socialAccount.decryptAccessToken();
    if (!accessToken) {
      throw new Error('Facebook access token not found. Please reconnect your account.');
    }

    const caption = scheduledPost.content?.text || scheduledPost.content?.caption || '';
    if (!scheduledPost.templateImagePath) {
      throw new Error('Template image path not found');
    }

    console.log('📄 Facebook Page ID:', socialAccount.accountId);
    console.log('📝 Caption length:', caption.length);

    const result = await facebookService.uploadMedia(
      accessToken,
      socialAccount.accountId,
      scheduledPost.templateImagePath,
      caption
    );

    if (!result.success) {
      throw new Error('Facebook upload returned unsuccessful result');
    }

    console.log('✅ Facebook post successful. Post ID:', result.postId);

    return {
      postId: result.postId
    };
  } catch (error) {
    console.error('❌ Facebook posting error:', error);
    throw error;
  }
}

/**
 * Post media content to Google My Business
 * @param {Object} scheduledPost
 * @param {Object} socialAccount
 */
async function postToGMB(scheduledPost, socialAccount) {
  console.log('🏢 Posting to Google My Business...');
  try {
    const accessToken = socialAccount.decryptAccessToken();
    if (!accessToken) {
      throw new Error('Google My Business access token not found. Please reconnect your account.');
    }

    const text = scheduledPost.content?.text || scheduledPost.content?.caption || '';
    const postType = scheduledPost.content?.postGmbType || 'update';
    const callToAction = scheduledPost.content?.callToActionButton;

    if (!scheduledPost.templateImagePath) {
      throw new Error('Template image path not found');
    }

    console.log('🏪 GMB Location ID:', socialAccount.accountId);
    console.log('📝 Post type:', postType);

    const result = await gmbService.createPost(
      accessToken,
      socialAccount.accountId,
      scheduledPost.templateImagePath,
      text,
      postType,
      callToAction
    );

    if (!result.success) {
      throw new Error('Google My Business post returned unsuccessful result');
    }

    console.log('✅ GMB post successful. Post ID:', result.postId);

    return {
      postId: result.postId
    };
  } catch (error) {
    console.error('❌ GMB posting error:', error);
    throw error;
  }
}

/**
 * Retry failed posts by resetting status and processing again
 * @param {Object} job
 */
export const retryFailedPost = async (job) => {
  const { scheduledPostId } = job.data;
  console.log('🔁 Retrying failed post:', scheduledPostId);
  try {
    await ScheduledPost.findByIdAndUpdate(scheduledPostId, {
      status: 'pending',
      errorMessage: null,
      failedAt: null
    });
    return await processPost(job);
  } catch (error) {
    console.error('❌ Retry failed:', error);
    throw error;
  }
};

/**
 * Process multiple scheduled posts immediately (bulk)
 * @param {Object} job
 */
export const processBulkPosts = async (job) => {
  const { scheduledPostIds } = job.data;
  console.log('📦 Processing bulk posts:', scheduledPostIds.length);

  const results = [];
  for (const postId of scheduledPostIds) {
    try {
      const result = await processPost({ data: { scheduledPostId: postId } });
      results.push({ postId, success: true, result });
    } catch (error) {
      console.error(`❌ Bulk post ${postId} failed:`, error);
      results.push({ postId, success: false, error: error.message });
    }
  }

  console.log(`✅ Bulk processing completed: ${results.filter(r => r.success).length}/${results.length} successful`);
  return results;
};
