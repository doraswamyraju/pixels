// controllers/template.js - Updated with better error handling and logging
import asyncHandler from 'express-async-handler';
import Template from '../models/Template.js';
import Category from '../models/Category.js';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

// Unified template creation - handles both single and multiple files
export const createTemplate = asyncHandler(async (req, res) => {
  console.log('🎯 Template creation started');
  console.log('Request body:', req.body);
  console.log('Files received:', req.files ? req.files.length : 0);

  const { title, categoryType, categoryId, isPremium, displayDate } = req.body;

  // Validate required fields
  if (!title || !categoryType || !categoryId) {
    return res.status(400).json({
      status: 'error',
      message: 'Title, category type, and category ID are required'
    });
  }

  // Validate category
  const category = await Category.findOne({
    _id: categoryId,
    type: categoryType
  });

  if (!category) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid category selection'
    });
  }

  // Check if we have files (single or multiple)
  const files = req.files || (req.file ? [req.file] : []);

  if (files.length === 0) {
    return res.status(400).json({
      status: 'error',
      message: 'At least one template image is required'
    });
  }

  console.log(`📁 Processing ${files.length} file(s)`);

  const premiumStatus = isPremium === 'true' || isPremium === true;

  // Handle single file upload (existing template editing or single upload)
  if (files.length === 1) {
    const file = files[0];
    console.log(`📷 Processing single file: ${file.originalname}`);

    try {
      // Verify file exists
      if (!fs.existsSync(file.path)) {
        throw new Error('Uploaded file not found on server');
      }

      const metadata = await sharp(file.path).metadata();
      const originalWidth = metadata.width;
      const originalHeight = metadata.height;

      if (!originalWidth || !originalHeight || originalWidth <= 0 || originalHeight <= 0) {
        // Clean up the file
        fs.unlinkSync(file.path);
        return res.status(500).json({
          status: 'error',
          message: 'Could not determine valid image dimensions for the uploaded file'
        });
      }

      const template = await Template.create({
        title,
        imageUrl: `/uploads/templates/${file.filename}`,
        originalWidth,
        originalHeight,
        categoryType,
        categoryId,
        isPremium: premiumStatus,
        displayDate: displayDate ? new Date(displayDate) : undefined
      });

      console.log('✅ Single template created successfully');

      return res.status(201).json({
        status: 'success',
        data: template
      });

    } catch (error) {
      console.error('❌ Error processing single file:', error);
      // Clean up the file if it exists
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      throw error;
    }
  }

  // Handle multiple file upload
  console.log(`📂 Processing ${files.length} files for bulk upload`);

  const createdTemplates = [];
  const errors = [];
  let processedCount = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    processedCount++;

    console.log(`📷 Processing file ${processedCount}/${files.length}: ${file.originalname}`);

    try {
      // Verify file exists
      if (!fs.existsSync(file.path)) {
        errors.push(`File not found on server: ${file.originalname}`);
        continue;
      }

      // Validate file size (additional check)
      const stats = fs.statSync(file.path);
      if (stats.size > 10 * 1024 * 1024) { // 10MB
        errors.push(`File too large (${Math.round(stats.size / 1024 / 1024)}MB): ${file.originalname}`);
        fs.unlinkSync(file.path); // Clean up
        continue;
      }

      const metadata = await sharp(file.path).metadata();
      const originalWidth = metadata.width;
      const originalHeight = metadata.height;

      if (!originalWidth || !originalHeight || originalWidth <= 0 || originalHeight <= 0) {
        errors.push(`Could not determine valid image dimensions for ${file.originalname}`);
        fs.unlinkSync(file.path); // Clean up
        continue;
      }

      // Create individual template with filename-based title
      const fileNameWithoutExt = path.parse(file.originalname).name;
      const templateTitle = `${title} - ${fileNameWithoutExt}`;

      const template = await Template.create({
        title: templateTitle,
        imageUrl: `/uploads/templates/${file.filename}`,
        originalWidth,
        originalHeight,
        categoryType,
        categoryId,
        isPremium: premiumStatus,
        displayDate: displayDate ? new Date(displayDate) : undefined
      });

      createdTemplates.push(template);
      console.log(`✅ Created template: ${templateTitle}`);

    } catch (error) {
      console.error(`❌ Error processing ${file.originalname}:`, error);
      errors.push(`Failed to process ${file.originalname}: ${error.message}`);

      // Clean up the file if it exists
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    }
  }

  console.log(`📊 Bulk upload completed: ${createdTemplates.length} success, ${errors.length} errors`);

  // Return results for multiple uploads
  if (createdTemplates.length === 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Failed to create any templates',
      details: errors.slice(0, 5), // Limit error details to prevent large responses
      totalErrors: errors.length
    });
  }

  res.status(201).json({
    status: 'success',
    data: {
      templates: createdTemplates,
      successCount: createdTemplates.length,
      errorCount: errors.length,
      errors: errors.slice(0, 10) // Limit to first 10 errors
    },
    message: `Successfully uploaded ${createdTemplates.length} template(s)${errors.length > 0 ? ` with ${errors.length} error(s)` : ''}`
  });
});

