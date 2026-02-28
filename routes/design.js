//backend/routes/desgin.js
import express from 'express';
import { protect } from '../middleware/auth.js';
import { designUpload } from '../config/designMulter.js';
import { createDesign, getMyDesigns,deleteDesign } from '../controllers/design.js';


const router = express.Router();

router.use(protect);
router.post('/', designUpload, createDesign);
router.get('/my-designs', getMyDesigns);
router.delete('/:id', deleteDesign);

export default router;
