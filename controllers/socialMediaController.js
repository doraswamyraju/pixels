// backend/controllers/socialMediaController.js - UPDATED FOR 2025 META GUIDELINES

import asyncHandler from 'express-async-handler';
import axios from 'axios';
import User from '../models/User.js';

// Helper function to get decrypted token
const getDecryptedToken = (user, platform) => {
    if (!user || !user.socialMediaConnections[platform]?.isConnected) {
        return null;
    }
    return user.decryptAccessToken(platform);
};

// Helper function to check if URL is accessible externally
const isExternallyAccessible = (url) => {
    // Check if URL is localhost or private IP
    return !url.includes('localhost') &&
           !url.includes('127.0.0.1') &&
           !url.includes('192.168.') &&
           !url.includes('10.0.') &&
           !url.includes('172.16.');
};

// @desc Post to Instagram
// @route POST /api/social-media/post/instagram
// @access Private
export const postToInstagram = asyncHandler(async (req, res) => {
    const { message, imageUrl, postType = 'auto' } = req.body;
    const user = await User.findById(req.user.id);

    console.log('📸 Instagram post request:', {
        message: !!message,
        imageUrl: !!imageUrl,
        postType,
        userId: req.user.id
    });

    const instagramToken = getDecryptedToken(user, 'instagram');
    const instagramAccountId = user.socialMediaConnections.instagram.accountId;

    if (!instagramToken || !instagramAccountId) {
        return res.status(400).json({
            success: false,
            message: 'Instagram account not connected'
        });
    }

    if (!imageUrl) {
        return res.status(400).json({
            success: false,
            message: 'Instagram requires an image. Text-only posts are not supported on Instagram.'
        });
    }

    try {
        console.log('📸 Creating Instagram media container...');

        if (!isExternallyAccessible(imageUrl)) {
            return res.status(400).json({
                success: false,
                message: 'Image URL must be publicly accessible. Localhost URLs are not supported for Instagram posting.',
                suggestion: 'Deploy your app to a public server or use a cloud storage service for images.'
            });
        }

        // Step 1: Create media container
        const mediaContainerResponse = await axios.post(
            `https://graph.facebook.com/v23.0/${instagramAccountId}/media`,
            null,
            {
                params: {
                    image_url: imageUrl,
                    caption: message || '',
                    access_token: instagramToken
                }
            }
        );

        const creationId = mediaContainerResponse.data.id;
        console.log('✅ Media container created:', creationId);

        // Step 2: Publish the post
        console.log('📤 Publishing Instagram post...');
        const publishResponse = await axios.post(
            `https://graph.facebook.com/v23.0/${instagramAccountId}/media_publish`,
            null,
            {
                params: {
                    creation_id: creationId,
                    access_token: instagramToken
                }
            }
        );

        const postId = publishResponse.data.id;
        console.log('🎉 Instagram post published:', postId);

        // Update user stats
        user.socialMediaConnections.instagram.stats.totalPosts += 1;
        user.socialMediaConnections.instagram.stats.lastPostDate = new Date();
        await user.save();

        res.status(200).json({
            success: true,
            message: 'Post published to Instagram successfully',
            data: {
                postId: postId,
                platform: 'instagram',
                mediaId: creationId,
                postType: 'image'
            }
        });

    } catch (error) {
        console.error('❌ Instagram post error:', error.response?.data || error.message);

        let errorMessage = 'Failed to post to Instagram';
        if (error.response?.data?.error) {
            const fbError = error.response.data.error;
            switch (fbError.code) {
                case 100:
                    errorMessage = 'Invalid image URL or image not accessible from Instagram servers';
                    break;
                case 190:
                    errorMessage = 'Instagram access token has expired. Please reconnect your account.';
                    break;
                case 10:
                    errorMessage = 'Insufficient permissions for Instagram posting';
                    break;
                case 368:
                    errorMessage = 'Instagram account cannot be used for posting at this time';
                    break;
                default:
                    errorMessage = fbError.message || errorMessage;
            }
        }

        res.status(500).json({
            success: false,
            message: errorMessage,
            error: error.response?.data?.error || error.message
        });
    }
});

