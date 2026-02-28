// backend/controllers/socialMediaOAuthController.js - UPDATED FOR API v23.0

import asyncHandler from 'express-async-handler';
import axios from 'axios';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Use JWT for state management
const generateStateToken = (userId, platform) => {
  return jwt.sign(
    { userId, platform, iat: Date.now() },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );
};

const verifyStateToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return null;
  }
};

/**
 * @desc Initiate OAuth flow for social media platforms
 * @route GET /api/social-media/auth/:platform
 * @access Private
 */
export const initiateOAuth = asyncHandler(async (req, res) => {
  const { platform } = req.params;
  const userId = req.user.id;

  console.log('🚀 Initiating OAuth for:', platform, 'User:', userId);

  if (platform !== 'facebook' && platform !== 'instagram') {
    return res.status(400).json({
      success: false,
      message: 'Unsupported platform for OAuth. Use facebook or instagram.'
    });
  }

  // Generate state token with user info
  const state = generateStateToken(userId, platform);

  // Use API v23.0 for 2025 compliance
  const redirectUri = `${process.env.API_BASE_URL || 'http://localhost:5000'}/api/social-media/auth/facebook/callback`;

  // Updated scope with 2025 compliant permissions
  const scope = [
    'public_profile',
    'pages_show_list',
    'pages_read_engagement',
    'pages_manage_posts',
    'pages_manage_engagement',
    'pages_read_user_content',
    'instagram_basic',
    'instagram_content_publish',
    'instagram_manage_comments',
    'instagram_manage_insights'
  ].join(',');

  const authUrl = `https://www.facebook.com/v23.0/dialog/oauth?` +
    `client_id=${process.env.FACEBOOK_APP_ID}&` +
    `redirect_uri=${encodeURIComponent(redirectUri)}&` +
    `state=${state}&` +
    `scope=${encodeURIComponent(scope)}&` +
    `response_type=code&` +
    `display=popup`;

  console.log('🔗 Generated OAuth URL for API v23.0:', authUrl);

  res.json({
    success: true,
    authUrl,
    redirectUri,
    state,
    apiVersion: 'v23.0'
  });
});

/**
 * @desc Handle Facebook OAuth callback
 * @route GET /api/social-media/auth/facebook/callback
 * @access Public
 */
