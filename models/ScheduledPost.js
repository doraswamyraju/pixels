// backend/models/ScheduledPost.js - FIXED VERSION WITH TIMEZONE
import mongoose from 'mongoose';

const scheduledPostSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  platform: {
    type: String,
    required: true,
    enum: ['instagram', 'facebook', 'twitter', 'linkedin']
  },
  content: {
    message: {
      type: String,
      required: true
    },
    imageUrl: {
      type: String
    },
    templateName: {
      type: String,
      default: 'design'
    }
  },
  scheduledTime: {
    type: Date,
    required: true
  },
  userTimezone: {
    type: String,
    default: 'UTC'
  },
  status: {
    type: String,
    enum: ['scheduled', 'posting', 'posted', 'failed', 'cancelled'],
    default: 'scheduled'
  },
  postResult: {
    success: Boolean,
    postId: String,
    error: String,
    postedAt: Date
  },
  jobId: {
    type: String // Store Bull job ID for easier cancellation
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Index for efficient querying
scheduledPostSchema.index({ scheduledTime: 1, status: 1 });
scheduledPostSchema.index({ userId: 1, status: 1 });
scheduledPostSchema.index({ jobId: 1 });

export default mongoose.model('ScheduledPost', scheduledPostSchema);