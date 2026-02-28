// backend/controllers/oauthController.js
import asyncHandler from 'express-async-handler';
import axios from 'axios';
import crypto from 'crypto';
import SocialMediaAccount from '../models/SocialMediaAccount.js';
import { generateStateToken, verifyStateToken } from '../utils/oauthHelpers.js';

/**
 * @desc Initiate OAuth flow for social media platforms
 * @route GET /api/social-media/auth/:platform
 * @access Private
 */
export const initiateOAuth = asyncHandler(async (req, res) => {
  const { platform } = req.params;
  const userId = req.user.id;

  try {
    let authUrl;
    const state = generateStateToken(userId, platform);

    switch (platform) {
      case 'facebook':
        authUrl = `https://www.facebook.com/v18.0/dialog/oauth?` +
          `client_id=${process.env.FACEBOOK_APP_ID}&` +
          `redirect_uri=${encodeURIComponent(`${process.env.API_BASE_URL}/api/social-media/auth/facebook/callback`)}&` +
          `scope=pages_manage_posts,pages_read_engagement,instagram_basic,instagram_content_publish&` +
          `state=${state}&` +
          `response_type=code`;
        break;

      case 'instagram':
        // Instagram uses Facebook OAuth
        authUrl = `https://www.facebook.com/v18.0/dialog/oauth?` +
          `client_id=${process.env.FACEBOOK_APP_ID}&` +
          `redirect_uri=${encodeURIComponent(`${process.env.API_BASE_URL}/api/social-media/auth/instagram/callback`)}&` +
          `scope=instagram_basic,instagram_content_publish,pages_show_list&` +
          `state=${state}&` +
          `response_type=code`;
        break;

      case 'gmb':
        authUrl = `https://accounts.google.com/oauth2/v2/auth?` +
          `client_id=${process.env.GOOGLE_CLIENT_ID}&` +
          `redirect_uri=${encodeURIComponent(`${process.env.API_BASE_URL}/api/social-media/auth/gmb/callback`)}&` +
          `scope=https://www.googleapis.com/auth/business.manage&` +
          `state=${state}&` +
          `response_type=code&` +
          `access_type=offline&` +
          `prompt=consent`;
        break;

      default:
        return res.status(400).json({
          status: 'error',
          message: 'Unsupported platform for OAuth'
        });
    }

    // Store state in session or database for verification
    req.session = req.session || {};
    req.session[`oauth_${platform}_${userId}`] = state;

    res.redirect(authUrl);

  } catch (error) {
    console.error('OAuth initiation error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to initiate OAuth flow'
    });
  }
});

/**
 * @desc Handle Facebook OAuth callback
 * @route GET /api/social-media/auth/facebook/callback
 * @access Public
 */
