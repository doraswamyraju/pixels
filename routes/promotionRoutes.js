// routes/promotionRoutes.js
import express from 'express';
import {
  createPromotion,
  getAdminPromotions,
  getActivePromotions,
  getPromotionById,
  updatePromotion,
  deletePromotion,
} from '../controllers/promotion.js';
// CHANGE THIS LINE:
import { protect, authorizeAdmin } from '../middleware/auth.js'; // Changed from authMiddleware.js to auth.js
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';

const router = express.Router();

// Get __dirname equivalent in ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Multer storage configuration for promotions
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads/promotions')); // Make sure this directory exists
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({ storage: storage });

// Admin routes
router.route('/admin/promotions')
  .post(protect, authorizeAdmin, upload.single('promotionImage'), createPromotion) // Use authorizeAdmin
  .get(protect, authorizeAdmin, getAdminPromotions); // Use authorizeAdmin

router.route('/admin/promotions/:id')
  .get(protect, authorizeAdmin, getPromotionById) // Use authorizeAdmin
  .put(protect, authorizeAdmin, upload.single('promotionImage'), updatePromotion) // Use authorizeAdmin
  .delete(protect, authorizeAdmin, deletePromotion); // Use authorizeAdmin

// Public route for fetching active promotions
router.route('/promotions').get(getActivePromotions);

export default router;