const express = require('express');
const crypto = require('crypto');
const prisma = require('../prisma');
const multer = require('multer');
const {
  authenticateToken,
  authorizeRole,
} = require('../middleware/auth');

const router = express.Router();
const kycUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 3,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'application/pdf',
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(
        new Error('Only JPG, PNG and PDF documents are allowed.')
      );
    }

    cb(null, true);
  },
});

// Use the existing 32-byte base64 KYC encryption key.
const getEncryptionKey = () => {
  const key = Buffer.from(process.env.KYC_ENCRYPTION_KEY || '', 'base64');

  if (key.length !== 32) {
    throw new Error('KYC_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key.');
  }

  return key;
};
const encryptKycDocument = (buffer) => {
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    iv
  );

  const encryptedData = Buffer.concat([
    cipher.update(buffer),
    cipher.final(),
  ]);

  return {
    encryptedData,
    encryptionIv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
  };
};

// Encrypt sensitive profile values using AES-256-GCM.
const encryptValue = (value) => {
  if (!value) return null;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(String(value), 'utf8'),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
};
const isValidDocumentFile = (file) => {
  const buffer = file.buffer;

  if (file.mimetype === 'image/jpeg') {
    return buffer.subarray(0, 3).equals(
      Buffer.from([0xff, 0xd8, 0xff])
    );
  }

  if (file.mimetype === 'image/png') {
    return buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );
  }

  if (file.mimetype === 'application/pdf') {
    return buffer.subarray(0, 5).toString() === '%PDF-';
  }

  return false;
};
// Decrypt values for the authenticated customer.
const decryptValue = (value) => {
  if (!value) return '';

  const [ivText, tagText, encryptedText] = value.split(':');

  if (!ivText || !tagText || !encryptedText) {
    throw new Error('Invalid encrypted profile value.');
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivText, 'base64')
  );

  decipher.setAuthTag(Buffer.from(tagText, 'base64'));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};

// Return only the profile fields, never passwordHash.
const formatProfile = (user) => ({
  fullName: user.name || '',
  email: user.email || '',
  phone: user.phone || '',
  address: user.address || '',
  pincode: user.pincode || '',
  companyName: user.companyName || '',
city: user.city || '',
state: user.state || '',
companyLogoUrl: user.companyLogoUrl || '',

  panNumber: decryptValue(user.panNumberEncrypted),
  aadhaarNumber: decryptValue(user.aadhaarNumberEncrypted),
  gstNumber: decryptValue(user.gstNumberEncrypted),
  bankName: user.bankName || '',
  accountHolderName: user.accountHolderName || '',
  accountNumber: decryptValue(user.accountNumberEncrypted),
  branchName: user.branchName || '',
  ifscCode: user.ifscCode || '',
});

// CUSTOMER: GET OWN PROFILE
router.get(
  '/me',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const user = await prisma.user.findUnique({
  where: { id: req.user.userId },
  include: {
    customerDocuments: {
      select: {
        id: true,
        documentType: true,
        originalName: true,
        verificationStatus: true,
        rejectionReason: true,
        reviewedAt: true,
        createdAt: true,
      },
    },
  },
});
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'Profile not found.',
        });
      }

      return res.json({
  success: true,
  profile: formatProfile(user),
  documents: user.customerDocuments.map((doc) => ({
    id: doc.id,
    documentType: doc.documentType,
    originalName: doc.originalName,
    verificationStatus: doc.verificationStatus,
    rejectionReason: doc.rejectionReason,
    reviewedAt: doc.reviewedAt,
    createdAt: doc.createdAt,
  })),
});
    } catch (error) {
      console.error('Get profile error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to load profile.',
      });
    }
  }
);

