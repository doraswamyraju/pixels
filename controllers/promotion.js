// controllers/promotion.js
import asyncHandler from 'express-async-handler';
import Promotion from '../models/Promotion.js';
import sharp from 'sharp'; // Assuming sharp is already installed for image processing

// @desc    Create a new promotion
// @route   POST /api/admin/promotions
// @access  Private/Admin
export const createPromotion = asyncHandler(async (req, res) => {
  const { title, description, linkUrl, isActive, startDate, endDate } = req.body;

  if (!req.file) {
    res.status(400);
    throw new Error('Promotion image is required.');
  }

  // Convert isActive to boolean
  const activeStatus = isActive === 'true' || isActive === true;

  // Optional: Get image dimensions if needed, similar to templates
  // const metadata = await sharp(req.file.path).metadata();
  // const originalWidth = metadata.width;
  // const originalHeight = metadata.height;

  const promotion = await Promotion.create({
    title,
    description,
    imageUrl: `/uploads/promotions/${req.file.filename}`, // Adjust path as per your multer config
    linkUrl,
    isActive: activeStatus,
    startDate: startDate ? new Date(startDate) : undefined,
    endDate: endDate ? new Date(endDate) : undefined,
  });

  res.status(201).json({
    status: 'success',
    data: promotion,
  });
});

// @desc    Get all promotions (for admin)
// @route   GET /api/admin/promotions
// @access  Private/Admin
export const getAdminPromotions = asyncHandler(async (req, res) => {
  const promotions = await Promotion.find({});
  res.status(200).json({
    status: 'success',
    data: promotions,
  });
});

// @desc    Get active promotions (for public dashboard)
// @route   GET /api/promotions
// @access  Public
export const getActivePromotions = asyncHandler(async (req, res) => {
  const now = new Date();
  const filter = { isActive: true };

  // Filter by date if startDate and endDate are set
  filter.$or = [
    { startDate: { $lte: now }, endDate: { $gte: now } }, // falls within range
    { startDate: { $exists: false }, endDate: { $exists: false } }, // no dates set, always active
    { startDate: { $exists: false }, endDate: { $gte: now } }, // start not set, ends in future
    { startDate: { $lte: now }, endDate: { $exists: false } }, // started in past, no end date
  ];


  const promotions = await Promotion.find(filter).sort({ createdAt: -1 }); // Order newest first
  res.status(200).json({
    status: 'success',
    data: promotions,
  });
});

// @desc    Get single promotion by ID
// @route   GET /api/admin/promotions/:id
// @access  Private/Admin
export const getPromotionById = asyncHandler(async (req, res) => {
  const promotion = await Promotion.findById(req.params.id);

  if (!promotion) {
    res.status(404);
    throw new Error('Promotion not found');
  }

  res.status(200).json({
    status: 'success',
    data: promotion,
  });
});

// @desc    Update a promotion
// @route   PUT /api/admin/promotions/:id
// @access  Private/Admin
export const updatePromotion = asyncHandler(async (req, res) => {
  const { title, description, linkUrl, isActive, startDate, endDate } = req.body;

  const updateFields = {
    title,
    description,
    linkUrl,
    isActive: isActive === 'true' || isActive === true,
    startDate: startDate ? new Date(startDate) : undefined,
    endDate: endDate ? new Date(endDate) : undefined,
  };

  if (req.file) {
    updateFields.imageUrl = `/uploads/promotions/${req.file.filename}`;
  }

  const promotion = await Promotion.findByIdAndUpdate(
    req.params.id,
    updateFields,
    {
      new: true,
      runValidators: true,
    }
  );

  if (!promotion) {
    res.status(404);
    throw new Error('Promotion not found');
  }

  res.status(200).json({
    status: 'success',
    data: promotion,
  });
});

// @desc    Delete a promotion
// @route   DELETE /api/admin/promotions/:id
// @access  Private/Admin
export const deletePromotion = asyncHandler(async (req, res) => {
  const promotion = await Promotion.findByIdAndDelete(req.params.id);

  if (!promotion) {
    res.status(404);
    throw new Error('Promotion not found');
  }

  res.status(204).json({
    status: 'success',
    data: null,
  });
});