import express from 'express';
import { 
  createTutorial, 
  getTutorials,
  getAllTutorials,
  updateTutorialStatus
} from '../controllers/tutorial.js';
import { protect, authorizeAdmin } from '../middleware/auth.js';
import { tutorialVideoUpload } from '../config/tutorialMulter.js';

const router = express.Router();

// Public routes
router.get('/', getTutorials);

// Admin routes
router.post('/', 
  protect, 
  authorizeAdmin, 
  tutorialVideoUpload, 
  createTutorial
);

router.get('/admin', 
  protect, 
  authorizeAdmin, 
  getAllTutorials
);

router.put('/:id/status', 
  protect, 
  authorizeAdmin, 
  updateTutorialStatus
);

export default router;
