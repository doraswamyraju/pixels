// backend/services/schedulerService.js - CLEAN SINGLE INSTANCE VERSION
import Queue from 'bull';
import ScheduledPost from '../models/ScheduledPost.js';
import User from '../models/User.js';
import { postToInstagram, postToFacebook } from './socialMediaService.js';

console.log('🔄 Initializing schedulerService.js...');

// Create single Bull queue instance
const postQueue = new Queue('social media posts', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },
  defaultJobOptions: {
    removeOnComplete: 10,
    removeOnFail: 5,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  },
});

console.log('📋 Bull queue created, registering processor...');

// CRITICAL: Register the job processor
postQueue.process('post-to-platform', async (job) => {
  const { scheduledPostId } = job.data;

  console.log(`📤 [PROCESSOR] Processing scheduled post: ${scheduledPostId}`);

  try {
    // Get the scheduled post
    const scheduledPost = await ScheduledPost.findById(scheduledPostId);
    if (!scheduledPost) {
      throw new Error('Scheduled post not found');
    }

    console.log(`📤 [PROCESSOR] Found post, status: ${scheduledPost.status}`);

    if (scheduledPost.status !== 'scheduled') {
      console.log(`⏭️ [PROCESSOR] Skipping post ${scheduledPostId} - status: ${scheduledPost.status}`);
      return { skipped: true, reason: `Status is ${scheduledPost.status}` };
    }

    // Update status to posting
    scheduledPost.status = 'posting';
    await scheduledPost.save();
    console.log(`🔄 [PROCESSOR] Updated status to 'posting'`);

    // Get user for authentication
    const user = await User.findById(scheduledPost.userId);
    if (!user) {
      throw new Error('User not found');
    }

    console.log(`👤 [PROCESSOR] Found user: ${user._id}`);

    // Validate user still has platform connected
    const platform = scheduledPost.platform;
    if (!user.socialMediaConnections[platform]?.isConnected) {
      throw new Error(`${platform} account is no longer connected`);
    }

    console.log(`🔗 [PROCESSOR] Platform ${platform} is connected`);

    // Post to the platform
    let result;
    const { content } = scheduledPost;

    console.log(`📤 [PROCESSOR] Posting to ${platform}...`);

    switch (platform) {
      case 'instagram':
        result = await postToInstagram(user, content.message, content.imageUrl);
        break;
      case 'facebook':
        result = await postToFacebook(user, content.message, content.imageUrl);
        break;
      default:
        throw new Error(`Unsupported platform: ${platform}`);
    }

    console.log(`✅ [PROCESSOR] Platform posting successful:`, result);

    // Update with success
    scheduledPost.status = 'posted';
    scheduledPost.postResult = {
      success: true,
      postId: result.postId,
      postedAt: new Date(),
      platform: result.platform,
      postType: result.postType || 'unknown'
    };
    await scheduledPost.save();

    console.log(`✅ [PROCESSOR] Database updated successfully for ${scheduledPostId}`);

    return result;

  } catch (error) {
    console.error(`❌ [PROCESSOR] Failed to post scheduled content:`, error.message);

    // Update the scheduled post with error info
    try {
      const scheduledPost = await ScheduledPost.findById(scheduledPostId);
      if (scheduledPost) {
        scheduledPost.status = 'failed';
        scheduledPost.postResult = {
          success: false,
          error: error.message,
          postedAt: new Date(),
          attempts: job.attemptsMade + 1
        };
        await scheduledPost.save();
        console.log(`💀 [PROCESSOR] Post ${scheduledPostId} marked as failed`);
      }
    } catch (updateError) {
      console.error('❌ [PROCESSOR] Error updating scheduled post status:', updateError);
    }

    throw error;
  }
});

console.log('✅ Job processor registered for type: post-to-platform');

// Event handlers
postQueue.on('completed', (job, result) => {
  console.log(`✅ [EVENT] Job ${job.id} completed:`, result?.postId || 'success');
});

postQueue.on('failed', (job, err) => {
  console.error(`❌ [EVENT] Job ${job.id} failed:`, err.message);
});

postQueue.on('active', (job) => {
  console.log(`🔄 [EVENT] Job ${job.id} started processing`);
});

postQueue.on('waiting', (jobId) => {
  console.log(`⏳ [EVENT] Job ${jobId} is waiting`);
});

postQueue.on('error', (error) => {
  console.error('❌ [EVENT] Queue error:', error);
});

// Schedule a post job
export const schedulePostJob = async (scheduledPost) => {
  const now = new Date();
  const scheduledTime = new Date(scheduledPost.scheduledTime);
  const delay = scheduledTime - now;

  console.log('⏰ [SCHEDULE] Scheduling job:', {
    postId: scheduledPost._id,
    platform: scheduledPost.platform,
    delayMs: delay,
    delayMinutes: Math.round(delay / (1000 * 60))
  });

  if (delay <= 0) {
    throw new Error('Cannot schedule post in the past');
  }

  try {
    const job = await postQueue.add(
      'post-to-platform',
      { scheduledPostId: scheduledPost._id },
      {
        delay,
        jobId: `scheduled-post-${scheduledPost._id}`,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
      }
    );

    scheduledPost.jobId = job.id;
    await scheduledPost.save();

    console.log(`📅 [SCHEDULE] Job scheduled: ${job.id}`);

    return job;
  } catch (error) {
    console.error('❌ [SCHEDULE] Error scheduling job:', error);
    throw new Error(`Failed to schedule job: ${error.message}`);
  }
};

// Cancel a scheduled job
export const cancelPostJob = async (scheduledPostId) => {
  try {
    const scheduledPost = await ScheduledPost.findById(scheduledPostId);

    if (scheduledPost?.jobId) {
      const job = await postQueue.getJob(scheduledPost.jobId);
      if (job) {
        await job.remove();
        console.log(`🗑️ [CANCEL] Cancelled job ${scheduledPost.jobId}`);
        return;
      }
    }

    // Fallback
    const jobId = `scheduled-post-${scheduledPostId}`;
    const job = await postQueue.getJob(jobId);
    if (job) {
      await job.remove();
      console.log(`🗑️ [CANCEL] Cancelled job ${jobId}`);
    } else {
      console.log(`⚠️ [CANCEL] No job found for ${scheduledPostId}`);
    }
  } catch (error) {
    console.error(`❌ [CANCEL] Error cancelling job:`, error);
  }
};

// Queue stats
export const getQueueStats = async () => {
  try {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      postQueue.getWaiting(),
      postQueue.getActive(),
      postQueue.getCompleted(),
      postQueue.getFailed(),
      postQueue.getDelayed()
    ]);

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
      delayed: delayed.length,
    };
  } catch (error) {
    console.error('❌ Error getting queue stats:', error);
    return { error: error.message };
  }
};

export { postQueue };

console.log('🚀 SchedulerService initialization complete');