// @desc Post to Facebook (with text and image options)
// @route POST /api/social-media/post/facebook
// @access Private
export const postToFacebook = asyncHandler(async (req, res) => {
    const { message, imageUrl, postType = 'auto' } = req.body;
    const user = await User.findById(req.user.id);

    console.log('📘 Facebook post request:', {
        message: !!message,
        imageUrl: !!imageUrl,
        postType,
        userId: req.user.id
    });

    const facebookToken = getDecryptedToken(user, 'facebook');
    const facebookPageId = user.socialMediaConnections.facebook.accountId;

    if (!facebookToken || !facebookPageId) {
        return res.status(400).json({
            success: false,
            message: 'Facebook account not connected'
        });
    }

    if (!message && !imageUrl) {
        return res.status(400).json({
            success: false,
            message: 'Either message or image is required for Facebook posts'
        });
    }

    try {
        let actualPostType = postType;
        let postData = { access_token: facebookToken };
        let endpoint = '';
        let postResult = null;

        // Determine post type
        if (postType === 'auto') {
            if (imageUrl && isExternallyAccessible(imageUrl)) {
                actualPostType = 'image';
            } else {
                actualPostType = 'text';
            }
        }

        console.log('📘 Determined post type:', actualPostType);

        if (actualPostType === 'image' && imageUrl) {
            try {
                console.log('🖼️ Attempting Facebook image post...');

                if (!isExternallyAccessible(imageUrl)) {
                    throw new Error('Image URL not externally accessible');
                }

                postData.url = imageUrl;
                if (message) {
                    postData.caption = message;
                }

                endpoint = `https://graph.facebook.com/v23.0/${facebookPageId}/photos`;

                const response = await axios.post(endpoint, null, { params: postData });
                postResult = {
                    id: response.data.id,
                    postType: 'image'
                };

                console.log('🎉 Facebook image post published:', postResult.id);

            } catch (imageError) {
                console.log('⚠️ Image post failed, falling back to text:', imageError.response?.data || imageError.message);

                if (message) {
                    actualPostType = 'text';
                } else {
                    throw imageError;
                }
            }
        }

        if (actualPostType === 'text' && !postResult) {
            console.log('📝 Posting text-only to Facebook...');

            if (!message) {
                throw new Error('Message is required for text posts');
            }

            postData = {
                message: message,
                access_token: facebookToken
            };

            endpoint = `https://graph.facebook.com/v23.0/${facebookPageId}/feed`;

            const response = await axios.post(endpoint, null, { params: postData });
            postResult = {
                id: response.data.id,
                postType: 'text'
            };

            console.log('🎉 Facebook text post published:', postResult.id);
        }

        if (!postResult) {
            throw new Error('Failed to create any type of post');
        }

        // Update user stats
        user.socialMediaConnections.facebook.stats.totalPosts += 1;
        user.socialMediaConnections.facebook.stats.lastPostDate = new Date();
        await user.save();

        res.status(200).json({
            success: true,
            message: `Post published to Facebook successfully as ${postResult.postType} post`,
            data: {
                postId: postResult.id,
                platform: 'facebook',
                postType: postResult.postType,
                fallbackUsed: actualPostType !== postType && postType === 'auto'
            }
        });

    } catch (error) {
        console.error('❌ Facebook post error:', error.response?.data || error.message);

        let errorMessage = 'Failed to post to Facebook';
        if (error.response?.data?.error) {
            const fbError = error.response.data.error;
            switch (fbError.code) {
                case 100:
                    errorMessage = 'Invalid post parameters or image not accessible';
                    break;
                case 190:
                    errorMessage = 'Facebook access token has expired. Please reconnect your account.';
                    break;
                case 200:
                    errorMessage = 'Insufficient permissions for Facebook posting';
                    break;
                case 324:
                    errorMessage = 'Image file issue. Trying text-only post instead.';
                    break;
                case 368:
                    errorMessage = 'Facebook page cannot be used for posting at this time';
                    break;
                default:
                    errorMessage = fbError.message || errorMessage;
            }
        }

        res.status(500).json({
            success: false,
            message: errorMessage,
            error: error.response?.data?.error || error.message,
            suggestion: imageUrl && !isExternallyAccessible(imageUrl) ?
                'Try deploying to a public server for image posting, or use text-only posts for localhost testing.' : null
        });
    }
});

