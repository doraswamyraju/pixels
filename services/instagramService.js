// backend/services/instagramService.js - COMPLETE WITH ANALYTICS
import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';

class InstagramService {
  constructor() {
    this.baseUrl = 'https://graph.facebook.com/v18.0';
  }

  /**
   * Upload image to Instagram Business Account
   */
  async uploadMedia(pageAccessToken, instagramBusinessId, imagePath, caption) {
    try {
      console.log('📸 Starting Instagram media upload...');
      console.log('📍 Instagram Business ID:', instagramBusinessId);
      console.log('📄 Image path:', imagePath);
      console.log('💬 Caption length:', caption?.length || 0);

      // Validate inputs
      if (!pageAccessToken) throw new Error('Page access token is required');
      if (!instagramBusinessId) throw new Error('Instagram Business Account ID is required');
      if (!imagePath) throw new Error('Image path is required');

      // Validate file exists
      if (!fs.existsSync(imagePath)) {
        throw new Error(`Image file not found at path: ${imagePath}`);
      }

      // Get the base URL for the image
      const filename = path.basename(imagePath);
      const mediaUrl = `${process.env.FRONTEND_URL || 'http://localhost:5000'}/uploads/scheduled-posts/${filename}`;

      console.log('🌐 Media URL:', mediaUrl);

      // Step 1: Create media container with image URL
      const containerResponse = await axios.post(
        `${this.baseUrl}/${instagramBusinessId}/media`,
        {
          image_url: mediaUrl,
          caption: caption || '',
          access_token: pageAccessToken
        }
      );

      const containerId = containerResponse.data.id;
      console.log('📦 Media container created:', containerId);

      // Step 2: Publish media container
      console.log('🚀 Publishing media container...');
      const publishResponse = await axios.post(
        `${this.baseUrl}/${instagramBusinessId}/media_publish`,
        {
          creation_id: containerId,
          access_token: pageAccessToken
        }
      );

      const postId = publishResponse.data.id;
      console.log('✅ Instagram post published successfully:', postId);

      return {
        success: true,
        postId: postId,
        containerId: containerId
      };

    } catch (error) {
      console.error('❌ Instagram upload error:', error.response?.data || error.message);

      const errorMessage = error.response?.data?.error?.message || error.message;
      const errorCode = error.response?.data?.error?.code;

      console.error('Instagram API Error Details:', {
        message: errorMessage,
        code: errorCode,
        type: error.response?.data?.error?.type
      });

      throw new Error(`Instagram upload failed: ${errorMessage}`);
    }
  }

  /**
   * Get detailed post analytics/insights
   */
  async getPostAnalytics(pageAccessToken, postId) {
    try {
      console.log('📊 Fetching Instagram analytics for post:', postId);

      // Get post insights - these metrics are available for business accounts
      const insightsResponse = await axios.get(
        `${this.baseUrl}/${postId}/insights`,
        {
          params: {
            metric: 'impressions,reach,likes,comments,saves,shares,profile_visits,website_clicks',
            access_token: pageAccessToken
          }
        }
      );

      // Get basic post data
      const postDataResponse = await axios.get(
        `${this.baseUrl}/${postId}`,
        {
          params: {
            fields: 'id,media_type,media_url,thumbnail_url,permalink,caption,timestamp,like_count,comments_count',
            access_token: pageAccessToken
          }
        }
      );

      // Process insights data
      const metrics = {};
      insightsResponse.data.data.forEach(metric => {
        metrics[metric.name] = metric.values[0]?.value || 0;
      });

      // Add basic engagement metrics from post data
      metrics.likes = postDataResponse.data.like_count || 0;
      metrics.comments = postDataResponse.data.comments_count || 0;

      // Calculate engagement rate
      const totalEngagement = (metrics.likes || 0) + (metrics.comments || 0) + (metrics.saves || 0) + (metrics.shares || 0);
      metrics.engagement_rate = metrics.reach > 0 ? ((totalEngagement / metrics.reach) * 100).toFixed(2) : 0;

      console.log('📈 Instagram analytics retrieved:', metrics);

      return {
        ...metrics,
        post_url: postDataResponse.data.permalink,
        media_type: postDataResponse.data.media_type,
        posted_at: postDataResponse.data.timestamp
      };

    } catch (error) {
      console.error('❌ Instagram analytics error:', error.response?.data || error.message);

      // Return default metrics if analytics fail
      return {
        impressions: 0,
        reach: 0,
        likes: 0,
        comments: 0,
        saves: 0,
        shares: 0,
        profile_visits: 0,
        website_clicks: 0,
        engagement_rate: 0
      };
    }
  }

