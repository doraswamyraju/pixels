//backend/routes/category.js
import express from 'express';
import { protect } from '../middleware/auth.js';
import {
  createCategory,
  getCategories,
  updateCategory,
  deleteCategory,
  bulkCreateCategories,
  bulkDeleteCategories // Import the new function
} from '../controllers/category.js';

const router = express.Router();

// ---- Make GET public, protect others ----
router.get('/', getCategories); // Anyone can fetch categories

router.use(protect); // Protect all routes below

router.post('/', createCategory);
router.post('/bulk-import', bulkCreateCategories);
router.delete('/bulk-delete', bulkDeleteCategories); // New route for bulk delete (using DELETE method with body)
router.put('/:id', updateCategory);
router.delete('/:id', deleteCategory);

export default router;