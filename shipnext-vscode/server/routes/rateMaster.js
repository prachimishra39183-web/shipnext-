
const express = require('express');
const prisma = require('../prisma');
const {
  authenticateToken,
  authorizeRole
} = require('../middleware/auth');

const router = express.Router();

const ZONES = ['A', 'B', 'C', 'D', 'E'];

const ALLOWED_CHARGES = [
  'COD',
  'Fuel',
  'Handling',
  'RTO',
  'Remote Area',
  'GST'
];

const CHARGE_TYPES = ['FIXED', 'PERCENTAGE'];

const cardInclude = {
  slabs: {
    orderBy: { startsAfterWeightGrams: 'asc' },
    include: {
      zoneRates: true
    }
  },
  charges: true,
  codRules: {
    orderBy: { minOrderValue: 'asc' }
  },
   riskRules: {
    orderBy: { minOrderValue: 'asc' }
  }
};

function validateCard(data) {
  if (!data.name || !data.name.trim()) {
    return 'Rate card name is required.';
  }

  const slabMethod = data.slabCalculationMethod || 'MATCHING';

  if (!['MATCHING', 'CUMULATIVE'].includes(slabMethod)) {
    return 'Invalid slab calculation method.';
  }

  if (!Array.isArray(data.slabs) || !data.slabs.length) {
    return 'At least one weight slab is required.';
  }

  if (!data.rates || typeof data.rates !== 'object') {
    return 'Zone-wise rates are required.';
  }

  // Validate only the zone rates that Admin has entered
  for (const zone of ZONES) {
    const zoneRates = data.rates[zone];

    if (zoneRates !== undefined && !Array.isArray(zoneRates)) {
      return `Invalid rate matrix for zone ${zone}.`;
    }

    if (
      Array.isArray(zoneRates) &&
      zoneRates.length !== data.slabs.length
    ) {
      return `Invalid rate matrix for zone ${zone}.`;
    }

    for (const rate of zoneRates || []) {
      if (rate === '' || rate === null || rate === undefined) {
        continue;
      }

      if (
        !Number.isFinite(Number(rate)) ||
        Number(rate) < 0
      ) {
        return `Invalid rate found in zone ${zone}.`;
      }
    }
  }

  // At least one rate must exist somewhere in the entire card
  const hasAnyConfiguredRate = ZONES.some(zone =>
    (data.rates[zone] || []).some(rate =>
      rate !== '' &&
      rate !== null &&
      rate !== undefined &&
      Number.isFinite(Number(rate)) &&
      Number(rate) >= 0
    )
  );

  if (!hasAnyConfiguredRate) {
    return 'Enter at least one zone rate in the rate card.';
  }

  // Validate weight slab ranges
  const sorted = data.slabs
    .map((slab, index) => ({
      from: Number(slab.from),
      to: Number(slab.to),
      originalIndex: index
    }))
    .sort((a, b) => a.from - b.from);

  for (let i = 0; i < sorted.length; i++) {
    const slab = sorted[i];

    if (
      !Number.isInteger(slab.from) ||
      !Number.isInteger(slab.to) ||
      slab.from < 0 ||
      slab.to <= slab.from
    ) {
      return 'Invalid weight slab range.';
    }

    if (i > 0 && slab.from < sorted[i - 1].to) {
  return 'Weight slabs must not overlap.';
}
  }

  // Validate additional charges
  if (data.charges !== undefined && !Array.isArray(data.charges)) {
    return 'Invalid additional charges.';
  }

  for (const charge of data.charges || []) {
    if (
      !ALLOWED_CHARGES.includes(charge.name) ||
      !CHARGE_TYPES.includes(charge.type) ||
      !Number.isFinite(Number(charge.value)) ||
      Number(charge.value) < 0 ||
      typeof charge.enabled !== 'boolean'
    ) {
      return 'One or more additional charges are invalid.';
    }
  }
  // Validate COD pricing rules
  if (data.codRules !== undefined && !Array.isArray(data.codRules)) {
    return 'Invalid COD pricing rules.';
  }

  const codRules = data.codRules || [];

  for (const rule of codRules) {
    if (
      !['FIXED', 'PERCENTAGE'].includes(rule.type) ||
      !Number.isFinite(Number(rule.minOrderValue)) ||
      Number(rule.minOrderValue) < 0 ||
      (
        rule.maxOrderValue !== null &&
        rule.maxOrderValue !== '' &&
        (
          !Number.isFinite(Number(rule.maxOrderValue)) ||
          Number(rule.maxOrderValue) <= Number(rule.minOrderValue)
        )
      ) ||
      !Number.isFinite(Number(rule.value)) ||
      Number(rule.value) < 0 ||
      (rule.enabled !== undefined && typeof rule.enabled !== 'boolean')
    ) {
      return 'One or more COD pricing rules are invalid.';
    }
  }

  const sortedCodRules = [...codRules].sort(
    (a, b) => Number(a.minOrderValue) - Number(b.minOrderValue)
  );

  for (let i = 1; i < sortedCodRules.length; i++) {
    const previousMax = sortedCodRules[i - 1].maxOrderValue;

    if (
      previousMax === null ||
      previousMax === '' ||
      Number(sortedCodRules[i].minOrderValue) <= Number(previousMax)
    ) {
      return 'COD pricing ranges must not overlap.';
    }
  }
  // Validate Risk Protection rules
if (data.riskRules !== undefined && !Array.isArray(data.riskRules)) {
  return 'Invalid Risk Protection rules.';
}

for (const rule of data.riskRules || []) {
  if (
    !['OWNER', 'COURIER'].includes(rule.riskType) ||
    !CHARGE_TYPES.includes(rule.type) ||
    !Number.isFinite(Number(rule.minOrderValue)) ||
    Number(rule.minOrderValue) < 0 ||
    !Number.isFinite(Number(rule.value)) ||
    Number(rule.value) < 0 ||
    (rule.enabled !== undefined && typeof rule.enabled !== 'boolean')
  ) {
    return 'One or more Risk Protection rules are invalid.';
  }
}
  if (
    data.isActive !== undefined &&
    typeof data.isActive !== 'boolean'
  ) {
    return 'Invalid rate card status.';
  }

  return null;
}


