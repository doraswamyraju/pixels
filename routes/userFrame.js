import express from 'express';
import { protect } from '../middleware/auth.js';
import { createOrUpdateUserFrame, getUserFrames } from '../controllers/userFrame.js';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(protect);

// POST route for creating/updating user frames
router.post('/', createOrUpdateUserFrame);

// GET route for user frames (corrected endpoint)
router.get('/', getUserFrames); // Changed from '/my-frames' to '/'

export default router;