  /**
   * Get account insights (overall account performance)
   */
  async getAccountInsights(pageAccessToken, instagramBusinessId, period = 'day', since = null, until = null) {
    try {
      console.log('📊 Fetching Instagram account insights...');

      // Default to last 30 days if no dates provided
      const sinceTimestamp = since || Math.floor((Date.now() - (30 * 24 * 60 * 60 * 1000)) / 1000);
      const untilTimestamp = until || Math.floor(Date.now() / 1000);

      const response = await axios.get(
        `${this.baseUrl}/${instagramBusinessId}/insights`,
        {
          params: {
            metric: 'follower_count,impressions,reach,profile_views,website_clicks,email_contacts,phone_call_clicks,text_message_clicks,get_directions_clicks',
            period: period,
            since: sinceTimestamp,
            until: untilTimestamp,
            access_token: pageAccessToken
          }
        }
      );

      const insights = {};
      response.data.data.forEach(metric => {
        if (metric.name === 'follower_count') {
          // Follower count is a single value
          insights[metric.name] = metric.values[metric.values.length - 1]?.value || 0;
        } else {
          // Sum up other metrics over the period
          insights[metric.name] = metric.values.reduce((sum, value) => sum + (value.value || 0), 0);
        }
      });

      console.log('📈 Account insights retrieved:', insights);
      return insights;

    } catch (error) {
      console.error('❌ Instagram account insights error:', error.response?.data || error.message);
      return {
        follower_count: 0,
        impressions: 0,
        reach: 0,
        profile_views: 0,
        website_clicks: 0,
        email_contacts: 0,
        phone_call_clicks: 0,
        text_message_clicks: 0,
        get_directions_clicks: 0
      };
    }
  }

  /**
   * Get recent media posts
   */
  async getRecentMedia(pageAccessToken, instagramBusinessId, limit = 25) {
    try {
      console.log('📱 Fetching recent Instagram media...');

      const response = await axios.get(
        `${this.baseUrl}/${instagramBusinessId}/media`,
        {
          params: {
            fields: 'id,media_type,media_url,thumbnail_url,permalink,caption,timestamp,like_count,comments_count',
            limit: limit,
            access_token: pageAccessToken
          }
        }
      );

      const media = response.data.data || [];
      console.log(`📸 Retrieved ${media.length} media items`);

      return media;

    } catch (error) {
      console.error('❌ Instagram media fetch error:', error.response?.data || error.message);
      return [];
    }
  }

  /**
   * Get top performing posts (requires individual insights calls)
   */
  async getTopPosts(pageAccessToken, instagramBusinessId, limit = 10) {
    try {
      console.log('🏆 Fetching top performing Instagram posts...');

      // Get recent media first
      const media = await this.getRecentMedia(pageAccessToken, instagramBusinessId, 25);

      if (media.length === 0) return [];

      // Get insights for each post (limited to avoid rate limiting)
      const postsWithInsights = [];

      for (let i = 0; i < Math.min(media.length, limit); i++) {
        const post = media[i];
        try {
          const analytics = await this.getPostAnalytics(pageAccessToken, post.id);
          postsWithInsights.push({
            ...post,
            analytics
          });

          // Add delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 100));
        } catch (error) {
          console.log(`Skipping analytics for post ${post.id}:`, error.message);
          postsWithInsights.push({
            ...post,
            analytics: { engagement_rate: 0 }
          });
        }
      }

      // Sort by engagement rate
      postsWithInsights.sort((a, b) =>
        (parseFloat(b.analytics.engagement_rate) || 0) - (parseFloat(a.analytics.engagement_rate) || 0)
      );

      console.log(`🏆 Top ${postsWithInsights.length} posts retrieved`);
      return postsWithInsights;

    } catch (error) {
      console.error('❌ Error fetching top posts:', error);
      return [];
    }
  }

  /**
   * Verify Instagram Business Account access token
   */
  async verifyToken(pageAccessToken, instagramBusinessId) {
    try {
      console.log('🔍 Verifying Instagram token...');

      const response = await axios.get(
        `${this.baseUrl}/${instagramBusinessId}`,
        {
          params: {
            fields: 'account_type,username,name,profile_picture_url,followers_count,media_count,website',
            access_token: pageAccessToken
          }
        }
      );

      console.log('✅ Instagram token verified for:', response.data.username);
      return {
        valid: true,
        data: response.data
      };

    } catch (error) {
      console.error('❌ Instagram token verification failed:', error.response?.data || error.message);
      return {
        valid: false,
        error: error.response?.data?.error || { message: error.message }
      };
    }
  }
}

export default new InstagramService();