// @desc Get Instagram analytics/insights - UPDATED FOR 2025 API v23.0
// @route GET /api/social-media/instagram/analytics
// @access Private
export const getInstagramAnalytics = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    const instagramToken = getDecryptedToken(user, 'instagram');
    const instagramAccountId = user.socialMediaConnections.instagram.accountId;

    if (!instagramToken || !instagramAccountId) {
        return res.status(400).json({
            success: false,
            message: 'Instagram account not connected'
        });
    }

    try {
        console.log('📊 Fetching Instagram analytics with 2025 v23.0 API...');

        // UPDATED: Use 2025 compliant metrics with proper structure
        let accountInsights = [];

        try {
            // Get basic account insights with 2025 metrics
            const metricsToFetch = [
                'reach',           // Basic reach metric
                'accounts_engaged', // Engagement metric
                'total_interactions' // Total interactions
            ];

            console.log('📊 Fetching Instagram insights for metrics:', metricsToFetch);

            // Get insights with total_value metric type (2025 format)
            const insightsResponse = await axios.get(
                `https://graph.facebook.com/v23.0/${instagramAccountId}/insights`,
                {
                    params: {
                        metric: metricsToFetch.join(','),
                        period: 'day',
                        metric_type: 'total_value',
                        access_token: instagramToken
                    }
                }
            );

            accountInsights = insightsResponse.data.data || [];
            console.log('✅ Instagram insights fetched successfully:', accountInsights.length);

            // Try to get follower count separately if account has 100+ followers
            try {
                const followerResponse = await axios.get(
                    `https://graph.facebook.com/v23.0/${instagramAccountId}/insights`,
                    {
                        params: {
                            metric: 'follows_and_unfollows',
                            period: 'day',
                            metric_type: 'total_value',
                            breakdown: 'follow_type',
                            access_token: instagramToken
                        }
                    }
                );

                if (followerResponse.data.data) {
                    accountInsights = [...accountInsights, ...followerResponse.data.data];
                }
            } catch (followerError) {
                console.log('ℹ️ Follower metrics not available (likely < 100 followers)');
            }

        } catch (insightsError) {
            console.log('⚠️ Instagram insights fetch failed:', insightsError.response?.data);

            // Common error handling for new accounts
            if (insightsError.response?.status === 400) {
                console.log('ℹ️ Limited analytics for new accounts - this is normal');
                accountInsights = []; // Empty insights for new accounts
            } else {
                throw insightsError;
            }
        }

        // Get recent media with engagement data
        console.log('📊 Fetching recent Instagram media...');
        const mediaResponse = await axios.get(
            `https://graph.facebook.com/v23.0/${instagramAccountId}/media`,
            {
                params: {
                    fields: 'id,caption,media_type,media_url,thumbnail_url,timestamp,like_count,comments_count,permalink',
                    limit: 10,
                    access_token: instagramToken
                }
            }
        );

        // Get account basic info
        console.log('📊 Fetching Instagram account info...');
        const accountInfo = await axios.get(
            `https://graph.facebook.com/v23.0/${instagramAccountId}`,
            {
                params: {
                    fields: 'followers_count,media_count,name,username,profile_picture_url',
                    access_token: instagramToken
                }
            }
        );

        console.log('✅ Instagram analytics data collected successfully');

        // Format insights to match existing frontend expectations
        const formattedInsights = accountInsights.map(insight => ({
            name: insight.name,
            period: insight.period,
            values: insight.total_value ? [{
                value: insight.total_value.value || 0,
                end_time: new Date().toISOString()
            }] : [],
            title: insight.title,
            description: insight.description
        }));

        res.status(200).json({
            success: true,
            data: {
                insights: formattedInsights,
                recentPosts: mediaResponse.data.data || [],
                accountInfo: accountInfo.data,
                accountId: instagramAccountId,
                platform: 'instagram',
                apiVersion: 'v23.0',
                note: 'Some metrics may be limited for accounts with less than 100 followers or new accounts'
            }
        });

    } catch (error) {
        console.error('❌ Instagram analytics error:', error.response?.data || error.message);

        // Provide helpful error messages for common issues
        let errorMessage = 'Failed to fetch Instagram analytics';

        if (error.response?.data?.error) {
            const fbError = error.response.data.error;
            switch (fbError.code) {
                case 190:
                    errorMessage = 'Instagram access token expired. Please reconnect your account.';
                    break;
                case 100:
                    errorMessage = 'Invalid Instagram insights request. Some metrics may not be available for your account.';
                    break;
                case 10:
                    errorMessage = 'Insufficient permissions for Instagram insights. Please reconnect with proper permissions.';
                    break;
                default:
                    errorMessage = fbError.message || errorMessage;
            }
        }

        res.status(500).json({
            success: false,
            message: errorMessage,
            error: error.response?.data?.error?.message || error.message,
            suggestion: 'Some Instagram analytics are only available for accounts with 100+ followers'
        });
    }
});

