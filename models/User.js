// backend/models/User.js

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const algorithm = 'aes-256-cbc';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY
  ? Buffer.from(process.env.ENCRYPTION_KEY, 'hex')
  : Buffer.from('a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456', 'hex');
const IV_LENGTH = 16;

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  profileImage: { type: String },
  userType: { type: String, enum: ['personal', 'business'], required: true },
  businessCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
  companyName: String,
  designation: String,
  companyLogo: String,
  companyAddress: String,
  passwordResetToken: String,
  passwordResetExpires: Date,
  createdAt: { type: Date, default: Date.now },
  isPaid: { type: Boolean, default: false },
  subscriptionStartDate: Date,
  subscriptionEndDate: Date,

  // NEW: Track if user has used free trial
  hasUsedFreeTrial: { type: Boolean, default: false },

  lastPaymentDetails: {
    paymentId: String,
    orderId: String,
    method: String,
    amount: Number,
    currency: String,
    status: String,
    capturedAt: Date,
    planType: String,
  },
  // Social Media Account Connections & Stats
  socialMediaConnections: {
    instagram: {
      isConnected: { type: Boolean, default: false },
      accountId: String,
      accountName: String,
      accessToken: String, // Store the encrypted long-lived Page token here
      pageId: String,
      username: String,
      lastConnected: Date,
      stats: {
        totalPosts: { type: Number, default: 0 },
        totalEngagement: { type: Number, default: 0 },
        lastPostDate: Date,
        totalFollowers: { type: Number, default: 0 }
      }
    },
    facebook: {
      isConnected: { type: Boolean, default: false },
      accountId: String, // This is the Page ID
      accountName: String,
      accessToken: String, // Store the encrypted long-lived Page token here
      lastConnected: Date,
      stats: {
        totalPosts: { type: Number, default: 0 },
        totalEngagement: { type: Number, default: 0 },
        lastPostDate: Date
      }
    },
    gmb: {
      isConnected: { type: Boolean, default: false },
      accountId: String,
      accountName: String,
      lastConnected: Date
    }
  },
  aboutUsShort: String,
  websiteUrl: String,
  subdomain: { type: String, unique: true, sparse: true },
  websiteDesigns: {
    type: Object,
    default: {
      design1: {
        theme: 'default',
        isActive: false,
        header: {
          isVisible: true,
          logo: 'https://placehold.co/150x50/000000/FFFFFF?text=Logo1',
          menuItems: ['Home', 'About', 'Services', 'Contact']
        },
        hero: {
          isVisible: true,
          heading: 'Welcome to Our Awesome Website!',
          subheading: 'We provide the best solutions for your business.',
          buttonText: 'Learn More',
          backgroundImage: 'https://placehold.co/1200x400/336699/FFFFFF?text=Hero+Background'
       },
       aboutUs: {
         isVisible: true,
         heading: 'About Us',
         content: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.'
       },
       testimonials: {
         isVisible: true,
         heading: 'What Our Clients Say',
         items: [
           { quote: '"This is an amazing service! Highly recommend."', author: 'Client One' },
           { quote: '"Absolutely transformed our business. Fantastic!"', author: 'Client Two' },
           { quote: '"Professional and efficient. Great experience."', author: 'Client Three' },
         ]
       },
       productsServices: {
         isVisible: true,
         heading: 'Our Products & Services',
         items: [
           { name: 'Service A', description: 'Detailed description of service A.', image: 'https://placehold.co/400x300/e0e0e0/000000?text=Service+A' },
           { name: 'Product B', description: 'Detailed description of product B.', image: 'https://placehold.co/400x300/e0e0e0/000000?text=Product+B' },
           { name: 'Solution C', description: 'Detailed description of solution C.', image: 'https://placehold.co/400x300/e0e0e0/000000?text=Solution+C' },
         ]
       },
       contactForm: {
         isVisible: true,
         heading: 'Get In Touch',
         buttonText: 'Send Message'
       },
       footer: {
         isVisible: true,
         copyright: '© 2023 Your Company. All rights reserved.',
         socialLinks: [
           { icon: 'fab fa-facebook', url: '#' },
           { icon: 'fab fa-twitter', url: '#' },
           { icon: 'fab fa-linkedin', url: '#' },
         ]
       }
     },
     design2: {
       theme: 'purple',
       isActive: false,
       header: {
         isVisible: true,
         logo: 'https://placehold.co/150x50/800080/FFFFFF?text=Logo2',
         menuItems: ['Home', 'Features', 'Pricing', 'Contact']
       },
       hero: {
         isVisible: true,
         heading: 'Innovate Your Business',
         subheading: 'Cutting-edge solutions for modern enterprises.',
         buttonText: 'Get Started',
         backgroundImage: 'https://placehold.co/1200x400/8A2BE2/FFFFFF?text=Purple+Hero'
       },
       aboutUs: {
         isVisible: true,
         heading: 'Our Mission',
         content: 'We are dedicated to empowering businesses with innovative digital tools and strategies.'
       },
       testimonials: {
         isVisible: true,
         heading: 'Success Stories',
         items: [
           { quote: '"A true partner in our growth. Exceptional results!"', author: 'CEO, TechCorp' },
           { quote: '"Seamless integration and incredible support."', author: 'Founder, InnovateX' },
         ]
       },
       productsServices: {
         isVisible: true,
         heading: 'Our Offerings',
         items: [
           { name: 'Web Development', description: 'Custom web solutions.', image: 'https://placehold.co/400x300/9370DB/FFFFFF?text=Web+Dev' },
           { name: 'Digital Marketing', description: 'Boost your online presence.', image: 'https://placehold.co/400x300/BA55D3/FFFFFF?text=Digital+Marketing' },
         ]
       },
       contactForm: {
         isVisible: true,
         heading: 'Reach Out',
         buttonText: 'Submit Inquiry'
       },
       footer: {
         isVisible: true,
         copyright: '© 2023 Innovate Solutions. All rights reserved.',
         socialLinks: [
           { icon: 'fab fa-instagram', url: '#' },
           { icon: 'fab fa-youtube', url: '#' },
         ]
       }
     }
   }
 }
});

