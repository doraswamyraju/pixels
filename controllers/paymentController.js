// backend/controllers/paymentController.js
import asyncHandler from 'express-async-handler';
import Razorpay from 'razorpay';
import crypto from 'crypto'; // Node.js built-in module
import User from '../models/User.js'; // Your User model
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken'; // Add this import

dotenv.config();

// Initialize Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Define valid pricing configurations on the backend
const pricingConfig = {
  // COMMENTED OUT: ₹1 trial plan
  // trial_week: { amount: 1, durationDays: 7, description: '7-Day Trial Plan' },

  // NEW: Free trial plan
  free_trial: { amount: 0, durationDays: 7, description: '7-Day Free Trial', isFree: true },

  // REMOVED: First 100 clients special offer
  // annual_first100: { amount: 365, durationMonths: 12, description: 'Annual Plan (First 100 Clients Special)' },

  annual_standard: { amount: 3650, durationMonths: 12, description: 'Standard Annual Plan' },
};

/**
 * @desc Activate free trial for user
 * @route POST /api/razorpay/activate-free-trial
 * @access Private (User authenticated)
 */
export const activateFreeTrial = asyncHandler(async (req, res) => {
  const { userId, planType } = req.body;

  // Validate plan type
  if (planType !== 'free_trial' || !pricingConfig[planType]) {
    return res.status(400).json({
      status: 'fail',
      message: 'Invalid plan type for free trial.'
    });
  }

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        status: 'fail',
        message: 'User not found.'
      });
    }

    // Check if user has already used free trial
    if (user.hasUsedFreeTrial) {
      return res.status(400).json({
        status: 'fail',
        message: 'Free trial has already been used for this account.'
      });
    }

    // Activate free trial
    const subscriptionStartDate = new Date();
    const subscriptionEndDate = new Date(subscriptionStartDate);
    subscriptionEndDate.setDate(subscriptionEndDate.getDate() + pricingConfig[planType].durationDays);

    user.isPaid = true;
    user.subscriptionStartDate = subscriptionStartDate;
    user.subscriptionEndDate = subscriptionEndDate;
    user.hasUsedFreeTrial = true; // Mark that user has used free trial
    user.lastPaymentDetails = {
      paymentId: `free_trial_${Date.now()}`,
      orderId: `free_trial_order_${Date.now()}`,
      method: 'free_trial',
      amount: 0,
      currency: 'INR',
      status: 'completed',
      capturedAt: new Date(),
      planType: planType,
    };

    await user.save({ validateBeforeSave: false });

    // Generate new token with updated user status
    const token = jwt.sign(
      { id: user._id, email: user.email, userType: user.userType, isPaid: user.isPaid },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.status(200).json({
      status: 'success',
      message: 'Free trial activated successfully!',
      token: token
    });

  } catch (error) {
    console.error('Error activating free trial:', error);
    res.status(500).json({
      status: 'fail',
      message: 'Failed to activate free trial.'
    });
  }
});

/**
 * @desc Create a Razorpay Order
 * @route POST /api/razorpay/order
 * @access Private (User authenticated)
 */
export const createRazorpayOrder = asyncHandler(async (req, res) => {
  const { amount, currency = 'INR', receiptId, planType } = req.body; // <--- NEW: Receive planType

  // --- Server-side validation of planType and amount ---
  if (!planType || !pricingConfig[planType]) {
    return res.status(400).json({ message: 'Invalid subscription plan selected.' });
  }

  // Don't allow free trial through payment gateway
  if (planType === 'free_trial') {
    return res.status(400).json({ message: 'Free trial should be activated through the free trial endpoint.' });
  }

  const expectedAmount = pricingConfig[planType].amount;
  if (amount !== expectedAmount) {
    // This check is crucial to prevent client-side tampering of the amount
    return res.status(400).json({ message: `Mismatched amount for ${planType}. Expected ${expectedAmount}, received ${amount}.` });
  }


  // Define options for the order
  const options = {
    amount: amount * 100, // amount in paisa
    currency,
    receipt: receiptId || req.user.id, // Use user ID as receipt for tracking
    payment_capture: 1, // 1 for automatic capture
    notes: { // Pass custom notes to Razorpay, which will be available in webhook
      userId: receiptId || req.user.id,
      planType: planType, // <--- NEW: Pass planType to Razorpay for webhook verification
      // You can add other notes like 'clientIp: req.ip' etc.
    }
  };

  try {
    const order = await razorpay.orders.create(options);
    res.status(200).json({
      status: 'success',
      orderId: order.id,
      currency: order.currency,
      amount: order.amount / 100, // Send amount back in original unit
      // You can also send other order details if needed
    });
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    res.status(500).json({ status: 'error', message: 'Failed to create Razorpay order.' });
  }
});

/**
 * @desc Handle Razorpay Webhook notifications
 * @route POST /api/razorpay/webhook
 * @access Public (Razorpay will call this)
 */