function prepareSlabs(data) {
  return data.slabs.map((slab, index) => ({
    label: String(slab.label || `${slab.from}-${slab.to} g`),
    startsAfterWeightGrams: Number(slab.from),
    endsAtWeightGrams: Number(slab.to),

    zoneRates: {
      create: ZONES
        .filter(zone => {
          const rate = data.rates[zone]?.[index];

          return (
            rate !== '' &&
            rate !== null &&
            rate !== undefined
          );
        })
        .map(zone => ({
          zone,
          rate: Number(data.rates[zone][index])
        }))
    }
  }));
}

function prepareCharges(data) {
  return (data.charges || []).map(charge => ({
    name: charge.name,
    type: charge.type,
    value: Number(charge.value),
    enabled: charge.enabled === true
  }));
}

function prepareCodRules(data) {
  return (data.codRules || []).map(rule => ({
    minOrderValue: Number(rule.minOrderValue),
    maxOrderValue:
      rule.maxOrderValue === '' || rule.maxOrderValue === null
        ? null
        : Number(rule.maxOrderValue),
    type: rule.type,
    value: Number(rule.value),
    enabled: rule.enabled !== false
  }));
}
function prepareRiskRules(data) {
  return (data.riskRules || []).map(rule => ({
    riskType: rule.riskType,
    minOrderValue: Number(rule.minOrderValue),
    type: rule.type,
    value: Number(rule.value),
    enabled: rule.enabled !== false
  }));
}
async function recordHistory(tx, rateMasterId, adminId, action, details) {
  return tx.rateMasterHistory.create({
    data: {
      rateMasterId: rateMasterId || null,
      adminId: adminId || null,
      action,
      details: details || {}
    }
  });
}



