
const express = require('express');
const Razorpay = require('razorpay');
const { authenticateToken, authorizeRole } = require('../middleware/auth');

const router = express.Router();

function getRazorpay() {
  if (
    !process.env.RAZORPAY_KEY_ID ||
    !process.env.RAZORPAY_KEY_SECRET
  ) {
    throw new Error('Razorpay API credentials are not configured.');
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

// GET: Fetch regular settlement history (READ ONLY)
router.get(
  '/',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const razorpay = getRazorpay();

      const settlements = await razorpay.settlements.all({
        count: 100,
        skip: 0,
      });

      return res.json({
        success: true,
        settlements: settlements.items || [],
      });
    } catch (error) {
      console.error('Razorpay settlements error:', {
  message: error?.message,
  stack: error?.stack,
  statusCode: error?.statusCode,
  error: error?.error
});

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch Razorpay settlements.',
      });
    }
  }
);

module.exports = router;
