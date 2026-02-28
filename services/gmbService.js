// backend/services/gmbService.js
import { google } from 'googleapis';
import fs from 'fs';

class GMBService {
  constructor() {
    this.oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      `${process.env.FRONTEND_URL}/auth/google/callback`
    );
    this.mybusiness = google.mybusinessbusinessinformation('v1');
  }

  setCredentials(accessToken, refreshToken) {
    this.oauth2Client.setCredentials({
      access_token: accessToken,
      refresh_token: refreshToken
    });
  }

  async createPost(accessToken, locationId, imagePath, message, postType = 'STANDARD') {
    try {
      this.setCredentials(accessToken);

      // Upload media first
      const mediaResponse = await this.uploadMedia(locationId, imagePath);

      const postData = {
        languageCode: 'en',
        summary: message,
        media: mediaResponse ? [mediaResponse] : undefined,
        topicType: postType
      };

      const response = await this.mybusiness.accounts.locations.localPosts.create({
        parent: `accounts/${locationId}`,
        requestBody: postData,
        auth: this.oauth2Client
      });

      return {
        success: true,
        postId: response.data.name,
        data: response.data
      };
    } catch (error) {
      console.error('GMB post error:', error.message);
      throw new Error(`GMB post failed: ${error.message}`);
    }
  }

  async uploadMedia(locationId, imagePath) {
    try {
      const media = {
        requestBody: {
          inputUri: `data:image/jpeg;base64,${fs.readFileSync(imagePath, 'base64')}`
        },
        auth: this.oauth2Client
      };

      const response = await this.mybusiness.accounts.locations.media.create({
        parent: `accounts/${locationId}`,
        ...media
      });

      return {
        googleUrl: response.data.googleUrl,
        mediaFormat: 'PHOTO'
      };
    } catch (error) {
      console.error('GMB media upload error:', error.message);
      return null;
    }
  }

  async getPostAnalytics(accessToken, postId) {
    try {
      // GMB analytics are limited and usually require Google My Business API v4
      // This is a simplified version
      return {
        views: 0,
        clicks: 0,
        calls: 0,
        direction_requests: 0
      };
    } catch (error) {
      console.error('GMB analytics error:', error.message);
      return {};
    }
  }

  async verifyToken(accessToken) {
    try {
      this.setCredentials(accessToken);

      const response = await this.mybusiness.accounts.list({
        auth: this.oauth2Client
      });

      return { valid: true, accounts: response.data.accounts };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }
}

export default new GMBService();