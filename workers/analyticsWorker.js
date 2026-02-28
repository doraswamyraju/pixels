// backend/workers/analyticsWorker.js
import PostAnalytics from '../models/PostAnalytics.js';
import SocialMediaAccount from '../models/SocialMediaAccount.js';
import ScheduledPost from '../models/ScheduledPost.js';
import instagramService from '../services/instagramService.js';
import facebookService from '../services/facebookService.js';
import gmbService from '../services/gmbService.js';

/**
 * Sync analytics for a specific post
 */
export const syncAnalytics = async (job) => {
  const { analyticsId } = job.data;
  console.log('📊 Syncing analytics for:', analyticsId);

  try {
    // Get the analytics record
    const analyticsRecord = await PostAnalytics.findById(analyticsId);
    if (!analyticsRecord) {
      throw new Error('Analytics record not found');
    }

    // Get the scheduled post
    const scheduledPost = await ScheduledPost.findById(analyticsRecord.scheduledPostId);
    if (!scheduledPost || !scheduledPost.platformPostId) {
      console.log('⚠️ No platform post ID found, skipping analytics sync');
      return;
    }

    // Get the social media account
    const socialAccount = await SocialMediaAccount.findOne({
      userId: analyticsRecord.userId,
      platform: analyticsRecord.platform,
      isActive: true
    });

    if (!socialAccount) {
      throw new Error('Social media account not found');
    }

    console.log(`📈 Fetching ${analyticsRecord.platform} analytics for post: ${scheduledPost.platformPostId}`);

    let metrics = {};

    switch (analyticsRecord.platform) {
      case 'instagram':
        metrics = await syncInstagramAnalytics(socialAccount, scheduledPost.platformPostId);
        break;
      case 'facebook':
        metrics = await syncFacebookAnalytics(socialAccount, scheduledPost.platformPostId);
        break;
      case 'gmb':
        metrics = await syncGMBAnalytics(socialAccount, scheduledPost.platformPostId);
        break;
      default:
        throw new Error(`Unsupported platform: ${analyticsRecord.platform}`);
    }

    // Update analytics record
    await PostAnalytics.findByIdAndUpdate(analyticsId, {
      metrics: metrics,
      lastFetchedAt: new Date()
    });

    console.log('✅ Analytics synced successfully:', metrics);

  } catch (error) {
    console.error('❌ Analytics sync failed:', error);
    throw error;
  }
};

/**
 * Sync Instagram analytics
 */
async function syncInstagramAnalytics(socialAccount, postId) {
  const pageAccessToken = socialAccount.decryptPageAccessToken();

  if (!pageAccessToken) {
    throw new Error('Page access token not found for Instagram account');
  }

  return await instagramService.getPostAnalytics(pageAccessToken, postId);
}

/**
 * Sync Facebook analytics
 */
async function syncFacebookAnalytics(socialAccount, postId) {
  const accessToken = socialAccount.decryptAccessToken();

  if (!accessToken) {
    throw new Error('Access token not found for Facebook account');
  }

  return await facebookService.getPostAnalytics(accessToken, postId);
}

/**
 * Sync GMB analytics
 */
async function syncGMBAnalytics(socialAccount, postId) {
  const accessToken = socialAccount.decryptAccessToken();

  if (!accessToken) {
    throw new Error('Access token not found for GMB account');
  }

  return await gmbService.getPostAnalytics(accessToken, postId);
}

/**
 * Sync account-level analytics for all connected accounts
 */
export const syncAccountAnalytics = async (job) => {
  const { userId } = job.data;
  console.log('📊 Syncing account analytics for user:', userId);

  try {
    // Get all connected social accounts
    const socialAccounts = await SocialMediaAccount.find({
      userId,
      isActive: true
    });

    for (const account of socialAccounts) {
      try {
        console.log(`📈 Syncing ${account.platform} account analytics`);

        let insights = {};

        switch (account.platform) {
          case 'instagram':
            if (account.instagramData?.instagramAccountId) {
              const pageAccessToken = account.decryptPageAccessToken();
              insights = await instagramService.getAccountInsights(
                pageAccessToken,
                account.instagramData.instagramAccountId
              );
            }
            break;
          case 'facebook':
            // Implement Facebook account insights
            break;
          case 'gmb':
            // Implement GMB account insights
            break;
        }

        // Update account with latest insights
        await SocialMediaAccount.findByIdAndUpdate(account._id, {
          lastInsights: insights,
          lastInsightsFetchedAt: new Date()
        });

        console.log(`✅ ${account.platform} account analytics synced`);

      } catch (error) {
        console.error(`❌ Failed to sync ${account.platform} analytics:`, error.message);
      }
    }

    console.log('✅ Account analytics sync completed');

  } catch (error) {
    console.error('❌ Account analytics sync failed:', error);
    throw error;
  }
};