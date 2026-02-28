//backend/controllers/category.js
import Category from '../models/Category.js';
import asyncHandler from 'express-async-handler';
import slugify from 'slugify';

export const createCategory = asyncHandler(async (req, res) => {
  const { name, type } = req.body;
  
  const category = await Category.create({ name, type });
  
  res.status(201).json({
    status: 'success',
    data: category
  });
});

export const getCategories = asyncHandler(async (req, res) => {
  const { type } = req.query;
  const filter = {};
  
  // If type is provided, filter by it
  if (type && type !== 'all') {
    filter.type = type;
  }

  const categories = await Category.find(filter).sort('-createdAt');
  
  res.status(200).json({
    status: 'success',
    data: categories
  });
});


export const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );
  
  res.status(200).json({
    status: 'success',
    data: category
  });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  await Category.findByIdAndDelete(req.params.id);
  res.status(204).json({
    status: 'success',
    data: null
  });
});

export const bulkCreateCategories = asyncHandler(async (req, res) => {
  const categoriesToImport = req.body.categories; // Expecting an array of { name, type }

  if (!Array.isArray(categoriesToImport) || categoriesToImport.length === 0) {
    return res.status(400).json({ status: 'fail', message: 'No categories provided for import.' });
  }

  // Fetch existing category names and slugs for efficient duplicate checking
  const existingCategories = await Category.find({}, { name: 1, slug: 1 }).lean();
  const existingCategoryNames = new Set(existingCategories.map(cat => cat.name.toLowerCase()));
  const existingCategorySlugs = new Set(existingCategories.map(cat => cat.slug));

  const newCategories = [];
  const duplicatesSkipped = [];
  const invalidEntries = [];

  for (const cat of categoriesToImport) {
    const { name, type } = cat;

    // Basic validation
    if (!name || typeof name !== 'string' || name.trim() === '') {
      invalidEntries.push({ ...cat, reason: 'Category name is missing or invalid.' });
      continue;
    }
    if (!type || typeof type !== 'string' || !['business', 'general'].includes(type.toLowerCase())) {
      invalidEntries.push({ ...cat, reason: 'Category type is missing or invalid (must be "business" or "general").' });
      continue;
    }

    const trimmedName = name.trim();
    const lowerCaseName = trimmedName.toLowerCase();
    const newSlug = slugify(trimmedName, { lower: true, strict: true });

    if (existingCategoryNames.has(lowerCaseName) || existingCategorySlugs.has(newSlug)) {
      duplicatesSkipped.push(cat);
    } else {
      // Add to set to prevent duplicates within the current import batch
      existingCategoryNames.add(lowerCaseName);
      existingCategorySlugs.add(newSlug);
      newCategories.push({ name: trimmedName, type: type.toLowerCase(), slug: newSlug });
    }
  }

  let insertedCount = 0;
  let errors = [];

  if (newCategories.length > 0) {
    try {
      // Use ordered: false to continue inserting even if some documents fail validation/unique constraints
      const result = await Category.insertMany(newCategories, { ordered: false });
      insertedCount = result.length;
    } catch (error) {
      if (error.code === 11000) {
        // This means a unique constraint violation occurred during insertMany,
        // potentially from a race condition or if newCategories somehow contained duplicates
        errors.push("Some categories could not be inserted due to unique constraint violations (e.g., duplicate names/slugs).");
      } else {
        errors.push(`An error occurred during bulk insert: ${error.message}`);
      }
      console.error("Bulk insert error:", error); // Log the full error for debugging
    }
  }

  res.status(200).json({
    status: 'success',
    message: `Bulk import complete. Inserted: ${insertedCount}. Skipped duplicates: ${duplicatesSkipped.length}. Invalid entries: ${invalidEntries.length}.`,
    data: {
      insertedCount,
      duplicatesSkipped,
      invalidEntries,
      errors
    }
  });
});

export const bulkDeleteCategories = asyncHandler(async (req, res) => {
  const { ids } = req.body; // Expect an array of IDs to delete

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ status: 'fail', message: 'No category IDs provided for deletion.' });
  }

  // Use deleteMany to efficiently delete multiple documents
  const result = await Category.deleteMany({ _id: { $in: ids } });

  if (result.deletedCount === 0) {
    return res.status(404).json({ status: 'fail', message: 'No categories found with the provided IDs.' });
  }

  res.status(200).json({
    status: 'success',
    message: `${result.deletedCount} categories deleted successfully.`,
    data: null
  });
});