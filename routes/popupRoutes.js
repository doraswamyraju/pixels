// backend/routes/popupRoutes.js
import express from 'express';
// Corrected import: Use authorizeAdmin instead of verifyAdmin
import { protect, authorizeAdmin } from '../middleware/auth.js'; 
import {
  createPopup,
  getPopups,
  getActivePopup,
  updatePopup,
  deletePopup,
  uploadPopups,
} from '../controllers/popupController.js';

const router = express.Router();

// Public route to get the active popup
router.get('/popups/active', getActivePopup);

// Admin routes for managing popups (protected)
// Use protect and authorizeAdmin middleware for all admin routes
router
  .route('/admin/popups')
  .post(protect, authorizeAdmin, uploadPopups, createPopup) // Combined upload and create
  .get(protect, authorizeAdmin, getPopups);

router
  .route('/admin/popups/:id')
  .put(protect, authorizeAdmin, uploadPopups, updatePopup) // Combined upload and update
  .delete(protect, authorizeAdmin, deletePopup);

export default router;