// @desc Get Facebook analytics - UPDATED FOR 2025 API v23.0
// @route GET /api/social-media/facebook/analytics
// @access Private
export const getFacebookAnalytics = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    const facebookToken = getDecryptedToken(user, 'facebook');
    const facebookPageId = user.socialMediaConnections.facebook.accountId;

    if (!facebookToken || !facebookPageId) {
        return res.status(400).json({
            success: false,
            message: 'Facebook account not connected'
        });
    }

    try {
        console.log('📊 Fetching Facebook analytics with 2025 v23.0 API...');

        // Get page insights with 2025 compliant metrics
        let pageInsights = [];

        try {
            // FIXED: Use only the most basic and universally available Facebook metrics
            const validMetrics = [
                'page_fan_adds',        // New page likes
                'page_views_total'      // Total page views
            ];

            console.log('📊 Fetching Facebook insights for metrics:', validMetrics);

            const pageInsightsResponse = await axios.get(
                `https://graph.facebook.com/v23.0/${facebookPageId}/insights`,
                {
                    params: {
                        metric: validMetrics.join(','),
                        period: 'day',
                        access_token: facebookToken
                    }
                }
            );

            pageInsights = pageInsightsResponse.data.data || [];
            console.log('✅ Facebook insights fetched successfully:', pageInsights.length);

        } catch (insightsError) {
            console.log('⚠️ Facebook insights fetch failed:', insightsError.response?.data);

            // Try even more basic metrics if the above fail
            try {
                console.log('🔄 Trying basic fan count metric...');
                const basicInsightsResponse = await axios.get(
                    `https://graph.facebook.com/v23.0/${facebookPageId}/insights`,
                    {
                        params: {
                            metric: 'page_fan_adds',
                            period: 'day',
                            access_token: facebookToken
                        }
                    }
                );
                pageInsights = basicInsightsResponse.data.data || [];
                console.log('✅ Basic Facebook insights fetched:', pageInsights.length);
            } catch (basicError) {
                console.log('ℹ️ No insights available for this page - this is normal for new pages');
                pageInsights = [];
            }
        }

        // Get recent posts
        console.log('📊 Fetching recent Facebook posts...');
        const postsResponse = await axios.get(
            `https://graph.facebook.com/v23.0/${facebookPageId}/posts`,
            {
                params: {
                    fields: 'id,message,created_time,likes.summary(true),comments.summary(true),shares,permalink_url,full_picture',
                    limit: 10,
                    access_token: facebookToken
                }
            }
        );

        // Get page basic info
        console.log('📊 Fetching Facebook page info...');
        const pageInfo = await axios.get(
            `https://graph.facebook.com/v23.0/${facebookPageId}`,
            {
                params: {
                    fields: 'name,fan_count,talking_about_count,picture,about,category',
                    access_token: facebookToken
                }
            }
        );

        console.log('✅ Facebook analytics data collected successfully');

        res.status(200).json({
            success: true,
            data: {
                insights: pageInsights,
                recentPosts: postsResponse.data.data || [],
                pageInfo: pageInfo.data,
                pageId: facebookPageId,
                platform: 'facebook',
                apiVersion: 'v23.0',
                note: 'Some metrics may be limited for new pages'
            }
        });

    } catch (error) {
        console.error('❌ Facebook analytics error:', error.response?.data || error.message);

        let errorMessage = 'Failed to fetch Facebook analytics';

        if (error.response?.data?.error) {
            const fbError = error.response.data.error;
            switch (fbError.code) {
                case 190:
                    errorMessage = 'Facebook access token expired. Please reconnect your account.';
                    break;
                case 100:
                    errorMessage = 'Invalid Facebook insights request. Some metrics may not be available for your page.';
                    break;
                case 200:
                    errorMessage = 'Insufficient permissions for Facebook insights. Please reconnect with proper permissions.';
                    break;
                default:
                    errorMessage = fbError.message || errorMessage;
            }
        }

        res.status(500).json({
            success: false,
            message: errorMessage,
            error: error.response?.data?.error?.message || error.message,
            suggestion: 'Some Facebook analytics are only available for established pages with sufficient activity'
        });
    }
});

