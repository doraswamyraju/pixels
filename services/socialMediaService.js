// backend/services/socialMediaService.js - ENHANCED ERROR HANDLING
import axios from 'axios';

// Helper function to get decrypted token
const getDecryptedToken = (user, platform) => {
  if (!user || !user.socialMediaConnections[platform]?.isConnected) {
    return null;
  }
  return user.decryptAccessToken(platform);
};

export const postToFacebook = async (user, message, imageUrl) => {
  const facebookToken = getDecryptedToken(user, 'facebook');
  const facebookPageId = user.socialMediaConnections.facebook.accountId;

  console.log('📘 Starting Facebook post...', {
    hasToken: !!facebookToken,
    hasPageId: !!facebookPageId,
    hasImage: !!imageUrl,
    tokenPreview: facebookToken ? facebookToken.substring(0, 20) + '...' : 'none'
  });

  if (!facebookToken || !facebookPageId) {
    throw new Error('Facebook account not connected or missing credentials');
  }

  if (!message && !imageUrl) {
    throw new Error('Either message or image is required for Facebook posts');
  }

  try {
    let postData = { access_token: facebookToken };
    let endpoint = '';

    if (imageUrl) {
      // Image post
      console.log('📷 Posting image to Facebook...');
      postData.url = imageUrl;
      if (message) {
        postData.caption = message;
      }
      endpoint = `https://graph.facebook.com/v18.0/${facebookPageId}/photos`;
    } else {
      // Text-only post
      console.log('📝 Posting text to Facebook...');
      postData.message = message;
      endpoint = `https://graph.facebook.com/v18.0/${facebookPageId}/feed`;
    }

    console.log('📤 Facebook API call:', {
      endpoint,
      hasMessage: !!message,
      hasImage: !!imageUrl,
      pageId: facebookPageId
    });

    const response = await axios.post(endpoint, null, {
      params: postData,
      timeout: 30000 // 30 second timeout
    });

    const postId = response.data.id;
    console.log('✅ Facebook post published successfully:', postId);

    return {
      success: true,
      postId: postId,
      platform: 'facebook',
      postType: imageUrl ? 'image' : 'text'
    };

  } catch (error) {
    console.error('❌ Facebook post error details:', {
      message: error.message,
      response: error.response?.data,
      status: error.response?.status,
      config: {
        url: error.config?.url,
        method: error.config?.method,
        timeout: error.config?.timeout
      }
    });

    // Enhanced error handling
    if (error.response?.data?.error) {
      const fbError = error.response.data.error;
      let errorMessage = fbError.message || 'Facebook API error';

      // Specific error handling
      switch (fbError.code) {
        case 190:
          errorMessage = 'Facebook access token expired. Please reconnect your account.';
          break;
        case 200:
          errorMessage = 'Insufficient permissions for Facebook posting';
          break;
        case 100:
          errorMessage = 'Invalid Facebook API request parameters';
          break;
        case 368:
          errorMessage = 'Facebook page cannot be used for posting at this time';
          break;
        case 1:
          errorMessage = 'Facebook API temporarily unavailable';
          break;
        default:
          errorMessage = `Facebook error (${fbError.code}): ${fbError.message}`;
      }

      throw new Error(errorMessage);
    } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      throw new Error('Network error: Cannot connect to Facebook servers');
    } else if (error.code === 'ECONNABORTED') {
      throw new Error('Facebook posting timeout - please try again');
    } else {
      throw new Error(`Facebook posting failed: ${error.message}`);
    }
  }
};

export const postToInstagram = async (user, message, imageUrl) => {
  const instagramToken = getDecryptedToken(user, 'instagram');
  const instagramAccountId = user.socialMediaConnections.instagram.accountId;

  console.log('📸 Starting Instagram post...', {
    hasToken: !!instagramToken,
    hasAccountId: !!instagramAccountId,
    hasImage: !!imageUrl,
    tokenPreview: instagramToken ? instagramToken.substring(0, 20) + '...' : 'none'
  });

  if (!instagramToken || !instagramAccountId) {
    throw new Error('Instagram account not connected or missing credentials');
  }

  if (!imageUrl) {
    throw new Error('Instagram requires an image. Text-only posts are not supported.');
  }

  try {
    console.log('📸 Step 1: Creating Instagram media container...');

    // Step 1: Create media container
    const mediaContainerResponse = await axios.post(
      `https://graph.facebook.com/v18.0/${instagramAccountId}/media`,
      null,
      {
        params: {
          image_url: imageUrl,
          caption: message || '',
          access_token: instagramToken
        },
        timeout: 30000
      }
    );

    const creationId = mediaContainerResponse.data.id;
   console.log('✅ Instagram media container created:', creationId);

   // Step 2: Publish the post
   console.log('📸 Step 2: Publishing Instagram post...');
   const publishResponse = await axios.post(
     `https://graph.facebook.com/v18.0/${instagramAccountId}/media_publish`,
     null,
     {
       params: {
         creation_id: creationId,
         access_token: instagramToken
       },
       timeout: 30000
     }
   );

   const postId = publishResponse.data.id;
   console.log('✅ Instagram post published successfully:', postId);

   return {
     success: true,
     postId: postId,
     platform: 'instagram',
     mediaId: creationId
   };

 } catch (error) {
   console.error('❌ Instagram post error details:', {
     message: error.message,
     response: error.response?.data,
     status: error.response?.status,
     step: error.config?.url?.includes('/media_publish') ? 'publish' : 'create_container'
   });

   // Enhanced error handling for Instagram
   if (error.response?.data?.error) {
     const fbError = error.response.data.error;
     let errorMessage = fbError.message || 'Instagram API error';

     switch (fbError.code) {
       case 100:
         errorMessage = 'Invalid image URL or image not accessible from Instagram servers';
         break;
       case 190:
         errorMessage = 'Instagram access token expired. Please reconnect your account.';
         break;
       case 10:
         errorMessage = 'Insufficient permissions for Instagram posting';
         break;
       case 368:
         errorMessage = 'Instagram account cannot be used for posting at this time';
         break;
       case 9007:
         errorMessage = 'Instagram media upload failed - image may be too large or invalid format';
         break;
       default:
         errorMessage = `Instagram error (${fbError.code}): ${fbError.message}`;
     }

     throw new Error(errorMessage);
   } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
     throw new Error('Network error: Cannot connect to Instagram servers');
   } else if (error.code === 'ECONNABORTED') {
     throw new Error('Instagram posting timeout - please try again');
   } else {
     throw new Error(`Instagram posting failed: ${error.message}`);
   }
 }
};