// Password comparison method
userSchema.methods.correctPassword = async function(candidatePassword, userPassword) {
 const actualPassword = userPassword || this.password;
 if (!actualPassword) return false;
 return await bcrypt.compare(candidatePassword, actualPassword);
};

userSchema.pre('save', async function(next) {
 if (this.isModified('password')) {
   try {
     const salt = await bcrypt.genSalt(10);
     this.password = await bcrypt.hash(this.password, salt);
   } catch (error) {
     return next(error);
   }
 }

 // Encryption for access tokens
 const encryptToken = (token) => {
   if (!token) return token;
   const iv = crypto.randomBytes(IV_LENGTH);
   const cipher = crypto.createCipheriv(algorithm, ENCRYPTION_KEY, iv);
   let encrypted = cipher.update(token, 'utf8', 'hex');
   encrypted += cipher.final('hex');
   return iv.toString('hex') + ':' + encrypted;
 };

 if (this.isModified('socialMediaConnections.facebook.accessToken') && this.socialMediaConnections.facebook.accessToken) {
   this.socialMediaConnections.facebook.accessToken = encryptToken(this.socialMediaConnections.facebook.accessToken);
 }
 if (this.isModified('socialMediaConnections.instagram.accessToken') && this.socialMediaConnections.instagram.accessToken) {
   this.socialMediaConnections.instagram.accessToken = encryptToken(this.socialMediaConnections.instagram.accessToken);
 }

 next();
});

// Decrypt access token method
userSchema.methods.decryptAccessToken = function(platform) {
 const encryptedToken = this.socialMediaConnections[platform]?.accessToken;
 if (!encryptedToken) return null;
 try {
   const textParts = encryptedToken.split(':');
   if (textParts.length !== 2) return encryptedToken;
   const iv = Buffer.from(textParts[0], 'hex');
   const encryptedText = textParts[1];
   const decipher = crypto.createDecipheriv(algorithm, ENCRYPTION_KEY, iv);
   let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
   decrypted += decipher.final('utf8');
   return decrypted;
 } catch (error) {
   console.error(`Token decryption error for ${platform}:`, error);
   return null;
 }
};


// Method to generate password reset token
userSchema.methods.createPasswordResetToken = function() {
 const resetToken = crypto.randomBytes(32).toString('hex');
 this.passwordResetToken = crypto
   .createHash('sha256')
   .update(resetToken)
   .digest('hex');
 this.passwordResetExpires = Date.now() + 10 * 60 * 1000;
 return resetToken;
};



const User = mongoose.model('User', userSchema);
export default User;