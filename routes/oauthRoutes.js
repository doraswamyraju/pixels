// backend/routes/oauthRoutes.js - FIXED VERSION WITH PROPER USER AUTHENTICATION

import express from 'express';
import passport from 'passport';
import { Strategy as FacebookStrategy } from 'passport-facebook';
import axios from 'axios';
import User from '../models/User.js';
import asyncHandler from 'express-async-handler';
import jwt from 'jsonwebtoken';

const router = express.Router();

// Initialize OAuth strategies
const initializeOAuthStrategies = () => {
    if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
        console.log('✅ Initializing Facebook OAuth strategy with correct 2025 permissions');

        passport.use('facebook', new FacebookStrategy({
            clientID: process.env.FACEBOOK_APP_ID,
            clientSecret: process.env.FACEBOOK_APP_SECRET,
            callbackURL: `${process.env.API_BASE_URL || 'http://localhost:5000'}/auth/facebook/callback`,
            scope: [
                'public_profile',
                'pages_show_list',
                'pages_manage_posts',
                'pages_read_engagement',
                'pages_manage_engagement',
                'pages_read_user_content',
                'instagram_basic',
                'instagram_content_publish',
                'instagram_manage_comments',
                'instagram_manage_insights',
            ],
            profileFields: ['id', 'displayName', 'photos', 'email'],
            passReqToCallback: true
        }, async (req, accessToken, refreshToken, profile, done) => {
            try {
                // Return the necessary data to the next handler
                return done(null, { accessToken, profile, state: req.query.state });
            } catch (error) {
                console.error('❌ Facebook OAuth error:', error);
                return done(error, null);
            }
        }));
    } else {
        console.log('⚠️ Facebook OAuth credentials not configured');
    }

    // Passport serialization
    passport.serializeUser((user, done) => {
        done(null, user);
    });

    passport.deserializeUser((user, done) => {
        done(null, user);
    });
};

initializeOAuthStrategies();

