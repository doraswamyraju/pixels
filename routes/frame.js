// backend/routes/frame.js
import express from 'express';
import { protect } from '../middleware/auth.js';
import { frameUpload } from '../config/frameMulter.js';
import { 
  createFrame,
  getFrames,
  updateFrame,
  deleteFrame,
  getFrameById
} from '../controllers/frame.js';

const router = express.Router();

router.use(protect);

router.route('/')
  .post(frameUpload, createFrame)
  .get(getFrames);

router.route('/:id')
  .put(frameUpload, updateFrame)
  .delete(deleteFrame)
  .get(getFrameById);

export default router;