// GET ALL RATE CARDS
router.get(
  '/',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const rates = await prisma.rateMaster.findMany({
        where: {
          courierPartner: null,
          shippingMode: null,
          zone: null
        },
        include: {
          ...cardInclude,
          assignments: {
            include: {
              customer: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  companyName: true
                }
              }
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      const cards = rates.map(rate => ({
        id: rate.id,
        name: rate.name,
        description: rate.description || '',
        isActive: rate.isActive,
        createdAt: rate.createdAt,
        updatedAt: rate.updatedAt,
        slabs: rate.slabs.map(slab => ({
          id: slab.id,
          label: slab.label,
          from: slab.startsAfterWeightGrams,
          to: slab.endsAtWeightGrams
        })),
        rates: Object.fromEntries(
          ZONES.map(zone => [
            zone,
            rate.slabs.map(slab => {
              const zoneRate = slab.zoneRates.find(
                item => item.zone === zone
              );
              return zoneRate ? Number(zoneRate.rate) : '';
            })
          ])
        ),
        charges: rate.charges,
codRules: rate.codRules.map(rule => ({
  id: rule.id,
  minOrderValue: Number(rule.minOrderValue),
  maxOrderValue: rule.maxOrderValue === null
    ? null
    : Number(rule.maxOrderValue),
  type: rule.type,
  value: Number(rule.value),
  enabled: rule.enabled
})),

riskRules: (rate.riskRules || []).map(rule => ({
  id: rule.id,
  riskType: rule.riskType,
  minOrderValue: Number(rule.minOrderValue),
  type: rule.type,
  value: Number(rule.value),
  enabled: rule.enabled
})),

assignments: rate.assignments
      }));

      res.json({ success: true, rates: cards });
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
      const error = validateCard(req.body);

      if (error) {
        return res.status(400).json({
          success: false,
          message: error
        });
      }

      const rate = await prisma.$transaction(async tx => {
        const created = await tx.rateMaster.create({
         data: {
  name: req.body.name.trim(),
  description: req.body.description || null,
  slabCalculationMethod: req.body.slabCalculationMethod || 'MATCHING',
  isActive: req.body.isActive !== false,
  slabs: {
              create: prepareSlabs(req.body)
            },
            charges: {
              create: prepareCharges(req.body)
            }
          },
          include: cardInclude
        });

        await recordHistory(
          tx,
          created.id,
          req.user.userId,
          'CREATED',
          { name: created.name }
        );

        return created;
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
      const error = validateCard(req.body);

      if (error) {
        return res.status(400).json({
          success: false,
          message: error
        });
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

      const rate = await prisma.$transaction(async tx => {
        await tx.rateMasterSlab.deleteMany({
          where: { rateMasterId: req.params.id }
        });

        await tx.rateMasterCodRule.deleteMany({
  where: { rateMasterId: req.params.id }
});
await tx.rateMasterRiskRule.deleteMany({
  where: { rateMasterId: req.params.id }
});

        const updated = await tx.rateMaster.update({
          where: { id: req.params.id },
         data: {
  name: req.body.name.trim(),
  description: req.body.description || null,
  slabCalculationMethod: req.body.slabCalculationMethod || 'MATCHING',
  isActive: req.body.isActive !== false,
           slabs: {
  create: prepareSlabs(req.body)
},
charges: {
  create: prepareCharges(req.body)
},
codRules: {
  create: prepareCodRules(req.body)
},
riskRules: {
  create: prepareRiskRules(req.body)
}
          },
          include: cardInclude
        });

        await recordHistory(
          tx,
          updated.id,
          req.user.userId,
          'UPDATED',
          { name: updated.name }
        );

      return updated;
}, {
  maxWait: 10000,
  timeout: 20000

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

      const rate = await prisma.$transaction(async tx => {
        const updated = await tx.rateMaster.update({
          where: { id: req.params.id },
          data: { isActive: req.body.isActive }
        });

        await recordHistory(
          tx,
          updated.id,
          req.user.userId,
          req.body.isActive ? 'ACTIVATED' : 'DEACTIVATED',
          { name: updated.name }
        );

        return updated;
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

// DELETE RATE CARD
router.delete(
  '/:id',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const existing = await prisma.rateMaster.findUnique({
        where: { id: req.params.id }
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Rate card not found.'
        });
      }

      await prisma.$transaction(async tx => {
        await tx.customerRateAssignment.deleteMany({
          where: { rateMasterId: req.params.id }
        });

        await recordHistory(
          tx,
          null,
          req.user.userId,
          'DELETED',
          { name: existing.name }
        );

        await tx.rateMaster.delete({
          where: { id: req.params.id }
        });
      });

      res.json({
        success: true,
        message: 'Rate card deleted successfully.'
      });
    } catch (error) {
      console.error('Rate Master delete error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to delete rate card.'
      });
    }
  }
);

router.post(
  '/assignments',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { customerId, rateMasterId, courierPartners } = req.body;

      if (!customerId || !rateMasterId) {
        return res.status(400).json({
          success: false,
          message: 'Customer and rate card are required.'
        });
      }

      if (
        !Array.isArray(courierPartners) ||
        courierPartners.length === 0 ||
        courierPartners.some(
          courier => typeof courier !== 'string' || !courier.trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          message: 'Select at least one valid courier company.'
        });
      }

      const selectedCouriers = [
        ...new Set(courierPartners.map(c => c.trim()))
      ];

      const [customer, rateCard] = await Promise.all([
        prisma.user.findUnique({
          where: { id: customerId },
          select: { id: true, name: true, email: true, companyName: true, role: true }
        }),
        prisma.rateMaster.findUnique({
          where: { id: rateMasterId }
        })
      ]);

      if (!customer || customer.role !== 'CUSTOMER') {
        return res.status(404).json({
          success: false,
          message: 'Customer not found.'
        });
      }

      if (!rateCard || !rateCard.isActive) {
        return res.status(400).json({
          success: false,
          message: 'Rate card not found or inactive.'
        });
      }

      const assignment = await prisma.$transaction(async tx => {
        const saved = await tx.customerRateAssignment.upsert({
          where: { customerId },
          update: {
            rateMasterId,
            couriers: {
              deleteMany: {},
              create: selectedCouriers.map(courierPartner => ({
                courierPartner
              }))
            }
          },
          create: {
            customerId,
            rateMasterId,
            couriers: {
              create: selectedCouriers.map(courierPartner => ({
                courierPartner
              }))
            }
          },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
                companyName: true
              }
            },
            rateMaster: {
              select: {
                id: true,
                name: true
              }
            },
            couriers: true
          }
        });

        await recordHistory(
          tx,
          rateMasterId,
          req.user.userId,
          'ASSIGNED',
          {
            customerId,
            customerName:
              saved.customer.companyName ||
              saved.customer.name ||
              saved.customer.email,
            courierPartners: selectedCouriers
          }
        );

        return saved;
      });

      res.json({
        success: true,
        message: 'Rate card and courier companies assigned successfully.',
        assignment
      });

    } catch (error) {
      console.error('Rate Master assignment error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to assign rate card.'
      });
    }
  }
);


