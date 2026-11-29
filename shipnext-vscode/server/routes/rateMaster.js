
const express = require('express');
const prisma = require('../prisma');
const {
  authenticateToken,
  authorizeRole
} = require('../middleware/auth');

const router = express.Router();

const COURIERS = [
  'DELHIVERY',
  'SKYKING',
  'BLUE_DART',
  'SHADOWFAX'
];

const MODES = [
  'EXPRESS_AIR',
  'NORMAL_AIR',
  'EXPRESS_SURFACE',
  'NORMAL_SURFACE'
];

const ZONES = ['A', 'B', 'C1', 'C2', 'D1', 'D2', 'E', 'F'];

function validateRate(data) {
  const {
    name,
    courierPartner,
    shippingMode,
    zone,
    baseWeightGrams,
    baseCharge,
    slabs = []
  } = data;

  if (!name?.trim()) return 'Rate name is required.';
  if (!COURIERS.includes(courierPartner)) return 'Invalid courier partner.';
  if (!MODES.includes(shippingMode)) return 'Invalid shipping mode.';
  if (!ZONES.includes(zone)) return 'Invalid zone.';

  if (!Number.isInteger(Number(baseWeightGrams)) ||
      Number(baseWeightGrams) < 500) {
    return 'Base weight must be at least 500 grams.';
  }

  if (!Number.isFinite(Number(baseCharge)) || Number(baseCharge) < 0) {
    return 'Enter a valid base charge.';
  }

  if (!Array.isArray(slabs)) return 'Invalid rate slabs.';

  const sorted = [...slabs].sort(
    (a, b) => Number(a.startsAfterWeightGrams) -
              Number(b.startsAfterWeightGrams)
  );

  for (let i = 0; i < sorted.length; i++) {
    const slab = sorted[i];

    const start = Number(slab.startsAfterWeightGrams);
    const end = Number(slab.endsAtWeightGrams);
    const weight = Number(slab.slabWeightGrams);
    const charge = Number(slab.chargePerSlab);

    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      !Number.isInteger(weight) ||
      start < Number(baseWeightGrams) ||
      end <= start ||
      weight <= 0 ||
      !Number.isFinite(charge) ||
      charge < 0
    ) {
      return 'One or more rate slabs contain invalid values.';
    }

    if (i > 0 &&
        start < Number(sorted[i - 1].endsAtWeightGrams)) {
      return 'Rate slabs must not overlap.';
    }
  }

  return null;
}

function prepareData(data) {
  return {
    name: data.name.trim(),
    customerId: data.customerId || null,
    courierPartner: data.courierPartner,
    shippingMode: data.shippingMode,
    zone: data.zone,
    baseWeightGrams: Number(data.baseWeightGrams),
    baseCharge: Number(data.baseCharge),
    isActive: data.isActive !== false,
    effectiveFrom: data.effectiveFrom
      ? new Date(data.effectiveFrom)
      : new Date(),
    effectiveTo: data.effectiveTo
      ? new Date(data.effectiveTo)
      : null,
    slabs: {
      create: (data.slabs || []).map(slab => ({
        startsAfterWeightGrams: Number(slab.startsAfterWeightGrams),
        endsAtWeightGrams: Number(slab.endsAtWeightGrams),
        slabWeightGrams: Number(slab.slabWeightGrams),
        chargePerSlab: Number(slab.chargePerSlab)
      }))
    }
  };
}

// GET ALL RATE CARDS
router.get(
  '/',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const rates = await prisma.rateMaster.findMany({
        include: {
          slabs: {
            orderBy: { startsAfterWeightGrams: 'asc' }
          },
          customer: {
            select: {
              id: true,
              name: true,
              email: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      res.json({ success: true, rates });
    } catch (error) {
      console.error('Rate Master list error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to load rate cards.'
      });
    }
  }
);

// CREATE RATE CARD
router.post(
  '/',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const error = validateRate(req.body);
      if (error) {
        return res.status(400).json({ success: false, message: error });
      }

      if (req.body.customerId) {
        const customer = await prisma.user.findFirst({
          where: {
            id: req.body.customerId,
            role: 'CUSTOMER'
          }
        });

        if (!customer) {
          return res.status(400).json({
            success: false,
            message: 'Selected customer was not found.'
          });
        }
      }

      const rate = await prisma.rateMaster.create({
        data: prepareData(req.body),
        include: { slabs: true, customer: true }
      });

      res.status(201).json({
        success: true,
        message: 'Rate card created successfully.',
        rate
      });
    } catch (error) {
      console.error('Rate Master create error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to create rate card.'
      });
    }
  }
);

// UPDATE RATE CARD
router.put(
  '/:id',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const error = validateRate(req.body);
      if (error) {
        return res.status(400).json({ success: false, message: error });
      }

      const existing = await prisma.rateMaster.findUnique({
        where: { id: req.params.id }
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Rate card not found.'
        });
      }

      if (req.body.customerId) {
        const customer = await prisma.user.findFirst({
          where: {
            id: req.body.customerId,
            role: 'CUSTOMER'
          }
        });

        if (!customer) {
          return res.status(400).json({
            success: false,
            message: 'Selected customer was not found.'
          });
        }
      }

      const data = prepareData(req.body);
      const { slabs, ...rateData } = data;

      const rate = await prisma.$transaction(async tx => {
        await tx.rateMaster.update({
          where: { id: req.params.id },
          data: rateData
        });

        await tx.rateMasterSlab.deleteMany({
          where: { rateMasterId: req.params.id }
        });

        return tx.rateMaster.update({
          where: { id: req.params.id },
          data: slabs,
          include: { slabs: true, customer: true }
        });
      });

      res.json({
        success: true,
        message: 'Rate card updated successfully.',
        rate
      });
    } catch (error) {
      console.error('Rate Master update error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to update rate card.'
      });
    }
  }
);

// ACTIVATE / DEACTIVATE RATE CARD
router.patch(
  '/:id/status',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      if (typeof req.body.isActive !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'isActive must be true or false.'
        });
      }

      const rate = await prisma.rateMaster.update({
        where: { id: req.params.id },
        data: { isActive: req.body.isActive }
      });

      res.json({
        success: true,
        message: 'Rate card status updated.',
        rate
      });
    } catch (error) {
      console.error('Rate Master status error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to update rate card status.'
      });
    }
  }
);

module.exports = router;