export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET; // A secret you define in Razorpay Dashboard -> Webhooks

  // Verify the webhook signature
  const shasum = crypto.createHmac('sha256', secret);
  shasum.update(JSON.stringify(req.body));
  const digest = shasum.digest('hex');

  if (digest === req.headers['x-razorpay-signature']) {
    const event = req.body.event;
    const payment = req.body.payload.payment.entity; // The payment object

    console.log('Received Razorpay Webhook Event:', event);
    console.log('Payment Entity:', payment);

    switch (event) {
      case 'payment.captured': // When payment is successful and captured
        const userId = payment.notes?.userId; // Retrieve userId from notes
        const planType = payment.notes?.planType; // <--- NEW: Retrieve planType from notes

        if (!userId || !planType) {
          console.error('Webhook: userId or planType not found in payment notes.');
          return res.status(400).send('Bad Request: userId or planType missing.');
        }

        // Skip free trial in webhook
        if (planType === 'free_trial') {
          console.log('Webhook: Skipping free trial plan type.');
          return res.status(200).send('OK - Free trial skipped');
        }

        // Validate planType against pricingConfig (important for security)
        if (!pricingConfig[planType]) {
          console.error(`Webhook: Invalid planType received: ${planType}`);
          return res.status(400).send('Bad Request: Invalid planType.');
        }

        const user = await User.findById(userId);

        if (!user) {
          console.error(`Webhook: User with ID ${userId} not found.`);
          return res.status(404).send('User Not Found');
        }

        // Prevent re-processing the same payment
        if (user.lastPaymentDetails && user.lastPaymentDetails.paymentId === payment.id) {
            console.log(`Webhook: Payment ID ${payment.id} already processed for user ${userId}. Skipping.`);
            return res.status(200).send('OK - Payment already processed');
        }

        // Update user's subscription status based on planType
        const subscriptionStartDate = new Date(); // Correctly set the start date to the current time
        user.isPaid = true;
        user.subscriptionStartDate = subscriptionStartDate;

        const subscriptionEndDate = new Date(subscriptionStartDate); // Create a new Date object based on the start date
        // --- UPDATED: Handle both monthly and daily durations ---
        if (pricingConfig[planType].durationMonths) {
          const durationMonths = pricingConfig[planType].durationMonths;
          subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + durationMonths); // Add the duration to the new object
        } else if (pricingConfig[planType].durationDays) {
          const durationDays = pricingConfig[planType].durationDays;
          subscriptionEndDate.setDate(subscriptionEndDate.getDate() + durationDays); // Add the duration to the new object
        }
        user.subscriptionEndDate = subscriptionEndDate;

        // --- NEW: Store detailed payment information and planType ---
        user.lastPaymentDetails = {
          paymentId: payment.id,
          orderId: payment.order_id,
          method: payment.method,
          amount: payment.amount / 100, // Convert paisa back to currency unit
          currency: payment.currency,
          status: payment.status,
          capturedAt: new Date(payment.created_at * 1000), // Razorpay sends Unix timestamp in seconds
          planType: planType, // <--- Store the planType in user's payment details
        };
        // --- END NEW ---

        await user.save({ validateBeforeSave: false }); // Skip validation if not all fields are always present
        console.log(`Webhook: User ${userId} subscription activated for plan ${planType} and payment details stored.`);
        break;

      case 'payment.failed':
        console.log(`Webhook: Payment failed for Order ID: ${payment.order_id}, Payment ID: ${payment.id}`);
        // Implement logic for failed payments, e.g., send notification to user, log error
        break;
    }

    res.status(200).send('OK'); // Acknowledge the webhook
  } else {
    console.warn('Webhook signature mismatch!');
    res.status(400).send('Invalid signature'); // Reject if signature doesn't match
  }
});


/**
 * @desc Verify a payment directly from the client
 * @route POST /api/razorpay/verify-payment
 * @access Private (User authenticated)
 */
export const verifyPayment = asyncHandler(async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    userId,
    planType
  } = req.body;

  // Skip free trial verification
  if (planType === 'free_trial') {
    return res.status(400).json({
      status: 'error',
      message: 'Free trial should be activated through the free trial endpoint.'
    });
  }

  // IMPORTANT: The backend must re-create the signature string for verification.
  // The signature is a HMAC-SHA256 hash of the order ID and payment ID.
  const generated_signature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(razorpay_order_id + '|' + razorpay_payment_id)
    .digest('hex');

  // Verify the signature
  if (generated_signature !== razorpay_signature) {
    console.error('Manual verification failed: Signature mismatch.');
    return res.status(400).json({ status: 'error', message: 'Payment verification failed due to signature mismatch.' });
  }

  // Signature is valid, now proceed to update user subscription
  const user = await User.findById(userId);
  if (!user) {
    return res.status(404).json({ status: 'error', message: 'User not found.' });
  }

  // Prevent re-processing the same payment
  if (user.lastPaymentDetails?.paymentId === razorpay_payment_id) {
    return res.status(200).json({ status: 'success', message: 'Payment already verified.' });
  }

  // Update user's subscription status based on planType
  const subscriptionStartDate = new Date();
  user.isPaid = true;
  user.subscriptionStartDate = subscriptionStartDate;

  const subscriptionEndDate = new Date(subscriptionStartDate);
  if (pricingConfig[planType].durationMonths) {
    const durationMonths = pricingConfig[planType].durationMonths;
    subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + durationMonths);
  } else if (pricingConfig[planType].durationDays) {
    const durationDays = pricingConfig[planType].durationDays;
    subscriptionEndDate.setDate(subscriptionEndDate.getDate() + durationDays);
  }
  user.subscriptionEndDate = subscriptionEndDate;

  user.lastPaymentDetails = {
    paymentId: razorpay_payment_id,
    orderId: razorpay_order_id,
    method: 'online', // This is just an assumption; could be more specific
    amount: pricingConfig[planType].amount,
    currency: 'INR',
    status: 'captured', // Assume captured for a successful verification
    capturedAt: new Date(),
    planType: planType,
  };

  await user.save({ validateBeforeSave: false });

  res.status(200).json({ status: 'success', message: 'Payment successful and account activated!' });
});