// GET ALL RATE MASTER CUSTOMER ASSIGNMENTS
router.get(
  '/assignments',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const assignments = await prisma.customerRateAssignment.findMany({
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              companyName: true,
              
            },
          },
          rateMaster: {
            select: {
              id: true,
              name: true,
              isActive: true,
            },
          },
           couriers: true
        },
        orderBy: {
          assignedAt: 'desc',
        },
      });

      return res.json({
        success: true,
        assignments,
      });
    } catch (error) {
      console.error('Fetch Rate Master assignments error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to fetch rate card assignments.',
      });
    }
  }
);

// GET LOGGED-IN CUSTOMER'S RATE CARD AND COURIER ASSIGNMENT
router.get(
  '/my-assignment',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const assignment =
        await prisma.customerRateAssignment.findUnique({
          where: {
            customerId: req.user.userId,
          },
          include: {
            rateMaster: {
  select: {
    id: true,
    name: true,
    isActive: true,
    effectiveFrom: true,
    effectiveTo: true,
    codRules: {
      where: {
        enabled: true,
      },
      orderBy: {
        minOrderValue: 'asc',
      },
      select: {
        minOrderValue: true,
        maxOrderValue: true,
        type: true,
        value: true,
        enabled: true,
      },
    },
    riskRules: {
  where: {
    enabled: true,
  },
  orderBy: {
    minOrderValue: 'asc',
  },
  select: {
    riskType: true,
    type: true,
    value: true,
    minOrderValue: true,
    enabled: true,
  },
},
  },
},
            couriers: {
              select: {
                courierPartner: true,
              },
            },
          },
        });

      if (!assignment) {
        return res.status(404).json({
          success: false,
          message: 'No rate card has been assigned to your account.',
        });
      }

      return res.json({
        success: true,
        assignment: {
          rateMaster: assignment.rateMaster,
          couriers: assignment.couriers.map(
            item => item.courierPartner
          ),
        },
      });
    } catch (error) {
      console.error('Customer rate assignment error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to load your courier assignment.',
      });
    }
  }
);



