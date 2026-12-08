
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD,
  },
});

async function sendPasswordResetOTP(email, otp) {
  await transporter.sendMail({
    from: `"ShipNext" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'ShipNext - Password Reset OTP',
    text: `Your ShipNext password reset OTP is ${otp}. It is valid for 10 minutes. Do not share this OTP with anyone.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:25px;border:1px solid #eee;border-radius:12px;">
        <h2 style="color:#ff4b2b;">ShipNext</h2>
        <h3>Password Reset Verification</h3>
        <p>Your password reset OTP is:</p>
        <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#222;padding:15px 0;">
          ${otp}
        </div>
        <p>This OTP expires in <strong>10 minutes</strong>.</p>
        <p>If you did not request a password reset, please ignore this email.</p>
        <hr />
        <p style="font-size:12px;color:#888;">ShipNext Security Team</p>
      </div>
    `,
  });
}

module.exports = { sendPasswordResetOTP };
