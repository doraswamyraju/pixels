// backend/utils/oauthHelpers.js
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

/**
 * Generate a secure state token for OAuth
 */
export const generateStateToken = (userId, platform) => {
  const payload = {
    userId,
    platform,
    timestamp: Date.now(),
    nonce: crypto.randomBytes(16).toString('hex')
  };

  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
};

/**
 * Verify and decode state token
 */
export const verifyStateToken = (token) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check if token is not too old (1 hour max)
    if (Date.now() - decoded.timestamp > 60 * 60 * 1000) {
      throw new Error('State token expired');
    }

    return {
      userId: decoded.userId,
      platform: decoded.platform
    };
  } catch (error) {
    throw new Error('Invalid state token');
  }
};

/**
 * Encrypt sensitive data
 */
export const encryptData = (data) => {
  const algorithm = 'aes-256-gcm';
  const secretKey = Buffer.from(process.env.SOCIAL_MEDIA_ENCRYPTION_KEY, 'hex');
  const iv = crypto.randomBytes(16);

  const cipher = crypto.createCipher(algorithm, secretKey);
  let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return {
    encryptedData: encrypted,
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex')
  };
};

/**
 * Decrypt sensitive data
 */
export const decryptData = (encryptedObj) => {
  const algorithm = 'aes-256-gcm';
  const secretKey = Buffer.from(process.env.SOCIAL_MEDIA_ENCRYPTION_KEY, 'hex');

  const decipher = crypto.createDecipher(algorithm, secretKey);
  decipher.setAuthTag(Buffer.from(encryptedObj.authTag, 'hex'));

  let decrypted = decipher.update(encryptedObj.encryptedData, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return JSON.parse(decrypted);
};