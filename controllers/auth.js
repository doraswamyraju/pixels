// backend/controllers/auth.js - COMPLETE UPDATED FILE
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import User from '../models/User.js';
import asyncHandler from 'express-async-handler';
import nodemailer from 'nodemailer';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

console.log('Nodemailer config values:');
console.log('EMAIL_HOST:', process.env.EMAIL_HOST);
console.log('EMAIL_PORT:', process.env.EMAIL_PORT);
console.log('EMAIL_SECURE:', process.env.EMAIL_SECURE);
console.log('EMAIL_USERNAME:', process.env.EMAIL_USERNAME);
console.log('EMAIL_PASSWORD (first few chars):', process.env.EMAIL_PASSWORD ? process.env.EMAIL_PASSWORD.substring(0, 5) + '...' : 'undefined');
console.log('EMAIL_FROM:', process.env.EMAIL_FROM);
console.log('FRONTEND_URL:', process.env.FRONTEND_URL);

const sendEmail = async (options) => {
  const transporter = nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USERNAME,
      pass: process.env.EMAIL_PASSWORD,
    },
  });

  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to: options.email,
    subject: options.subject,
    html: options.message,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent successfully via Nodemailer!');
    console.log('Message ID:', info.messageId);
  } catch (error) {
    console.error('Error sending mail via transporter:', error);
    throw error;
  }
};

// Helper function to generate WhatsApp link
const generateWhatsAppLink = (phoneNumber) => {
  if (!phoneNumber) return '';
  const cleanNumber = phoneNumber.replace(/\D/g, '');
  const finalNumber = cleanNumber.startsWith('91') ? cleanNumber : `91${cleanNumber}`;
  return `https://wa.me/${finalNumber}`;
};

