const express = require('express');
const router = express.Router();

const prisma = require('../prisma');

const { authenticateToken, authorizeRole } = require('../middleware/auth');

const multer = require('multer');
const crypto = require('crypto');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed.'));
    }

    cb(null, true);
  },
});

const getEncryptionKey = () => {
  const key = Buffer.from(process.env.KYC_ENCRYPTION_KEY || '', 'base64');

  if (key.length !== 32) {
    throw new Error('Invalid KYC_ENCRYPTION_KEY. A 32-byte key is required.');
  }

  return key;
};

const encryptEWayBillPdf = (buffer) => {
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

const isValidPdf = (buffer) => {
  return buffer
    .subarray(0, 5)
    .toString('ascii') === '%PDF-';
};
// CUSTOMER: Submit E-Way Bill with encrypted PDF
router.post(
  '/',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  upload.single('document'),
  async (req, res) => {
    try {
      const {
        shipmentId,
        ewayBillNumber,
        validFrom,
        validUntil,
        invoiceNumber,
        invoiceDate,
      } = req.body;

      if (!shipmentId || !ewayBillNumber) {
        return res.status(400).json({
          success: false,
          message: 'Shipment ID and E-Way Bill Number are required.',
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Please upload the official E-Way Bill PDF.',
        });
      }

      if (!isValidPdf(req.file.buffer)) {
        return res.status(400).json({
          success: false,
          message: 'The uploaded file is not a valid PDF.',
        });
      }

      const billNumber = String(ewayBillNumber).trim();

      if (!/^\d{12}$/.test(billNumber)) {
        return res.status(400).json({
          success: false,
          message: 'E-Way Bill Number must contain exactly 12 digits.',
        });
      }

      const parsedValidFrom = validFrom ? new Date(validFrom) : null;
      const parsedValidUntil = validUntil ? new Date(validUntil) : null;
      const parsedInvoiceDate = invoiceDate ? new Date(invoiceDate) : null;

      if (
        (parsedValidFrom && Number.isNaN(parsedValidFrom.getTime())) ||
        (parsedValidUntil && Number.isNaN(parsedValidUntil.getTime())) ||
        (parsedInvoiceDate && Number.isNaN(parsedInvoiceDate.getTime()))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide valid dates.',
        });
      }

      if (
        parsedValidFrom &&
        parsedValidUntil &&
        parsedValidUntil < parsedValidFrom
      ) {
        return res.status(400).json({
          success: false,
          message: 'Validity end date cannot be before the start date.',
        });
      }

      const shipment = await prisma.shipment.findFirst({
        where: {
          id: shipmentId,
          customerId: req.user.userId,
        },
      });

      if (!shipment) {
        return res.status(404).json({
          success: false,
          message: 'Shipment not found.',
        });
      }

      const existing = await prisma.eWayBill.findUnique({
        where: {
          ewayBillNumber: billNumber,
        },
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'This E-Way Bill Number has already been submitted.',
        });
      }

      const encryptedPdf = encryptEWayBillPdf(req.file.buffer);

      const ewayBill = await prisma.eWayBill.create({
        data: {
          shipmentId,
          ewayBillNumber: billNumber,
          validFrom: parsedValidFrom,
          validUntil: parsedValidUntil,
          invoiceNumber: invoiceNumber || null,
          invoiceDate: parsedInvoiceDate,

          originalName: req.file.originalname,
          mimeType: 'application/pdf',
          fileSize: req.file.size,

          encryptedData: encryptedPdf.encryptedData,
          encryptionIv: encryptedPdf.encryptionIv,
          authTag: encryptedPdf.authTag,

          documentUrl: null,
          status: 'SUBMITTED',
          verificationStatus: 'NOT_VERIFIED',
        },
      });

      return res.status(201).json({
        success: true,
        message: 'E-Way Bill and PDF submitted successfully.',
        ewayBill: {
          id: ewayBill.id,
          shipmentId: ewayBill.shipmentId,
          ewayBillNumber: ewayBill.ewayBillNumber,
          originalName: ewayBill.originalName,
          fileSize: ewayBill.fileSize,
          validFrom: ewayBill.validFrom,
          validUntil: ewayBill.validUntil,
          status: ewayBill.status,
          verificationStatus: ewayBill.verificationStatus,
          submittedAt: ewayBill.submittedAt,
        },
      });
    } catch (error) {
      console.error('Submit E-Way Bill Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to submit E-Way Bill.',
      });
    }
  }
);
// CUSTOMER: Get E-Way Bills
router.get(
  '/',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const ewayBills = await prisma.eWayBill.findMany({
  where: {
    shipment: {
      customerId: req.user.userId,
    },
  },
  select: {
    id: true,
    shipmentId: true,
    ewayBillNumber: true,
    originalName: true,
    mimeType: true,
    fileSize: true,
    validFrom: true,
    validUntil: true,
    invoiceNumber: true,
    invoiceDate: true,
    status: true,
    verificationStatus: true,
    submittedAt: true,
    createdAt: true,
    shipment: {
      select: {
        id: true,
        trackingId: true,
        status: true,
      },
    },
  },
  orderBy: {
    createdAt: 'desc',
  },
});

      return res.json({
        success: true,
        ewayBills,
      });
    } catch (error) {
      console.error('Get E-Way Bills Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch E-Way Bills.',
      });
    }
  }
);
// CUSTOMER / ADMIN: Download E-Way Bill PDF
router.get(
  '/:id/document',
  authenticateToken,
  authorizeRole('CUSTOMER', 'ADMIN'),
  async (req, res) => {
    try {
      const ewayBill = await prisma.eWayBill.findUnique({
        where: {
          id: req.params.id,
        },
        include: {
          shipment: {
            select: {
              customerId: true,
            },
          },
        },
      });

      if (!ewayBill) {
        return res.status(404).json({
          success: false,
          message: 'E-Way Bill not found.',
        });
      }

      if (
        req.user.role === 'CUSTOMER' &&
        ewayBill.shipment.customerId !== req.user.userId
      ) {
        return res.status(403).json({
          success: false,
          message: 'You cannot access this document.',
        });
      }

      if (
        !ewayBill.encryptedData ||
        !ewayBill.encryptionIv ||
        !ewayBill.authTag
      ) {
        return res.status(404).json({
          success: false,
          message: 'E-Way Bill PDF is not available.',
        });
      }

      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        getEncryptionKey(),
        Buffer.from(ewayBill.encryptionIv, 'hex')
      );

      decipher.setAuthTag(Buffer.from(ewayBill.authTag, 'hex'));

      const decryptedPdf = Buffer.concat([
        decipher.update(ewayBill.encryptedData),
        decipher.final(),
      ]);

      const safeFilename = (ewayBill.originalName || 'eway-bill.pdf')
        .replace(/[^a-zA-Z0-9._-]/g, '_');

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFilename}"`
      );
      res.setHeader('Content-Length', decryptedPdf.length);
      res.setHeader('Cache-Control', 'no-store');

      return res.send(decryptedPdf);
    } catch (error) {
      console.error('Download E-Way Bill Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to download E-Way Bill PDF.',
      });
    }
  }
);
// ADMIN: View all submitted E-Way Bills
router.get(
  '/admin/all',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
    const ewayBills = await prisma.eWayBill.findMany({
  select: {
    id: true,
    shipmentId: true,
    ewayBillNumber: true,
    originalName: true,
    mimeType: true,
    fileSize: true,
    validFrom: true,
    validUntil: true,
    invoiceNumber: true,
    invoiceDate: true,
    status: true,
    verificationStatus: true,
    submittedAt: true,
    createdAt: true,
    shipment: {
      select: {
        id: true,
        trackingId: true,
        customerId: true,
        status: true,
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            companyName: true,
          },
        },
      },
    },
  },
  orderBy: {
    createdAt: 'desc',
  },
});

      return res.json({
        success: true,
        ewayBills,
      });
    } catch (error) {
      console.error('Admin E-Way Bills Error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch E-Way Bills.',
      });
    }
  }
);
module.exports = router;