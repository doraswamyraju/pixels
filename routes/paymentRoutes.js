// backend/routes/paymentRoutes.js
import express from 'express';
import { createRazorpayOrder, handleRazorpayWebhook, verifyPayment, activateFreeTrial } from '../controllers/paymentController.js';
import { protect } from '../middleware/auth.js'; // Assuming you want to protect order creation

const router = express.Router();

// Route to create a new Razorpay order
// This should be protected so only authenticated users can create orders for themselves
router.post('/razorpay/order', protect, createRazorpayOrder);

// NEW: Add a route for manual payment verification from the client
// This route is protected as it requires a valid user token
router.post('/razorpay/verify-payment', protect, verifyPayment);

// NEW: Route to activate free trial
router.post('/razorpay/activate-free-trial', protect, activateFreeTrial);

// Webhook endpoint: Razorpay sends payment success/failure notifications here
// This route must be publicly accessible to Razorpay, but secured with signature verification
router.post('/razorpay/webhook', handleRazorpayWebhook);

export default router;