// Website image upload configuration
const websiteImageStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = 'uploads/websites';
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `website-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

export const uploadWebsiteImage = multer({
  storage: websiteImageStorage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

/**
 * @desc Upload website image
 * @route POST /api/auth/upload-website-image
 * @access Private
 */
export const uploadWebsiteImageHandler = asyncHandler(async (req, res) => {
  console.log('Upload website image handler called');
  console.log('User:', req.user);
  console.log('File:', req.file);

  if (!req.user || req.user.userType === 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No image file provided'
    });
  }

  try {
    const imageUrl = `/uploads/websites/${req.file.filename}`;
    console.log('Image uploaded successfully:', imageUrl);

    res.status(200).json({
      success: true,
      imageUrl: imageUrl,
      message: 'Image uploaded successfully'
    });
  } catch (error) {
    console.error('Website image upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload image',
      error: error.message
    });
  }
});

/**
 * @desc Update website data only
 * @route PUT /api/auth/update-website
 * @access Private
 */
export const updateWebsiteData = asyncHandler(async (req, res) => {
  console.log('Update website data handler called');
  console.log('User:', req.user);
  console.log('Request body:', JSON.stringify(req.body, null, 2));

  if (!req.user || req.user.userType === 'admin') {
    return res.status(403).json({
      status: 'fail',
      message: 'Not authorized'
    });
  }

  try {
    let { websiteDesigns } = req.body;

    if (!websiteDesigns) {
      return res.status(400).json({
        status: 'fail',
        message: 'Website designs data is required'
      });
    }

    // Parse if it's a string
    if (typeof websiteDesigns === 'string') {
      try {
        websiteDesigns = JSON.parse(websiteDesigns);
      } catch (parseError) {
        console.error('JSON parse error:', parseError);
        return res.status(400).json({
          status: 'fail',
          message: 'Invalid website designs data format'
        });
      }
    }

    console.log('Updating website designs for user:', req.user.id);
    console.log('Parsed website designs:', JSON.stringify(websiteDesigns, null, 2));

    // Validate the structure
    if (typeof websiteDesigns !== 'object' || websiteDesigns === null) {
      return res.status(400).json({
        status: 'fail',
        message: 'Website designs must be an object'
      });
    }

    // Get current user to preserve existing data
    const currentUser = await User.findById(req.user.id);
    if (!currentUser) {
      return res.status(404).json({
        status: 'fail',
        message: 'User not found'
      });
    }

    // Merge with existing website designs, ensuring isActive is preserved
    const currentWebsiteDesigns = currentUser.websiteDesigns || {};
    const updatedWebsiteDesigns = {
      ...currentWebsiteDesigns,
      ...websiteDesigns
    };

    console.log('Final website designs to save:', JSON.stringify(updatedWebsiteDesigns, null, 2));

    // Update user with new website designs using findOneAndUpdate for better control
    const user = await User.findOneAndUpdate(
      { _id: req.user.id },
      {
        websiteDesigns: updatedWebsiteDesigns,
        updatedAt: new Date()
      },
      {
        new: true,
        runValidators: false,
        useFindAndModify: false
      }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        status: 'fail',
        message: 'User not found after update'
      });
    }

    console.log('Website designs updated successfully for user:', user._id);
    console.log('Updated user websiteDesigns:', JSON.stringify(user.websiteDesigns, null, 2));

    res.status(200).json({
      status: 'success',
      data: user,
      message: 'Website data updated successfully'
    });

  } catch (error) {
    console.error('Website data update error:', error);
    res.status(500).json({
      status: 'fail',
      message: 'Failed to update website data',
      error: error.message
    });
  }
});

/**
 * @desc Register a new user (personal or business) - PENDING PAYMENT
 * @route POST /api/auth/register
 * @access Public
 */
export const register = async (req, res) => {
  try {
    const {
      fullName, email, phone, password, userType,
      businessCategoryId, companyName, designation, companyAddress,
      whatsapp, facebook, x, quora, instagram, linkedin, youtube, telegram, googleplus, pinterest
    } = req.body;

    const profileImage = req.files?.profileImage?.[0]?.path;
    const companyLogo = req.files?.companyLogo?.[0]?.path;

    const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
    if (existingUser) {
      if (!existingUser.isPaid) {
        const tempToken = jwt.sign(
          { id: existingUser._id, email: existingUser.email, userType: existingUser.userType, isPaid: existingUser.isPaid },
          process.env.JWT_SECRET,
          { expiresIn: '15m' }
        );

        return res.status(409).json({
          status: 'fail',
          message: 'User with that email or phone already registered, but payment is pending. Please complete payment.',
          userId: existingUser._id,
          email: existingUser.email,
          fullName: existingUser.fullName,
          tempToken
        });
      }
      return res.status(409).json({ status: 'fail', message: 'User with that email or phone already exists and is active.' });
    }

    // Generate WhatsApp link if number is provided
    const whatsappLink = whatsapp ? generateWhatsAppLink(whatsapp) : undefined;

    // Create user with isPaid: false initially
    const user = await User.create({
      fullName, email, phone,
      password: password,
      profileImage: profileImage ? `/${profileImage}` : undefined,
      whatsapp: whatsappLink,
      facebook: facebook || undefined,
      x: x || undefined,
      quora: quora || undefined,
      instagram: instagram || undefined,
      linkedin: linkedin || undefined,
      youtube: youtube || undefined,
      telegram: telegram || undefined,
      googleplus: googleplus || undefined,
      pinterest: pinterest || undefined,
      userType,
      businessCategoryId: userType === 'business' ? businessCategoryId : undefined,
      companyName, designation,
      companyLogo: companyLogo ? `/${companyLogo}` : undefined,
      companyAddress,
      isPaid: false,
      subscriptionStartDate: null,
      subscriptionEndDate: null,
    });

    const tempToken = jwt.sign(
      { id: user._id, email: user.email, userType: user.userType, isPaid: user.isPaid },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );

    res.status(201).json({
      status: 'success',
      message: 'Registration successful! Please proceed to payment to activate your account.',
      userId: user._id,
      email: user.email,
      fullName: user.fullName,
      tempToken
    });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(400).json({ status: 'fail', message: err.message || 'Registration failed.' });
  }
};

/**
 * @desc Endpoint to confirm payment and activate user account
 * @route POST /api/auth/payment-success
 * @access Public
 */
export const paymentSuccess = asyncHandler(async (req, res) => {
  const { userId, paymentId, orderId, signature, transactionDetails } = req.body;

  const user = await User.findById(userId);

  if (!user) {
    return res.status(404).json({ status: 'fail', message: 'User not found.' });
  }

  const token = jwt.sign(
    { id: user._id, email: user.email, userType: user.userType, isPaid: user.isPaid },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );

  res.status(200).json({
    status: 'success',
    message: 'Payment received. Account activation is in progress. Redirecting to dashboard.',
    token,
    user: {
      _id: user._id,
      email: user.email,
      userType: user.userType,
      fullName: user.fullName,
      isPaid: user.isPaid,
      subscriptionEndDate: user.subscriptionEndDate,
    }
  });
});

/**
 * @desc Login user or admin
 * @route POST /api/auth/login
 * @access Public
 */
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check for static Admin login first
    if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
      const token = jwt.sign(
        { id: 'admin-static-id', email, userType: 'admin' },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
      );

      return res.status(200).json({
        status: 'success',
        token,
        user: { _id: 'admin-static-id', email, userType: 'admin', fullName: 'Admin User' }
      });
    }

    // Regular user login from DB
    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ status: 'fail', message: 'Invalid credentials' });
    }

    // Check if the user has paid
    if (!user.isPaid) {
      const tempToken = jwt.sign(
        { id: user._id, email: user.email, userType: user.userType, isPaid: user.isPaid },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
      );

      return res.status(403).json({
          status: 'fail',
          message: 'Your account is pending payment. Please complete your subscription.',
          userId: user._id,
          email: user.email,
          fullName: user.fullName,
          tempToken
      });
    }

    const token = jwt.sign(
      { id: user._id, email: user.email, userType: user.userType },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    user.password = undefined;

    res.status(200).json({
      status: 'success',
      token,
      user: {
        _id: user._id,
        email: user.email,
        userType: user.userType,
        fullName: user.fullName,
        isPaid: user.isPaid,
        subscriptionEndDate: user.subscriptionEndDate,
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Login failed due to server error.' });
  }
};

/**
 * @desc Get authenticated user's profile
 * @route GET /api/auth/me
 * @access Private
 */
export const getMe = async (req, res) => {
  try {
    if (req.user.userType === 'admin' && req.user.id === 'admin-static-id') {
      return res.status(200).json({
        status: 'success',
        data: {
          _id: 'admin-static-id',
          email: req.user.email,
          userType: 'admin',
          fullName: 'Admin User',
          profileImage: null,
          whatsapp: null, facebook: null, x: null, quora: null, instagram: null,
          linkedin: null, youtube: null, telegram: null, googleplus: null, pinterest: null,
          companyName: null, designation: null, companyLogo: null, companyAddress: null,
          isPaid: true,
          subscriptionEndDate: null,
        }
      });
    }

    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }
    res.status(200).json({ status: 'success', data: user });
  } catch (err) {
    console.error('Get Me error:', err);
    res.status(401).json({ status: 'fail', message: 'Not authorized or user data unavailable' });
  }
};

/**
 * @desc Update user profile
 * @route PUT /api/auth/profile
 * @access Private
 */
export const updateProfile = asyncHandler(async (req, res) => {
  if (!req.user || req.user.userType === 'admin') {
    return res.status(403).json({ status: 'fail', message: 'Not authorized or Admin profile cannot be updated this way.' });
  }

  console.log('Update Profile - Request body:', req.body);
  console.log('Update Profile - Files:', req.files);

  // Generate WhatsApp link if number is provided for update
  const whatsappLink = req.body.whatsapp ? generateWhatsAppLink(req.body.whatsapp) : req.body.whatsapp;

  const updates = {
    fullName: req.body.fullName,
    phone: req.body.phone,
    whatsapp: whatsappLink,
    facebook: req.body.facebook,
    x: req.body.x,
    quora: req.body.quora,
    instagram: req.body.instagram,
    linkedin: req.body.linkedin,
    youtube: req.body.youtube,
    telegram: req.body.telegram,
    googleplus: req.body.googleplus,
    pinterest: req.body.pinterest,
    aboutUsShort: req.body.aboutUsShort,
    websiteUrl: req.body.websiteUrl,
    updatedAt: new Date()
  };

  if (req.files?.profileImage) {
    updates.profileImage = `/uploads/users/${req.files.profileImage[0].filename}`;
  }

  if (req.user.userType === 'business') {
    updates.companyName = req.body.companyName;
    updates.designation = req.body.designation;
    updates.companyAddress = req.body.companyAddress;

    if (req.files?.companyLogo) {
      updates.companyLogo = `/uploads/users/${req.files.companyLogo[0].filename}`;
    }
  }

  // Handle DVC themes
  if (req.body.dvcThemes) {
    try {
      const dvcThemes = typeof req.body.dvcThemes === 'string'
        ? JSON.parse(req.body.dvcThemes)
        : req.body.dvcThemes;
      updates.dvcThemes = dvcThemes;
    } catch (error) {
      console.error('Error parsing dvcThemes:', error);
    }
  }

  // Handle selected DVC design
  if (req.body.selectedDvcDesign) {
    updates.selectedDvcDesign = req.body.selectedDvcDesign;
  }

  // Handle website designs - IMPROVED
  if (req.body.websiteDesigns) {
    try {
      const websiteDesigns = typeof req.body.websiteDesigns === 'string'
        ? JSON.parse(req.body.websiteDesigns)
        : req.body.websiteDesigns;

      // Validate websiteDesigns structure
      if (websiteDesigns && typeof websiteDesigns === 'object') {
        // Get current user data to merge with existing website designs
        const currentUser = await User.findById(req.user.id);
        const currentWebsiteDesigns = currentUser?.websiteDesigns || {};

        // Merge new designs with existing ones, preserving isActive status
        updates.websiteDesigns = {
          ...currentWebsiteDesigns,
          ...websiteDesigns
        };
      }
    } catch (error) {
      console.error('Error parsing websiteDesigns:', error);
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid website designs data format'
      });
    }
  }

  console.log('Final updates object:', JSON.stringify(updates, null, 2));

  try {
    const user = await User.findByIdAndUpdate(
      req.user.id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found.' });
    }

    console.log('User updated successfully:', user._id);

    res.status(200).json({ status: 'success', data: user });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({
      status: 'fail',
      message: 'Failed to update profile',
      error: error.message
    });
  }
});

/**
 * @desc Update user password
 * @route PUT /api/auth/update-password
 * @access Private
 */
export const updatePassword = asyncHandler(async (req, res) => {
  if (!req.user || req.user.userType === 'admin') {
    return res.status(403).json({ status: 'fail', message: 'Not authorized or Admin password cannot be updated this way.' });
  }

  const user = await User.findById(req.user.id).select('+password');
  if (!user) {
    return res.status(404).json({ status: 'fail', message: 'User not found.' });
  }

  const { currentPassword, newPassword } = req.body;

  if (!(await bcrypt.compare(currentPassword, user.password))) {
    return res.status(401).json({
      status: 'fail',
      message: 'Current password is incorrect'
    });
  }

  user.password = newPassword;
  await user.save();

  user.password = undefined;
  res.status(200).json({
    status: 'success',
    message: 'Password updated successfully',
    user: { _id: user._id, email: user.email, userType: user.userType, fullName: user.fullName }
  });
});

/**
 * @desc Send password reset email
 * @route POST /api/auth/forgot-password
 * @access Public
 */
export const forgotPassword = asyncHandler(async (req, res, next) => {
  const user = await User.findOne({ email: req.body.email });
  if (!user) {
    return res.status(200).json({ status: 'success', message: 'If a user with that email exists, a password reset link has been sent.' });
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  const passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  const passwordResetExpires = Date.now() + 10 * 60 * 1000;

  user.passwordResetToken = passwordResetToken;
  user.passwordResetExpires = passwordResetExpires;
  await user.save({ validateBeforeSave: false });

  console.log('Backend is using FRONTEND_URL:', process.env.FRONTEND_URL);
  const resetURL = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

  const message = `You are receiving this because you (or someone else) have requested the reset of a password. Please click on the following link, or paste this into your browser to complete the process:\n\n${resetURL}\n\nThis link is valid for 10 minutes. If you did not request this, please ignore this email and your password will remain unchanged.`;

  try {
    await sendEmail({
      email: user.email,
      subject: 'Sriddha Pixels Password Reset Request',
      message: message,
    });

    console.log(`Password reset link for ${user.email}: ${resetURL}`);

    res.status(200).json({
      status: 'success',
      message: 'If a user with that email exists, a password reset link has been sent.'
    });
  } catch (err) {
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save({ validateBeforeSave: false });
    console.error('Error sending password reset email:', err);
    return res.status(500).json({ status: 'error', message: 'There was an error sending the email. Try again later!' });
  }
});

/**
 * @desc Reset user password using token
 * @route POST /api/auth/reset-password
 * @access Public
 */
export const resetPassword = asyncHandler(async (req, res, next) => {
  const hashedToken = crypto.createHash('sha256').update(req.body.token).digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() }
  });

  if (!user) {
    return res.status(400).json({ status: 'fail', message: 'Token is invalid or has expired.' });
  }

  user.password = req.body.newPassword;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  const token = jwt.sign(
    { id: user._id, email: user.email, userType: user.userType },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );

  user.password = undefined;

  res.status(200).json({
    status: 'success',
    message: 'Password reset successfully. You are now logged in!',
    token,
    user: { _id: user._id, email: user.email, userType: user.userType, fullName: user.fullName }
  });
});