// REMOVE CUSTOMER RATE CARD ASSIGNMENT
router.delete(
  '/assignments/:customerId',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const existing = await prisma.customerRateAssignment.findUnique({
        where: { customerId: req.params.customerId },
        include: {
          rateMaster: {
            select: { id: true, name: true }
          }
        }
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Customer assignment not found.'
        });
      }

      await prisma.$transaction(async tx => {
        await tx.customerRateAssignment.delete({
          where: { customerId: req.params.customerId }
        });

        await recordHistory(
          tx,
          existing.rateMasterId,
          req.user.userId,
          'UNASSIGNED',
          { customerId: req.params.customerId }
        );
      });

      res.json({
        success: true,
        message: 'Customer assignment removed successfully.'
      });
    } catch (error) {
      console.error('Rate Master unassignment error:', error);
      res.status(500).json({
        success: false,
        message: 'Unable to remove customer assignment.'
      });
    }
  }
);


// IMPORT COMPLETE RATE CARD FROM CSV DATA
router.post(
  '/import',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { mode, card } = req.body;

      if (!['CREATE', 'UPDATE'].includes(mode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid import mode.'
        });
      }

      if (!card || typeof card !== 'object') {
        return res.status(400).json({
          success: false,
          message: 'Rate card data is required.'
        });
      }

     const payload = {
  name: card.name,
  description: card.description || null,
  slabCalculationMethod: card.slabCalculationMethod || 'MATCHING',
  isActive: true,
  slabs: card.slabs,
  rates: card.rates,
  charges: card.charges || [],
  codRules: card.codRules || [],
  riskRules: card.riskRules || []
};
      const validationError = validateCard(payload);

      if (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError
        });
      }

      const matchingCards = await prisma.rateMaster.findMany({
        where: {
          name: payload.name.trim(),
          courierPartner: null,
          shippingMode: null,
          zone: null
        },
        select: { id: true }
      });

      let existing = null;

      if (mode === 'CREATE' && matchingCards.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'A rate card with this name already exists. Choose UPDATE or use another name.'
        });
      }

      if (mode === 'UPDATE') {
        if (matchingCards.length > 1) {
          return res.status(409).json({
            success: false,
            message: 'Multiple rate cards have this name. Rename or resolve duplicates before updating.'
          });
        }

        if (matchingCards.length === 0) {
          return res.status(404).json({
            success: false,
            message: 'No existing rate card found with this name.'
          });
        }

        existing = matchingCards[0];
      }

      const rate = await prisma.$transaction(async tx => {
        let saved;

        if (mode === 'UPDATE') {
         await tx.rateMasterSlab.deleteMany({
  where: { rateMasterId: existing.id }
});

await tx.rateMasterCharge.deleteMany({
  where: { rateMasterId: existing.id }
});

await tx.rateMasterCodRule.deleteMany({
  where: { rateMasterId: existing.id }
});

await tx.rateMasterRiskRule.deleteMany({
  where: { rateMasterId: existing.id }
});

          saved = await tx.rateMaster.update({
            where: { id: existing.id },
            data: {
              description: payload.description,
              slabCalculationMethod: payload.slabCalculationMethod,
              isActive: true,
            slabs: {
  create: prepareSlabs(payload)
},
charges: {
  create: prepareCharges(payload)
},
codRules: {
  create: prepareCodRules(payload)
},
riskRules: {
  create: prepareRiskRules(payload)
}
            },
            include: cardInclude
          });
       } else {
  // 1. Create the parent rate card first
  saved = await tx.rateMaster.create({
    data: {
      name: payload.name.trim(),
      description: payload.description,
      slabCalculationMethod: payload.slabCalculationMethod,
      isActive: true
    }
  });

  // 2. Create each weight slab separately
  for (let index = 0; index < payload.slabs.length; index++) {
    const slab = payload.slabs[index];

    const createdSlab = await tx.rateMasterSlab.create({
      data: {
        rateMasterId: saved.id,
        label: String(slab.label || `${slab.from}-${slab.to} g`),
        startsAfterWeightGrams: Number(slab.from),
        endsAtWeightGrams: Number(slab.to)
      }
    });

    // 3. Create zone rates using the actual saved slab ID
    const zoneRates = ZONES
      .filter(zone => {
        const rate = payload.rates[zone]?.[index];

        return rate !== '' && rate !== null && rate !== undefined;
      })
      .map(zone => ({
        slabId: createdSlab.id,
        zone,
        rate: Number(payload.rates[zone][index])
      }));

    if (zoneRates.length > 0) {
      await tx.rateMasterZoneRate.createMany({
        data: zoneRates
      });
    }
  }

  // 4. Create additional charges and pricing rules
  const charges = prepareCharges(payload);
  if (charges.length) {
    await tx.rateMasterCharge.createMany({
      data: charges.map(charge => ({
        ...charge,
        rateMasterId: saved.id
      }))
    });
  }

  const codRules = prepareCodRules(payload);
  if (codRules.length) {
    await tx.rateMasterCodRule.createMany({
      data: codRules.map(rule => ({
        ...rule,
        rateMasterId: saved.id
      }))
    });
  }

  const riskRules = prepareRiskRules(payload);
  if (riskRules.length) {
    await tx.rateMasterRiskRule.createMany({
      data: riskRules.map(rule => ({
        ...rule,
        rateMasterId: saved.id
      }))
    });
  }

  // 5. Reload complete rate card
  saved = await tx.rateMaster.findUnique({
    where: { id: saved.id },
    include: cardInclude
  });
}

        await recordHistory(
          tx,
          saved.id,
          req.user.userId,
          mode === 'CREATE' ? 'CSV_IMPORTED' : 'CSV_UPDATED',
          {
            name: saved.name,
            source: 'CSV',
            slabCount: payload.slabs.length
          }
        );

       return saved;
}, {
  maxWait: 10000,
  timeout: 60000
});

      return res.status(mode === 'CREATE' ? 201 : 200).json({
        success: true,
        message: mode === 'CREATE'
          ? 'Rate card imported successfully.'
          : 'Rate card updated successfully.',
        rate
      });

    } catch (error) {
      console.error('Rate Master CSV import error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to import rate card.'
      });
    }
  }
);

