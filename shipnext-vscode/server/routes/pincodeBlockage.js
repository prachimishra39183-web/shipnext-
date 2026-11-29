
const express = require('express');
const prisma = require('../prisma');

const {
  authenticateToken,
  authorizeRole,
} = require('../middleware/auth');

const router = express.Router();

const VALID_COURIERS = [
  'ALL',
  'DELHIVERY',
  'SKYKING',
  'BLUE_DART',
  'SHADOWFAX',
];

const validatePincode = (pin) => /^\d{6}$/.test(String(pin || '').trim());

const normalizeCourier = (courier) =>
  String(courier || 'ALL').trim().toUpperCase();

// ADMIN: View all blocked PIN codes
router.get(
  '/',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const blockedPincodes = await prisma.blockedPincode.findMany({
        orderBy: { createdAt: 'desc' },
      });

      return res.json({
        success: true,
        blockedPincodes,
      });
    } catch (error) {
      console.error('Fetch blocked PINs error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to fetch blocked PIN codes.',
      });
    }
  }
);

// ADMIN: Block one PIN code for a selected courier
router.post(
  '/block',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const pincode = String(req.body.pincode || '').trim();
      const reason = String(req.body.reason || '').trim();
      const courierPartner = normalizeCourier(req.body.courierPartner);

      if (!validatePincode(pincode)) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid six-digit PIN code.',
        });
      }

      if (!VALID_COURIERS.includes(courierPartner)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid courier partner.',
        });
      }

      const blocked = await prisma.blockedPincode.create({
        data: {
          pincode,
          courierPartner,
          reason: reason || null,
          blockedBy: req.user.userId,
        },
      });

      return res.status(201).json({
        success: true,
        message: `PIN code ${pincode} blocked for ${courierPartner === 'ALL' ? 'all courier partners' : courierPartner}.`,
        blocked,
      });
    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'This PIN code is already blocked for this courier.',
        });
      }

      console.error('Block PIN error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to block PIN code.',
      });
    }
  }
);

// ADMIN: Bulk block multiple PIN codes
router.post(
  '/bulk-block',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const rawPincodes = req.body.pincodes;
      const reason = String(req.body.reason || '').trim();
      const courierPartner = normalizeCourier(req.body.courierPartner);

      if (!Array.isArray(rawPincodes) || rawPincodes.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Provide at least one PIN code.',
        });
      }

      if (!VALID_COURIERS.includes(courierPartner)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid courier partner.',
        });
      }

      const pincodes = [
        ...new Set(
          rawPincodes.map((pin) => String(pin).trim()).filter(Boolean)
        ),
      ];

      const invalidPincodes = pincodes.filter(
        (pin) => !validatePincode(pin)
      );

      if (invalidPincodes.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Some PIN codes are invalid. Each PIN must contain six digits.',
          invalidPincodes,
        });
      }

      const result = await prisma.blockedPincode.createMany({
        data: pincodes.map((pincode) => ({
          pincode,
          courierPartner,
          reason: reason || null,
          blockedBy: req.user.userId,
        })),
        skipDuplicates: true,
      });

      const blockedPincodes = await prisma.blockedPincode.findMany({
        where: {
          pincode: { in: pincodes },
          courierPartner,
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.status(201).json({
        success: true,
        message: `${result.count} PIN code(s) newly blocked successfully.`,
        newlyBlocked: result.count,
        alreadyBlocked: pincodes.length - result.count,
        blockedPincodes,
      });
    } catch (error) {
      console.error('Bulk block PIN error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to bulk block PIN codes.',
      });
    }
  }
);

// ADMIN: Unblock a PIN code for a specific courier
router.delete(
  '/:pincode/:courierPartner',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const pincode = String(req.params.pincode || '').trim();
      const courierPartner = normalizeCourier(req.params.courierPartner);

      if (!validatePincode(pincode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid PIN code.',
        });
      }

      if (!VALID_COURIERS.includes(courierPartner)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid courier partner.',
        });
      }

      const result = await prisma.blockedPincode.deleteMany({
        where: {
          pincode,
          courierPartner,
        },
      });

      if (result.count === 0) {
        return res.status(404).json({
          success: false,
          message: 'Blocked PIN code not found for this courier.',
        });
      }

      return res.json({
        success: true,
        message: `PIN code ${pincode} unblocked for ${courierPartner}.`,
      });
    } catch (error) {
      console.error('Unblock PIN error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to unblock PIN code.',
      });
    }
  }
);

// ADMIN: Legacy unblock route (removes all courier restrictions for this PIN)
router.delete(
  '/:pincode',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const pincode = String(req.params.pincode || '').trim();

      if (!validatePincode(pincode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid PIN code.',
        });
      }

      const result = await prisma.blockedPincode.deleteMany({
        where: { pincode },
      });

      if (result.count === 0) {
        return res.status(404).json({
          success: false,
          message: 'Blocked PIN code not found.',
        });
      }

      return res.json({
        success: true,
        message: `All blockage records for PIN ${pincode} have been removed.`,
      });
    } catch (error) {
      console.error('Legacy unblock PIN error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to unblock PIN code.',
      });
    }
  }
);

module.exports = router;
