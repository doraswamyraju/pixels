// backend/models/SocialMediaAccount.js

import mongoose from 'mongoose';
import crypto from 'crypto';

const socialMediaAccountSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  platform: { type: String, enum: ['instagram', 'facebook', 'gmb'], required: true },
  accountId: String,
  accountName: String,
  accessToken: { type: String, required: true },
  refreshToken: String,
  tokenExpiresAt: Date,
  permissions: [String],
  accountType: String,
  isActive: { type: Boolean, default: true },
  lastSyncAt: Date,
  instagramData: {
    username: String,
    name: String,
    profilePicture: String,
    followersCount: Number,
    mediaCount: Number,
    accountType: String,
    pageId: String,
    pageName: String,
    pageAccessToken: String
  },
  createdAt: { type: Date, default: Date.now }
});

// Encryption config
const algorithm = 'aes-256-cbc';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY
  ? Buffer.from(process.env.ENCRYPTION_KEY, 'hex')
  : Buffer.from('a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456', 'hex'); // 32 bytes hex key
const IV_LENGTH = 16;

// Encrypt access tokens before saving
socialMediaAccountSchema.pre('save', function (next) {
  try {
    if (this.isModified('accessToken') && this.accessToken) {
      const iv = crypto.randomBytes(IV_LENGTH);
      const cipher = crypto.createCipheriv(algorithm, ENCRYPTION_KEY, iv);
      let encrypted = cipher.update(this.accessToken, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      this.accessToken = iv.toString('hex') + ':' + encrypted;
    }
    if (this.isModified('instagramData.pageAccessToken') && this.instagramData?.pageAccessToken) {
      const iv = crypto.randomBytes(IV_LENGTH);
      const cipher = crypto.createCipheriv(algorithm, ENCRYPTION_KEY, iv);
      let encrypted = cipher.update(this.instagramData.pageAccessToken, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      this.instagramData.pageAccessToken = iv.toString('hex') + ':' + encrypted;
    }
    next();
  } catch (error) {
    console.error('Token encryption error:', error);
    next(error);
  }
});

// Decrypt access token method
socialMediaAccountSchema.methods.decryptAccessToken = function () {
  if (!this.accessToken) return null;
  try {
    const textParts = this.accessToken.split(':');
    if (textParts.length !== 2) return this.accessToken;
    const iv = Buffer.from(textParts[0], 'hex');
    const encryptedText = textParts[1];
    const decipher = crypto.createDecipheriv(algorithm, ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Token decryption error:', error);
    return null;
  }
};

// Decrypt Instagram page access token method
socialMediaAccountSchema.methods.decryptPageAccessToken = function () {
  if (!this.instagramData?.pageAccessToken) return null;
  try {
    const textParts = this.instagramData.pageAccessToken.split(':');
    if (textParts.length !== 2) return this.instagramData.pageAccessToken;
    const iv = Buffer.from(textParts[0], 'hex');
    const encryptedText = textParts[1];
    const decipher = crypto.createDecipheriv(algorithm, ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Page token decryption error:', error);
    return null;
  }
};

socialMediaAccountSchema.index({ userId: 1, platform: 1, accountId: 1 }, { unique: true });

export default mongoose.model('SocialMediaAccount', socialMediaAccountSchema);