export const handleFacebookCallback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_cancelled`);
  }

  if (!code || !state) {
    return res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_invalid`);
  }

  try {
    // Verify state token
    const { userId, platform } = verifyStateToken(state);
    if (platform !== 'facebook') {
      throw new Error('Invalid state token');
    }

    // Exchange code for access token
    const tokenResponse = await axios.post('https://graph.facebook.com/v18.0/oauth/access_token', {
      client_id: process.env.FACEBOOK_APP_ID,
      client_secret: process.env.FACEBOOK_APP_SECRET,
      redirect_uri: `${process.env.API_BASE_URL}/api/social-media/auth/facebook/callback`,
      code: code
    });

    const { access_token } = tokenResponse.data;

    // Get user's Facebook pages
    const pagesResponse = await axios.get(`https://graph.facebook.com/v18.0/me/accounts`, {
      params: {
        access_token: access_token,
        fields: 'name,id,access_token,picture'
      }
    });

    const pages = pagesResponse.data.data;
    if (!pages || pages.length === 0) {
      return res.redirect(`${process.env.FRONTEND_URL}/profile?error=no_pages`);
    }

    // For simplicity, use the first page (in production, let user choose)
    const selectedPage = pages[0];

    // Get user info
    const userResponse = await axios.get(`https://graph.facebook.com/v18.0/me`, {
      params: {
        access_token: access_token,
        fields: 'name,picture'
      }
    });

    // Save account information
    await SocialMediaAccount.findOneAndUpdate(
      { userId, platform: 'facebook' },
      {
        credentials: {
          accessToken: selectedPage.access_token, // Use page token for posting
          refreshToken: null,
          pageId: selectedPage.id,
          expiresAt: null // Facebook page tokens don't expire
        },
        accountInfo: {
          name: selectedPage.name,
          username: selectedPage.id,
          profilePicture: selectedPage.picture?.data?.url,
          isActive: true
        },
        isConnected: true,
        lastSynced: new Date()
      },
      { upsert: true, new: true }
    );

    res.redirect(`${process.env.FRONTEND_URL}/profile?success=facebook_connected`);

  } catch (error) {
    console.error('Facebook OAuth callback error:', error);
    res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_failed`);
  }
});

/**
 * @desc Handle Instagram OAuth callback
 * @route GET /api/social-media/auth/instagram/callback
 * @access Public
 */
export const handleInstagramCallback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_cancelled`);
  }

  if (!code || !state) {
    return res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_invalid`);
  }

  try {
    // Verify state token
    const { userId, platform } = verifyStateToken(state);
    if (platform !== 'instagram') {
      throw new Error('Invalid state token');
    }

    // Exchange code for access token
    const tokenResponse = await axios.post('https://graph.facebook.com/v18.0/oauth/access_token', {
      client_id: process.env.FACEBOOK_APP_ID,
      client_secret: process.env.FACEBOOK_APP_SECRET,
      redirect_uri: `${process.env.API_BASE_URL}/api/social-media/auth/instagram/callback`,
      code: code
    });

    const { access_token } = tokenResponse.data;

    // Get user's Facebook pages (needed for Instagram Business accounts)
    const pagesResponse = await axios.get(`https://graph.facebook.com/v18.0/me/accounts`, {
      params: {
        access_token: access_token,
        fields: 'name,id,access_token,instagram_business_account'
      }
    });

    const pages = pagesResponse.data.data;
    const pageWithInstagram = pages.find(page => page.instagram_business_account);

    if (!pageWithInstagram) {
      return res.redirect(`${process.env.FRONTEND_URL}/profile?error=no_instagram_business`);
    }

    const instagramAccountId = pageWithInstagram.instagram_business_account.id;

    // Get Instagram account info
    const instagramResponse = await axios.get(`https://graph.facebook.com/v18.0/${instagramAccountId}`, {
      params: {
        access_token: pageWithInstagram.access_token,
        fields: 'name,username,profile_picture_url,followers_count'
      }
    });

    const instagramAccount = instagramResponse.data;

    // Save account information
    await SocialMediaAccount.findOneAndUpdate(
      { userId, platform: 'instagram' },
      {
        credentials: {
          accessToken: pageWithInstagram.access_token,
          refreshToken: null,
          pageId: pageWithInstagram.id,
          businessAccountId: instagramAccountId,
          expiresAt: null
        },
        accountInfo: {
          name: instagramAccount.name,
          username: instagramAccount.username,
          profilePicture: instagramAccount.profile_picture_url,
          followersCount: instagramAccount.followers_count,
          isActive: true
        },
        isConnected: true,
        lastSynced: new Date()
      },
      { upsert: true, new: true }
    );

    res.redirect(`${process.env.FRONTEND_URL}/profile?success=instagram_connected`);

  } catch (error) {
    console.error('Instagram OAuth callback error:', error);
    res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_failed`);
  }
});

/**
 * @desc Handle Google My Business OAuth callback
 * @route GET /api/social-media/auth/gmb/callback
 * @access Public
 */
export const handleGMBCallback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_cancelled`);
  }

  if (!code || !state) {
    return res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_invalid`);
  }

  try {
    // Verify state token
    const { userId, platform } = verifyStateToken(state);
    if (platform !== 'gmb') {
      throw new Error('Invalid state token');
    }

    // Exchange code for tokens
    const tokenResponse = await axios.post('https://oauth2.googleapis.com/token', {
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${process.env.API_BASE_URL}/api/social-media/auth/gmb/callback`,
      grant_type: 'authorization_code',
      code: code
    });

    const { access_token, refresh_token, expires_in } = tokenResponse.data;

    // Get user's business accounts
    const accountsResponse = await axios.get('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const accounts = accountsResponse.data.accounts;
    if (!accounts || accounts.length === 0) {
      return res.redirect(`${process.env.FRONTEND_URL}/profile?error=no_business_accounts`);
    }

    // Get locations for the first account
    const accountName = accounts[0].name;
    const locationsResponse = await axios.get(`https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations`, {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const locations = locationsResponse.data.locations;
    if (!locations || locations.length === 0) {
      return res.redirect(`${process.env.FRONTEND_URL}/profile?error=no_locations`);
    }

    // Use the first location (in production, let user choose)
    const selectedLocation = locations[0];

    // Save account information
    await SocialMediaAccount.findOneAndUpdate(
      { userId, platform: 'gmb' },
      {
        credentials: {
          accessToken: access_token,
          refreshToken: refresh_token,
          locationId: selectedLocation.name,
          expiresAt: new Date(Date.now() + expires_in * 1000)
        },
        accountInfo: {
          name: selectedLocation.title,
          username: selectedLocation.name.split('/').pop(),
          profilePicture: selectedLocation.profile?.description,
          isActive: true
        },
        isConnected: true,
        lastSynced: new Date()
      },
      { upsert: true, new: true }
    );

    res.redirect(`${process.env.FRONTEND_URL}/profile?success=gmb_connected`);

  } catch (error) {
    console.error('GMB OAuth callback error:', error);
    res.redirect(`${process.env.FRONTEND_URL}/profile?error=oauth_failed`);
  }
});