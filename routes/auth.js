// backend/routes/auth.js - FIXED

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {
  register,
  loginUser,
  getMe,
  updateProfile,
  updatePassword,
  forgotPassword,
  resetPassword,
  paymentSuccess,
  uploadWebsiteImageHandler,
  updateWebsiteData,
  uploadWebsiteImage
} from '../controllers/auth.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// Ensure upload directories exist
const uploadDir = 'uploads/users';
const websiteUploadDir = 'uploads/websites';

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

if (!fs.existsSync(websiteUploadDir)) {
  fs.mkdirSync(websiteUploadDir, { recursive: true });
}

// User profile image upload configuration
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit for profile images
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

// Basic auth routes
router.post('/register', upload.fields([
  { name: 'profileImage', maxCount: 1 },
  { name: 'companyLogo', maxCount: 1 }
]), register);

router.post('/login', loginUser);
router.get('/me', protect, getMe);

router.put('/profile', protect, upload.fields([
  { name: 'profileImage', maxCount: 1 },
  { name: 'companyLogo', maxCount: 1 }
]), updateProfile);

router.put('/update-password', protect, updatePassword);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/payment-success', paymentSuccess);

// Website routes
router.post('/upload-website-image', protect, uploadWebsiteImage.single('websiteImage'), uploadWebsiteImageHandler);
router.put('/update-website', protect, updateWebsiteData);

// Data deletion endpoint (required by Meta)
router.get('/data-deletion', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Data Deletion Request</title>
    </head>
    <body>
      <h1>Data Deletion Request</h1>
      <p>To request deletion of your data, please contact us at etesrinivas02@gmail.com</p>
      <p>We will process your request within 30 days.</p>
    </body>
    </html>
  `);
});

// App deauthorization callback
router.post('/deauthorize', (req, res) => {
  console.log('User deauthorized app:', req.body);
  res.status(200).json({ status: 'success' });
});

export default router;