// backend/controllers/scheduledPostController.js - FIXED TIMEZONE VERSION
import asyncHandler from 'express-async-handler';
import ScheduledPost from '../models/ScheduledPost.js';
import { schedulePostJob, cancelPostJob } from '../services/schedulerService.js';

/**
 * @desc Schedule a social media post
 * @route POST /api/social-media/schedule-post
 * @access Private
 */
export const schedulePost = asyncHandler(async (req, res) => {
  const { platform, message, imageUrl, scheduledTime, templateName, userTimezone } = req.body;
  const userId = req.user.id;

  console.log('📅 Scheduling post request:', {
    platform,
    scheduledTime,
    userTimezone,
    userId,
    hasImage: !!imageUrl
  });

  // Validate required fields
  if (!platform || !message || !scheduledTime) {
    return res.status(400).json({
      success: false,
      message: 'Platform, message, and scheduled time are required'
    });
  }

  // FIXED: Handle timezone properly
  const scheduledDate = new Date(scheduledTime);
  const currentTime = new Date();

  console.log('🕐 Parsed scheduled date (UTC):', scheduledDate);
  console.log('🕐 Current time (UTC):', currentTime);
  console.log('🕐 Time difference (minutes):', (scheduledDate - currentTime) / (1000 * 60));

  // Validate scheduled time is in the future (with 1 minute buffer)
  if (scheduledDate <= new Date(currentTime.getTime() + 60000)) {
    return res.status(400).json({
      success: false,
      message: 'Scheduled time must be at least 1 minute in the future'
    });
  }

  // Validate platform is supported
  if (!['instagram', 'facebook', 'twitter', 'linkedin'].includes(platform)) {
    return res.status(400).json({
      success: false,
      message: 'Unsupported platform'
    });
  }

  try {
    // Create scheduled post record
    const scheduledPost = new ScheduledPost({
      userId,
      platform,
      content: {
        message,
        imageUrl,
        templateName: templateName || 'design'
      },
      scheduledTime: scheduledDate,
      status: 'scheduled',
      userTimezone: userTimezone || 'UTC'
    });

    await scheduledPost.save();

    // Schedule the job
    const job = await schedulePostJob(scheduledPost);

    console.log('✅ Post scheduled successfully:', {
      postId: scheduledPost._id,
      jobId: job.id,
      scheduledTime: scheduledDate,
      delayMs: (scheduledDate - currentTime)
    });

    res.status(201).json({
      success: true,
      message: `Post scheduled for ${platform} at ${scheduledDate.toLocaleString()}`,
      data: {
        postId: scheduledPost._id,
        platform,
        scheduledTime: scheduledDate,
        status: 'scheduled',
        jobId: job.id
      }
    });

  } catch (error) {
    console.error('❌ Scheduling error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to schedule post',
      error: error.message
    });
  }
});

/**
 * @desc Get user's scheduled posts
 * @route GET /api/social-media/scheduled-posts
 * @access Private
 */
export const getScheduledPosts = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { status, platform, limit = 50 } = req.query;

  try {
    const query = { userId };

    if (status) query.status = status;
    if (platform) query.platform = platform;

    // FIXED: Sort by creation time descending (newest first)
    const scheduledPosts = await ScheduledPost.find(query)
      .sort({ createdAt: -1, scheduledTime: 1 }) // Created newest first, then by scheduled time
      .limit(parseInt(limit));

    res.status(200).json({
      success: true,
      data: scheduledPosts
    });

  } catch (error) {
    console.error('❌ Get scheduled posts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch scheduled posts',
      error: error.message
    });
  }
});

/**
 * @desc Cancel a scheduled post
 * @route DELETE /api/social-media/scheduled-posts/:postId
 * @access Private
 */
export const cancelScheduledPost = asyncHandler(async (req, res) => {
  const { postId } = req.params;
  const userId = req.user.id;

  try {
    const scheduledPost = await ScheduledPost.findOne({
      _id: postId,
      userId,
      status: 'scheduled'
    });

    if (!scheduledPost) {
      return res.status(404).json({
        success: false,
        message: 'Scheduled post not found or cannot be cancelled'
      });
    }

    // Cancel the job
    await cancelPostJob(scheduledPost._id);

    // Update status
    scheduledPost.status = 'cancelled';
    scheduledPost.updatedAt = new Date();
    await scheduledPost.save();

    console.log('🗑️ Post cancelled:', postId);

    res.status(200).json({
      success: true,
      message: 'Scheduled post cancelled successfully'
    });

  } catch (error) {
    console.error('❌ Cancel scheduled post error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to cancel scheduled post',
      error: error.message
    });
  }
});

/**
 * @desc Update a scheduled post
 * @route PUT /api/social-media/scheduled-posts/:postId
 * @access Private
 */
export const updateScheduledPost = asyncHandler(async (req, res) => {
  const { postId } = req.params;
  const { message, scheduledTime, imageUrl } = req.body;
  const userId = req.user.id;

  try {
    const scheduledPost = await ScheduledPost.findOne({
      _id: postId,
      userId,
      status: 'scheduled'
    });

    if (!scheduledPost) {
      return res.status(404).json({
        success: false,
        message: 'Scheduled post not found or cannot be updated'
      });
    }

    // Cancel existing job
    await cancelPostJob(scheduledPost._id);

    // Update the post
    if (message) scheduledPost.content.message = message;
    if (imageUrl) scheduledPost.content.imageUrl = imageUrl;
    if (scheduledTime) {
      const newScheduledDate = new Date(scheduledTime);
      if (newScheduledDate <= new Date()) {
        return res.status(400).json({
          success: false,
          message: 'Scheduled time must be in the future'
        });
      }
      scheduledPost.scheduledTime = newScheduledDate;
    }

    scheduledPost.updatedAt = new Date();
    await scheduledPost.save();

    // Reschedule the job
    await schedulePostJob(scheduledPost);

    res.status(200).json({
      success: true,
      message: 'Scheduled post updated successfully',
      data: scheduledPost
    });

  } catch (error) {
    console.error('❌ Update scheduled post error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update scheduled post',
      error: error.message
    });
  }
});

/**
 * @desc Retry a failed scheduled post
 * @route POST /api/social-media/retry-post/:postId
 * @access Private
 */
export const retryScheduledPost = asyncHandler(async (req, res) => {
  const { postId } = req.params;
  const userId = req.user.id;

  try {
    const scheduledPost = await ScheduledPost.findOne({
      _id: postId,
      userId,
      status: { $in: ['failed', 'scheduled'] }
    });

    if (!scheduledPost) {
      return res.status(404).json({
        success: false,
        message: 'Scheduled post not found or cannot be retried'
      });
    }

    // Cancel any existing job
    await cancelPostJob(scheduledPost._id);

    // Reset status to scheduled
    scheduledPost.status = 'scheduled';
    scheduledPost.postResult = undefined;
    scheduledPost.updatedAt = new Date();

    // Schedule for immediate execution (1 minute from now)
    const newScheduledTime = new Date(Date.now() + 60000);
    scheduledPost.scheduledTime = newScheduledTime;

    await scheduledPost.save();

    // Schedule the job
    await schedulePostJob(scheduledPost);

    console.log('🔄 Post retry scheduled:', postId);

    res.status(200).json({
      success: true,
      message: 'Post retry scheduled successfully',
      data: {
        postId: scheduledPost._id,
        newScheduledTime: newScheduledTime
      }
    });

  } catch (error) {
    console.error('❌ Retry scheduled post error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retry scheduled post',
      error: error.message
    });
  }
});