// Keep all other existing functions unchanged...
// (getInstagramComments, replyToInstagramComment, getFacebookComments, etc.)

// @desc Get Instagram comments from a specific post
// @route GET /api/social-media/instagram/comments/:mediaId
// @access Private
export const getInstagramComments = asyncHandler(async (req, res) => {
    const { mediaId } = req.params;
    const user = await User.findById(req.user.id);
    const instagramToken = getDecryptedToken(user, 'instagram');

    if (!instagramToken) {
        return res.status(400).json({
            success: false,
            message: 'Instagram account not connected'
        });
    }

    try {
        console.log('💬 Fetching Instagram comments with replies for media:', mediaId);

        const commentsResponse = await axios.get(
            `https://graph.facebook.com/v23.0/${mediaId}/comments`,
            {
                params: {
                    fields: 'id,text,timestamp,username,replies{id,text,timestamp,username}',
                    access_token: instagramToken
                }
            }
        );

        console.log('✅ Instagram comments with replies fetched successfully');

        res.status(200).json({
            success: true,
            data: {
                comments: commentsResponse.data.data,
                mediaId: mediaId
            }
        });

    } catch (error) {
        console.error('❌ Instagram comments error:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch Instagram comments',
            error: error.response?.data?.error?.message || error.message
        });
    }
});

// @desc Reply to Instagram comment
// @route POST /api/social-media/instagram/reply
// @access Private
export const replyToInstagramComment = asyncHandler(async (req, res) => {
    const { commentId, message } = req.body;
    const user = await User.findById(req.user.id);
    const instagramToken = getDecryptedToken(user, 'instagram');

    if (!instagramToken) {
        return res.status(400).json({
            success: false,
            message: 'Instagram account not connected'
        });
    }

    if (!commentId || !message) {
        return res.status(400).json({
            success: false,
            message: 'Comment ID and message are required'
        });
    }

    try {
        console.log('💬 Replying to Instagram comment:', commentId);

        const replyResponse = await axios.post(
            `https://graph.facebook.com/v23.0/${commentId}/replies`,
            null,
            {
                params: {
                    message: message,
                    access_token: instagramToken
                }
            }
        );

        res.status(200).json({
            success: true,
            message: 'Reply posted successfully',
            data: {
                replyId: replyResponse.data.id,
                commentId: commentId
            }
        });

    } catch (error) {
        console.error('❌ Instagram reply error:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to post reply',
            error: error.response?.data?.error?.message || error.message
        });
    }
});