export const getTemplates = asyncHandler(async (req, res) => {
  const { type, category, premium, date } = req.query;
  const filter = {};

  if (type && type !== 'all') filter.categoryType = type;
  if (category && category !== 'all') filter.categoryId = category;
  if (premium && premium !== 'all') filter.isPremium = premium === 'true';

  if (date) {
    const queryDate = new Date(date);
    queryDate.setUTCHours(0, 0, 0, 0);
    const nextDay = new Date(queryDate);
    nextDay.setUTCDate(queryDate.getUTCDate() + 1);

    filter.displayDate = {
      $gte: queryDate,
      $lt: nextDay
    };
  }

  const templates = await Template.find(filter)
    .populate('categoryId', 'name type')
    .sort({ createdAt: -1 }); // Sort by newest first

  res.status(200).json({
    status: 'success',
    results: templates.length,
    data: templates
  });
});

export const updateTemplate = asyncHandler(async (req, res) => {
  const { title, categoryType, categoryId, isPremium, displayDate } = req.body;

  const updateFields = {
    title,
    categoryType,
    categoryId,
    isPremium: isPremium === 'true' || isPremium === true,
    displayDate: displayDate ? new Date(displayDate) : undefined
  };

  if (req.file) {
    try {
      const metadata = await sharp(req.file.path).metadata();
      const originalWidth = metadata.width;
      const originalHeight = metadata.height;

      if (!originalWidth || !originalHeight || originalWidth <= 0 || originalHeight <= 0) {
        fs.unlinkSync(req.file.path); // Clean up
        return res.status(500).json({
          status: 'error',
          message: 'Could not determine valid new image dimensions'
        });
      }

      updateFields.imageUrl = `/uploads/templates/${req.file.filename}`;
      updateFields.originalWidth = originalWidth;
      updateFields.originalHeight = originalHeight;
    } catch (error) {
      console.error('Error processing update image:', error);
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path); // Clean up
      }
      throw error;
    }
  }

  const template = await Template.findByIdAndUpdate(
    req.params.id,
    updateFields,
    {
      new: true,
      runValidators: true
    }
  ).populate('categoryId', 'name type');

  if (!template) {
    return res.status(404).json({
      status: 'error',
      message: 'Template not found'
    });
  }

  res.status(200).json({
    status: 'success',
    data: template
  });
});

export const deleteTemplate = asyncHandler(async (req, res) => {
  const template = await Template.findById(req.params.id);

  if (!template) {
    return res.status(404).json({
      status: 'error',
      message: 'Template not found'
    });
  }

  // Clean up the image file
  if (template.imageUrl) {
    const imagePath = path.join(process.cwd(), 'uploads/templates', path.basename(template.imageUrl));
    if (fs.existsSync(imagePath)) {
      try {
        fs.unlinkSync(imagePath);
        console.log(`🗑️ Deleted image file: ${imagePath}`);
      } catch (error) {
        console.error('Error deleting image file:', error);
      }
    }
  }

  await Template.findByIdAndDelete(req.params.id);

  res.status(204).json({
    status: 'success',
    data: null
  });
});

export const getTemplateById = asyncHandler(async (req, res) => {
  const template = await Template.findById(req.params.id)
    .populate('categoryId');

  if (!template) {
    return res.status(404).json({
      status: 'error',
      message: 'Template not found'
    });
  }

  res.status(200).json({
    status: 'success',
    data: template
  });
});