// CUSTOMER: UPDATE OWN PROFILE
router.put(
  '/me',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const {
        fullName,
        email,
        phone,
        address,
        pincode,
        panNumber,
        aadhaarNumber,
        gstNumber,
        bankName,
        accountHolderName,
        accountNumber,
        branchName,
        ifscCode,
        companyName,
city,
state,
companyLogoUrl,
      } = req.body;

      const clean = (value) =>
        typeof value === 'string' ? value.trim() : '';

      const pan = clean(panNumber).toUpperCase();
      const aadhaar = clean(aadhaarNumber);
      const gst = clean(gstNumber).toUpperCase();
      const account = clean(accountNumber);
      const ifsc = clean(ifscCode).toUpperCase();
      const mobile = clean(phone);
      const pin = clean(pincode);

      if (!clean(fullName) || !clean(email)) {
        return res.status(400).json({
          success: false,
          message: 'Full name and email are required.',
        });
      }

      if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid PAN number.',
        });
      }

      if (aadhaar && !/^[0-9]{12}$/.test(aadhaar)) {
        return res.status(400).json({
          success: false,
          message: 'Aadhaar number must contain 12 digits.',
        });
      }

      if (gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(gst)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid GST number.',
        });
      }

      if (mobile && !/^[0-9]{10}$/.test(mobile)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid 10-digit mobile number.',
        });
      }

      if (pin && !/^[0-9]{6}$/.test(pin)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid 6-digit PIN code.',
        });
      }

      if (account && !/^[0-9]{6,20}$/.test(account)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid bank account number.',
        });
      }

      if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid IFSC code.',
        });
      }

      const updatedUser = await prisma.user.update({
        where: { id: req.user.userId },
        data: {
          name: clean(fullName),
          email: clean(email).toLowerCase(),
          phone: mobile || null,
          address: clean(address) || null,
          pincode: pin || null,

          panNumberEncrypted: encryptValue(pan),
          aadhaarNumberEncrypted: encryptValue(aadhaar),
          gstNumberEncrypted: encryptValue(gst),

          bankName: clean(bankName) || null,
          accountHolderName: clean(accountHolderName) || null,
          accountNumberEncrypted: encryptValue(account),
          branchName: clean(branchName) || null,
          ifscCode: ifsc || null,
          companyName: clean(companyName) || null,
city: clean(city) || null,
state: clean(state) || null,
companyLogoUrl: clean(companyLogoUrl) || null,
        },
      });

      return res.json({
        success: true,
        message: 'Profile saved successfully.',
        profile: formatProfile(updatedUser),
      });
    } catch (error) {
      console.error('Update profile error:', error);

      if (error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'This email or mobile number is already in use.',
        });
      }

      return res.status(500).json({
        success: false,
        message: 'Unable to save profile.',
      });
    }
  }
);
// CUSTOMER: UPLOAD OR REPLACE KYC DOCUMENTS
router.post(
  '/documents',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  (req, res, next) => {
    kycUpload.fields([
      { name: 'aadhaar', maxCount: 1 },
      { name: 'pan', maxCount: 1 },
      { name: 'cancelledCheque', maxCount: 1 },
    ])(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          success: false,
          message: error.message || 'Document upload failed.',
        });
      }

      next();
    });
  },
  async (req, res) => {
    try {
      const documentMapping = {
        aadhaar: 'AADHAAR',
        pan: 'PAN',
        cancelledCheque: 'CANCELLED_CHEQUE',
      };

      const files = req.files || {};
      const uploadedDocuments = Object.entries(documentMapping)
        .filter(([field]) => files[field]?.[0])
        .map(([field, documentType]) => ({
          file: files[field][0],
          documentType,
        }));

      if (uploadedDocuments.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Please select at least one KYC document.',
        });
      }

      for (const { file } of uploadedDocuments) {
        if (!isValidDocumentFile(file)) {
          return res.status(400).json({
            success: false,
            message: `Invalid file content: ${file.originalname}`,
          });
        }
      }

      const results = [];

      for (const { file, documentType } of uploadedDocuments) {
        const encrypted = encryptKycDocument(file.buffer);

        const document = await prisma.customerDocument.upsert({
          where: {
            customerId_documentType: {
              customerId: req.user.userId,
              documentType,
            },
          },
          create: {
            customerId: req.user.userId,
            documentType,
            originalName: file.originalname,
            mimeType: file.mimetype,
            fileSize: file.size,
            ...encrypted,
            verificationStatus: 'PENDING',
          },
          update: {
            originalName: file.originalname,
            mimeType: file.mimetype,
            fileSize: file.size,
            ...encrypted,

            // Every replacement requires fresh admin approval.
            verificationStatus: 'PENDING',
            reviewedAt: null,
            reviewedById: null,
            rejectionReason: null,
          },
          select: {
            id: true,
            documentType: true,
            originalName: true,
            verificationStatus: true,
            createdAt: true,
          },
        });

        results.push(document);
      }

      return res.json({
        success: true,
        message: 'KYC documents uploaded successfully. Awaiting admin verification.',
        documents: results,
      });

    } catch (error) {
      console.error('KYC upload error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to upload KYC documents.',
      });
    }
  }
);
module.exports = router;