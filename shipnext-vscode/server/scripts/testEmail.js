
require('dotenv').config();

const { sendPasswordResetOTP } = require('../utils/emailService');

async function testEmail() {
  try {
    await sendPasswordResetOTP(
      process.env.EMAIL_USER,
      '123456'
    );

    console.log('SUCCESS: Test OTP email sent!');
  } catch (error) {
    console.error('EMAIL ERROR:', error.message);
  }
}

testEmail();
