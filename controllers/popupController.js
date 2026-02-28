// backend/controllers/popupController.js
import asyncHandler from 'express-async-handler';
import Popup from '../models/Popup.js';
import multer from 'multer';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure the uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads/popups');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer storage configuration for pop-up images
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${file.fieldname}-${Date.now()}${path.extname(file.originalname)}`);
  },
});

// Multer upload middleware for pop-ups
export const uploadPopups = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|gif/;
    const mimetype = filetypes.test(file.mimetype);
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb('Error: Images Only!');
    }
  },
}).single('popupImage'); // 'popupImage' is the field name for the image file

// @desc    Create a new popup
// @route   POST /api/admin/popups
// @access  Admin
export const createPopup = asyncHandler(async (req, res) => {
  const { title, linkUrl, isActive, displayDelay } = req.body;

  if (!req.file) {
    res.status(400);
    throw new Error('Popup image is required.');
  }

  // Optimize image with sharp
  const optimizedImagePath = path.join(uploadsDir, `optimized-${req.file.filename}`);
  await sharp(req.file.path)
    .resize(800) // Resize to a reasonable width
    .webp({ quality: 80 }) // Convert to WebP for better performance
    .toFile(optimizedImagePath);

  // Remove original file
  fs.unlinkSync(req.file.path);

  const popup = await Popup.create({
    title,
    imageUrl: `/uploads/popups/${path.basename(optimizedImagePath)}`,
    linkUrl: linkUrl || '',
    isActive: isActive === 'true' || isActive === true,
    displayDelay: parseInt(displayDelay, 10),
  });

  res.status(201).json({
    status: 'success',
    data: popup,
  });
});

// @desc    Get all popups (for admin)
// @route   GET /api/admin/popups
// @access  Admin
export const getPopups = asyncHandler(async (req, res) => {
  const popups = await Popup.find({}).sort({ createdAt: -1 });
  res.status(200).json({
    status: 'success',
    data: popups,
  });
});

// @desc    Get active popup (for client)
// @route   GET /api/popups/active
// @access  Public
export const getActivePopup = asyncHandler(async (req, res) => {
  // Find one active popup. You might want to add logic here
  // to pick a random one if multiple are active, or the latest, etc.
  const popup = await Popup.findOne({ isActive: true }).sort({ createdAt: -1 });

  if (!popup) {
    return res.status(200).json({
      status: 'success',
      data: null, // No active popup found
    });
  }

  res.status(200).json({
    status: 'success',
    data: popup,
  });
});

// @desc    Update a popup
// @route   PUT /api/admin/popups/:id
// @access  Admin
export const updatePopup = asyncHandler(async (req, res) => {
  const { title, linkUrl, isActive, displayDelay } = req.body;
  const updateFields = { title, linkUrl, displayDelay: parseInt(displayDelay, 10) };

  // Handle isActive explicitly as it's a boolean
  if (isActive !== undefined) {
    updateFields.isActive = isActive === 'true' || isActive === true;
  }

  if (req.file) {
    // Delete old image if it exists
    const oldPopup = await Popup.findById(req.params.id);
    if (oldPopup && oldPopup.imageUrl) {
      const oldImagePath = path.join(__dirname, '../../', oldPopup.imageUrl);
      if (fs.existsSync(oldImagePath)) {
        fs.unlinkSync(oldImagePath);
      }
    }

    // Optimize new image with sharp
    const optimizedImagePath = path.join(uploadsDir, `optimized-${req.file.filename}`);
    await sharp(req.file.path)
      .resize(800)
      .webp({ quality: 80 })
      .toFile(optimizedImagePath);

    // Remove original file
    fs.unlinkSync(req.file.path);

    updateFields.imageUrl = `/uploads/popups/${path.basename(optimizedImagePath)}`;
  }

  const popup = await Popup.findByIdAndUpdate(
    req.params.id,
    updateFields,
    {
      new: true,
      runValidators: true,
    }
  );

  if (!popup) {
    res.status(404);
    throw new Error('Popup not found');
  }

  res.status(200).json({
    status: 'success',
    data: popup,
  });
});

// @desc    Delete a popup
// @route   DELETE /api/admin/popups/:id
// @access  Admin
export const deletePopup = asyncHandler(async (req, res) => {
  const popup = await Popup.findByIdAndDelete(req.params.id);

  if (!popup) {
    res.status(404);
    throw new Error('Popup not found');
  }

  // Delete the associated image file
  if (popup.imageUrl) {
    const imagePath = path.join(__dirname, '../../', popup.imageUrl);
    if (fs.existsSync(imagePath)) {
      fs.unlinkSync(imagePath);
    }
  }

  res.status(204).json({
    status: 'success',
    data: null,
  });
});