// @desc Get Facebook comments
// @route GET /api/social-media/facebook/comments
// @access Private
export const getFacebookComments = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    const facebookToken = getDecryptedToken(user, 'facebook');
    const facebookPageId = user.socialMediaConnections.facebook.accountId;

    if (!facebookToken || !facebookPageId) {
        return res.status(400).json({
            success: false,
            message: 'Facebook account not connected'
        });
    }

    try {
        console.log('💬 Fetching Facebook comments with replies...');

        const commentsResponse = await axios.get(
            `https://graph.facebook.com/v23.0/${facebookPageId}/feed`,
            {
                params: {
                    fields: 'id,message,created_time,comments{id,message,created_time,from,can_reply,comments{id,message,created_time,from}}',
                    limit: 20,
                    access_token: facebookToken
                }
            }
        );

        const postsWithComments = commentsResponse.data.data
            .filter(post => post.comments && post.comments.data.length > 0)
            .map(post => ({
                ...post,
                comments: {
                    data: post.comments.data.map(comment => ({
                        ...comment,
                        replies: comment.comments ? comment.comments.data : []
                    }))
                }
            }));

        console.log('✅ Facebook comments with replies fetched successfully');

        res.status(200).json({
            success: true,
            data: {
                postsWithComments: postsWithComments,
                pageId: facebookPageId
            }
        });

    } catch (error) {
        console.error('❌ Facebook comments error:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch Facebook comments',
            error: error.response?.data?.error?.message || error.message
        });
    }
});

// @desc Reply to Facebook comment
// @route POST /api/social-media/facebook/reply
// @access Private
export const replyToFacebookComment = asyncHandler(async (req, res) => {
    const { commentId, message } = req.body;
    const user = await User.findById(req.user.id);
    const facebookToken = getDecryptedToken(user, 'facebook');

    if (!facebookToken) {
        return res.status(400).json({
            success: false,
            message: 'Facebook account not connected'
        });
    }

    if (!commentId || !message) {
        return res.status(400).json({
            success: false,
            message: 'Comment ID and message are required'
        });
    }

    try {
        console.log('💬 Replying to Facebook comment:', commentId);

        const replyResponse = await axios.post(
            `https://graph.facebook.com/v23.0/${commentId}/comments`,
            null,
            {
                params: {
                    message: message,
                    access_token: facebookToken
                }
            }
        );

        res.status(200).json({
            success: true,
            message: 'Reply posted successfully',
            data: {
                replyId: replyResponse.data.id,
                commentId: commentId
            }
        });

    } catch (error) {
        console.error('❌ Facebook reply error:', error.response?.data || error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to post reply',
            error: error.response?.data?.error?.message || error.message
        });
    }
});

// @desc Get user's social media connection status
// @route GET /api/social-media/status
// @access Private
export const getSocialMediaStatus = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'User not found'
        });
    }

    const status = {
        instagram: {
            isConnected: user.socialMediaConnections.instagram.isConnected,
            accountName: user.socialMediaConnections.instagram.accountName,
            username: user.socialMediaConnections.instagram.username,
            lastConnected: user.socialMediaConnections.instagram.lastConnected,
            stats: user.socialMediaConnections.instagram.stats
        },
        facebook: {
            isConnected: user.socialMediaConnections.facebook.isConnected,
            accountName: user.socialMediaConnections.facebook.accountName,
            lastConnected: user.socialMediaConnections.facebook.lastConnected,
            stats: user.socialMediaConnections.facebook.stats
        },
        gmb: {
            isConnected: user.socialMediaConnections.gmb.isConnected,
            accountName: user.socialMediaConnections.gmb.accountName,
            lastConnected: user.socialMediaConnections.gmb.lastConnected
        }
    };

    res.status(200).json({
        success: true,
        data: status
    });
});