// OAuth initiation routes - MODIFIED TO ACCEPT USER TOKEN
router.get('/auth/facebook', (req, res, next) => {
    const { token } = req.query;

    if (!token) {
        return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_token`);
    }

    // Store the token in the state parameter to retrieve it later
    passport.authenticate('facebook', {
        state: token,
        scope: [
            'public_profile',
            'pages_show_list',
            'pages_manage_posts',
            'pages_read_engagement',
            'pages_manage_engagement',
            'pages_read_user_content',
            'instagram_basic',
            'instagram_content_publish',
            'instagram_manage_comments',
            'instagram_manage_insights',
        ]
    })(req, res, next);
});

// OAuth callback route - FIXED TO USE STATE PARAMETER
router.get('/auth/facebook/callback',
    passport.authenticate('facebook', {
        session: false,
        failureRedirect: `${process.env.FRONTEND_URL}/profile?tab=social-media&error=facebook_failed`
    }),
    asyncHandler(async (req, res) => {
        const { accessToken, profile, state } = req.user;

        if (!state) {
            return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_user_token`);
        }

        try {
            // Verify the JWT token from state parameter
            const decoded = jwt.verify(state, process.env.JWT_SECRET);

            // Find the user using the decoded token
            const user = await User.findById(decoded.id);

            if (!user) {
                return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=user_not_found`);
            }

            console.log('✅ User found:', user.email);

            const shortLivedToken = accessToken;

            if (!shortLivedToken) {
                return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_fb_token`);
            }

            // 1. Exchange short-lived token for long-lived user token
            const longLivedTokenResponse = await axios.get('https://graph.facebook.com/v18.0/oauth/access_token', {
                params: {
                    grant_type: 'fb_exchange_token',
                    client_id: process.env.FACEBOOK_APP_ID,
                    client_secret: process.env.FACEBOOK_APP_SECRET,
                    fb_exchange_token: shortLivedToken
                }
            });
            const longLivedUserToken = longLivedTokenResponse.data.access_token;
            console.log('✅ Long-lived user token obtained.');

            // 2. Get user's Facebook Pages
            const pagesResponse = await axios.get(`https://graph.facebook.com/v18.0/me/accounts`, {
                params: { access_token: longLivedUserToken }
            });
            const pages = pagesResponse.data.data;

            if (!pages || pages.length === 0) {
                return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=no_pages`);
            }

            // Find page with Instagram or use the first one
            const pageWithInstagram = pages.find(p => p.instagram_business_account);
            const selectedPage = pageWithInstagram || pages[0];

            console.log('✅ Selected page:', selectedPage.name);

            // 3. Get long-lived Page token
            const longLivedPageTokenResponse = await axios.get(`https://graph.facebook.com/v18.0/${selectedPage.id}`, {
                params: {
                    fields: 'access_token',
                    access_token: longLivedUserToken
                }
            });
            const longLivedPageToken = longLivedPageTokenResponse.data.access_token;
            console.log('✅ Long-lived Page token obtained.');

            // 4. Get Instagram Business Account info (if linked)
            let instagramData = null;
            if (pageWithInstagram) {
                try {
                    const instagramAccountId = pageWithInstagram.instagram_business_account.id;
                    const instagramResponse = await axios.get(`https://graph.facebook.com/v18.0/${instagramAccountId}`, {
                        params: {
                            access_token: longLivedPageToken,
                            fields: 'id,username,name,followers_count,profile_picture_url'
                        }
                    });
                    instagramData = instagramResponse.data;
                    console.log('✅ Instagram account details fetched:', instagramData.username);
                } catch (instagramError) {
                    console.log('⚠️ Instagram data fetch failed:', instagramError.response?.data);
                    // Continue without Instagram data
                }
            }

            // 5. Save Facebook connection data
            user.socialMediaConnections.facebook.isConnected = true;
            user.socialMediaConnections.facebook.accountId = selectedPage.id;
            user.socialMediaConnections.facebook.accountName = selectedPage.name;
            user.socialMediaConnections.facebook.accessToken = longLivedPageToken;
            user.socialMediaConnections.facebook.lastConnected = new Date();

            // 6. Save Instagram connection data (if available)
            if (instagramData) {
                user.socialMediaConnections.instagram.isConnected = true;
                user.socialMediaConnections.instagram.accountId = instagramData.id;
                user.socialMediaConnections.instagram.accountName = instagramData.name;
                user.socialMediaConnections.instagram.username = instagramData.username;
                user.socialMediaConnections.instagram.accessToken = longLivedPageToken;
                user.socialMediaConnections.instagram.lastConnected = new Date();
                user.socialMediaConnections.instagram.pageId = selectedPage.id;

                if (instagramData.followers_count) {
                    user.socialMediaConnections.instagram.stats.totalFollowers = instagramData.followers_count;
                }
            }

            await user.save();
            console.log('💾 User social media connections updated successfully');

            // Redirect back to the frontend with success status
            const connectedPlatforms = instagramData ? 'facebook_and_instagram' : 'facebook';
            res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&success=true&connected=${connectedPlatforms}`);

        } catch (error) {
            console.error('❌ OAuth callback error:', error.response?.data || error.message);

            if (error.name === 'JsonWebTokenError') {
                return res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=invalid_token`);
            }

            res.redirect(`${process.env.FRONTEND_URL}/profile?tab=social-media&error=callback_failed`);
        }
    })
);

// Test route to check OAuth configuration
router.get('/auth/test', (req, res) => {
    res.json({
        status: 'OAuth routes configured',
        facebook: {
            app_id: process.env.FACEBOOK_APP_ID ? 'configured' : 'missing',
            app_secret: process.env.FACEBOOK_APP_SECRET ? 'configured' : 'missing',
            callback_url: `${process.env.API_BASE_URL || 'http://localhost:5000'}/auth/facebook/callback`
        },
        frontend_url: process.env.FRONTEND_URL || 'http://localhost:5173',
        test_url: `${process.env.API_BASE_URL || 'http://localhost:5000'}/auth/facebook?token=YOUR_JWT_TOKEN_HERE`
    });
});

export default router;