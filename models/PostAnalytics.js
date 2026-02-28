// backend/models/PostAnalytics.js - ENHANCED
import mongoose from 'mongoose';

const postAnalyticsSchema = new mongoose.Schema({
  scheduledPostId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ScheduledPost',
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  platform: {
    type: String,
    enum: ['instagram', 'facebook', 'gmb', 'twitter', 'linkedin'],
    required: true
  },
  platformPostId: {
    type: String,
    required: true
  },
  metrics: {
    // Universal metrics
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
    views: { type: Number, default: 0 },

    // Instagram/Facebook specific
    impressions: { type: Number, default: 0 },
    reach: { type: Number, default: 0 },
    saves: { type: Number, default: 0 },
    profile_visits: { type: Number, default: 0 },
    website_clicks: { type: Number, default: 0 },
    engagement_rate: { type: String, default: '0' },

    // Platform-specific URLs and data
    post_url: String,
    media_type: String,

    // Additional analytics data
    click_through_rate: { type: String, default: '0' },
    cost_per_click: { type: Number, default: 0 },
    conversion_rate: { type: String, default: '0' }
  },
  lastFetchedAt: Date,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index for efficient queries
postAnalyticsSchema.index({ userId: 1, platform: 1, createdAt: -1 });
postAnalyticsSchema.index({ scheduledPostId: 1 });

export default mongoose.model('PostAnalytics', postAnalyticsSchema);