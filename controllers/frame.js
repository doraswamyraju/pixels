//backend/controllers/frame.js
import asyncHandler from 'express-async-handler';
import Frame from '../models/Frame.js';
import sharp from 'sharp';

export const createFrame = asyncHandler(async (req, res) => {
  const { name, tags, regions, categoryType } = req.body; // Destructure categoryType

  if (!req.file) {
    res.status(400);
    throw new Error('Frame image is required.');
  }

  const metadata = await sharp(req.file.path).metadata();
  const originalWidth = metadata.width;
  const originalHeight = metadata.height;

  if (!originalWidth || !originalHeight || originalWidth <= 0 || originalHeight <= 0) {
    res.status(500);
    throw new Error('Could not determine valid image dimensions for the uploaded file.');
  }

  const frame = await Frame.create({
    name,
    imageUrl: `/uploads/frames/${req.file.filename}`,
    originalWidth,
    originalHeight,
    regions: JSON.parse(regions),
    tags: JSON.parse(tags),
    categoryType, // Save categoryType
    isActive: true
  });

  res.status(201).json({
    status: 'success',
    data: frame
  });
});

export const getFrames = asyncHandler(async (req, res) => {
  const { categoryType } = req.query; // Get categoryType from query parameters
  let filter = {};

  if (categoryType && (categoryType === 'personal' || categoryType === 'business')) {
    filter.categoryType = categoryType;
  }
  // If no categoryType or if it's 'both', fetch all frames (default behavior)

  const frames = await Frame.find(filter).sort('-createdAt'); // Apply filter
  res.status(200).json({ status: 'success', data: frames });
});

export const updateFrame = asyncHandler(async (req, res) => {
  const { name, tags, regions, categoryType } = req.body; // Destructure categoryType

  const updateFields = {
    name,
    regions: JSON.parse(regions),
    tags: JSON.parse(tags),
    categoryType // Update categoryType
  };

  if (req.file) {
    const metadata = await sharp(req.file.path).metadata();
    const originalWidth = metadata.width;
    const originalHeight = metadata.height;

    if (!originalWidth || !originalHeight || originalWidth <= 0 || originalHeight <= 0) {
      res.status(500);
      throw new Error('Could not determine valid new image dimensions.');
    }

    updateFields.imageUrl = `/uploads/frames/${req.file.filename}`;
    updateFields.originalWidth = originalWidth;
    updateFields.originalHeight = originalHeight;
  }

  const frame = await Frame.findByIdAndUpdate(
    req.params.id,
    updateFields,
    { new: true, runValidators: true }
  );

  if (!frame) {
    res.status(404);
    throw new Error('Frame not found');
  }

  res.status(200).json({ status: 'success', data: frame });
});

export const deleteFrame = asyncHandler(async (req, res) => {
  const frame = await Frame.findByIdAndDelete(req.params.id);

  if (!frame) {
    res.status(404);
    throw new Error('Frame not found');
  }

  res.status(204).json({ status: 'success', data: null });
});

export const getFrameById = asyncHandler(async (req, res) => {
  const frame = await Frame.findById(req.params.id);
  if (!frame) {
    res.status(404);
    throw new Error('Frame not found');
  }
  res.status(200).json({ status: 'success', data: frame });
});