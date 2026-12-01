
const express = require('express');
const router = express.Router();
const prisma = require('../prisma');
const multer = require('multer');
const cloudinary = require('../config/cloudinary');

const {
  authenticateToken,
  authorizeRole,
} = require('../middleware/auth');

router.use(authenticateToken, authorizeRole('CUSTOMER'));

// Default shipping label settings
const defaults = {
  labelSize: '4X6',
  orientation: 'PORTRAIT',
  showLogo: true,
  showCompanyName: true,
  showSenderPhone: true,
  showReceiverPhone: true,
  showOrderId: true,
  showPaymentMode: true,
  barcodeFormat: 'CODE128',
  brandLogoUrl: null,
};

// Multer configuration for customer logo uploads
const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 2 MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(null, false);
    }

    cb(null, true);
  },
});

// Handle upload errors
const handleLogoUpload = (req, res, next) => {
  logoUpload.single('logo')(req, res, (error) => {
    if (error) {
      return res.status(
        error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
      ).json({
        success: false,
        message:
          error.code === 'LIMIT_FILE_SIZE'
            ? 'Logo size cannot exceed 2 MB.'
            : 'Logo upload failed.',
      });
    }

    next();
  });
};

// UPLOAD CUSTOMER COMPANY LOGO
router.post('/logo', handleLogoUpload, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid PNG, JPG or WEBP logo.',
      });
    }

    // Upload logo to Cloudinary
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'shipnext/customer-logos',
          public_id: req.user.userId,
          overwrite: true,
          resource_type: 'image',
          allowed_formats: ['png', 'jpg', 'jpeg', 'webp'],
        },
        (error, result) => {
          if (error) {
            return reject(error);
          }

          resolve(result);
        }
      );

      stream.end(req.file.buffer);
    });

    // Save the uploaded logo URL for this customer
    const settings = await prisma.shippingLabelSettings.upsert({
      where: {
        userId: req.user.userId,
      },
      create: {
        userId: req.user.userId,
        ...defaults,
        brandLogoUrl: result.secure_url,
      },
      update: {
        brandLogoUrl: result.secure_url,
      },
    });

    return res.json({
      success: true,
      message: 'Company logo uploaded successfully.',
      logoUrl: settings.brandLogoUrl,
      settings,
    });

  } catch (error) {
    console.error('Customer logo upload error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to upload company logo.',
    });
  }
});

// GET CUSTOMER LABEL SETTINGS
router.get('/me', async (req, res) => {
  try {
    const settings = await prisma.shippingLabelSettings.upsert({
      where: {
        userId: req.user.userId,
      },
      update: {},
      create: {
        userId: req.user.userId,
        ...defaults,
      },
    });

    return res.json({
      success: true,
      settings,
    });

  } catch (error) {
    console.error('Get label settings error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to load shipping label settings.',
    });
  }
});

// UPDATE CUSTOMER LABEL SETTINGS
router.put('/me', async (req, res) => {
  try {
    const {
      labelSize,
      orientation,
      showLogo,
      brandLogoUrl,
      showCompanyName,
      showSenderPhone,
      showReceiverPhone,
      showOrderId,
      showPaymentMode,
      barcodeFormat,
    } = req.body;

    const settings = await prisma.shippingLabelSettings.upsert({
      where: {
        userId: req.user.userId,
      },
      create: {
        userId: req.user.userId,
        ...defaults,
        labelSize,
        orientation,
        showLogo,
        brandLogoUrl,
        showCompanyName,
        showSenderPhone,
        showReceiverPhone,
        showOrderId,
        showPaymentMode,
        barcodeFormat,
      },
      update: {
        labelSize,
        orientation,
        showLogo,
        brandLogoUrl,
        showCompanyName,
        showSenderPhone,
        showReceiverPhone,
        showOrderId,
        showPaymentMode,
        barcodeFormat,
      },
    });

    return res.json({
      success: true,
      message: 'Shipping label settings saved successfully.',
      settings,
    });

  } catch (error) {
    console.error('Update label settings error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to save shipping label settings.',
    });
  }
});

module.exports = router;
