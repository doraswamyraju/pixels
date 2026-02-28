//backend/routes/publicFrames.js
import express from 'express';
import { getFrames,getFrameById } from '../controllers/frame.js';

const router = express.Router();

// Public GET: /api/frames
router.get('/', getFrames);
router.get('/:id', getFrameById);
export default router;