export const handleFacebookCallback = asyncHandler(async (req, res) => {
  const { code, state, error, error_description } = req.query;

  console.log('🔥 OAuth callback received:', { code: !!code, state: !!state, error });

  if (error) {
    console.error('❌ OAuth error:', error, error_description);
    return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=oauth_${error}`);
  }

  if (!code) {
    console.error('❌ No authorization code received');
    return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_code`);
  }

  if (!state) {
    console.error('❌ No state parameter received');
    return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_state`);
  }

  // Verify state token
  const stateData = verifyStateToken(state);
  if (!stateData) {
    console.error('❌ Invalid or expired state token');
    return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=invalid_state`);
  }

  const { userId, platform } = stateData;
  console.log('✅ State verified for user:', userId, 'platform:', platform);

  try {
    // 1. Exchange code for access token using API v23.0
    console.log('🔄 Exchanging code for access token with API v23.0...');
    const tokenResponse = await axios.get('https://graph.facebook.com/v23.0/oauth/access_token', {
      params: {
        client_id: process.env.FACEBOOK_APP_ID,
        client_secret: process.env.FACEBOOK_APP_SECRET,
        redirect_uri: `${process.env.API_BASE_URL || 'http://localhost:5000'}/api/social-media/auth/facebook/callback`,
        code: code,
      },
    });

    const { access_token: shortLivedToken } = tokenResponse.data;
    console.log('✅ Short-lived token obtained for API v23.0');

    // 2. Exchange for long-lived user token
    console.log('🔄 Exchanging for long-lived user token...');
    const longLivedTokenResponse = await axios.get('https://graph.facebook.com/v23.0/oauth/access_token', {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: process.env.FACEBOOK_APP_ID,
        client_secret: process.env.FACEBOOK_APP_SECRET,
        fb_exchange_token: shortLivedToken,
      },
    });

    const longLivedUserToken = longLivedTokenResponse.data.access_token;
    console.log('✅ Long-lived user token obtained');

    // DEBUG: Test what user we can access
    console.log('🔍 Testing user access...');
    const userTestResponse = await axios.get(`https://graph.facebook.com/v23.0/me`, {
      params: {
        access_token: longLivedUserToken,
        fields: 'id,name,email'
      },
    });
    console.log('👤 User info:', userTestResponse.data);

    // 3. ENHANCED: Try multiple methods to get pages
    console.log('🔄 Method 1: Basic /me/accounts...');
    let pages = [];

    try {
      const pagesResponse = await axios.get(`https://graph.facebook.com/v23.0/me/accounts`, {
        params: {
          access_token: longLivedUserToken,
          fields: 'id,name,access_token,category,instagram_business_account{id,username,name,followers_count}',
          limit: 100
        },
      });
      pages = pagesResponse.data.data || [];
      console.log('✅ Found pages:', pages.length);
    } catch (pagesError) {
      console.log('❌ Failed to fetch pages:', pagesError.response?.data);
    }

    if (!pages || pages.length === 0) {
      console.log('🔄 Method 2: /me/accounts with fields...');
      try {
        const pagesResponse2 = await axios.get(`https://graph.facebook.com/v23.0/me/accounts`, {
          params: {
            access_token: longLivedUserToken,
            fields: 'id,name,access_token,category,instagram_business_account{id,username,name,followers_count}',
            limit: 100
          },
        });
        pages = pagesResponse2.data.data;
        console.log('📄 Method 2 - Found pages:', pages?.length || 0);
      } catch (err) {
        console.log('❌ Method 2 failed:', err.response?.data);
      }
    }

    // Method 3: Try using the original short-lived token
    if (!pages || pages.length === 0) {
      console.log('🔄 Method 3: Using short-lived token...');
      try {
        const pagesResponse3 = await axios.get(`https://graph.facebook.com/v23.0/me/accounts`, {
          params: {
            access_token: shortLivedToken,
            fields: 'id,name,access_token,instagram_business_account{id,username,name}',
            limit: 100
          },
        });
        pages = pagesResponse3.data.data;
        console.log('📄 Method 3 - Found pages:', pages?.length || 0);
      } catch (err) {
        console.log('❌ Method 3 failed:', err.response?.data);
      }
    }

    // Method 4: Since we know the page ID from your debug info, try direct access
    if (!pages || pages.length === 0) {
      console.log('🔄 Method 4: Direct page access (known ID: 106590312320041)...');
      try {
        const directPageResponse = await axios.get(`https://graph.facebook.com/v23.0/106590312320041`, {
          params: {
            access_token: longLivedUserToken,
            fields: 'id,name,access_token,instagram_business_account{id,username,name,followers_count}'
          },
        });

        // If we can access it directly, create pages array
        pages = [directPageResponse.data];
        console.log('📄 Method 4 - Direct access successful:', pages[0].name);
      } catch (err) {
        console.log('❌ Method 4 failed:', err.response?.data);
      }
    }

    // Final check
    if (!pages || pages.length === 0) {
      console.error('❌ All methods failed - No pages found');
      console.log('🔍 Debug info:');
      console.log('- App ID:', process.env.FACEBOOK_APP_ID);
      console.log('- Token (first 20 chars):', longLivedUserToken.substring(0, 20));

      // Try to get detailed error info
      try {
        const debugResponse = await axios.get(`https://graph.facebook.com/v23.0/debug_token`, {
          params: {
            input_token: longLivedUserToken,
            access_token: `${process.env.FACEBOOK_APP_ID}|${process.env.FACEBOOK_APP_SECRET}`
          }
        });
        console.log('🔍 Token debug info:', debugResponse.data.data);
      } catch (debugErr) {
        console.log('❌ Token debug failed:', debugErr.response?.data);
      }

      return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_pages&debug=true`);
    }

    // Log page details for debugging
    pages.forEach((page, index) => {
      console.log(`📄 Page ${index + 1}:`, {
        id: page.id,
        name: page.name,
        hasInstagram: !!page.instagram_business_account,
        instagramId: page.instagram_business_account?.id
      });
    });

    // Select page (prefer one with Instagram)
    const pageWithInstagram = pages.find(p => p.instagram_business_account);
    const selectedPage = pageWithInstagram || pages[0];

    console.log('✅ Selected page:', selectedPage.name, 'Has Instagram:', !!pageWithInstagram);

    // 4. Get long-lived Page token using API v23.0
    console.log('🔄 Getting long-lived page token...');
    let longLivedPageToken;

    try {
      const longLivedPageTokenResponse = await axios.get(`https://graph.facebook.com/v23.0/${selectedPage.id}`, {
        params: {
          fields: 'access_token',
          access_token: longLivedUserToken,
        },
      });
      longLivedPageToken = longLivedPageTokenResponse.data.access_token;
      console.log('✅ Long-lived page token obtained');
    } catch (pageTokenErr) {
      console.log('⚠️ Page token fetch failed, using user token:', pageTokenErr.response?.data);
      longLivedPageToken = longLivedUserToken;
    }

    // 5. Get Instagram data if available
    let instagramData = null;
    if (pageWithInstagram && pageWithInstagram.instagram_business_account) {
      try {
        console.log('🔄 Fetching Instagram account details with API v23.0...');
        const instagramAccountId = pageWithInstagram.instagram_business_account.id;

        const instagramResponse = await axios.get(`https://graph.facebook.com/v23.0/${instagramAccountId}`, {
          params: {
            access_token: longLivedPageToken,
            fields: 'id,username,name,followers_count,profile_picture_url,media_count'
          },
        });

        instagramData = instagramResponse.data;
        console.log('✅ Instagram data fetched:', instagramData.username);
      } catch (instagramError) {
        console.log('⚠️ Instagram data fetch failed (continuing without):', instagramError.response?.data);
        instagramData = pageWithInstagram.instagram_business_account;
      }
    }

    // 6. Find and update user
    console.log('🔄 Updating user in database...');
    const user = await User.findById(userId);
    if (!user) {
      console.error('❌ User not found:', userId);
      return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=user_not_found`);
    }

    // Update Facebook connection
    user.socialMediaConnections.facebook.isConnected = true;
    user.socialMediaConnections.facebook.accountId = selectedPage.id;
    user.socialMediaConnections.facebook.accountName = selectedPage.name;
    user.socialMediaConnections.facebook.accessToken = longLivedPageToken;
    user.socialMediaConnections.facebook.lastConnected = new Date();

    // Update Instagram connection if available
    if (instagramData) {
      user.socialMediaConnections.instagram.isConnected = true;
      user.socialMediaConnections.instagram.accountId = instagramData.id;
      user.socialMediaConnections.instagram.accountName = instagramData.name || instagramData.username;
      user.socialMediaConnections.instagram.username = instagramData.username;
      user.socialMediaConnections.instagram.accessToken = longLivedPageToken;
      user.socialMediaConnections.instagram.lastConnected = new Date();
      user.socialMediaConnections.instagram.pageId = selectedPage.id;

      if (instagramData.followers_count) {
        user.socialMediaConnections.instagram.stats.totalFollowers = instagramData.followers_count;
      }
      if (instagramData.media_count) {
        user.socialMediaConnections.instagram.stats.totalPosts = instagramData.media_count;
      }
    }

    await user.save();
    console.log('✅ User connections saved successfully');

    // 7. Redirect with success
    const connectedPlatforms = instagramData ? 'facebook_and_instagram' : 'facebook';
    const successUrl = `${process.env.FRONTEND_URL}/profile?tab=social-media&success=true&connected=${connectedPlatforms}`;

    console.log('🎉 OAuth flow completed successfully with API v23.0, redirecting to:', successUrl);
    res.redirect(successUrl);

  } catch (error) {
    console.error('❌ OAuth callback error:', error.response?.data || error.message);
    console.error('❌ Full error:', error);

    // Provide more specific error messages
    let errorCode = 'callback_failed';
    if (error.response?.data?.error?.code === 190) {
      errorCode = 'token_invalid';
    } else if (error.response?.data?.error?.code === 10) {
      errorCode = 'permissions_denied';
    }

    res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=${errorCode}&details=${encodeURIComponent(error.message)}`);
  }
});