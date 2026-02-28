//backend/routes/auth.js
import express from 'express';
import { protect } from '../middleware/auth.js';
import { userUpload } from '../config/userMulter.js';
import { 
  loginUser,
  register, 
  updateProfile, 
  updatePassword, 
  getMe,
  forgotPassword,
  resetPassword,
  paymentSuccess // <--- NEW IMPORT
} from '../controllers/auth.js';

const router = express.Router();

// Public routes
router.post('/register', userUpload, register);
router.post('/login', loginUser);

// Password Reset Routes
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

// Payment Success Route (can be public or protected by webhook secret)
router.post('/payment-success', paymentSuccess); // <--- NEW ROUTE

// Protected routes (require valid JWT)
router.use(protect);
router.get('/me', getMe);
router.put('/profile', userUpload, updateProfile);
router.put('/update-password', updatePassword);

export default router;