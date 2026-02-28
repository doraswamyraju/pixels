//backend/routes/admin.js
import express from 'express';
//import { loginAdmin } from '../controllers/auth.js';
import { protect, authorizeAdmin } from '../middleware/auth.js';
import categoryRouter from './category.js';
import templateRouter from './template.js';
import frameRouter from './frame.js';
import userRoutes from './userRoutes.js';
import {userUpload} from '../config/userMulter.js';

const router = express.Router();

// Public routes
//router.post('/login', loginAdmin); // Now at /api/admin/login

// Protected routes
router.use(protect);
router.use(authorizeAdmin);

router.get('/dashboard', (req, res) => {
  res.json({ message: 'Admin dashboard, accessed by ' + req.user.email });
});

router.use('/categories',categoryRouter);
router.use('/templates',templateRouter);
router.use('/frames',frameRouter);
router.use('/users',userRoutes);

export default router;
