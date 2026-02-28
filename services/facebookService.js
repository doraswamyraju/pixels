import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';

class FacebookService {
  constructor() {
    this.baseUrl = 'https://graph.facebook.com/v19.0';
  }

  /**
   * Posts an image to a Facebook Page using Page Access Token.
   * @param {string} pageAccessToken - The Page's long-lived access token.
   * @param {string} pageId - The Facebook Page ID.
   * @param {string} imagePath - Full path to local image file.
   * @param {string} caption - Caption text.
   * @returns {Object} { success, postId, photoId }
   */
  async uploadMedia(pageAccessToken, pageId, imagePath, caption) {
    try {
      const postData = new FormData();
      postData.append('source', fs.createReadStream(imagePath));
      postData.append('caption', caption);
      postData.append('access_token', pageAccessToken);

      const postResponse = await axios.post(
        `${this.baseUrl}/${pageId}/photos`,
        postData,
        { headers: postData.getHeaders() }
      );

      return {
        success: true,
        postId: postResponse.data.post_id || postResponse.data.id,
        photoId: postResponse.data.id,
      };
    } catch (error) {
      const err = error.response?.data?.error || error.message;
      console.error('Facebook post error:', err);
      throw new Error(`Facebook post failed: ${err.message || err}`);
    }
  }

  async getPostAnalytics(accessToken, postId) {
    try {
      const response = await axios.get(
        `${this.baseUrl}/${postId}/insights`,
        {
          params: {
            metric: 'post_impressions,post_engaged_users,post_clicks,post_reactions_like_total,post_reactions_love_total,post_reactions_wow_total,post_reactions_haha_total,post_reactions_sorry_total,post_reactions_anger_total',
            access_token: accessToken,
          },
        }
      );
      const metrics = {};
      response.data.data.forEach((metric) => {
        metrics[metric.name] = metric.values[0]?.value || 0;
      });
      metrics.total_reactions =
        (metrics.post_reactions_like_total || 0) +
        (metrics.post_reactions_love_total || 0) +
        (metrics.post_reactions_wow_total || 0) +
        (metrics.post_reactions_haha_total || 0) +
        (metrics.post_reactions_sorry_total || 0) +
        (metrics.post_reactions_anger_total || 0);
      return metrics;
    } catch (error) {
      console.error('Facebook analytics error:', error.response?.data || error.message);
      return {};
    }
  }

  async verifyToken(accessToken, pageId) {
    try {
      const response = await axios.get(`${this.baseUrl}/${pageId}`, {
        params: {
          fields: 'name,access_token,category',
          access_token: accessToken,
        },
      });
      return { valid: true, data: response.data };
    } catch (error) {
      return { valid: false, error: error.response?.data };
    }
  }
}

export default new FacebookService();