// GET ALL RATE MASTER HISTORY
// GET RATE CARD ASSIGNMENT HISTORY ONLY
router.get(
  '/history',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      // Fetch only successful assignment records
      const records = await prisma.rateMasterHistory.findMany({
        where: {
  action: {
    in: [
      'ASSIGNED',
      'UNASSIGNED',
      'CREATED',
      'UPDATED',
      'ACTIVATED',
      'DEACTIVATED',
      'DELETED',
      'CSV_IMPORTED',
      'CSV_UPDATED'
    ]
  }
},
        orderBy: {
          createdAt: 'desc'
        },
        take: 200,
        include: {
          rateMaster: {
            select: {
              id: true,
              name: true
            }
          }
        }
      });

      // Get customer IDs saved in assignment details
      const customerIds = [
        ...new Set(
          records
            .map(item => item.details?.customerId)
            .filter(Boolean)
        )
      ];

      // Fetch customer information
      const customers = customerIds.length
        ? await prisma.user.findMany({
            where: {
              id: { in: customerIds }
            },
            select: {
              id: true,
              name: true,
              email: true,
              companyName: true
            }
          })
        : [];

      const customerMap = new Map(
        customers.map(customer => [customer.id, customer])
      );

      // Prepare assignment history
      const history = records.map(item => {
  const details = item.details || {};
  const customer = customerMap.get(details.customerId);

  return {
    id: item.id,
    action: item.action,

    // Recover the name even if the rate card was deleted
    rateCardName:
      item.rateMaster?.name ||
      details.name ||
      details.rateCardName ||
      'Rate card name unavailable',

    customer: details.customerId
      ? {
          id: details.customerId,
          name: customer?.name || details.customerName || null,
          companyName: customer?.companyName || null,
          email: customer?.email || null
        }
      : null,

    courierPartners: details.courierPartners || [],
    details,
    createdAt: item.createdAt
  };
});

      return res.json({
        success: true,
        history
      });

    } catch (error) {
      console.error('Rate card assignment history error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to load assignment history.'
      });
    }
  }
);
// GET RATE MASTER HISTORY
router.get(
  '/:id/history',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { id } = req.params;

      const rateCard = await prisma.rateMaster.findUnique({
        where: { id },
        select: { id: true, name: true }
      });

      if (!rateCard) {
        return res.status(404).json({
          success: false,
          message: 'Rate card not found.'
        });
      }

      const history = await prisma.rateMasterHistory.findMany({
        where: { rateMasterId: id },
        orderBy: { createdAt: 'desc' }
      });

      return res.json({
        success: true,
        rateCard,
        history
      });
    } catch (error) {
      console.error('Rate Master history error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to load rate card history.'
      });
    }
  }
);
module.exports = router;
