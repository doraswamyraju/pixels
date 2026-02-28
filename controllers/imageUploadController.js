// backend/controllers/imageUploadController.js

import asyncHandler from 'express-async-handler';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Create upload directory if it doesn't exist
const uploadDir = 'uploads/scheduled-posts';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const platform = req.body.platform || 'social';
    cb(null, `${platform}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

export const upload = multer({
  storage: storage,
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
 * @desc Upload image for social media posting
 * @route POST /api/social-media/upload-image
 * @access Private
 */
export const uploadSocialImage = asyncHandler(async (req, res) => {
  console.log('📤 Image upload request received');
  console.log('User:', req.user?.id);
  console.log('File:', req.file?.filename);
  console.log('Platform:', req.body.platform);

  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No image file provided'
    });
  }

  try {
    // Construct the full URL for the uploaded image
    const imageUrl = `${req.protocol}://${req.get('host')}/uploads/scheduled-posts/${req.file.filename}`;

    console.log('✅ Image uploaded successfully:', imageUrl);

    res.status(200).json({
      success: true,
      imageUrl: imageUrl,
      filename: req.file.filename,
      message: 'Image uploaded successfully'
    });

  } catch (error) {
    console.error('❌ Image upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload image',
      error: error.message
    });
  }
});