// @desc Disconnect a social media account
// @route POST /api/social-media/disconnect
// @access Private
export const disconnectAccount = asyncHandler(async (req, res) => {
    const { platform } = req.body;
    const userId = req.user.id;

    if (!platform || !['instagram', 'facebook', 'gmb'].includes(platform)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid platform specified'
        });
    }

    const user = await User.findById(userId);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'User not found'
        });
    }

    try {
        // Reset the connection data for the specified platform
        if (user.socialMediaConnections[platform]) {
            user.socialMediaConnections[platform].isConnected = false;
            user.socialMediaConnections[platform].accountId = null;
            user.socialMediaConnections[platform].accountName = null;
            user.socialMediaConnections[platform].accessToken = null;
            user.socialMediaConnections[platform].lastConnected = null;

            // Platform-specific cleanup
            if (platform === 'instagram') {
                user.socialMediaConnections.instagram.username = null;
                user.socialMediaConnections.instagram.pageId = null;
                user.socialMediaConnections.instagram.stats = {
                    totalPosts: 0,
                    totalEngagement: 0,
                    lastPostDate: null,
                    totalFollowers: 0
                };
            }

            if (platform === 'facebook') {
                user.socialMediaConnections.facebook.stats = {
                    totalPosts: 0,
                    totalEngagement: 0,
                    lastPostDate: null
                };
            }
        }

        await user.save();
        console.log(`✅ ${platform} account disconnected for user:`, userId);

        res.status(200).json({
            success: true,
            message: `${platform.charAt(0).toUpperCase() + platform.slice(1)} account disconnected successfully`
        });

    } catch (error) {
        console.error(`❌ Error disconnecting ${platform}:`, error);
        res.status(500).json({
            success: false,
            message: `Failed to disconnect ${platform} account`,
            error: error.message
        });
    }
});

// @desc Test social media connections
// @route GET /api/social-media/test-connections
// @access Private
export const testConnections = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'User not found'
        });
    }

    const results = {
        instagram: { connected: false, error: null },
        facebook: { connected: false, error: null }
    };

    // Test Instagram connection
    if (user.socialMediaConnections.instagram.isConnected) {
        try {
            const instagramToken = getDecryptedToken(user, 'instagram');
            const instagramAccountId = user.socialMediaConnections.instagram.accountId;

            if (instagramToken && instagramAccountId) {
                const testResponse = await axios.get(
                    `https://graph.facebook.com/v23.0/${instagramAccountId}`,
                    {
                        params: {
                            fields: 'id,username',
                            access_token: instagramToken
                        }
                    }
                );
                results.instagram.connected = true;
                results.instagram.data = testResponse.data;
            }
        } catch (error) {
            results.instagram.error = error.response?.data?.error?.message || error.message;
        }
    }

    // Test Facebook connection
    if (user.socialMediaConnections.facebook.isConnected) {
        try {
            const facebookToken = getDecryptedToken(user, 'facebook');
            const facebookPageId = user.socialMediaConnections.facebook.accountId;

            if (facebookToken && facebookPageId) {
                const testResponse = await axios.get(
                    `https://graph.facebook.com/v23.0/${facebookPageId}`,
                    {
                        params: {
                            fields: 'id,name',
                            access_token: facebookToken
                        }
                    }
                );
                results.facebook.connected = true;
                results.facebook.data = testResponse.data;
            }
        } catch (error) {
            results.facebook.error = error.response?.data?.error?.message || error.message;
        }
    }

    res.status(200).json({
        success: true,
        data: results,
        apiVersion: 'v23.0'
    });
});