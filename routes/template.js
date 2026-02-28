//backend/routes/template.js - Updated with error handling
import express from 'express';
import { protect } from '../middleware/auth.js';
import {
  templateUpload,
  templateUploadSingle,
  handleMulterError,
  debugUpload
} from '../config/multer.js';
import {
  createTemplate,
  getTemplates,
  updateTemplate,
  deleteTemplate,
  getTemplateById
} from '../controllers/template.js';

const router = express.Router();

router.use(protect);

// GET all templates
router.get('/', getTemplates);

// POST create template(s) - with debug and error handling
router.post('/',
  (req, res, next) => {
    console.log('📤 Starting template upload...');
    next();
  },
  templateUpload,           // Handle file upload
  handleMulterError,        // Handle multer errors
  debugUpload,              // Debug logging
  createTemplate            // Process the files
);

// GET single template
router.get('/:id', getTemplateById);

// PUT update template - single file only for updates
router.put('/:id',
  templateUploadSingle,     // Single file for updates
  handleMulterError,        // Handle multer errors
  updateTemplate
);

// DELETE template
router.delete('/:id', deleteTemplate);

export default router;