
const express = require('express');
const crypto = require('crypto');
const prisma = require('../prisma');
const { decryptValue } = require('../services/kycEncryption');
const { createRefrensInvoice } = require('../services/refrensService');
const { trackSkykingShipment } = require('./skyking');

const {
  checkServiceability,
  getAvailableServices,
  createShipment,
  generateLabel,
  trackShipment,
  cancelShipment,
  testShadowfaxPickup,
} = require('../integrations/shadowfax');

const {
  checkServiceability: checkDelhiveryServiceability,
  registerDelhiveryPickupLocation,
  createDelhiveryShipment,
  createDelhiveryHeavyShipment,
  generateDelhiveryLabel,
  trackDelhiveryShipment,
} = require('../integrations/delhivery');

const {
  checkServiceability: checkEkartServiceability,
  checkV3Serviceability,
  getEkartShippingRateEstimate,
  testEkartLargeAccess,
  checkEkartLargeServiceability,
  createEkartShipment,
  trackEkartShipment,
  generateEkartLabel,
} = require('../integrations/ekart');

const {
  createShippingXpressOrder,
  trackShippingXpressOrder,
  getShippingXpressOrderDetails,
  buildShippingXpressOrderPayload,
} = require('../integrations/shippingxpress');

const {
  authenticateToken,
  authorizeRole,
} = require('../middleware/auth');

const {
  calculateCourierRate,

  // Keep these temporarily until all old pricing references are replaced.
  calculateDelhiveryB2C,
  calculateDelhiveryB2CLarge,
  calculateDelhiveryB2B,
  calculateShadowfaxB2C,
  calculateEkartB2C,
  calculateEkartB2B,
  calculateSkykingDocs,
  calculateSkykingNonDocsAir,
  calculateSkykingSurface,
  calculateShippingExpress,
} = require('../utils/shippingPricing');

const {
  getPincodeZone,
  getPickupAndDeliveryZones,
} = require('../utils/shippingZone');

const {
  calculateCustomerCharges,
  roundMoney,
} = require('../utils/customerPricing');

const {
  getProcessingDate,
  generateDocketNumber,
} = require('../utils/shipmentDocket');
const router = express.Router();

const VALID_MODES = [
  'AIR',
  'SURFACE',
];
const COURIERS = [
  'DELHIVERY',
  'SKYKING',
  'SHADOWFAX',
  'EKART',
    'SHIPPINGXPRESS',
];


async function checkShadowfaxMode(pickupPincode, deliveryPincode, mode) {
  const isAir = mode === 'AIR' || mode === 'EXPRESS_AIR';

  const checks = isAir
    ? [
        [pickupPincode, 'seller_pickup', 'Marketplace'],
        [pickupPincode, 'seller_delivery', 'RTS'],
        [deliveryPincode, 'customer_delivery', 'Regular'],
      ]
    : [
        [pickupPincode, 'seller_pickup', 'Surface_Mkt'],
        [deliveryPincode, 'customer_delivery', 'Surface'],
      ];

  for (const [pincode, service, requiredTier] of checks) {
    
    const response = await checkShadowfaxServiceability(
      pincode,
      service
    );

    const result = getAvailableServices(response, pincode);

    console.log('SHADOWFAX MODE CHECK:', {
      pincode,
      service,
      requiredTier,
      returnedServices: result.services,
      serviceable: result.serviceable,
    });

    if (
      !result.serviceable ||
      !result.services.includes(requiredTier)
    ) {
      return false;
    }
  }

  return true;
}

function validPincode(pin) {
  return /^[0-9]{6}$/.test(String(pin || '').trim());
}

function generateTrackingId() {
  return `SN${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}


async function generateInvoiceNumber(tx, {
  shipmentType,
  shippingMode,
  paymentMode,
}) {
 const payment = String(
  paymentMode || 'PREPAID'
).toUpperCase();

const prefixes = {
  AIR: {
    PREPAID: 'SNESP',
    COD: 'SNESC',
  },
  SURFACE: {
    PREPAID: 'SNGSP',
    COD: 'SNGSC',
  },
};

const prefix = prefixes[shippingMode]?.[payment];

if (!prefix) {
  throw new Error('Unable to determine invoice prefix.');
}
  // Financial year based on Indian Standard Time
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date());

  const year = Number(parts.find(p => p.type === 'year').value);
  const month = Number(parts.find(p => p.type === 'month').value);

  const fyStart = month >= 4 ? year : year - 1;
  const financialYear = `${fyStart}-${String(fyStart + 1).slice(-2)}`;
  const yearCode = String(fyStart).slice(-2);

  const sequence = await tx.invoiceSequence.upsert({
    where: {
      prefix_financialYear: {
        prefix,
        financialYear,
      },
    },
    update: {
      lastNumber: { increment: 1 },
    },
    create: {
      prefix,
      financialYear,
      lastNumber: 1,
    },
  });

  return `${prefix}-${yearCode}-${String(sequence.lastNumber).padStart(6, '0')}`;
}

router.get(
  '/ekart-large-access-test',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const result = await testEkartLargeAccess();

const records = Array.isArray(result?.serviceability)
  ? result.serviceability
  : [];

return res.json({
  success: true,
  responseType: typeof result,
  topLevelKeys: Object.keys(result || {}),
  totalRecords: records.length,
  firstRecordKeys: records[0]
    ? Object.keys(records[0])
    : [],
  firstRecord: records[0] || null,
});
    } catch (error) {
      console.error('Ekart LARGE access test failed:', error.message);

      return res.status(502).json({
        success: false,
        message: 'Ekart LARGE serviceability access failed.',
        error: error.message,
      });
    }
  }
);


function validateAdditionalShipments(shipments) {
  if (shipments === undefined || shipments === null) {
    return { error: null, data: [] };
  }

  if (!Array.isArray(shipments) || shipments.length > 20) {
    return {
      error: 'Invalid additional shipment list. Maximum 20 additional parcels allowed.',
    };
  }

  const validCategories = [
    'Clothes',
    'Electronics',
    'Accessories',
    'Household Items',
    'Gifts',
    'Other',
  ];

  const normalized = [];

  for (let i = 0; i < shipments.length; i++) {
    const parcel = shipments[i];

    if (!parcel || typeof parcel !== 'object' || Array.isArray(parcel)) {
      return { error: `Additional parcel ${i + 1} is invalid.` };
    }

    const shipmentType = String(parcel.shipmentType || 'DOCUMENT')
      .trim()
      .toUpperCase();

    const riskType = String(parcel.riskType || 'OWNER_RISK')
      .trim()
      .toUpperCase();

    const productValue = Number(parcel.productValue);
    const weight = Number(parcel.weight);
    const quantity = Number(parcel.quantity || 1);

    if (!['DOCUMENT', 'NON_DOCUMENT'].includes(shipmentType)) {
      return { error: `Select a valid shipment type for parcel ${i + 1}.` };
    }

    if (!['COURIER_RISK', 'OWNER_RISK'].includes(riskType)) {
      return { error: `Select a valid risk type for parcel ${i + 1}.` };
    }

    if (!Number.isFinite(productValue) || productValue <= 0) {
      return { error: `Enter a valid shipment value for parcel ${i + 1}.` };
    }

    if (!Number.isFinite(weight) || weight < 0.5) {
      return { error: `Parcel ${i + 1} must weigh at least 0.5 kg.` };
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      return { error: `Enter a valid quantity for parcel ${i + 1}.` };
    }

    const category =
      shipmentType === 'NON_DOCUMENT' ? parcel.itemCategory : null;

    if (
      shipmentType === 'NON_DOCUMENT' &&
      !validCategories.includes(category)
    ) {
      return { error: `Select a valid item category for parcel ${i + 1}.` };
    }

    const name =
      shipmentType === 'DOCUMENT'
        ? 'Document'
        : String(parcel.itemName || '').trim();

    if (shipmentType === 'NON_DOCUMENT' && !name) {
      return { error: `Enter an item name for parcel ${i + 1}.` };
    }

    const description =
      shipmentType === 'NON_DOCUMENT'
        ? String(parcel.itemDescription || '').trim()
        : null;

    if (
      shipmentType === 'NON_DOCUMENT' &&
      category === 'Other' &&
      !description
    ) {
      return { error: `Enter an item description for parcel ${i + 1}.` };
    }

    normalized.push({
      shipmentType,
      productValue,
      riskType,
      itemName: name,
      itemCategory: category,
      itemDescription: description,
      quantity,
      weight,
    });
  }

  return { error: null, data: normalized };
}

// CUSTOMER-SPECIFIC SHIPPING QUOTE — NO DRAFT REQUIRED
router.post(
  '/customer-quote',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const customerId = req.user.userId;

      const pickupPincode = String(
        req.body.pickupPincode || ''
      ).trim();

      const deliveryPincode = String(
        req.body.deliveryPincode || ''
      ).trim();

      const { mode } = req.body;
      const courier = String(
        req.body.courier || ''
      ).toUpperCase();

   

      const weightKg = Number(req.body.weight);

      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Enter valid six-digit PIN codes.',
        });
      }

      if (!VALID_MODES.includes(mode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid shipping mode.',
        });
      }
       if (!COURIERS.includes(courier)) {
        return res.status(400).json({
          success: false,
          message: 'Select a valid courier partner.',
        });
      }

      if (!Number.isFinite(weightKg) || weightKg < 0.5) {
        return res.status(400).json({
          success: false,
          message: 'Minimum shipment weight is 500 grams.',
        });
      }
const additionalValidation = validateAdditionalShipments(
  req.body.additionalShipments || []
);

if (additionalValidation.error) {
  return res.status(400).json({
    success: false,
    message: additionalValidation.error,
  });
}

const parcels = [
  {
    shipmentType: req.body.shipmentType || 'NON_DOCUMENT',
    weight: weightKg,
    productValue: Number(
      req.body.shipmentValue ?? req.body.productValue ?? 0
    ),
    riskType: req.body.riskType || 'OWNER_RISK',
  },
  ...additionalValidation.data,
];
const paymentMode = String(
  req.body.paymentMode || 'PREPAID'
).toUpperCase();

const codAmount = Number(req.body.codAmount || 0);
const shipmentValue = Number(req.body.shipmentValue);

if (!['PREPAID', 'COD'].includes(paymentMode)) {
  return res.status(400).json({
    success: false,
    message: 'Please select a valid payment mode.',
  });
}

if (
  paymentMode === 'COD' &&
  (
    !Number.isFinite(codAmount) ||
    codAmount <= 0
  )
) {
  return res.status(400).json({
    success: false,
    message: 'Enter a valid COD amount.',
  });
}

if (courier === 'SKYKING' && paymentMode === 'COD') {
  return res.status(400).json({
    success: false,
    message: 'Skyking shipments are available only with Prepaid payment.',
  });
}


      const isAirMode = mode === 'AIR';

      if (isAirMode && courier !== 'SKYKING') {
        return res.status(400).json({
          success: false,
          message: 'Air shipments are available only through Skyking.',
        });
      }

      if (
        (courier === 'DELHIVERY' || courier === 'SHADOWFAX') &&
        isAirMode
      ) {
        return res.status(400).json({
          success: false,
          message: `${courier} Air service is not enabled.`,
        });
      }

      // Check global and courier-specific PIN blockages.
      const blockedRecords = await getBlockedPincodes([
        pickupPincode,
        deliveryPincode,
      ]);

      const courierBlocked = getCourierBlockages(
        blockedRecords,
        [pickupPincode, deliveryPincode],
        courier
      );

      if (courierBlocked.length > 0) {
        return res.status(400).json({
          success: false,
          blocked: true,
          message: `Service is blocked for ${courier} on this route.`,
          blockedPincodes: courierBlocked,
        });
      }

      // Shadowfax requires its live Surface serviceability check.
      if (courier === 'SHADOWFAX') {
        const serviceable = await checkShadowfaxMode(
          pickupPincode,
          deliveryPincode,
          mode
        );

        if (!serviceable) {
          return res.status(404).json({
            success: false,
            message: 'Shadowfax is unavailable for this route.',
          });
        }
      }

     
// ================================================
// VERIFY COURIER PIN SERVICEABILITY
// ================================================

if (courier === 'SHADOWFAX') {
  // Shadowfax uses live API serviceability, not local PIN records.
  const serviceable = await checkShadowfaxMode(
    pickupPincode,
    deliveryPincode,
    mode
  );

  if (!serviceable) {
    return res.status(404).json({
      success: false,
      message: 'Shadowfax Surface service is not available for this PIN combination.',
    });
  }
} else {
  // Other couriers continue using their existing PIN records.
  const locationRecords =
    await prisma.courierPincodeServiceability.findMany({
      where: {
        courier,
        pincode: {
          in: [pickupPincode, deliveryPincode],
        },
      },
    });

  const pickup = locationRecords.find(
    item => item.pincode === pickupPincode
  );

  const delivery = locationRecords.find(
    item => item.pincode === deliveryPincode
  );

  if (
    !isCourierPinUsable(pickup, courier) ||
    !isCourierPinUsable(delivery, courier)
  ) {
    return res.status(404).json({
      success: false,
      message: `${courier} does not serve both PIN codes.`,
    });
  }

  // Skyking Air requires First Mile pickup and Last Mile delivery.
  if (
    isAirMode &&
    (
      pickup?.firstMile !== true ||
      delivery?.lastMile !== true
    )
  ) {
    return res.status(404).json({
      success: false,
      message: 'Skyking Air requires First Mile pickup and Last Mile delivery.',
    });
  }

  // Delhivery live serviceability check.
  if (courier === 'DELHIVERY') {
    const [pickupStatus, deliveryStatus] =
      await Promise.all([
        getDelhiveryPinStatus(pickupPincode),
        getDelhiveryPinStatus(deliveryPincode),
      ]);

    if (
      !pickupStatus.available ||
      !deliveryStatus.available ||
      !pickupStatus.pickup
    ) {
      return res.status(404).json({
        success: false,
        message: 'Delhivery does not support this pickup and delivery route.',
      });
    }
  }
}

      // Resolve the existing ShipNext A-E pricing zones.
      const { pickupZone, deliveryZone } =
        await getPickupAndDeliveryZones(
          pickupPincode,
          deliveryPincode
        );

      if (!pickupZone || !deliveryZone) {
        return res.status(404).json({
          success: false,
          message: 'Unable to determine the shipping zones.',
        });
      }

      // Find this customer's assigned Rate Master.
      // ================================================
// VERIFY CUSTOMER COURIER ASSIGNMENT + RATE MASTER
// ================================================

const customerRateAssignment =
  await prisma.customerRateAssignment.findUnique({
    where: { customerId },
    include: {
      couriers: {
        select: {
          courierPartner: true,
        },
      },
     rateMaster: {
  include: {
    slabs: {
      include: {
        zoneRates: true,
      },
      orderBy: {
        startsAfterWeightGrams: 'asc',
      },
    },
    charges: true,
    codRules: true,
    riskRules: true,
  },
},
    },
  });

if (
  !customerRateAssignment ||
  customerRateAssignment.couriers.length === 0
) {
  return res.status(403).json({
    success: false,
    message: 'No courier companies have been assigned to your account. Please contact ShipNext Admin.',
  });
}

const isCourierAssigned =
  customerRateAssignment.couriers.some(
    item => item.courierPartner === courier
  );

if (!isCourierAssigned) {
  return res.status(403).json({
    success: false,
    message: 'This courier company is not assigned to your account.',
  });
}

      // Apply assigned Rate Master when one exists.
      if (customerRateAssignment) {
        const rateMaster = customerRateAssignment.rateMaster;
        const now = new Date();

        if (
          !rateMaster ||
          !rateMaster.isActive ||
          new Date(rateMaster.effectiveFrom) > now ||
          (
            rateMaster.effectiveTo &&
            new Date(rateMaster.effectiveTo) < now
          )
        ) {
          return res.status(409).json({
            success: false,
            message: 'Your assigned Rate Master is inactive or expired. Please contact ShipNext Admin.',
          });
        }

        // Calculate shipping separately for every parcel.
        let shippingCharge = 0;
        const parcelCharges = [];

        for (let i = 0; i < parcels.length; i++) {
          const parcel = parcels[i];
          const parcelWeightGrams = Number(parcel.weight) * 1000;

          const applicableSlab = rateMaster.slabs.find(
            slab =>
              parcelWeightGrams > Number(slab.startsAfterWeightGrams) &&
              parcelWeightGrams <= Number(slab.endsAtWeightGrams)
          );

          if (!applicableSlab) {
            return res.status(400).json({
              success: false,
              message: `No matching weight slab exists for parcel ${i + 1} in your assigned Rate Master.`,
            });
          }

          const applicableZoneRate =
            applicableSlab.zoneRates.find(
              item => item.zone === deliveryZone
            );

          if (!applicableZoneRate) {
            return res.status(400).json({
              success: false,
              message: `No rate is configured for delivery Zone ${deliveryZone}, parcel ${i + 1}.`,
            });
          }

          let parcelShippingCharge = 0;

          if (rateMaster.slabCalculationMethod === 'CUMULATIVE') {
            const slabsToCharge = rateMaster.slabs.filter(
              slab =>
                Number(slab.endsAtWeightGrams) <=
                Number(applicableSlab.endsAtWeightGrams)
            );

            for (const slab of slabsToCharge) {
              const zoneRate = slab.zoneRates.find(
                item => item.zone === deliveryZone
              );

              if (!zoneRate) {
                return res.status(400).json({
                  success: false,
                  message: `Zone ${deliveryZone} rate is missing in a cumulative weight slab.`,
                });
              }

              parcelShippingCharge += Number(zoneRate.rate);
            }
          } else {
            parcelShippingCharge = Number(applicableZoneRate.rate);
          }

          if (
            !Number.isFinite(parcelShippingCharge) ||
            parcelShippingCharge <= 0
          ) {
            return res.status(400).json({
              success: false,
              message: `Invalid shipping rate for parcel ${i + 1}.`,
            });
          }

          shippingCharge += parcelShippingCharge;

          parcelCharges.push({
            parcelNumber: i + 1,
            weight: Number(parcel.weight),
            shippingCharge: Number(parcelShippingCharge.toFixed(2)),
          });
        }

        shippingCharge = Number(shippingCharge.toFixed(2));

        // GST is calculated once on combined shipping charges.
        const gstAmount = Number(
          (shippingCharge * 0.18).toFixed(2)
        );

        // COD fee is calculated once for the complete shipment.
        let codFee = 0;

        if (paymentMode === 'COD') {
          const matchingCodRule = (rateMaster.codRules || []).find(rule =>
            rule.enabled &&
            codAmount >= Number(rule.minOrderValue) &&
            (
              rule.maxOrderValue == null ||
              codAmount <= Number(rule.maxOrderValue)
            )
          );

          if (matchingCodRule) {
            codFee = matchingCodRule.type === 'FIXED'
              ? Number(matchingCodRule.value)
              : Number(
                  (
                    codAmount * Number(matchingCodRule.value) / 100
                  ).toFixed(2)
                );
          }
        }

        // Calculate risk protection separately for each parcel.
        let ownerRiskCharge = 0;
        let courierRiskCharge = 0;

        for (const parcel of parcels) {
          const productValue = Number(parcel.productValue);

          const requestedRiskType = String(
            parcel.riskType || 'OWNER_RISK'
          ).toUpperCase();

          const selectedRiskType =
            requestedRiskType === 'COURIER_RISK'
              ? 'COURIER'
              : 'OWNER';

          if (
            !Number.isFinite(productValue) ||
            productValue <= 0
          ) {
            continue;
          }

          const matchingRiskRule = (rateMaster.riskRules || []).find(rule =>
            rule.enabled &&
            rule.riskType === selectedRiskType &&
            productValue >= Number(rule.minOrderValue)
          );

          if (!matchingRiskRule) {
            continue;
          }

          const parcelRiskCharge =
            matchingRiskRule.type === 'FIXED'
              ? Number(matchingRiskRule.value)
              : Number(
                  (
                    productValue *
                    Number(matchingRiskRule.value) / 100
                  ).toFixed(2)
                );

          if (selectedRiskType === 'OWNER') {
            ownerRiskCharge += parcelRiskCharge;
          } else {
            courierRiskCharge += parcelRiskCharge;
          }
        }

        codFee = Number(codFee.toFixed(2));
        ownerRiskCharge = Number(ownerRiskCharge.toFixed(2));
        courierRiskCharge = Number(courierRiskCharge.toFixed(2));

        const riskCharge = Number(
          (ownerRiskCharge + courierRiskCharge).toFixed(2)
        );

        const totalPayable = Number(
          (
            shippingCharge +
            gstAmount +
            codFee +
            riskCharge
          ).toFixed(2)
        );

        return res.json({
          success: true,
          courier,
          mode,

          weight: weightKg,
          parcelCount: parcels.length,
          parcelCharges,

          shippingCharge,
          base: shippingCharge,

          gstRate: 18,
          gstAmount,

          paymentMode,
          codAmount: paymentMode === 'COD' ? codAmount : 0,
          codFee,
          codCharge: codFee,

          riskType: req.body.riskType || 'OWNER_RISK',
          ownerRiskCharge,
          courierRiskCharge,

          total: totalPayable,
          totalPayable,

          additionalSlabs: 0,
          additionalCharge: 0,

          pricingBasis: 'RATE_MASTER',
          rateMasterName: rateMaster.name,
          deliveryZone,
          slabCalculationMethod: rateMaster.slabCalculationMethod,

          message: 'Combined shipping rates calculated successfully.',
        });
      }


      // No assigned Rate Master: use existing courier pricing.
      const rateResult = calculateCourierRate({
        courier,
        weight: weightKg,
        pickupZone,
        deliveryZone,
        shipmentType: req.body.shipmentType || 'NON_DOCUMENT',
        mode,
        length: Number(req.body.length),
        breadth: Number(req.body.width || req.body.breadth),
        height: Number(req.body.height),
      });

      const shippingCharge =
        typeof rateResult === 'number'
          ? rateResult
          : rateResult?.total ?? rateResult?.shippingCharge;

      if (
        !Number.isFinite(Number(shippingCharge)) ||
        Number(shippingCharge) <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: `No applicable ${courier} rate is available.`,
        });
      }

      return res.json({
        success: true,
        courier,
        mode,
        weight: weightKg,
          parcelCount: parcels.length,
  parcelCharges,
        total: Number(shippingCharge),
        base: Number(shippingCharge),
        additionalSlabs: 0,
        additionalCharge: 0,
        pricingBasis: 'NEW_PRICING',
        pickupZone,
        deliveryZone,
        message: 'Shipping charge calculated successfully.',
      });

    } catch (error) {
      console.error('Customer shipping quote error:', error);

      return res.status(500).json({
        success: false,
        message: error.message || 'Unable to calculate shipping charges.',
      });
    }
  }
);


// SAVE SELECTED MODE AND CALCULATE INTERNAL SHIPNEXT RATE

router.post(
  '/drafts/:id/prepare-rates',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const { mode, courier } = req.body;
const requestedCourier = String(courier || '').toUpperCase();
const customerId = req.user.userId;



      if (!VALID_MODES.includes(mode)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid shipping mode.',
        });
      }

      const isAirMode = mode === 'AIR';

      if (isAirMode && requestedCourier !== 'SKYKING') {
        return res.status(400).json({
          success: false,
          message: 'Air shipments are available only through Skyking.',
        });
      }

      if (!COURIERS.includes(requestedCourier)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid delivery option.',
        });
      }

      const draft = await prisma.shipmentDraft.findFirst({
        where: {
          id: req.params.id,
          customerId,
        },
      });

      if (!draft) {
        return res.status(404).json({
          success: false,
          message: 'Shipment draft not found.',
        });
      }
const paymentMode = String(
  draft.paymentMode || ''
).toUpperCase();

const riskType = String(draft.riskType || 'OWNER_RISK').toUpperCase();

const courierRiskCharge =
  riskType === 'COURIER_RISK' &&
  Number(draft.productValue) > 500
    ? roundMoney(Number(draft.productValue) * 0.02)
    : 0;
if (!['PREPAID', 'COD'].includes(paymentMode)) {
  return res.status(400).json({
    success: false,
    message: 'Please select a valid payment mode.',
  });
}

if (
  requestedCourier === 'SKYKING' &&
  paymentMode === 'COD'
) {
  return res.status(400).json({
    success: false,
    message: 'Skyking shipments are available only with Prepaid payment.',
  });
}
if (
  paymentMode === 'COD' &&
  (!Number.isFinite(Number(draft.codAmount)) ||
    Number(draft.codAmount) <= 0)
) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a valid COD amount.',
  });
}
      const pickupPincode = draft.pickupPincode;
      const deliveryPincode = draft.deliveryPincode;

      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid shipment PIN codes.',
        });
      }

      // SHADOWFAX SERVICEABILITY
      if (requestedCourier === 'SHADOWFAX') {
        if (Number(draft.productValue) >= 50000) {
          return res.status(400).json({
            success: false,
            message: 'Shadowfax bookings of ₹50,000 or more require an e-way bill.',
          });
        }

        const serviceable = await checkShadowfaxMode(
          pickupPincode,
          deliveryPincode,
          mode
        );

        if (!serviceable) {
          return res.status(404).json({
            success: false,
            message: 'This delivery option is unavailable for the selected route.',
          });
        }
      }

      const weightKg = Number(draft.weightGrams) / 1000;

      if (!Number.isFinite(weightKg) || weightKg < 0.5) {
        return res.status(400).json({
          success: false,
          message: 'Minimum shipment weight is 500 grams.',
        });
      }
// Validate and prepare all parcels.
const additionalValidation = validateAdditionalShipments(
  req.body.additionalShipments || []
);

if (additionalValidation.error) {
  return res.status(400).json({
    success: false,
    message: additionalValidation.error,
  });
}

const parcels = [
  {
    shipmentType: draft.shipmentType || 'NON_DOCUMENT',
    weight: weightKg,
  },
  ...additionalValidation.data,
];
// EKART SERVICEABILITY
if (requestedCourier === 'EKART') {
  if (mode !== 'SURFACE') {
    return res.status(400).json({
      success: false,
      message: 'Ekart supports Surface shipments only.',
    });
  }

  if (
    !Number.isFinite(Number(draft.length)) ||
    !Number.isFinite(Number(draft.width)) ||
    !Number.isFinite(Number(draft.height)) ||
    Number(draft.length) <= 0 ||
    Number(draft.width) <= 0 ||
    Number(draft.height) <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Parcel dimensions are required for Ekart.',
    });
  }

  let ekartResult;

  if (weightKg <= 5) {
    // B2C: ROUTE-SPECIFIC SERVICEABILITY
    ekartResult = await checkV3Serviceability({
      pickupPincode,
      dropPincode: deliveryPincode,
      length: draft.length,
      width: draft.width,
      height: draft.height,
      weight: weightKg,
      paymentMode: draft.paymentMode,
      invoiceAmount: draft.productValue,
      codAmount: draft.codAmount,
      serviceType: 'SURFACE',
      accountType: 'B2C',
    });

    // Ekart V3 returns available courier groups as an array.
    if (!Array.isArray(ekartResult) || ekartResult.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Ekart B2C is not serviceable for this shipment.',
      });
    }
  } else {
    // B2B: LARGE PINCODE SERVICEABILITY
    ekartResult = await checkEkartLargeServiceability({
      pickupPincode,
      dropPincode: deliveryPincode,
      paymentMode: String(draft.paymentMode || 'PREPAID').toUpperCase(),
    });

    if (!ekartResult.serviceable) {
      return res.status(404).json({
        success: false,
        message: 'Ekart B2B is not serviceable for this shipment.',
        pickupServiceable: ekartResult.pickupServiceable,
        deliveryServiceable: ekartResult.deliveryServiceable,
      });
    }
  }

  console.log('EKART SERVICEABILITY VERIFIED:', {
    draftId: draft.id,
    weightKg,
    accountType: weightKg <= 5 ? 'B2C' : 'B2B',
    pickupPincode,
    deliveryPincode,
  });
}


      // VERIFY SELECTED COURIER PINCODE COVERAGE
      const locationRecords =
        await prisma.courierPincodeServiceability.findMany({
          where: {
            courier: requestedCourier,
            pincode: {
              in: [pickupPincode, deliveryPincode],
            },
          },
        });

      const pickup = locationRecords.find(
        (item) => item.pincode === pickupPincode
      );

      const delivery = locationRecords.find(
        (item) => item.pincode === deliveryPincode
      );

     // SHADOWFAX AND EKART USE THEIR OWN SERVICEABILITY CHECKS
if (
  requestedCourier !== 'SHADOWFAX' &&
  requestedCourier !== 'EKART'
) {
  if (!pickup || !delivery) {
    return res.status(404).json({
      success: false,
      message: 'The selected delivery option does not cover both PIN codes.',
    });
  }
}

      if (
        isAirMode &&
        (
          pickup?.firstMile !== true ||
          delivery?.lastMile !== true
        )
      ) {
        return res.status(404).json({
          success: false,
          message: 'Skyking Air requires First Mile at pickup and Last Mile at delivery.',
        });
      }

      // GET NEW PRICING ZONES
      const { pickupZone, deliveryZone } =
        await getPickupAndDeliveryZones(
          pickupPincode,
          deliveryPincode
        );

      if (!deliveryZone) {
        return res.status(400).json({
          success: false,
          message: 'Unable to determine the delivery pricing zone.',
        });
      }
                // CHECK WHETHER ADMIN ASSIGNED A RATE MASTER TO THIS CUSTOMER
      const customerRateAssignment =
        await prisma.customerRateAssignment.findUnique({
          where: {
            customerId,
          },
          include: {
             couriers: {
    select: {
      courierPartner: true,
    },
  },
            rateMaster: {
              include: {
                slabs: {
                  include: {
                    zoneRates: true,
                  },
                  orderBy: {
                    startsAfterWeightGrams: 'asc',
                  },
                },
                charges: true,
                 codRules: true,
    riskRules: true,
              },
            },
          },
        });


// ================================================
// CALCULATE RISK PROTECTION FOR ALL SAVED PARCELS
// ================================================

const riskRateMaster = customerRateAssignment?.rateMaster;

const riskParcelInputs = [
  {
    productValue: Number(draft.productValue || 0),
    riskType: String(draft.riskType || 'OWNER_RISK').toUpperCase(),
  },
  ...(Array.isArray(draft.additionalShipments)
    ? draft.additionalShipments
    : []
  ).map(parcel => ({
    productValue: Number(parcel.productValue || 0),
    riskType: String(parcel.riskType || 'OWNER_RISK').toUpperCase(),
  })),
];

let totalRiskCharge = 0;

for (const parcel of riskParcelInputs) {
  const selectedRiskType =
    parcel.riskType === 'COURIER_RISK' ? 'COURIER' : 'OWNER';

  const matchingRiskRule = (
    riskRateMaster?.riskRules || []
  ).find(rule =>
    rule.enabled !== false &&
    rule.riskType === selectedRiskType &&
    parcel.productValue >= Number(rule.minOrderValue ?? 0)
  );

  let parcelRiskCharge = 0;

  if (matchingRiskRule) {
    parcelRiskCharge =
      matchingRiskRule.type === 'FIXED'
        ? Number(matchingRiskRule.value || 0)
        : (
            parcel.productValue *
            Number(matchingRiskRule.value || 0)
          ) / 100;
  } else if (
    !riskRateMaster &&
    parcel.riskType === 'COURIER_RISK' &&
    parcel.productValue > 500
  ) {
    parcelRiskCharge = parcel.productValue * 0.02;
  }

  totalRiskCharge += roundMoney(parcelRiskCharge);
}

totalRiskCharge = roundMoney(totalRiskCharge);

console.log('PREPARED ALL-PARCEL RISK CHARGE:', {
  parcelCount: riskParcelInputs.length,
  totalRiskCharge,
});

        const assignedCouriers =
  customerRateAssignment?.couriers.map(
    (item) => item.courierPartner
  ) || [];

// Restrict couriers only when the customer has a Rate Master assignment.
if (
  customerRateAssignment &&
  !assignedCouriers.some(
    (assignedCourier) =>
      String(assignedCourier).toUpperCase() === requestedCourier
  )
) {
  return res.status(403).json({
    success: false,
    message: 'This courier company is not assigned to your account. Please contact ShipNext Admin.',
  });
}
      // IF ASSIGNED, USE ONLY THAT CUSTOMER'S RATE MASTER
      if (customerRateAssignment) {
        const rateMaster = customerRateAssignment.rateMaster;
        const now = new Date();

        // Do not silently use standard pricing if the assigned card is invalid
        if (
          !rateMaster ||
          !rateMaster.isActive ||
          new Date(rateMaster.effectiveFrom) > now ||
          (
            rateMaster.effectiveTo &&
            new Date(rateMaster.effectiveTo) < now
          )
        ) {
          return res.status(409).json({
            success: false,
            message: 'Your assigned shipping rate card is inactive or expired. Please contact ShipNext Admin.',
          });
        }

        const weightGrams = Number(draft.weightGrams);

        // Find the slab applicable to the shipment weight
        const applicableSlab = rateMaster.slabs.find(
          (slab) =>
            weightGrams > Number(slab.startsAfterWeightGrams) &&
            weightGrams <= Number(slab.endsAtWeightGrams)
        );

        if (!applicableSlab) {
          return res.status(400).json({
            success: false,
            message: 'No weight slab is configured for your shipment in the assigned rate card.',
          });
        }

        // Get the applicable delivery-zone rate
        const applicableZoneRate =
          applicableSlab.zoneRates.find(
            (item) => item.zone === deliveryZone
          );

        if (!applicableZoneRate) {
          return res.status(400).json({
            success: false,
            message: `No rate is configured for delivery Zone ${deliveryZone} in your assigned rate card.`,
          });
        }

        let rateMasterShippingCharge = 0;

        if (rateMaster.slabCalculationMethod === 'CUMULATIVE') {
          // Add rates of all slabs up to the applicable slab
          const slabsToCharge = rateMaster.slabs.filter(
            (slab) =>
              Number(slab.endsAtWeightGrams) <=
              Number(applicableSlab.endsAtWeightGrams)
          );

          for (const slab of slabsToCharge) {
            const zoneRate = slab.zoneRates.find(
              (item) => item.zone === deliveryZone
            );

            if (!zoneRate) {
              return res.status(400).json({
                success: false,
                message: `Zone ${deliveryZone} rate is missing in one of the cumulative weight slabs.`,
              });
            }

            rateMasterShippingCharge += Number(zoneRate.rate);
          }
        } else {
          // MATCHING: charge only the applicable slab
          rateMasterShippingCharge = Number(applicableZoneRate.rate);
        }

        if (
          !Number.isFinite(rateMasterShippingCharge) ||
          rateMasterShippingCharge <= 0
        ) {
          return res.status(400).json({
            success: false,
            message: 'The assigned Rate Master has an invalid shipping rate.',
          });
        }
       const customerCharges = calculateCustomerCharges({
  shippingCharge: Number(rateMasterShippingCharge),
  paymentMode,
  codAmount: draft.codAmount,
  courier: requestedCourier,
  courierRiskCharge: totalRiskCharge,
  riskParcels: riskParcelInputs,
  rateMaster,
});
        // Save the customer's assigned Rate Master price
        await prisma.shipmentDraft.update({
          where: {
            id: draft.id,
          },
          data: {
            shippingMode: mode,
            selectedCourier: requestedCourier,
            quotedShippingCharge: rateMasterShippingCharge,
            approvedShippingCharge: rateMasterShippingCharge,
            rateApprovalStatus: 'NOT_REQUIRED',
            selectedRateOption: 'RATE_MASTER',
            rateApprovedById: null,
            rateApprovedAt: null,
            shipNextRate: null,
            delhiveryExpressRate: null,
            delhiveryStandardRate: null,
            
          },
        });

        console.log('ADMIN RATE MASTER APPLIED:', {
          draftId: draft.id,
          customerId,
          rateMasterName: rateMaster.name,
          deliveryZone,
          weightGrams,
          calculationMethod: rateMaster.slabCalculationMethod,
          shippingCharge: rateMasterShippingCharge,
        });

        return res.json({
  success: true,
  message: 'Your assigned shipping rate has been applied successfully.',
  shippingMode: mode,
  selectedCourier: requestedCourier,

  shippingCharge: rateMasterShippingCharge,

  total: customerCharges.totalPayable,
  totalPayable: customerCharges.totalPayable,

  ...customerCharges,

  pricingBasis: 'RATE_MASTER',
  rateMasterName: rateMaster.name,
  deliveryZone,
  slabCalculationMethod: rateMaster.slabCalculationMethod,
});
      }

// ================================================
// CALCULATE SHIPPING CHARGE FOR EVERY PARCEL
// ================================================

let shippingCharge = 0;
const parcelShippingBreakdown = [];

for (let index = 0; index < parcels.length; index++) {
  const parcel = parcels[index];

  const parcelWeight = Number(parcel.weight);

  if (!Number.isFinite(parcelWeight) || parcelWeight < 0.5) {
    return res.status(400).json({
      success: false,
      message: `Invalid weight for parcel ${index + 1}.`,
    });
  }

  const rateResult = calculateCourierRate({
    courier: requestedCourier,
    weight: parcelWeight,
    deliveryZone,
    pickupZone,
    shipmentType: parcel.shipmentType || 'NON_DOCUMENT',
    mode,
    length: Number(parcel.length ?? draft.length),
    breadth: Number(parcel.width ?? draft.width),
    height: Number(parcel.height ?? draft.height),
  });

  const parcelCharge = Number(
    typeof rateResult === 'number'
      ? rateResult
      : rateResult?.total ?? rateResult?.shippingCharge
  );

  if (!Number.isFinite(parcelCharge) || parcelCharge <= 0) {
    return res.status(400).json({
      success: false,
      message: `No applicable ${requestedCourier} rate is available for parcel ${index + 1}.`,
    });
  }

  shippingCharge = roundMoney(shippingCharge + parcelCharge);

  parcelShippingBreakdown.push({
    parcelNumber: index + 1,
    weight: parcelWeight,
    shippingCharge: roundMoney(parcelCharge),
  });
}

shippingCharge = roundMoney(shippingCharge);

console.log('ALL PARCEL SHIPPING CALCULATION:', {
  draftId: draft.id,
  parcelCount: parcels.length,
  parcelShippingBreakdown,
  totalShippingCharge: shippingCharge,
});


      const pricingBasis = 'NEW_PRICING';

      console.log('SHIPNEXT RATE PREPARED:', {
        draftId: draft.id,
        pickupPincode,
        deliveryPincode,
        pickupZone,
        deliveryZone,
        mode,
        weightKg,
        requestedCourier,
        pricingBasis,
        total: shippingCharge,
      });

      await prisma.shipmentDraft.update({
        where: { id: draft.id },
        data: {
          shippingMode: mode,
          selectedCourier: requestedCourier,
          quotedShippingCharge: Number(shippingCharge),
          approvedShippingCharge: Number(shippingCharge),
          rateApprovalStatus: 'NOT_REQUIRED',
          selectedRateOption: requestedCourier,
          rateApprovedById: null,
          rateApprovedAt: null,
          shipNextRate: null,
          delhiveryExpressRate: null,
          delhiveryStandardRate: null,
        },
      });

  const customerCharges = calculateCustomerCharges({
  shippingCharge: Number(shippingCharge),
  paymentMode,
  codAmount: draft.codAmount,
  courier: requestedCourier,
  courierRiskCharge: totalRiskCharge,
  riskParcels: riskParcelInputs,
});

return res.json({
  success: true,
  message: 'Shipping charge calculated successfully.',
  shippingMode: mode,
  selectedCourier: requestedCourier,

  shippingCharge: Number(shippingCharge),

  total: customerCharges.totalPayable,
  totalPayable: customerCharges.totalPayable,

  ...customerCharges,
  ownerRiskCharge: totalRiskCharge,
courierRiskCharge: totalRiskCharge,
parcelShippingBreakdown,
  pricingBasis,
});

    } catch (error) {
      console.error('Prepare shipment rates error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to prepare shipment rates.',
      });
    }
  }
);



// SAVE SHIPMENT DETAILS AS A DRAFT

router.post(
  '/drafts',
  authenticateToken,
  validateChildAccount,
  async (req, res) => {
    try {
      const {
          pickupLocationId,
  pickupName,
  pickupPhone,
  pickupAddress,
  pickupPincode,
  deliveryName,
  deliveryPhone,
  deliveryEmail,
  deliveryAddress,
  deliveryCity,
  deliveryState,
  deliveryPincode,
  weight,
  shipmentType,
  itemCategory,
  itemName,
  itemDescription,
  paymentMode,
  codAmount,
    riskType,
} = req.body;

      const requiredFields = {
  pickupName,
  pickupPhone,
  pickupAddress,
  pickupPincode,
  deliveryName,
  deliveryPhone,
  deliveryEmail,
  deliveryAddress,
  deliveryCity: req.body.deliveryCity,
  deliveryState,
  deliveryPincode,
  weight,
};

      for (const [field, value] of Object.entries(requiredFields)) {
        if (
          value === undefined ||
          value === null ||
          String(value).trim() === ''
        ) {
          return res.status(400).json({
            success: false,
            message: `${field} is required.`,
          });
        }
      }
               if (
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    String(deliveryEmail).trim()
  )
) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a valid recipient email address.',
  });
}

      if (
        !/^[0-9]{10}$/.test(String(pickupPhone)) ||
        !/^[0-9]{10}$/.test(String(deliveryPhone))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Both mobile numbers must contain 10 digits.',
        });
      }

      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Both pincodes must contain 6 digits.',
        });
      }
     const normalizedRiskType = String(riskType || 'COURIER_RISK')
  .trim()
  .toUpperCase();

if (!['COURIER_RISK', 'OWNER_RISK'].includes(normalizedRiskType)) {
  return res.status(400).json({
    success: false,
    message: 'Please select a valid risk type.',
  });
}

const productValueNumber = Number(req.body.productValue);

if (
  !Number.isFinite(productValueNumber) ||
  productValueNumber <= 0
) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a valid shipment value.',
  });
}

const ownerRiskCharge =
  normalizedRiskType === 'COURIER_RISK' && productValueNumber > 500
    ? Number((productValueNumber * 0.02).toFixed(2))
    : 0;
      const weightKg = Number(weight);

      if (!Number.isFinite(weightKg) || weightKg < 0.5) {
        return res.status(400).json({
          success: false,
          message: 'Minimum parcel weight is 500 grams.',
        });
      }
     const normalizedPaymentMode = paymentMode || 'PREPAID';



let normalizedCodAmount = null;

if (normalizedPaymentMode === 'COD') {
  const codAmountString = String(codAmount ?? '').trim();

  if (
    !/^\d+(\.\d{1,2})?$/.test(codAmountString) ||
    !Number.isFinite(Number(codAmountString)) ||
    Number(codAmountString) <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a valid COD amount greater than ₹0.',
    });
  }

  normalizedCodAmount = codAmountString;
}
      const validCategories = [
        'Clothes',
        'Electronics',
        'Accessories',
        'Household Items',
        'Gifts',
        'Other',
      ];

      const normalizedType = String(shipmentType || 'DOCUMENT')
  .trim()
  .toUpperCase();

      if (!['DOCUMENT', 'NON_DOCUMENT'].includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid shipment type.',
        });
      }

      if (normalizedType === 'NON_DOCUMENT') {
        if (!validCategories.includes(itemCategory)) {
          return res.status(400).json({
            success: false,
            message: 'Please select a valid item category.',
          });
        }

        if (
          itemCategory === 'Other' &&
          (!itemName?.trim() || !itemDescription?.trim())
        ) {
          return res.status(400).json({
            success: false,
            message: 'Item name and description are required for Other.',
          });
        }
      }
      const customer = await prisma.user.findUnique({
  where: { id: req.user.userId },
  select: { name: true, email: true },
});  
if (
  !req.body.pickupCity?.trim() ||
  !req.body.deliveryCity?.trim() ||
  !Number.isFinite(Number(req.body.productValue)) ||
  Number(req.body.productValue) <= 0 ||
  !req.body.itemName?.trim()
) {
  return res.status(400).json({
    success: false,
    message: 'Pickup city, delivery city, product name and valid product value are required.',
  });
}

// VALIDATE ADDITIONAL PARCELS
const additionalParcelValidation = validateAdditionalShipments(
  req.body.additionalShipments
);

if (additionalParcelValidation.error) {
  return res.status(400).json({
    success: false,
    message: additionalParcelValidation.error,
  });
}

const normalizedAdditionalShipments =
  additionalParcelValidation.data;
// VALIDATE SELECTED PICKUP LOCATION
if (pickupLocationId) {
  const savedPickup = await prisma.pickupLocation.findFirst({
    where: {
      id: pickupLocationId,
      userId: req.user.userId,
    },
  });

  if (!savedPickup) {
    return res.status(400).json({
      success: false,
      message: 'Selected pickup location is invalid.',
    });
  }
}

      const draft = await prisma.shipmentDraft.create({
        data: {
          customerId: req.user.userId,
          pickupLocationId: pickupLocationId || null,
            
          // RTO details
          sameRto: req.body.sameRto ?? true,
          rtoName: req.body.sameRto === false ? req.body.rtoName || null : null,
          rtoPhone: req.body.sameRto === false ? req.body.rtoPhone || null : null,
          rtoAddress: req.body.sameRto === false ? req.body.rtoAddress || null : null,
          rtoCity: req.body.sameRto === false ? req.body.rtoCity || null : null,
          rtoPincode: req.body.sameRto === false ? req.body.rtoPincode || null : null,

          // Alternate receiver
          alternateEnabled: req.body.alternateEnabled ?? false,
          alternateName: req.body.alternateEnabled ? req.body.alternateName || null : null,
          alternatePhone: req.body.alternateEnabled ? req.body.alternatePhone || null : null,
          alternateRelation: req.body.alternateEnabled ? req.body.alternateRelation || null : null,

          // Dates
          pickupDate: req.body.pickupDate ? new Date(req.body.pickupDate) : null,
          preferredDeliveryDate: req.body.preferredDeliveryDate
            ? new Date(req.body.preferredDeliveryDate)
            : null,
                
            additionalShipments: normalizedAdditionalShipments,

          // Parcel details
          quantity: Number(req.body.quantity || 1),
          length: req.body.length ? Number(req.body.length) : null,
          width: req.body.width ? Number(req.body.width) : null,
          height: req.body.height ? Number(req.body.height) : null,

          // Courier and rate selection
          selectedCourier: req.body.selectedCourier || null,
          shippingMode: req.body.shippingMode || null,
          quotedShippingCharge:
            req.body.quotedShippingCharge !== undefined &&
            req.body.quotedShippingCharge !== null
              ? Number(req.body.quotedShippingCharge)
              : null,

          pickupName: pickupName.trim(),
          pickupPhone: String(pickupPhone),
          pickupAddress: pickupAddress.trim(),
          pickupPincode: String(pickupPincode),
         pickupCity: req.body.pickupCity.trim(),
          deliveryName: deliveryName.trim(),
deliveryPhone: String(deliveryPhone),
deliveryEmail: String(deliveryEmail).trim().toLowerCase(),
deliveryAddress: deliveryAddress.trim(),
deliveryPincode: String(deliveryPincode),
deliveryCity: req.body.deliveryCity.trim(),
deliveryState: deliveryState.trim(),
productValue: productValueNumber,
riskType: normalizedRiskType,
ownerRiskCharge: ownerRiskCharge,
          weightGrams: Math.round(weightKg * 1000),
          paymentMode: normalizedPaymentMode,
codAmount: normalizedCodAmount,


          shipmentType: normalizedType,
          
          itemCategory:
            normalizedType === 'NON_DOCUMENT' ? itemCategory : null,

          itemName:
  normalizedType === 'NON_DOCUMENT'
    ? String(itemName || itemCategory).trim()
    : 'Document',

          itemDescription:
            normalizedType === 'NON_DOCUMENT' && itemCategory === 'Other'
              ? itemDescription.trim()
              : null,
        },
      });
            // Notify admins about the new shipment draft.
      await prisma.adminNotification.create({
        data: {
          title: 'New Shipment Draft',
          message: `${customer?.name || customer?.email || 'A customer'} saved a shipment draft (${pickupPincode} → ${deliveryPincode}).`,
          type: 'SHIPMENT_DRAFT',
          link: '/admin/shipments',
        },
      });

     const {
  shipNextRate,
  delhiveryExpressRate,
  delhiveryStandardRate,
  rateApprovedById,
  ...safeDraft
} = draft;

return res.status(201).json({
  success: true,
  message: 'Shipment details saved successfully.',
  draft: safeDraft,
});
    } catch (error) {
      console.error('Save shipment draft error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to save shipment details.',
      });
    }
  }
);


// UPDATE AN EXISTING SHIPMENT DRAFT

router.put(
  '/drafts/:id',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  validateChildAccount,
  async (req, res) => {
    try {
      const customerId = req.user.userId;

      const draft = await prisma.shipmentDraft.findFirst({
        where: {
          id: req.params.id,
          customerId,
        },
      });

      if (!draft) {
        return res.status(404).json({
          success: false,
          message: 'Shipment draft not found.',
        });
      }

      const {
          pickupLocationId,
        pickupName,
        pickupPhone,
        pickupAddress,
        pickupPincode,
        pickupCity,
        deliveryName,
        deliveryPhone,
        deliveryEmail,
        deliveryAddress,
        deliveryCity,
        deliveryState,
        deliveryPincode,
        weight,
        productValue,
        shipmentType,
        itemCategory,
        itemName,
        itemDescription,
        paymentMode,
        codAmount,
        riskType,
        sameRto,
        rtoName,
        rtoPhone,
        rtoAddress,
        rtoCity,
        rtoPincode,
        alternateEnabled,
        alternateName,
        alternatePhone,
        alternateRelation,
        pickupDate,
        preferredDeliveryDate,
        quantity,
        length,
        width,
        height,
      } = req.body;

      // REQUIRED FIELD VALIDATION
      const requiredFields = {
        pickupName,
        pickupPhone,
        pickupAddress,
        pickupPincode,
        pickupCity,
        deliveryName,
        deliveryPhone,
        deliveryEmail,
        deliveryAddress,
        deliveryCity,
        deliveryState,
        deliveryPincode,
        weight,
        productValue,
        itemName,
      };

      for (const [field, value] of Object.entries(requiredFields)) {
        if (
          value === undefined ||
          value === null ||
          String(value).trim() === ''
        ) {
          return res.status(400).json({
            success: false,
            message: `${field} is required.`,
          });
        }
      }

      // PHONE VALIDATION
      if (
        !/^[0-9]{10}$/.test(String(pickupPhone)) ||
        !/^[0-9]{10}$/.test(String(deliveryPhone))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Both mobile numbers must contain 10 digits.',
        });
      }

      // EMAIL VALIDATION
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
          String(deliveryEmail).trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid recipient email address.',
        });
      }

      // PINCODE VALIDATION
      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Both PIN codes must contain 6 digits.',
        });
      }

      // WEIGHT AND PRODUCT VALUE
      const weightKg = Number(weight);
      const productValueNumber = Number(productValue);

      if (!Number.isFinite(weightKg) || weightKg < 0.5) {
        return res.status(400).json({
          success: false,
          message: 'Minimum parcel weight is 500 grams.',
        });
      }

      if (
        !Number.isFinite(productValueNumber) ||
        productValueNumber <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid shipment value.',
        });
      }

      // PAYMENT MODE
      const normalizedPaymentMode = String(
        paymentMode || 'PREPAID'
      ).toUpperCase();

      if (!['PREPAID', 'COD'].includes(normalizedPaymentMode)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid payment mode.',
        });
      }

      let normalizedCodAmount = null;

      if (normalizedPaymentMode === 'COD') {
        const amount = String(codAmount ?? '').trim();

        if (
          !/^\d+(\.\d{1,2})?$/.test(amount) ||
          !Number.isFinite(Number(amount)) ||
          Number(amount) <= 0
        ) {
          return res.status(400).json({
            success: false,
            message: 'Please enter a valid COD amount.',
          });
        }

        normalizedCodAmount = amount;
      }

      // SHIPMENT TYPE
      const normalizedType = String(
        shipmentType || 'DOCUMENT'
      ).toUpperCase();

      if (!['DOCUMENT', 'NON_DOCUMENT'].includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid shipment type.',
        });
      }

      const validCategories = [
        'Clothes',
        'Electronics',
        'Accessories',
        'Household Items',
        'Gifts',
        'Other',
      ];

      if (
        normalizedType === 'NON_DOCUMENT' &&
        !validCategories.includes(itemCategory)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid item category.',
        });
      }

      if (
        normalizedType === 'NON_DOCUMENT' &&
        itemCategory === 'Other' &&
        (!itemName?.trim() || !itemDescription?.trim())
      ) {
        return res.status(400).json({
          success: false,
          message: 'Item name and description are required for Other.',
        });
      }

      // RISK TYPE
      const normalizedRiskType = String(
        riskType || 'COURIER_RISK'
      ).toUpperCase();

      if (!['COURIER_RISK', 'OWNER_RISK'].includes(normalizedRiskType)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid risk type.',
        });
      }

      const ownerRiskCharge =
        normalizedRiskType === 'COURIER_RISK' &&
        productValueNumber > 500
          ? Number((productValueNumber * 0.02).toFixed(2))
          : 0;

          // VALIDATE ADDITIONAL PARCELS
const additionalParcelValidation = validateAdditionalShipments(
  req.body.additionalShipments
);

if (additionalParcelValidation.error) {
  return res.status(400).json({
    success: false,
    message: additionalParcelValidation.error,
  });
}

const normalizedAdditionalShipments =
  additionalParcelValidation.data;
// VALIDATE SELECTED PICKUP LOCATION
if (pickupLocationId) {
  const savedPickup = await prisma.pickupLocation.findFirst({
    where: {
      id: pickupLocationId,
      userId: customerId,
    },
  });

  if (!savedPickup) {
    return res.status(400).json({
      success: false,
      message: 'Selected pickup location is invalid.',
    });
  }
}
      // UPDATE EXISTING DRAFT
      const updatedDraft = await prisma.shipmentDraft.update({
        where: {
          id: draft.id,
        },
        data: {
          pickupLocationId: pickupLocationId || null,
          pickupName: pickupName.trim(),
          pickupPhone: String(pickupPhone),
          pickupAddress: pickupAddress.trim(),
          pickupPincode: String(pickupPincode),
          pickupCity: pickupCity.trim(),

          deliveryName: deliveryName.trim(),
          deliveryPhone: String(deliveryPhone),
          deliveryEmail: deliveryEmail.trim().toLowerCase(),
          deliveryAddress: deliveryAddress.trim(),
          deliveryCity: deliveryCity.trim(),
          deliveryState: deliveryState.trim(),
          deliveryPincode: String(deliveryPincode),

          weightGrams: Math.round(weightKg * 1000),
          productValue: productValueNumber,

          paymentMode: normalizedPaymentMode,
          codAmount: normalizedCodAmount,

          shipmentType: normalizedType,
          itemCategory:
            normalizedType === 'NON_DOCUMENT' ? itemCategory : null,
          itemName:
            normalizedType === 'NON_DOCUMENT'
              ? itemName.trim()
              : 'Document',
          itemDescription:
            normalizedType === 'NON_DOCUMENT' &&
            itemCategory === 'Other'
              ? itemDescription.trim()
              : null,

          riskType: normalizedRiskType,
          ownerRiskCharge,

          sameRto: sameRto ?? true,
          rtoName: sameRto === false ? rtoName || null : null,
          rtoPhone: sameRto === false ? rtoPhone || null : null,
          rtoAddress: sameRto === false ? rtoAddress || null : null,
          rtoCity: sameRto === false ? rtoCity || null : null,
          rtoPincode: sameRto === false ? rtoPincode || null : null,

          alternateEnabled: alternateEnabled ?? false,
          alternateName: alternateEnabled ? alternateName || null : null,
          alternatePhone: alternateEnabled ? alternatePhone || null : null,
          alternateRelation: alternateEnabled
            ? alternateRelation || null
            : null,

          pickupDate: pickupDate ? new Date(pickupDate) : null,
          preferredDeliveryDate: preferredDeliveryDate
            ? new Date(preferredDeliveryDate)
            : null,

            additionalShipments: normalizedAdditionalShipments,

          quantity: Number(quantity || 1),
          length: length ? Number(length) : null,
          width: width ? Number(width) : null,
          height: height ? Number(height) : null,

          // Reset previous courier and pricing selection.
          selectedCourier: req.body.selectedCourier || null,
shippingMode: req.body.shippingMode || null,
quotedShippingCharge:
  req.body.quotedShippingCharge != null
    ? Number(req.body.quotedShippingCharge)
    : null,
          approvedShippingCharge: null,
          rateApprovalStatus: 'NOT_REQUIRED',
          selectedRateOption: null,
          rateApprovedById: null,
          rateApprovedAt: null,
          shipNextRate: null,
          delhiveryExpressRate: null,
          delhiveryStandardRate: null,
        },
      });

      const {
        shipNextRate,
        delhiveryExpressRate,
        delhiveryStandardRate,
        rateApprovedById,
        ...safeDraft
      } = updatedDraft;

      return res.json({
        success: true,
        message: 'Shipment draft updated successfully.',
        draft: safeDraft,
      });
    } catch (error) {
      console.error('Update shipment draft error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update shipment draft.',
      });
    }
  }
);

// CREATE MULTIPLE SHIPMENT DRAFTS FROM CSV UPLOAD

router.post(
  '/bulk-drafts',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  validateChildAccount,
  async (req, res) => {
    try {
      const { shipments } = req.body;
      const customerId = req.user.userId;
     // Fetch customer's active pickup locations
const pickupLocations = await prisma.pickupLocation.findMany({
  where: {
    userId: customerId,
    isActive: true,
  },
  orderBy: [
    { isDefault: 'desc' },
    { createdAt: 'asc' },
  ],
});

const defaultPickup = pickupLocations[0];

if (!defaultPickup) {
  return res.status(400).json({
    success: false,
    message: 'Please add a pickup address and set it as your default address before bulk booking.',
  });
}
      if (!Array.isArray(shipments) || shipments.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Please upload shipment rows.',
        });
      }

      if (shipments.length > 100) {
        return res.status(400).json({
          success: false,
          message: 'Maximum 100 shipments are allowed per upload.',
        });
      }

      const validCategories = [
        'Clothes',
        'Electronics',
        'Accessories',
        'Household Items',
        'Gifts',
        'Other',
      ];

      const validDrafts = [];
      const errors = [];

      shipments.forEach((row, index) => {
        const rowNumber = Number(row.rowNumber) || index + 2;

        const requiredFields = [
         
          'deliveryName',
          'deliveryPhone',
          'deliveryAddress',
          'deliveryPincode',
          'weight',
        ];

        const missingField = requiredFields.find(
          (field) =>
            row[field] === undefined ||
            row[field] === null ||
            String(row[field]).trim() === ''
        );

        if (missingField) {
          errors.push({
            rowNumber,
            message: `${missingField} is required.`,
          });
          return;
        }

        const pickupPhone = String(row.pickupPhone).trim();
        const deliveryPhone = String(row.deliveryPhone).trim();
        const pickupPincode = String(row.pickupPincode).trim();
        const deliveryPincode = String(row.deliveryPincode).trim();

        if (
          !/^[0-9]{10}$/.test(pickupPhone) ||
          !/^[0-9]{10}$/.test(deliveryPhone)
        ) {
          errors.push({
            rowNumber,
            message: 'Both mobile numbers must contain 10 digits.',
          });
          return;
        }

        if (
          !validPincode(pickupPincode) ||
          !validPincode(deliveryPincode)
        ) {
          errors.push({
            rowNumber,
            message: 'Both PIN codes must contain 6 digits.',
          });
          return;
        }

        const weightKg = Number(row.weight);

        if (!Number.isFinite(weightKg) || weightKg < 0.5) {
          errors.push({
            rowNumber,
            message: 'Minimum parcel weight is 500 grams.',
          });
          return;
        }

        const paymentMode = String(row.paymentMode || 'PREPAID')
          .trim()
          .toUpperCase();

        if (!['PREPAID', 'COD'].includes(paymentMode)) {
          errors.push({
            rowNumber,
            message: 'Payment mode must be PREPAID or COD.',
          });
          return;
        }

        let codAmount = null;

        if (paymentMode === 'COD') {
          const amountString = String(row.codAmount ?? '').trim();

          if (
            !/^\d+(\.\d{1,2})?$/.test(amountString) ||
            !Number.isFinite(Number(amountString)) ||
            Number(amountString) <= 0
          ) {
            errors.push({
              rowNumber,
              message: 'Enter a valid COD amount greater than ₹0.',
            });
            return;
          }

          codAmount = amountString;
        }

        const shipmentType = String(row.shipmentType || 'DOCUMENT')
          .trim()
          .toUpperCase();

        if (!['DOCUMENT', 'NON_DOCUMENT'].includes(shipmentType)) {
          errors.push({
            rowNumber,
            message: 'Shipment type must be DOCUMENT or NON_DOCUMENT.',
          });
          return;
        }

        const itemCategory = String(row.itemCategory || '').trim();
        const itemName = String(row.itemName || '').trim();
        const itemDescription = String(row.itemDescription || '').trim();

        if (
          shipmentType === 'NON_DOCUMENT' &&
          !validCategories.includes(itemCategory)
        ) {
          errors.push({
            rowNumber,
            message: 'Please select a valid item category.',
          });
          return;
        }

        if (
          shipmentType === 'NON_DOCUMENT' &&
          itemCategory === 'Other' &&
          (!itemName || !itemDescription)
        ) {
          errors.push({
            rowNumber,
            message: 'Item name and description are required for Other.',
          });
          return;
        }

        validDrafts.push({
          customerId,
            pickupName: defaultPickup.contactName,
pickupPhone: defaultPickup.phone,
pickupAddress: [
  defaultPickup.address,
  defaultPickup.landmark,
].filter(Boolean).join(', '),
pickupPincode: defaultPickup.pincode,
pickupCity: [
  defaultPickup.city,
  defaultPickup.state,
].filter(Boolean).join(', '),

          deliveryName: String(row.deliveryName).trim(),
          deliveryPhone,
          deliveryAddress: String(row.deliveryAddress).trim(),
          deliveryPincode,

          weightGrams: Math.round(weightKg * 1000),

          paymentMode,
          codAmount,

          shipmentType,

          itemCategory:
            shipmentType === 'NON_DOCUMENT' ? itemCategory : null,

          itemName:
            shipmentType === 'NON_DOCUMENT' && itemCategory === 'Other'
              ? itemName
              : null,

          itemDescription:
            shipmentType === 'NON_DOCUMENT' && itemCategory === 'Other'
              ? itemDescription
              : null,

          childAccountId: req.childAccount?.id || null,

          rowNumber,
        });
      });

      let createdDrafts = [];

      if (validDrafts.length > 0) {
        createdDrafts = await prisma.$transaction(async (tx) => {
          const created = [];

          for (const draftData of validDrafts) {
            const { rowNumber, ...data } = draftData;

            const draft = await tx.shipmentDraft.create({
              data,
            });

          const {
  shipNextRate,
  delhiveryExpressRate,
  delhiveryStandardRate,
  rateApprovedById,
  ...safeDraft
} = draft;

created.push({
  ...safeDraft,
  rowNumber,
});
          }

          return created;
        });
      }

      return res.status(201).json({
        success: true,
        message: 'Bulk shipment validation completed.',
        totalRows: shipments.length,
        successfulRows: createdDrafts.length,
        failedRows: errors.length,
        drafts: createdDrafts,
        errors,
      });
    } catch (error) {
      console.error('Bulk shipment draft error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to process bulk shipment upload.',
      });
    }
  }
);

// CONFIRM MULTIPLE SHIPMENTS WITH ONE WALLET PAYMENT

router.post(
  '/bulk-confirm',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
     let bookingStage = 'Starting bulk booking';
    try {
      const { shipments } = req.body;
      const customerId = req.user.userId;

      if (!Array.isArray(shipments) || shipments.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No shipments provided for confirmation.',
        });
      }

      if (shipments.length > 100) {
        return res.status(400).json({
          success: false,
          message: 'Maximum 100 shipments can be confirmed at once.',
        });
      }

      const draftIds = shipments.map((item) => item?.draftId);

      if (
        draftIds.some((id) => !id) ||
        new Set(draftIds).size !== draftIds.length
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid or duplicate shipment draft IDs.',
        });
      }

      for (const item of shipments) {
        if (!VALID_MODES.includes(item.mode)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid shipping mode selected.',
          });
        }
      }
    let bookingStage = 'Starting booking transaction';
      const result = await prisma.$transaction(
        async (tx) => {
          const drafts = await tx.shipmentDraft.findMany({
            where: {
              id: { in: draftIds },
              customerId,
            },
          });

          if (drafts.length !== draftIds.length) {
            throw new Error('DRAFT_NOT_FOUND');
          }

          const existingShipments = await tx.shipment.findMany({
            where: {
              draftId: { in: draftIds },
            },
            select: {
              draftId: true,
            },
          });

          if (existingShipments.length > 0) {
            throw new Error('ALREADY_BOOKED');
          }

          const serviceabilityRecords =
            await tx.courierPincodeServiceability.findMany({
              where: {
                courier: { in: COURIERS },
                pincode: {
                  in: [
                    ...new Set(
                      drafts.flatMap((draft) => [
                        draft.pickupPincode,
                        draft.deliveryPincode,
                      ])
                    ),
                  ],
                },
              },
            });

          const preparedShipments = [];

          for (const item of shipments) {
            const draft = drafts.find(
              (entry) => entry.id === item.draftId
            );
             const validRateOptions = [
  'SHIPNEXT',
  'DELHIVERY_EXPRESS',
  'DELHIVERY_STANDARD',
];

if (
  draft.rateApprovalStatus !== 'APPROVED' ||
  !validRateOptions.includes(draft.selectedRateOption) ||
  draft.approvedShippingCharge === null ||
  draft.approvedShippingCharge === undefined ||
  Number(draft.approvedShippingCharge) <= 0
) {
  throw new Error('RATE_NOT_APPROVED');
}

if (draft.shippingMode !== item.mode) {
  throw new Error('RATE_MODE_MISMATCH');
}
            if (
              !validPincode(draft.pickupPincode) ||
              !validPincode(draft.deliveryPincode)
            ) {
              throw new Error('INVALID_PINCODE');
            }

            const weightKg = draft.weightGrams / 1000;

            if (weightKg < 0.5) {
              throw new Error('INVALID_WEIGHT');
            }
    const isAirMode = item.mode === 'AIR';
let courier;

if (isAirMode) {
  // Air shipments: Skyking only.
  const skykingPickup = serviceabilityRecords.find(
    (record) =>
      record.courier === 'SKYKING' &&
      record.pincode === draft.pickupPincode
  );

  const skykingDelivery = serviceabilityRecords.find(
    (record) =>
      record.courier === 'SKYKING' &&
      record.pincode === draft.deliveryPincode
  );

  if (
    skykingPickup?.firstMile !== true ||
    skykingDelivery?.lastMile !== true
  ) {
    throw new Error('AIR_NOT_SERVICEABLE');
  }

  courier = 'SKYKING';
} else {
  // Preserve the courier selected during rate preparation.
  courier = String(draft.selectedCourier || '').toUpperCase();

  if (!COURIERS.includes(courier) || courier === 'SKYKING') {
    throw new Error('NOT_SERVICEABLE');
  }

  const hasPickup = serviceabilityRecords.some(
    (record) =>
      record.courier === courier &&
      record.pincode === draft.pickupPincode
  );

  const hasDelivery = serviceabilityRecords.some(
    (record) =>
      record.courier === courier &&
      record.pincode === draft.deliveryPincode
  );

  if (!hasPickup || !hasDelivery) {
    throw new Error('NOT_SERVICEABLE');
  }
}
            const pickupRecord = serviceabilityRecords.find(
              (record) =>
                record.courier === courier &&
                record.pincode === draft.pickupPincode
            );

            const deliveryRecord = serviceabilityRecords.find(
              (record) =>
                record.courier === courier &&
                record.pincode === draft.deliveryPincode
            );

            // Use the exact rate approved by ShipNext admin.
const amount = Number(
  Number(draft.approvedShippingCharge).toFixed(2)
);

            if (!Number.isFinite(amount) || amount <= 0) {
              throw new Error('INVALID_CHARGE');
            }

          
preparedShipments.push({
  draft,
  mode: item.mode,
  amount,
  trackingId: generateTrackingId(),

  docketNumber: generateDocketNumber({
    shippingMode: item.mode,
    recipientPaymentMode: draft.paymentMode,
    shipmentType: draft.shipmentType,
    isMultiple: true,
  }),

  courierPartner: courier,
});

          }

          
         const totalAmount = Number(
  preparedShipments
    .filter((item) => item.draft.paymentMode !== 'COD')
    .reduce((sum, item) => sum + item.amount, 0)
    .toFixed(2)
);

let wallet = null;

if (totalAmount > 0) {
  wallet = await tx.wallet.upsert({
    where: { userId: customerId },
    update: {},
    create: {
      userId: customerId,
      balance: 0,
    },
  });

  const debit = await tx.wallet.updateMany({
    where: {
      id: wallet.id,
      balance: { gte: totalAmount },
    },
    data: {
      balance: { decrement: totalAmount },
    },
  });

  if (debit.count !== 1) {
    throw new Error('INSUFFICIENT_BALANCE');
  }
}


          const bookedShipments = [];

          for (const item of preparedShipments) {
           const {
  draft,
  mode,
  amount,
  trackingId,
  docketNumber,
  courierPartner,
} = item; 

            await tx.shipmentDraft.update({
              where: { id: draft.id },
              data: {
                shippingMode: mode,
              },
            });
        bookingStage = 'Creating shipment';
            const shipment = await tx.shipment.create({
              data: {
                draftId: draft.id,
                customerId,

                trackingId,
                docketNumber,
                processingDate: new Date(),
                status: 'CONFIRMED',
                shippingMode: mode,

                pickupName: draft.pickupName,
                pickupPhone: draft.pickupPhone,
                pickupAddress: draft.pickupAddress,
                pickupPincode: draft.pickupPincode,

                deliveryName: draft.deliveryName,
                deliveryPhone: draft.deliveryPhone,
                deliveryAddress: draft.deliveryAddress,
                deliveryPincode: draft.deliveryPincode,

                weightGrams: draft.weightGrams,
                shippingCharge: amount.toFixed(2),
                selectedRateOption: draft.selectedRateOption,
                paymentMode: draft.paymentMode === 'COD' ? 'COD' : 'WALLET',
recipientPaymentMode: draft.paymentMode,

codAmount:
  draft.paymentMode === 'COD'
    ? draft.codAmount
    : null,

codCharge:
  draft.paymentMode === 'COD'
    ? (
        Number(draft.codAmount) <= 1500
          ? 30
          : Number((Number(draft.codAmount) * 0.015).toFixed(2))
      )
    : null,

codNetAmount:
  draft.paymentMode === 'COD'
    ? Number((
        Number(draft.codAmount) -
        (
          Number(draft.codAmount) <= 1500
            ? 30
            : Number((Number(draft.codAmount) * 0.015).toFixed(2))
        )
      ).toFixed(2))
    : null,
                codCollectionStatus:
                  draft.paymentMode === 'COD' ? 'PENDING' : null,

                codRemittanceStatus:
                  draft.paymentMode === 'COD' ? 'PENDING' : null,

                childAccountId: draft.childAccountId || null,
              },
            });

            if (draft.paymentMode !== 'COD') {
  await tx.walletTransaction.create({
    data: {
      userId: customerId,
      walletId: wallet.id,
      type: 'DEBIT',
      amount: amount.toFixed(2),
      description: `Shipment booking payment - ${trackingId}`,
      reference: `SHIPMENT-${trackingId}`,
    },
  });
}

            bookedShipments.push({
              ...shipment,
              shippingCharge: amount.toFixed(2),
            });
          }

         const updatedWallet = wallet
  ? await tx.wallet.findUnique({
      where: { userId: customerId },
    })
  : null;

return {
  shipments: bookedShipments,
  totalAmount,
  walletBalance: updatedWallet
    ? updatedWallet.balance.toString()
    : null,
};
        },
        {
          isolationLevel: 'Serializable',
        }
      );

      return res.status(201).json({
  success: true,
  message: 'All shipments booked successfully.',
  shipments: result.shipments,
  payment: {
    paymentMode:
      result.shipments.every(
        (shipment) => shipment.recipientPaymentMode === 'COD'
      )
        ? 'COD'
        : result.shipments.some(
            (shipment) => shipment.recipientPaymentMode === 'COD'
          )
          ? 'MIXED'
          : 'WALLET',

    amount: result.totalAmount,
    walletBalance: result.walletBalance,
    status:
      result.totalAmount === 0
        ? 'NOT_REQUIRED'
        : 'SUCCESS',
  },
});
    } catch (error) {
      console.error('Bulk shipment confirmation error:', error);

      const errors = {
        DRAFT_NOT_FOUND: [404, 'One or more shipment drafts were not found.'],
        ALREADY_BOOKED: [409, 'One or more shipments have already been booked.'],
        INVALID_PINCODE: [400, 'One or more PIN codes are invalid.'],
        INVALID_WEIGHT: [400, 'One or more shipments have an invalid weight.'],
        NOT_SERVICEABLE: [404, 'One or more shipments are not serviceable.'],
        INVALID_CHARGE: [400, 'Unable to calculate a valid shipping charge.'],
        INSUFFICIENT_BALANCE: [400, 'Insufficient wallet balance for all shipments.'],
        AIR_NOT_SERVICEABLE: [
  404,
  'Air shipment unavailable: Skyking requires First Mile service at pickup and Last Mile service at delivery.',
],
RATE_NOT_APPROVED: [
  409,
  'One or more shipments are awaiting admin rate approval.',
],
RATE_MODE_MISMATCH: [
  409,
  'A shipment mode has changed. Please request rate approval again.',
],
      };

      if (errors[error.message]) {
        const [status, message] = errors[error.message];

        return res.status(status).json({
          success: false,
          message,
        });
      }

      if (error.code === 'P2034' || error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'A booking conflict occurred. Please try again.',
        });
      }

      return res.status(500).json({
        success: false,
        message: 'Unable to confirm bulk shipments.',
      });
    }
  }
);

// GET CUSTOMER DRAFTS WITHOUT INTERNAL RATE AMOUNTS

router.get(
  '/drafts/my',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const drafts = await prisma.shipmentDraft.findMany({
        where: {
          customerId: req.user.userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          id: true,
          customerId: true,

          pickupName: true,
          pickupPhone: true,
          pickupAddress: true,
          pickupPincode: true,
          pickupCity: true,

          deliveryName: true,
          deliveryPhone: true,
          deliveryAddress: true,
          deliveryPincode: true,
          deliveryCity: true,

          weightGrams: true,
          productValue: true,
          shipmentType: true,
          itemCategory: true,
          itemName: true,
          itemDescription: true,

          paymentMode: true,
          codAmount: true,

          shippingMode: true,

          rateApprovalStatus: true,
          approvedShippingCharge: true,
          selectedRateOption: true,
          rateApprovedAt: true,

          createdAt: true,
        },
      });

      return res.json({
        success: true,
        drafts,
      });
    } catch (error) {
      console.error('Get customer shipment drafts error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve your shipment drafts.',
      });
    }
  }
);

// UPDATE AN EXISTING SHIPMENT DRAFT


// GET A CUSTOMER'S OWN SHIPMENT DRAFT

router.get(
  '/drafts/:id',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const draft = await prisma.shipmentDraft.findFirst({
        where: {
          id: req.params.id,
          customerId: req.user.userId,
        },
        select: {
          id: true,
          customerId: true,

          pickupName: true,
          pickupPhone: true,
          pickupAddress: true,
          pickupPincode: true,
          pickupCity: true,

          deliveryName: true,
          deliveryPhone: true,
          deliveryAddress: true,
          deliveryPincode: true,
          deliveryCity: true,

          weightGrams: true,
productValue: true,
riskType: true,
additionalShipments: true,
shipmentType: true,
          itemCategory: true,
          itemName: true,
          itemDescription: true,

          paymentMode: true,
          codAmount: true,

          shippingMode: true,
         sameRto: true,
rtoName: true,
rtoPhone: true,
rtoAddress: true,
rtoCity: true,
rtoPincode: true,

alternateEnabled: true,
alternateName: true,
alternatePhone: true,
alternateRelation: true,

pickupDate: true,
preferredDeliveryDate: true,

quantity: true,
length: true,
width: true,
height: true,

selectedCourier: true,
quotedShippingCharge: true,
          // Customer may see approval status and approved amount only.
          rateApprovalStatus: true,
          approvedShippingCharge: true,
          selectedRateOption: true,
          rateApprovedAt: true,
shipNextRate: true,
delhiveryExpressRate: true,
          createdAt: true,
        },
      });

      if (!draft) {
        return res.status(404).json({
          success: false,
          message: 'Shipment draft not found.',
        });
      }

      return res.json({
        success: true,
        draft,
      });
    } catch (error) {
      console.error('Get shipment draft error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve shipment details.',
      });
    }
  }
);


// CONFIRM SHIPMENT AND PAY USING SHIPNEXT WALLET

router.post(
  '/confirm',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
       let bookingStage = 'Starting booking';
    try {
      const { draftId, mode, courier } = req.body;
const requestedCourier = String(courier || '').toUpperCase();

const allowedCouriers = [
  ...COURIERS,
  'SHADOWFAX',
  'EKART',
  'SHIPPINGEXPRESS',
];

if (!allowedCouriers.includes(requestedCourier)) {
  return res.status(400).json({
    success: false,
    message: 'Please select a valid courier partner.',
  });
}
      const customerId = req.user.userId;
     const customer = await prisma.user.findUnique({
  where: { id: customerId },
  select: {
  name: true,
  email: true,
  companyName: true,

    address: true,
  city: true,
  state: true,
  pincode: true,
  gstNumberEncrypted: true,
},
});

      if (!draftId) {
        return res.status(400).json({
          success: false,
          message: 'Shipment draft ID is required.',
        });
      }

      if (!VALID_MODES.includes(mode)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid shipping mode.',
        });
      }
  // Air shipments are exclusively assigned to Skyking.
const isAirMode = mode === 'AIR';

if (isAirMode && requestedCourier !== 'SKYKING') {
  return res.status(400).json({
    success: false,
    message: 'Air shipments are available only through Skyking.',
  });
}
      // Verify the draft before making the live Shadowfax serviceability request.
const preflightDraft = await prisma.shipmentDraft.findFirst({
  where: {
    id: draftId,
    customerId,
  },
});

if (!preflightDraft) {
  return res.status(404).json({
    success: false,
    message: 'Shipment draft not found.',
  });
}
if (
  preflightDraft.shippingMode !== mode ||
  String(preflightDraft.selectedCourier || '').toUpperCase() !== requestedCourier
) {
  return res.status(409).json({
    success: false,
    message: 'Your shipping quote has changed. Please calculate the shipping charge again.',
  });
}
// Customer cannot book until an admin approves one of the three rates.

if (requestedCourier === 'SHADOWFAX') {
  if (Number(preflightDraft.productValue) >= 50000) {
    return res.status(400).json({
      success: false,
      message: 'Shadowfax bookings of ₹50,000 or more require an e-way bill. Please add e-way bill support before booking.',
    });
  }

  const isServiceable = await checkShadowfaxMode(
    preflightDraft.pickupPincode,
    preflightDraft.deliveryPincode,
    mode
  );

  if (!isServiceable) {
    return res.status(404).json({
      success: false,
      message: 'Shadowfax does not support the selected shipping mode for these PIN codes.',
    });
  }
}

      const result = await prisma.$transaction(
        
        async (tx) => {
          // Verify that the draft belongs to this customer.
          const draft = await tx.shipmentDraft.findFirst({
            where: {
              id: draftId,
              customerId,
            },
          });

            const weightKg = Number(draft.weightGrams) / 1000;

// ================================================
// LOAD AND VALIDATE ADDITIONAL PARCELS
// ================================================

const additionalParcels = Array.isArray(draft.additionalShipments)
  ? draft.additionalShipments
  : [];

if (additionalParcels.length > 20) {
  const error = new Error('Maximum 20 additional parcels are allowed.');
  error.code = 'INVALID_PARCELS';
  throw error;
}

for (let i = 0; i < additionalParcels.length; i++) {
  const parcel = additionalParcels[i];
  const parcelNumber = i + 2;

  const parcelWeight = Number(parcel.weight);
  const parcelValue = Number(parcel.productValue);
  const parcelQuantity = Number(parcel.quantity || 1);

  const parcelRiskType = String(
    parcel.riskType || 'OWNER_RISK'
  ).toUpperCase();

  if (!['DOCUMENT', 'NON_DOCUMENT'].includes(parcel.shipmentType)) {
    throw Object.assign(
      new Error(`Invalid shipment type for parcel ${parcelNumber}.`),
      { code: 'INVALID_PARCELS' }
    );
  }

  if (!Number.isFinite(parcelWeight) || parcelWeight < 0.5) {
    throw Object.assign(
      new Error(`Parcel ${parcelNumber} must weigh at least 0.5 kg.`),
      { code: 'INVALID_PARCELS' }
    );
  }

  if (!Number.isFinite(parcelValue) || parcelValue <= 0) {
    throw Object.assign(
      new Error(`Enter a valid value for parcel ${parcelNumber}.`),
      { code: 'INVALID_PARCELS' }
    );
  }

  if (!['OWNER_RISK', 'COURIER_RISK'].includes(parcelRiskType)) {
    throw Object.assign(
      new Error(`Invalid risk type for parcel ${parcelNumber}.`),
      { code: 'INVALID_PARCELS' }
    );
  }

  if (!Number.isInteger(parcelQuantity) || parcelQuantity < 1) {
    throw Object.assign(
      new Error(`Invalid quantity for parcel ${parcelNumber}.`),
      { code: 'INVALID_PARCELS' }
    );
  }

  if (
    parcel.shipmentType === 'NON_DOCUMENT' &&
    (!String(parcel.itemName || '').trim() || !parcel.itemCategory)
  ) {
    throw Object.assign(
      new Error(`Complete item details for parcel ${parcelNumber}.`),
      { code: 'INVALID_PARCELS' }
    );
  }
}


if (!Number.isFinite(weightKg) || weightKg < 0.5) {
  const error = new Error('Minimum shipment weight is 500 grams.');
  error.code = 'INVALID_WEIGHT';
  throw error;
}

const ekartAccountTypeForShipment =
  requestedCourier !== 'EKART'
    ? null
    : weightKg > 5
      ? 'B2B'
      : 'B2C';

    const delhiveryAccountTypeForShipment =
  requestedCourier !== 'DELHIVERY'
    ? null
    : weightKg <= 1.5
      ? 'B2C'
      : weightKg < 20
        ? 'B2C_HEAVY'
        : 'B2B';

if (!Number.isFinite(weightKg) || weightKg < 0.5) {
  const error = new Error('Minimum shipment weight is 500 grams.');
  error.code = 'INVALID_WEIGHT';
  throw error;
}
          // Prevent booking the same draft more than once.
          const existingShipment = await tx.shipment.findUnique({
            where: {
              draftId: draft.id,
            },
          });

          if (existingShipment) {
            const error = new Error('This shipment is already booked.');
            error.code = 'ALREADY_BOOKED';
            error.shipment = existingShipment;
            throw error;
          }

          // Verify both PIN codes.
          const pickupPincode = draft.pickupPincode;
          const deliveryPincode = draft.deliveryPincode;

          if (
            !validPincode(pickupPincode) ||
            !validPincode(deliveryPincode)
          ) {
            const error = new Error('Invalid shipment PIN codes.');
            error.code = 'INVALID_PIN';
            throw error;
          }

          // Check actual courier PIN coverage.
          const locationRecords =
            await tx.courierPincodeServiceability.findMany({
              where: {
                courier: {
                  in: COURIERS,
                },
                pincode: {
                  in: [pickupPincode, deliveryPincode],
                },
              },
            });

         let selectedCourier = requestedCourier;
let zoneCourier = requestedCourier;

if (requestedCourier === 'SHADOWFAX') {
  zoneCourier = 'SHADOWFAX';


} else if (requestedCourier !== 'EKART') {
  const hasPickup = locationRecords.some(
    (item) =>
      item.courier === requestedCourier &&
      item.pincode === pickupPincode
  );

  const hasDelivery = locationRecords.some(
    (item) =>
      item.courier === requestedCourier &&
      item.pincode === deliveryPincode
  );

  if (!hasPickup || !hasDelivery) {
    const error = new Error(
      `${requestedCourier} does not cover both PIN codes.`
    );
    error.code = 'NOT_SERVICEABLE';
    throw error;
  }

  // Skyking Air requires First Mile at pickup
  // and Last Mile at delivery.
  if (isAirMode) {
    const skykingPickup = locationRecords.find(
      (item) =>
        item.courier === 'SKYKING' &&
        item.pincode === pickupPincode
    );

    const skykingDelivery = locationRecords.find(
      (item) =>
        item.courier === 'SKYKING' &&
        item.pincode === deliveryPincode
    );

    if (
      skykingPickup?.firstMile !== true ||
      skykingDelivery?.lastMile !== true
    ) {
      const error = new Error(
        'Skyking Air is unavailable. Pickup requires First Mile and delivery requires Last Mile serviceability.'
      );
      error.code = 'NOT_SERVICEABLE';
      throw error;
    }
  }
}

  

const delivery = locationRecords.find(
  (item) =>
    item.courier === zoneCourier &&
    item.pincode === deliveryPincode
);
          // Recalculate price on the backend.
         

          if (weightKg < 0.5) {
            const error = new Error(
              'Minimum shipment weight is 500 grams.'
            );
            error.code = 'INVALID_WEIGHT';
            throw error;
          }
           
          

const { pickupZone, deliveryZone } =
  await getPickupAndDeliveryZones(
    pickupPincode,
    deliveryPincode
  );

if (!deliveryZone) {
  const error = new Error(
    'Unable to determine the delivery pricing zone.'
  );
  error.code = 'INVALID_SHIPPING_CHARGE';
  throw error;
}


// =====================================================
// FINAL SHIPPING PRICE — RATE MASTER OR STANDARD RATE
// =====================================================

const customerRateAssignment =
  await tx.customerRateAssignment.findUnique({
    where: {
      customerId,
    },
    include: {
        couriers: {
        select: {
          courierPartner: true,
        },
      },
      rateMaster: {
        include: {
          slabs: {
            include: {
              zoneRates: true,
            },
            orderBy: {
              startsAfterWeightGrams: 'asc',
            },
          },
          charges: true,
            codRules: true,
    riskRules: true,
        },
      },
    },
  });


// =====================================================
// CALCULATE SHIPPING PRICE FOR EVERY PARCEL
// =====================================================

const rateMaster = customerRateAssignment?.rateMaster;

const parcelInputs = [
  {
    shipmentType: draft.shipmentType || 'NON_DOCUMENT',
    weightGrams: Number(draft.weightGrams),
    length: Number(draft.length),
    breadth: Number(draft.width),
    height: Number(draft.height),
  },
  ...additionalParcels.map(parcel => ({
    shipmentType: parcel.shipmentType,
    weightGrams: Math.round(Number(parcel.weight) * 1000),
    length: null,
    breadth: null,
    height: null,
  })),
];

let pricingBasis = 'NEW_PRICING';

if (customerRateAssignment) {
  const now = new Date();

  if (
    !rateMaster ||
    !rateMaster.isActive ||
    new Date(rateMaster.effectiveFrom) > now ||
    (
      rateMaster.effectiveTo &&
      new Date(rateMaster.effectiveTo) < now
    )
  ) {
    const error = new Error(
      'Your assigned Rate Master is inactive or expired. Please contact ShipNext Admin.'
    );
    error.code = 'INVALID_SHIPPING_CHARGE';
    throw error;
  }

  pricingBasis = 'RATE_MASTER';
}

const parcelShippingCharges = [];

for (let i = 0; i < parcelInputs.length; i++) {
  const parcel = parcelInputs[i];
  const parcelNumber = i + 1;
  const parcelWeightKg = parcel.weightGrams / 1000;

  if (
    !Number.isFinite(parcelWeightKg) ||
    parcelWeightKg < 0.5
  ) {
    const error = new Error(
      `Invalid weight for parcel ${parcelNumber}.`
    );
    error.code = 'INVALID_WEIGHT';
    throw error;
  }

  let parcelShippingCharge = 0;

  if (rateMaster) {
    const applicableSlab = rateMaster.slabs.find(
      slab =>
        parcel.weightGrams >
          Number(slab.startsAfterWeightGrams) &&
        parcel.weightGrams <=
          Number(slab.endsAtWeightGrams)
    );

    if (!applicableSlab) {
      const error = new Error(
        `No matching Rate Master weight slab exists for parcel ${parcelNumber}.`
      );
      error.code = 'INVALID_SHIPPING_CHARGE';
      throw error;
    }

    const applicableZoneRate =
      applicableSlab.zoneRates.find(
        item => item.zone === deliveryZone
      );

    if (!applicableZoneRate) {
      const error = new Error(
        `No rate is configured for parcel ${parcelNumber} in delivery Zone ${deliveryZone}.`
      );
      error.code = 'INVALID_SHIPPING_CHARGE';
      throw error;
    }

    if (
      rateMaster.slabCalculationMethod === 'CUMULATIVE'
    ) {
      const slabsToCharge = rateMaster.slabs.filter(
        slab =>
          Number(slab.endsAtWeightGrams) <=
          Number(applicableSlab.endsAtWeightGrams)
      );

      for (const slab of slabsToCharge) {
        const zoneRate = slab.zoneRates.find(
          item => item.zone === deliveryZone
        );

        if (!zoneRate) {
          const error = new Error(
            `Zone ${deliveryZone} rate is missing in a cumulative slab for parcel ${parcelNumber}.`
          );
          error.code = 'INVALID_SHIPPING_CHARGE';
          throw error;
        }

        parcelShippingCharge += Number(zoneRate.rate);
      }
    } else {
      parcelShippingCharge = Number(
        applicableZoneRate.rate
      );
    }
  } else {
    // Preserve existing courier pricing for each parcel.
    // Do not reuse the primary parcel's dimensions for extras.
    if (
      requestedCourier === 'DELHIVERY' &&
      parcelWeightKg >= 20 &&
      !parcel.length
    ) {
      const error = new Error(
        `Parcel ${parcelNumber} requires its own length, breadth and height for Delhivery B2B pricing.`
      );
      error.code = 'INVALID_SHIPPING_CHARGE';
      throw error;
    }

    const rateResult = calculateCourierRate({
      courier: requestedCourier,
      weight: parcelWeightKg,
      deliveryZone,
      pickupZone,
      shipmentType: parcel.shipmentType,
      mode,
      length: parcel.length,
      breadth: parcel.breadth,
      height: parcel.height,
    });

    parcelShippingCharge =
      typeof rateResult === 'number'
        ? rateResult
        : Number(
            rateResult?.total ??
            rateResult?.shippingCharge
          );
  }

  if (
    !Number.isFinite(parcelShippingCharge) ||
    parcelShippingCharge <= 0
  ) {
    const error = new Error(
      `Unable to calculate shipping charge for parcel ${parcelNumber}.`
    );
    error.code = 'INVALID_SHIPPING_CHARGE';
    throw error;
  }

  parcelShippingCharges.push(
    Number(parcelShippingCharge.toFixed(2))
  );
}

const shippingCharge = Number(
  parcelShippingCharges
    .reduce((total, charge) => total + charge, 0)
    .toFixed(2)
);

const charge = {
  total: shippingCharge,
};

console.log('MULTI-PARCEL SHIPPING PRICE:', {
  courier: requestedCourier,
  pricingBasis,
  parcelShippingCharges,
  totalShippingCharge: charge.total,
});


console.log('FINAL BOOKING PRICE:', {
  courier: requestedCourier,
  weightKg,
  pickupZone,
  deliveryZone,
  pricingBasis,
  shippingCharge: charge.total,
});

console.log('FINAL BOOKING PRICE:', {
  courier: requestedCourier,
  weightKg,
  pickupZone,
  deliveryZone,
  shippingCharge: charge.total,
});

          // Load customer's saved tax preferences.
const taxSettings = await tx.customerTaxSettings.findUnique({
  where: { userId: customerId },
});



// Determine billing state.
const billingState =
  taxSettings?.placeOfSupply || customer?.state || '';

const normalizedState = billingState.trim().toLowerCase();

if (!normalizedState) {
  const error = new Error(
    'Please update your billing state in Company Details before booking.'
  );
  error.code = 'BILLING_STATE_REQUIRED';
  throw error;
}

// Gujarat supplier GST registration.
const isIntraState =
  normalizedState === 'gujarat' || normalizedState === 'gj' ||
  normalizedState === '24';

// Calculate taxable value and GST.
// Use the shipping charge calculated by the server.
const grossCharge = Number(charge.total);

if (!Number.isFinite(grossCharge) || grossCharge <= 0) {
  const error = new Error('Invalid shipping charge.');
  error.code = 'INVALID_SHIPPING_CHARGE';
  throw error;
}
// ================================================
// VALIDATE RISK TYPE AND SHIPMENT VALUE
// ================================================

// ================================================
// CALCULATE RISK PROTECTION FOR EVERY PARCEL
// ================================================

const riskParcelInputs = [
  {
    productValue: Number(draft.productValue || 0),
    riskType: draft.riskType || 'OWNER_RISK',
  },
  ...additionalParcels.map(parcel => ({
    productValue: Number(parcel.productValue),
    riskType: parcel.riskType || 'OWNER_RISK',
  })),
];

// Keep the primary parcel's risk type for the Shipment record.
const normalizedRiskType = String(
  riskParcelInputs[0].riskType
).toUpperCase();

const parcelRiskDetails = [];

for (let i = 0; i < riskParcelInputs.length; i++) {
  const parcel = riskParcelInputs[i];
  const parcelNumber = i + 1;

  const parcelRiskType = String(
    parcel.riskType
  ).toUpperCase();

  const parcelProductValue = Number(
    parcel.productValue
  );

  if (
    !['COURIER_RISK', 'OWNER_RISK'].includes(parcelRiskType)
  ) {
    const error = new Error(
      `Invalid risk type for parcel ${parcelNumber}.`
    );
    error.code = 'INVALID_RISK_TYPE';
    throw error;
  }

  if (
    !Number.isFinite(parcelProductValue) ||
    parcelProductValue <= 0
  ) {
    const error = new Error(
      `Invalid shipment value for parcel ${parcelNumber}.`
    );
    error.code = 'INVALID_SHIPMENT_VALUE';
    throw error;
  }

  const selectedRiskType =
    parcelRiskType === 'COURIER_RISK'
      ? 'COURIER'
      : 'OWNER';

  const matchingRiskRule = (
    rateMaster?.riskRules || []
  ).find(rule =>
    rule.enabled &&
    rule.riskType === selectedRiskType &&
    parcelProductValue >= Number(rule.minOrderValue)
  );

  let parcelRiskCharge = 0;

  if (matchingRiskRule) {
    parcelRiskCharge =
      matchingRiskRule.type === 'FIXED'
        ? Number(matchingRiskRule.value)
        : Number(
            (
              parcelProductValue *
              Number(matchingRiskRule.value) /
              100
            ).toFixed(2)
          );
  } else if (
    !rateMaster &&
    parcelRiskType === 'COURIER_RISK'
  ) {
    parcelRiskCharge =
      parcelProductValue > 500
        ? Number((parcelProductValue * 0.02).toFixed(2))
        : 0;
  }

  parcelRiskCharge = Number(
    parcelRiskCharge.toFixed(2)
  );

  parcelRiskDetails.push({
    riskType: parcelRiskType,
    productValue: parcelProductValue,
    ownerRiskCharge: parcelRiskCharge,
  });
}

// Total risk charge across all parcels.
const ownerRiskCharge = Number(
  parcelRiskDetails
    .reduce(
      (total, parcel) => total + parcel.ownerRiskCharge,
      0
    )
    .toFixed(2)
);

console.log('MULTI-PARCEL RISK BREAKDOWN:', parcelRiskDetails);
console.log('TOTAL PARCEL RISK CHARGE:', ownerRiskCharge);


// ================================================
// VALIDATE COD AMOUNT
// ================================================

const isCod = draft.paymentMode === 'COD';

const codAmount = isCod
  ? Number(draft.codAmount || 0)
  : null;

if (
  isCod &&
  (!Number.isFinite(codAmount) || codAmount <= 0)
) {
  const error = new Error('Please enter a valid COD amount.');
  error.code = 'INVALID_COD_AMOUNT';
  throw error;
}

// ================================================
// CALCULATE COD FEE
// ================================================

let codCharge = 0;

if (isCod) {
  const matchingCodRule = (rateMaster?.codRules || []).find(rule =>
    rule.enabled &&
    codAmount >= Number(rule.minOrderValue) &&
    (
      rule.maxOrderValue == null ||
      codAmount <= Number(rule.maxOrderValue)
    )
  );

  if (matchingCodRule) {
    codCharge =
      matchingCodRule.type === 'FIXED'
        ? Number(matchingCodRule.value)
        : Number(
            (
              codAmount * Number(matchingCodRule.value) / 100
            ).toFixed(2)
          );
  } else if (!rateMaster) {
    // Normal customer fallback only.
    codCharge =
      codAmount <= 2000
        ? 35
        : Number((codAmount * 0.015).toFixed(2));
  }
}

codCharge = Number(codCharge.toFixed(2));

const codNetAmount = isCod
  ? Number((codAmount - codCharge).toFixed(2))
  : null;

// ================================================
// GST — ONLY ON SHIPPING CHARGE
// ================================================

const taxableAmount = Number(grossCharge.toFixed(2));

const gstRate = 18;

const totalTax = Number(
  (grossCharge * gstRate / 100).toFixed(2)
);

const cgstAmount = isIntraState
  ? Number((totalTax / 2).toFixed(2))
  : 0;

const sgstAmount = isIntraState
  ? Number((totalTax - cgstAmount).toFixed(2))
  : 0;

const igstAmount = isIntraState
  ? 0
  : totalTax;

// ================================================
// FINAL BOOKING AMOUNT
// ================================================

const amount = Number(
  (
    grossCharge +
    totalTax +
    codCharge +
    ownerRiskCharge
  ).toFixed(2)
);

console.log('FINAL BOOKING CHARGE BREAKDOWN:', {
  shippingCharge: grossCharge,
  gstAmount: totalTax,
  codAmount,
  codCharge,
  riskType: normalizedRiskType,
  ownerRiskCharge,
  totalPayable: amount,
  pricingBasis,
});
// Generate shipment identifiers before creating wallet transactions.
const trackingId = generateTrackingId();

let docketNumber = null;
let reservedSkykingDocket = null;

if (requestedCourier === 'SKYKING') {
  // Find the next available Skyking docket.
  const availableDocket = await tx.skykingDocket.findFirst({
    where: {
      status: 'AVAILABLE',
    },
    orderBy: {
      docketNumber: 'asc',
    },
  });

  if (!availableDocket) {
    const error = new Error(
      'No Skyking docket numbers are available. Please contact ShipNext support.'
    );
    error.code = 'SKYKING_DOCKETS_EXHAUSTED';
    throw error;
  }

  // Reserve it atomically to prevent duplicate assignment.
  const reservation = await tx.skykingDocket.updateMany({
    where: {
      id: availableDocket.id,
      status: 'AVAILABLE',
    },
    data: {
      status: 'ASSIGNED',
      assignedAt: new Date(),
    },
  });

  if (reservation.count !== 1) {
    const error = new Error(
      'Unable to reserve a Skyking docket. Please retry booking.'
    );
    error.code = 'SKYKING_DOCKET_CONFLICT';
    throw error;
  }

  docketNumber = availableDocket.docketNumber;
  reservedSkykingDocket = availableDocket;
} else {
  // Preserve existing docket generation for all other couriers.
  docketNumber = generateDocketNumber({
    shippingMode: draft.shippingMode,
    recipientPaymentMode: draft.paymentMode,
    shipmentType: draft.shipmentType,
  });
}
              
let wallet = null;

if (!isCod) {
  wallet = await tx.wallet.upsert({
    where: { userId: customerId },
    create: {
      userId: customerId,
      balance: 0,
    },
    update: {},
  });

  // Check available balance only.
  // Do NOT deduct money before courier confirmation.
  if (Number(wallet.balance) < amount) {
    const error = new Error(
      'Insufficient wallet balance. Please recharge your wallet.'
    );
    error.code = 'INSUFFICIENT_BALANCE';
    throw error;
  }
}


          // Store selected mode in the draft.
         await tx.shipmentDraft.update({
  where: {
    id: draft.id,
  },
  data: {
    shippingMode: mode,
    selectedCourier: requestedCourier,
    ekartAccountType: ekartAccountTypeForShipment,
    delhiveryAccountType: delhiveryAccountTypeForShipment,
  },
});
bookingStage = 'Creating shipment';
// Create confirmed ShipNext shipment.
const shipment = await tx.shipment.create({
            data: {
              draftId: draft.id,
              customerId,

              trackingId,
              docketNumber,
             
courierAwb:
  requestedCourier === 'SKYKING'
    ? docketNumber
    : null,

awbAssignedAt:
  requestedCourier === 'SKYKING'
    ? new Date()
    : null,

              courierPartner:
  requestedCourier === 'DELHIVERY' &&
  delhiveryAccountTypeForShipment === 'B2B'
    ? 'SHIPPINGXPRESS'
    : selectedCourier,
              ekartAccountType: ekartAccountTypeForShipment,
              delhiveryAccountType: delhiveryAccountTypeForShipment,
               processingDate: getProcessingDate(),
status:
  requestedCourier === 'SKYKING'
    ? 'CONFIRMED'
    : 'PENDING',
shippingMode: mode,

              pickupName: draft.pickupName,
              pickupPhone: draft.pickupPhone,
              pickupAddress: draft.pickupAddress,
            pickupPincode:
  requestedCourier === 'EKART'
    ? '395010'
    : draft.pickupPincode,
              deliveryName: draft.deliveryName,
              deliveryPhone: draft.deliveryPhone,
              deliveryAddress: draft.deliveryAddress,
              deliveryPincode: draft.deliveryPincode,

            weightGrams: draft.weightGrams,
productValue: draft.productValue,

riskType: normalizedRiskType,
ownerRiskCharge: ownerRiskCharge,

shippingCharge: amount,
selectedRateOption: draft.selectedRateOption,

// ShipNext shipping-charge payment
           paymentMode: isCod ? 'COD' : 'WALLET',

// Recipient payment details
// Recipient payment details
recipientPaymentMode: isCod ? 'COD' : 'PREPAID',
codAmount: isCod ? codAmount : null,
codCharge,
codNetAmount,

codCollectionStatus: isCod ? 'COD_PENDING' : null,
codRemittanceStatus: isCod ? 'REMITTANCE_PENDING' : null,
codSettlementStatus: isCod ? 'PENDING' : null,
            },
          });
          // ================================================
// SAVE ALL PARCELS UNDER THE SAME SHIPMENT
// ================================================

const shipmentParcelRecords = [
  // PRIMARY PARCEL
  {
    shipmentId: shipment.id,
    shipmentType: draft.shipmentType || 'DOCUMENT',

    itemName:
      draft.itemName ||
      (draft.shipmentType === 'DOCUMENT' ? 'Document' : null),

    itemCategory: draft.itemCategory || null,
    itemDescription: draft.itemDescription || null,

    quantity: Number(draft.quantity || 1),
    weightGrams: Number(draft.weightGrams),
    productValue: Number(draft.productValue),

    riskType: String(
      draft.riskType || 'OWNER_RISK'
    ).toUpperCase(),

    shippingCharge: parcelShippingCharges[0],
    ownerRiskCharge: parcelRiskDetails[0].ownerRiskCharge,
  },

  // ADDITIONAL PARCELS
  ...additionalParcels.map((parcel, index) => ({
    shipmentId: shipment.id,
    shipmentType: parcel.shipmentType,

    itemName: parcel.itemName || null,
    itemCategory: parcel.itemCategory || null,
    itemDescription: parcel.itemDescription || null,

    quantity: Number(parcel.quantity || 1),
    weightGrams: Math.round(Number(parcel.weight) * 1000),
    productValue: Number(parcel.productValue),

    riskType: String(
      parcel.riskType || 'OWNER_RISK'
    ).toUpperCase(),

    shippingCharge: parcelShippingCharges[index + 1],
    ownerRiskCharge:
      parcelRiskDetails[index + 1].ownerRiskCharge,
  })),
];

await tx.shipmentParcel.createMany({
  data: shipmentParcelRecords,
});

console.log('SAVED SHIPMENT PARCELS:', {
  shipmentId: shipment.id,
  parcelCount: shipmentParcelRecords.length,
});

if (requestedCourier === 'SKYKING') {
  await tx.skykingDocket.update({
    where: {
      id: reservedSkykingDocket.id,
    },
    data: {
      shipmentId: shipment.id,
      status: 'ASSIGNED',
      assignedAt: new Date(),
    },
  });
}

          // Automatically generate invoice for the confirmed shipment.
          bookingStage = 'Generating invoice number';
const invoiceNumber = await generateInvoiceNumber(tx, {
  shipmentType: draft.shipmentType,
  shippingMode: mode,
  paymentMode: draft.paymentMode,
});
bookingStage = 'Creating invoice';

const invoice = await tx.shipmentInvoice.create({
  data: {
    invoiceNumber,
    shipmentId: shipment.id,
    customerId,
    docketNumber: shipment.docketNumber,

    billingName: customer.companyName || customer.name,
   billingGst: null,
    billingAddress: customer.address || null,
    billingState: billingState,
    billingPincode: customer.pincode || null,
   
    shippingCharge: taxableAmount,
codCharge: isCod ? codCharge : 0,
taxableAmount,

gstRate,
cgstAmount,
sgstAmount,
igstAmount,
totalTax,
totalAmount: amount,

    paymentStatus: 'PENDING',
  },
});
bookingStage = 'Creating admin notification';
           // Notify admins about the new shipment booking.
await tx.adminNotification.create({
  data: {
    title: 'New Shipment Booked',
    message: `${customer?.name || customer?.email || 'A customer'} booked shipment ${trackingId}.`,
    type: 'SHIPMENT_BOOKED',
    link: '/admin/shipments',
  },
});
          bookingStage = 'Fetching updated wallet';

       const updatedWallet = wallet
  ? await tx.wallet.findUnique({
      where: { userId: customerId },
    })
  : null;

return {
  shipment,
  invoice,
  walletBalance: updatedWallet?.balance ?? null,
  isCod,
  charge,
};
              },
        {
          isolationLevel: 'Serializable',
          maxWait: 10000,
          timeout: 20000,
        }
      );

     // Prepare customer GST for Refrens (without interrupting booking).
let customerGst = null;

try {
  customerGst = decryptValue(customer.gstNumberEncrypted) || null;
} catch (error) {
  console.error('GST decryption failed for Refrens sync:', error.message);
}


     // Create the live Shadowfax order only after the database transaction commits.
if (requestedCourier === 'SHADOWFAX') {
  const draft = await prisma.shipmentDraft.findUnique({
    where: { id: draftId },
  });

  const isCod = draft.paymentMode === 'COD';
  
console.log('LIVE COURIER BOOKING CHECK:', {
  requestedCourier,
  courierPartner: result.shipment.courierPartner,
  trackingId: result.shipment.trackingId,
});
  const shadowfaxPayload = {
    customer_details: {
      name: draft.deliveryName,
      contact: draft.deliveryPhone,
      address_line_1: draft.deliveryAddress,
      city: draft.deliveryCity,
      pincode: draft.deliveryPincode,
    },

    order_details: {
      client_order_id: result.shipment.trackingId,
      product_value: Number(draft.productValue),
      payment_mode: isCod ? 'cod' : 'prepaid',
      cod_amount: isCod ? Number(draft.codAmount) : 0,
     order_service: mode === 'SURFACE' ? 'Surface' : 'Regular',
      order_identifier: mode.startsWith('EXPRESS')
        ? 'express'
        : 'regular',
      actual_weight: draft.weightGrams / 1000,
    },

    pickup_details: {
      pickup_type: 'seller',
      name: draft.pickupName,
      contact: draft.pickupPhone,
      address_line_1: draft.pickupAddress,
      city: draft.pickupCity,
      pincode: draft.pickupPincode,
    },

    return_details: {
      return_type: 'seller',
      name: draft.pickupName,
      contact: draft.pickupPhone,
      address_line_1: draft.pickupAddress,
      city: draft.pickupCity,
      pincode: draft.pickupPincode,
    },

    product_details: [
      {
        sku_name: draft.itemName || 'Shipment',
        sku_id: draft.id,
        price: Number(draft.productValue),
        additional_details: {
          quantity: Number(draft.quantity) || 1,
          mode: mode.endsWith('_AIR') ? 'air' : 'surface',
        },
      },
    ],
  };

  try {
    const shadowfaxResult = await createShadowfaxShipment(
      shadowfaxPayload
    );

   result.shipment = await prisma.shipment.update({
  where: { id: result.shipment.id },
  data: {
    courierAwb: String(shadowfaxResult.awb_number),
    awbAssignedAt: new Date(),
    status: 'CONFIRMED',
  },
});
try {
  const shadowfaxLabel = await generateLabel(
    String(shadowfaxResult.awb_number)
  );
  console.log('Shadowfax label generated successfully');
} catch (labelError) {
  console.error(
    'Shadowfax label generation failed:',
    labelError.message
  );
}

  } catch (shadowfaxError) {
    console.error('Shadowfax live booking error:', shadowfaxError);

    await prisma.shipment.update({
      where: { id: result.shipment.id },
      data: { status: 'PENDING' },
    });

    return res.status(502).json({
  success: false,
  paymentStatus: result.isCod ? 'NOT_REQUIRED' : 'PAID',
  message:
    'Shipment record was created, but Shadowfax confirmation is pending. Do not book again. Contact ShipNext support with tracking ID: ' +
    result.shipment.trackingId,
  trackingId: result.shipment.trackingId,
});
  }
}
// Create a live Delhivery order after the database transaction commits.
if (requestedCourier === 'DELHIVERY') {
  try {
    const draft = await prisma.shipmentDraft.findUnique({
      where: { id: draftId },
    });

    if (!draft) {
      throw new Error('Shipment draft not found.');
    }

    const isCod = draft.paymentMode === 'COD';

    // Split receiver name into first and last name.
    const receiverName = String(draft.deliveryName || '').trim();
    const nameParts = receiverName.split(/\s+/);
    const firstName = nameParts.shift() || 'Customer';
    const lastName = nameParts.join(' ') || firstName;

    // Read package dimensions from the draft.
    const length = Number(draft.lengthCm ?? draft.length);
    const breadth = Number(draft.width);
    const height = Number(draft.heightCm ?? draft.height);

    const weight = Number(draft.weightGrams) / 1000;

    if (
      !draft.deliveryPhone ||
      !draft.deliveryAddress ||
      !draft.deliveryPincode ||
      !draft.pickupName ||
      !draft.pickupPhone ||
      !draft.pickupAddress ||
      !draft.pickupPincode
    ) {
      throw new Error('Required pickup or delivery details are missing.');
    }
const isDocument = draft.shipmentType === 'DOCUMENT';

if (!Number.isFinite(weight) || weight <= 0) {
  throw new Error('Valid shipment weight is required for Delhivery.');
}

if (
  !isDocument &&
  (
    !Number.isFinite(length) ||
    !Number.isFinite(breadth) ||
    !Number.isFinite(height) ||
    length <= 0 ||
    breadth <= 0 ||
    height <= 0
  )
) {
  throw new Error('Valid parcel dimensions are required for Delhivery.');
}

// Delhivery still requires dimensions in its API payload.
// Use standard document-package dimensions when the customer
// has selected DOCUMENT and no dimensions were provided.
const delhiveryLength = isDocument ? (length > 0 ? length : 30) : length;
const delhiveryBreadth = isDocument ? (breadth > 0 ? breadth : 25) : breadth;
const delhiveryHeight = isDocument ? (height > 0 ? height : 2) : height;
const deliveryPin = String(draft.deliveryPincode || '').trim();

if (!/^\d{6}$/.test(deliveryPin)) {
  throw new Error(
    `Invalid Delhivery destination PIN: ${deliveryPin}`
  );
}

console.log('Delhivery destination details:', {
  pin: deliveryPin,
  city: draft.deliveryCity,
  address: draft.deliveryAddress,
});
console.log('DELHIVERY DESTINATION CHECK:', {
  pin: deliveryPin,
  city: draft.deliveryCity,
  address: draft.deliveryAddress,
  trackingId: result.shipment.trackingId,
});

console.log('DELHIVERY CONDITION CHECK:', {
  requestedCourier,
  isDelhivery: requestedCourier === 'DELHIVERY',
});
    
const delhiveryPayload = {
  name: draft.deliveryName,
  add: draft.deliveryAddress,
  pin: String(deliveryPin),
  city: draft.deliveryCity || '',
  country: 'India',
  phone: String(draft.deliveryPhone),

  // ShipNext tracking ID as the Delhivery order reference.
  order: result.shipment.trackingId,

  payment_mode: isCod ? 'COD' : 'Prepaid',

  products_desc: draft.itemName || 'Shipment',
  quantity: String(Number(draft.quantity) || 1),
  total_amount: String(Number(draft.productValue) || 0),

  // Delhivery expects weight in grams.
  weight: String(Number(draft.weightGrams)),

  shipment_length: String(delhiveryLength),
  shipment_width: String(delhiveryBreadth),
  shipment_height: String(delhiveryHeight),

  shipping_mode: mode.endsWith('_AIR') ? 'Express' : 'Surface',

  ...(isCod
    ? { cod_amount: String(Number(draft.codAmount) || 0) }
    : {}),
};

console.log(
  'Creating Delhivery shipment through direct REST API:',
  result.shipment.trackingId
);

const accountType =
  result.shipment.delhiveryAccountType ||
  draft.delhiveryAccountType;

console.log('DELHIVERY ACCOUNT TYPE DEBUG:', {
  weightGrams: result.shipment.weightGrams,
  weightKg: Number(result.shipment.weightGrams) / 1000,
  shipmentAccountType: result.shipment.delhiveryAccountType,
  draftAccountType: draft.delhiveryAccountType,
  selectedAccountType:
    result.shipment.delhiveryAccountType ||
    draft.delhiveryAccountType,
});
let delhiveryResult;

if (accountType === 'B2C' || accountType === 'B2C_HEAVY') {
  console.log('Booking through Delhivery:', accountType);

  if (!draft.pickupLocationId) {
    throw new Error(
      'Please select a saved pickup location before booking.'
    );
  }

  // Fetch customer's saved pickup address
  const pickupLocation = await prisma.pickupLocation.findFirst({
    where: {
      id: draft.pickupLocationId,
      userId: draft.customerId,
      isActive: true,
    },
  });

  if (!pickupLocation) {
    throw new Error('Selected pickup location is invalid or inactive.');
  }

  // Determine return address
  const returnAddress =
    draft.sameRto === false
      ? draft.rtoAddress
      : pickupLocation.address;

  const returnCity =
    draft.sameRto === false
      ? draft.rtoCity
      : pickupLocation.city;

  const returnPincode =
    draft.sameRto === false
      ? draft.rtoPincode
      : pickupLocation.pincode;

  if (!returnAddress || !returnCity || !returnPincode) {
    throw new Error('Complete return address details are required.');
  }

  // Check whether this pickup location is already registered
  let pickupRegistration =
    await prisma.delhiveryPickupRegistration.findUnique({
      where: {
        pickupLocationId_accountType: {
          pickupLocationId: pickupLocation.id,
          accountType,
        },
      },
    });

  // Register with Delhivery if not already registered
  if (
    !pickupRegistration ||
    pickupRegistration.status !== 'REGISTERED' ||
    !pickupRegistration.warehouseName
  ) {
    const warehouseName =
      `SN-${pickupLocation.id.replace(/-/g, '').slice(0, 20)}-${accountType}`;

    const registrationResponse =
      await registerDelhiveryPickupLocation(
        {
          name: warehouseName,
          phone: pickupLocation.phone,
          pincode: pickupLocation.pincode,
          address: pickupLocation.address,
          city: pickupLocation.city,
          returnAddress,
          returnCity,
          returnPincode,
        },
        accountType
      );

    console.log(
      'Delhivery pickup registration response:',
      JSON.stringify(registrationResponse, null, 2)
    );

    pickupRegistration =
      await prisma.delhiveryPickupRegistration.upsert({
        where: {
          pickupLocationId_accountType: {
            pickupLocationId: pickupLocation.id,
            accountType,
          },
        },
        create: {
          pickupLocationId: pickupLocation.id,
          accountType,
          warehouseName,
          status: 'REGISTERED',
          registeredAt: new Date(),
        },
        update: {
          warehouseName,
          status: 'REGISTERED',
          error: null,
          registeredAt: new Date(),
        },
      });
  }

  // Create shipment using the registered customer pickup address
  delhiveryResult =
    accountType === 'B2C'
      ? await createDelhiveryShipment(
          delhiveryPayload,
          pickupRegistration.warehouseName
        )
      : await createDelhiveryHeavyShipment(
          delhiveryPayload,
          pickupRegistration.warehouseName
        );

} else if (accountType === 'B2B') {
  console.log('Booking through ShippingXpress B2B');

  const shippingXpressPayload =
    buildShippingXpressOrderPayload(
      draft,
      result.shipment.trackingId,
      'DELHIVERY_B2B'
    );

  delhiveryResult = await createShippingXpressOrder(
    shippingXpressPayload
  );

} else {
  throw new Error(
    `Invalid Delhivery account type: ${accountType}`
  );
}
console.log(
  'Delhivery REST API response:',
  JSON.stringify(delhiveryResult, null, 2)
);
if (accountType === 'B2B') {
  // ShippingXpress confirms booking without generating an AWB.
  if (
    delhiveryResult?.status !== true ||
    !delhiveryResult?.data?.order_id
  ) {
    throw new Error(
      delhiveryResult?.message ||
      'ShippingXpress booking was not confirmed.'
    );
  }

  console.log('ShippingXpress booking successfully confirmed:', {
    shipNextTrackingId: result.shipment.trackingId,
    shippingXpressOrderId: delhiveryResult.data.order_id,
  });

  result.shipment = await prisma.shipment.update({
    where: { id: result.shipment.id },
    data: {
      courierPartner: 'SHIPPINGXPRESS',
      courierAwb: null,
      awbAssignedAt: null,
      status: 'CONFIRMED',
    },
  });

} else {
  // Direct Delhivery B2C and B2C Heavy bookings.
  const delhiveryAwb =
    delhiveryResult?.packages?.[0]?.waybill ||
    delhiveryResult?.waybill ||
    delhiveryResult?.awb ||
    delhiveryResult?.awb_number;

  if (!delhiveryAwb) {
    throw new Error(
      delhiveryResult?.rmk ||
      delhiveryResult?.message ||
      'Delhivery did not return an AWB.'
    );
  }

 result.shipment = await prisma.shipment.update({
  where: { id: result.shipment.id },
  data: {
    courierAwb: String(delhiveryAwb),
    delhiveryAccountType: accountType,
    awbAssignedAt: new Date(),
    status: 'CONFIRMED',
  },
});

  try {
   await generateDelhiveryLabel(
  String(delhiveryAwb),
  accountType === 'B2C' ? 'B2C' : 'B2C_HEAVY'
);
    console.log('Delhivery label generated successfully');
  } catch (labelError) {
    console.error(
      'Delhivery label generation failed:',
      labelError.message
    );
  }
}
  } catch (delhiveryError) {
    console.error(
      'Delhivery live booking error:',
      delhiveryError
    );

    await prisma.shipment.update({
      where: { id: result.shipment.id },
      data: { status: 'PENDING' },
    });

    return res.status(502).json({
      success: false,
      paymentStatus: result.isCod ? 'NOT_REQUIRED' : 'PAID',
      message:
        'ShipNext created the shipment, but Delhivery confirmation is pending. Do not book again. Contact ShipNext support with tracking ID: ' +
        result.shipment.trackingId,
      trackingId: result.shipment.trackingId,
    });
  }
}
   
// Create a live Ekart order after the database transaction commits.
if (requestedCourier === 'EKART') {
  try {
    const draft = await prisma.shipmentDraft.findUnique({
      where: { id: draftId },
    });

    if (!draft) {
      throw new Error('Shipment draft not found.');
    }

    const sellerName = process.env.EKART_SELLER_NAME;
    const sellerAddress = process.env.EKART_SELLER_ADDRESS;
    const sellerGstin = process.env.EKART_SELLER_GSTIN;

    if (!sellerName || !sellerAddress || !sellerGstin) {
      throw new Error('Ekart seller GST configuration is incomplete.');
    }

    const isCod = draft.paymentMode === 'COD';

    const productValue = Number(draft.productValue);
    const weight = Number(draft.weightGrams);

    const length = Math.ceil(Number(draft.length));
    const width = Math.ceil(Number(draft.width));
    const height = Math.ceil(Number(draft.height));

    const deliveryPhone = String(draft.deliveryPhone || '').trim();
    const deliveryPin = String(draft.deliveryPincode || '').trim();

    if (!Number.isFinite(productValue) || productValue < 1) {
      throw new Error('Valid product value is required for Ekart.');
    }

    if (!Number.isInteger(weight) || weight < 1) {
      throw new Error('Valid shipment weight in grams is required.');
    }

    if (
      ![length, width, height].every(
        value => Number.isInteger(value) && value > 0
      )
    ) {
      throw new Error('Valid parcel dimensions are required for Ekart.');
    }

    if (!/^\d{10}$/.test(deliveryPhone)) {
      throw new Error('Valid recipient phone number is required.');
    }

    if (!/^\d{6}$/.test(deliveryPin)) {
      throw new Error('Valid recipient PIN code is required.');
    }

    const codAmount = isCod
      ? Number(draft.codAmount)
      : 0;

    if (
      isCod &&
      (!Number.isFinite(codAmount) || codAmount <= 0)
    ) {
      throw new Error('Valid COD amount is required for Ekart.');
    }

    const invoice = result.invoice;

    if (!invoice?.invoiceNumber) {
      throw new Error('ShipNext invoice number is missing.');
    }

    const invoiceDate = new Date(invoice.invoiceDate)
      .toISOString()
      .slice(0, 10);


      const ekartWeightGrams = Number(result.shipment.weightGrams);

if (!Number.isFinite(ekartWeightGrams) || ekartWeightGrams <= 0) {
  throw new Error('Invalid shipment weight for Ekart booking.');
}

const ekartAccountType =
  ekartWeightGrams > 5000 ? 'B2B' : 'B2C';
  // FETCH CUSTOMER'S REGISTERED EKART PICKUP ALIAS
if (!draft.pickupLocationId) {
  throw new Error(
    'Please select a saved pickup location before booking.'
  );
}

const pickupRegistration =
  await prisma.ekartPickupRegistration.findFirst({
    where: {
      pickupLocationId: draft.pickupLocationId,
      accountType: ekartAccountType,
      status: 'REGISTERED',
    },
  });

if (!pickupRegistration?.alias) {
  throw new Error(
    `Your selected pickup location is not registered with Ekart ${ekartAccountType}. Please register it before booking.`
  );
}

const selectedPickupAlias = pickupRegistration.alias;
  
    const ekartPayload = {
      seller_name: sellerName,
      seller_address: sellerAddress,
      seller_gst_tin: sellerGstin,

      // Product tax details are not currently stored separately
      // in ShipmentDraft. This mapping assumes productValue is
      // the taxable goods value and no additional product GST
      // amount is being declared.
      tax_value: 0,
      taxable_amount: productValue,
      total_amount: productValue,
      commodity_value: String(productValue),

      seller_gst_amount: 0,
      consignee_gst_amount: 0,

      order_number: result.shipment.trackingId,
      invoice_number: invoice.invoiceNumber,
      invoice_date: invoiceDate,

      consignee_name: draft.deliveryName,
      consignee_alternate_phone: String(
  draft.deliveryAlternatePhone || ''
).trim(),

      payment_mode: isCod ? 'COD' : 'Prepaid',
      cod_amount: codAmount,

      category_of_goods: draft.itemCategory || 'Other',
      products_desc:
        draft.itemName ||
        draft.itemDescription ||
        'Shipment',

      quantity: Number(draft.quantity) || 1,

      weight,
      length,
      width,
      height,

      service: mode === 'EXPRESS_SURFACE'
        ? 'EXPRESS'
        : 'SURFACE',

      // Both locations use the registered Ekart warehouse alias.
      // Customer's registered Ekart pickup alias.
pickup_location: {
  name: selectedPickupAlias,
},

return_location: {
  name: ekartAccountType === 'B2B'
    ? 'LAXMI CARGO'
    : 'KRISHNA ENTERPRISE15',
},
      // Recipient's address is dynamic for every shipment.
      drop_location: {
        name: draft.deliveryName,
        phone: Number(deliveryPhone),
        address: draft.deliveryAddress,
        city: draft.deliveryCity || '',
        state: '',
        country: 'India',
        pin: Number(deliveryPin),
      },
    };

    console.log(
      'Creating Ekart shipment:',
      result.shipment.trackingId
    );

   

  console.log('EKART LIVE BOOKING ACCOUNT:', {
  trackingId: result.shipment.trackingId,
  weightKg: ekartWeightGrams / 1000,
  accountType: ekartAccountType,
});
if (result.shipment.ekartAccountType !== ekartAccountType) {
  throw new Error(
    `Ekart account mismatch. Expected ${ekartAccountType}, saved ${result.shipment.ekartAccountType}.`
  );
}

if (!['B2C', 'B2B'].includes(ekartAccountType)) {
  throw new Error('Invalid Ekart account type.');
}



const ekartResult = await createEkartShipment(
  ekartPayload,
  ekartAccountType
);

    console.log(
      'EKART SHIPMENT RESPONSE:',
      JSON.stringify(ekartResult, null, 2)
    );

  const ekartAwb = String(
  ekartResult?.barcodes?.wbn || ''
).trim();

if (
  ekartResult?.status !== true ||
  !ekartResult?.tracking_id ||
  !ekartResult?.barcodes?.wbn
) {
  throw new Error(
    ekartResult?.description ||
    ekartResult?.remark ||
    'Ekart did not return a valid tracking ID and AWB.'
  );
}
 

 result.shipment = await prisma.shipment.update({
  where: { id: result.shipment.id },
  data: {
    courierAwb: String(ekartResult.barcodes.wbn),
    awbAssignedAt: new Date(),
    status: 'CONFIRMED',
  },
});
try {
  const ekartLabel = await generateEkartLabel(
    [String(ekartAwb)],
    ekartAccountType
  );

  console.log('Ekart label generated successfully');
} catch (labelError) {
  console.error(
    'Ekart label generation failed:',
    labelError.message
  );
}
    console.log('EKART TRACKING ID SAVED:', {
      shipNextTrackingId: result.shipment.trackingId,
      ekartTrackingId: ekartResult.tracking_id,
      vendorWaybill: ekartResult.barcodes?.wbn,
    });

  } catch (ekartError) {
    console.error('Ekart live booking error:', ekartError);

    await prisma.shipment.update({
      where: { id: result.shipment.id },
      data: { status: 'PENDING' },
    });

    return res.status(502).json({
      success: false,
      paymentStatus: result.isCod ? 'NOT_REQUIRED' : 'PAID',
      message:
        'ShipNext created the shipment, but Ekart confirmation is pending. Do not book again. Contact ShipNext support with tracking ID: ' +
        result.shipment.trackingId,
      trackingId: result.shipment.trackingId,
    });
  }
}


// ==========================================
// FINALIZE WALLET PAYMENT AFTER COURIER BOOKING
// ==========================================

if (!result.isCod) {
  bookingStage = 'Finalizing wallet payment';

  const finalPayment = await prisma.$transaction(
    async (tx) => {
      const wallet = await tx.wallet.findUnique({
        where: { userId: customerId },
      });

      if (!wallet) {
        const error = new Error(
          'Customer wallet not found.'
        );
        error.code = 'INSUFFICIENT_BALANCE';
        throw error;
      }

      const amountToDebit = Number(
        result.shipment.shippingCharge
      );

      // Atomically debit only if sufficient balance remains.
      const debit = await tx.wallet.updateMany({
        where: {
          id: wallet.id,
          balance: { gte: amountToDebit },
        },
        data: {
          balance: { decrement: amountToDebit },
        },
      });

      if (debit.count !== 1) {
        const error = new Error(
          'Insufficient wallet balance to complete payment.'
        );
        error.code = 'INSUFFICIENT_BALANCE';
        throw error;
      }

      const updatedWallet = await tx.wallet.findUnique({
        where: { userId: customerId },
      });

      await tx.walletTransaction.create({
        data: {
          userId: customerId,
          walletId: wallet.id,
          type: 'DEBIT',
          amount: amountToDebit,
          description: `Shipment booking payment - ${result.shipment.trackingId}`,
          reference: `SHIPMENT-${result.shipment.trackingId}`,
          balanceBefore: wallet.balance,
          balanceAfter: updatedWallet.balance,
        },
      });

      const updatedInvoice = await tx.shipmentInvoice.update({
        where: { shipmentId: result.shipment.id },
        data: {
          paymentStatus: 'PAID',
        },
      });

      return {
        walletBalance: updatedWallet.balance,
        invoice: updatedInvoice,
      };
    },
    {
      isolationLevel: 'Serializable',
      maxWait: 10000,
      timeout: 20000,
    }
  );

  result.walletBalance = finalPayment.walletBalance;
  result.invoice = finalPayment.invoice;
}

// ==========================================
// AUTOMATIC REFRENS INVOICE SYNC
// Runs after ShipNext database transaction commits
// ==========================================
try {
  const refrensPayload = {
    invoiceTitle: `ShipNext Shipping Invoice - ${result.shipment.docketNumber}`,
    invoiceNumber: result.invoice.invoiceNumber,
    invoiceDate: result.invoice.invoiceDate.toISOString(),
    invoiceType: 'INVOICE',
    currency: 'INR',

    billedTo: {
      name: result.invoice.billingName || customer.name,
      street: result.invoice.billingAddress || undefined,
      pincode: result.invoice.billingPincode || undefined,
      gstState: process.env.REFRENS_GST_STATE_CODE || '24',
      country: 'IN',
      email: customer.email || undefined,
      ...(customerGst ? { gstin: customerGst } : {}),
    },
items: [
  {
    name: `Shipping Charges - ${result.shipment.docketNumber}`,
    rate: Number(result.invoice.shippingCharge),
    quantity: 1,
    gstRate: Number(result.invoice.gstRate),
  },

  ...(Number(result.invoice.codCharge) > 0
    ? [
        {
          name: `COD Service Fee - ${result.shipment.docketNumber}`,
          rate: Number(result.invoice.codCharge),
          quantity: 1,
          gstRate: 0,
        },
      ]
    : []),
],
  };

  const refrensResult = await createRefrensInvoice({
    invoiceId: result.invoice.id,
    payload: refrensPayload,
  });

  await prisma.shipmentInvoice.update({
    where: { id: result.invoice.id },
    data: {
      refrensInvoiceId: refrensResult.refrensInvoiceId,
      refrensInvoiceNumber: refrensResult.refrensInvoiceNumber,
      refrensPdfUrl: refrensResult.refrensPdfUrl,
      refrensStatus: 'GENERATED',
    },
  });

  console.log(
    'Refrens invoice created:',
    refrensResult.refrensInvoiceNumber
  );
} catch (refrensError) {
  console.error(
    'Refrens invoice sync failed:',
    refrensError.message
  );

  await prisma.shipmentInvoice.update({
    where: { id: result.invoice.id },
    data: { refrensStatus: 'FAILED' },
  }).catch((dbError) => {
    console.error('Could not update Refrens sync status:', dbError.message);
  });
}

// SHIPPINGXPRESS LIVE BOOKING WILL GO HERE
return res.status(201).json({
  success: true,
  message: result.isCod
    ? 'COD shipment booked successfully.'
    : 'Shipment booked and wallet payment successful.',
  shipment: result.shipment,
  invoice: result.invoice,
  payment: {
    paymentMode: result.isCod ? 'COD' : 'WALLET',
    amount: result.isCod
      ? 0
      : Number(result.shipment.shippingCharge),
    walletBalance: result.walletBalance,
    status: result.isCod ? 'NOT_REQUIRED' : 'SUCCESS',
  },
});
    } catch (error) {
  console.error('Shipment booking failed at:', bookingStage);
  console.error('Actual error:', error);
  console.error('Prisma error code:', error.code);

      if (error.code === 'DRAFT_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      if (error.code === 'ALREADY_BOOKED') {
        return res.status(409).json({
          success: false,
          message: error.message,
          shipment: error.shipment,
        });
      }

      if (error.code === 'INVALID_PIN' ||
          error.code === 'INVALID_WEIGHT') {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      if (error.code === 'NOT_SERVICEABLE') {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }
     if (error.code === 'INVALID_COD_AMOUNT') {
  return res.status(400).json({
    success: false,
    message: error.message,
  });
}     if (error.code === 'RATE_NOT_APPROVED') {
  return res.status(409).json({
    success: false,
    message: error.message,
  });
}
      if (error.code === 'INSUFFICIENT_BALANCE') {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      if (error.code === 'P2034' || error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message:
            'This booking may already have been processed. Please refresh your shipments before trying again.',
        });
      }
    if (error.code === 'BILLING_STATE_REQUIRED') {
  return res.status(400).json({
    success: false,
    message: error.message,
  });
}
      return res.status(500).json({
        success: false,
        message: 'Unable to complete shipment booking.',
      });
    }
  }
);
router.post(
  '/shippingxpress/track',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const { trackingId } = req.body;

      if (!trackingId) {
        return res.status(400).json({
          success: false,
          message: 'ShipNext tracking ID is required.',
        });
      }

      const shipment = await prisma.shipment.findFirst({
        where: {
          trackingId: String(trackingId).trim(),
          customerId: req.user.userId,
          courierPartner: 'SHIPPINGXPRESS',
        },
      });

      if (!shipment) {
        return res.status(404).json({
          success: false,
          message: 'ShippingXpress shipment not found.',
        });
      }

      // ShippingXpress uses the ShipNext tracking ID as order_id.
      const trackingResult =
        await getShippingXpressOrderDetails(
          shipment.trackingId
        );

      return res.json({
        success: true,
        trackingId: shipment.trackingId,
        courier: 'SHIPPINGXPRESS',
        tracking: trackingResult,
      });

    } catch (error) {
      console.error('ShippingXpress tracking error:', error);

      return res.status(502).json({
        success: false,
        message: 'Unable to fetch ShippingXpress order details.',
      });
    }
  }
);
router.post(
  '/shippingxpress/order-details',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { orderId } = req.body;

      if (!orderId) {
        return res.status(400).json({
          success: false,
          message: 'ShippingXpress order ID is required.',
        });
      }

      const orderDetails =
        await getShippingXpressOrderDetails(orderId);

      return res.json({
        success: true,
        orderDetails,
      });
    } catch (error) {
      console.error(
        'ShippingXpress order details error:',
        error
      );

      return res.status(502).json({
        success: false,
        message: 'Unable to fetch ShippingXpress order details.',
      });
    }
  }
);
// ADMIN: CUSTOMER AUTOCOMPLETE SUGGESTIONS

router.get(
  '/admin/customer-suggestions',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const search = String(req.query.q || '').trim();

      const where = {
        role: 'CUSTOMER',
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                {
                  shipments: {
                    some: {
                      OR: [
                        { trackingId: { contains: search, mode: 'insensitive' } },
                        { docketNumber: { contains: search, mode: 'insensitive' } },
                        { courierAwb: { contains: search, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      };

      const customers = await prisma.user.findMany({
        where,
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          _count: {
            select: { shipments: true },
          },
        },
      });

      return res.json({
        success: true,
        results: customers.map((customer) => ({
          customer: {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
          },
          summary: {
            totalShipments: customer._count.shipments,
          },
        })),
      });
    } catch (error) {
      console.error('Customer suggestions error:', error);
      return res.status(500).json({
        success: false,
        message: 'Unable to load customer suggestions.',
      });
    }
  }
);

// ADMIN: SEARCH CUSTOMERS AND VIEW COMPLETE CUSTOMER DETAILS

router.get(
  '/admin/customer-search',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const search = String(req.query.q || '').trim();

      if (search.length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Enter at least 2 characters to search.',
        });
      }

      const shipmentSearch = {
        OR: [
          { trackingId: { contains: search, mode: 'insensitive' } },
          { docketNumber: { contains: search, mode: 'insensitive' } },
          { courierAwb: { contains: search, mode: 'insensitive' } },
        ],
      };

      const customers = await prisma.user.findMany({
        where: {
          role: 'CUSTOMER',
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search, mode: 'insensitive' } },
            { id: search },
            {
              shipments: {
                some: shipmentSearch,
              },
            },
          ],
        },

        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          companyName: true,
          companyLogoUrl: true,
          address: true,
          city: true,
          state: true,
          pincode: true,
          createdAt: true,
          updatedAt: true,

          // WALLET
          wallet: {
            select: {
              id: true,
              balance: true,
              createdAt: true,
              updatedAt: true,
              transactions: {
                orderBy: { createdAt: 'desc' },
                take: 50,
                select: {
                  id: true,
                  type: true,
                  amount: true,
                  description: true,
                  reference: true,
                  reason: true,
                  balanceBefore: true,
                  balanceAfter: true,
                  createdAt: true,
                },
              },
            },
          },

          // WALLET RECHARGE REQUESTS
          walletRechargeRequests: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              amount: true,
              upiReference: true,
              razorpayOrderId: true,
              razorpayPaymentId: true,
              status: true,
              paymentMethod: true,
              createdAt: true,
              updatedAt: true,
            },
          },

          // REFUNDS
          refundRequests: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              shipmentId: true,
              amount: true,
              reason: true,
              adminNote: true,
              status: true,
              processedAt: true,
              createdAt: true,
              updatedAt: true,
            },
          },

          // SUPPORT TICKETS
          supportTickets: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              ticketNumber: true,
              shipmentId: true,
              category: true,
              subject: true,
              message: true,
              status: true,
              adminReply: true,
              createdAt: true,
              updatedAt: true,
            },
          },

          // CUSTOMER DOCUMENT METADATA ONLY
          customerDocuments: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              documentType: true,
              originalName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
              updatedAt: true,
            },
          },

          // PICKUP LOCATIONS
          pickupLocations: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              locationName: true,
              contactName: true,
              phone: true,
              address: true,
              landmark: true,
              city: true,
              state: true,
              pincode: true,
              isDefault: true,
              isActive: true,
              createdAt: true,
            },
          },

          // CHILD ACCOUNTS / BRANCHES
          childAccounts: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              accountName: true,
              branchName: true,
              branchCode: true,
              contactPerson: true,
              email: true,
              phone: true,
              address: true,
              city: true,
              state: true,
              pincode: true,
              status: true,
              dailyShipmentLimit: true,
              dailyWalletLimit: true,
              createdAt: true,
            },
          },

          // CUSTOMER INVOICES
          invoices: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              invoiceNumber: true,
              shipmentId: true,
              docketNumber: true,
              invoiceDate: true,
              billingName: true,
              billingGst: true,
              billingAddress: true,
              billingState: true,
              billingPincode: true,
              shippingCharge: true,
              codCharge: true,
              taxableAmount: true,
              gstRate: true,
              cgstAmount: true,
              sgstAmount: true,
              igstAmount: true,
              totalTax: true,
              totalAmount: true,
              paymentStatus: true,
              pdfUrl: true,
              createdAt: true,
            },
          },

          // CUSTOMER SETTINGS
          invoiceSettings: true,
          shippingLabelSettings: true,
          taxSettings: true,

          // API KEY METADATA ONLY - NEVER RETURN keyHash
          apiKeys: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              name: true,
              keyPrefix: true,
              lastFour: true,
              isActive: true,
              lastUsedAt: true,
              expiresAt: true,
              createdAt: true,
              revokedAt: true,
            },
          },
        },

        take: 10,
        orderBy: { createdAt: 'desc' },
      });

      const results = await Promise.all(
        customers.map(async (customerData) => {
          const customerId = customerData.id;

          const [
            totalShipments,
            pendingCount,
            confirmedCount,
            pickedUpCount,
            inTransitCount,
            outForDeliveryCount,
            deliveredCount,
            cancelledCount,
            ndrCount,
            rtoCount,
            shipments,
          ] = await Promise.all([
            prisma.shipment.count({
              where: { customerId },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'PENDING' },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'CONFIRMED' },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'PICKED_UP' },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'IN_TRANSIT' },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'OUT_FOR_DELIVERY' },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'DELIVERED' },
            }),

            prisma.shipment.count({
              where: { customerId, status: 'CANCELLED' },
            }),

            prisma.shipment.count({
              where: {
                customerId,
                ndrRecords: { some: {} },
              },
            }),

            prisma.shipment.count({
              where: {
                customerId,
                OR: [
                  { status: 'RTO' },
                  {
                    ndrRecords: {
                      some: { status: 'RTO_INITIATED' },
                    },
                  },
                ],
              },
            }),

            // COMPLETE SHIPMENT HISTORY - NO 100-SHIPMENT LIMIT
            prisma.shipment.findMany({
              where: { customerId },
              orderBy: { createdAt: 'desc' },

              select: {
                id: true,
                trackingId: true,
                docketNumber: true,
                courierPartner: true,
                courierAwb: true,
                labelUrl: true,
                awbAssignedAt: true,
                processingDate: true,
                status: true,
                shippingMode: true,

                pickupName: true,
                pickupPhone: true,
                pickupAddress: true,
                pickupPincode: true,

                deliveryName: true,
                deliveryPhone: true,
                deliveryAddress: true,
                deliveryPincode: true,

                weightGrams: true,
                productValue: true,
                shippingCharge: true,
                selectedRateOption: true,
                paymentMode: true,
                recipientPaymentMode: true,

                codAmount: true,
                codCharge: true,
                codNetAmount: true,
                codCollectionStatus: true,
                codRemittanceStatus: true,
                codCollectedAt: true,
                codRemittedAt: true,
                codRemittanceReference: true,
                codSettlementStatus: true,
                codSettledAt: true,
                codSettlementReference: true,

                createdAt: true,
                updatedAt: true,

                // ORIGINAL DRAFT / PRODUCT DETAILS
                draft: {
                  select: {
                    id: true,
                    shipmentType: true,
                    itemCategory: true,
                    itemName: true,
                    itemDescription: true,
                    productValue: true,
                    pickupCity: true,
                    deliveryCity: true,
                    shipNextRate: true,
                    delhiveryExpressRate: true,
                    delhiveryStandardRate: true,
                    rateApprovalStatus: true,
                    selectedRateOption: true,
                    approvedShippingCharge: true,
                    shippingMode: true,
                  },
                },

                // NDR HISTORY
                ndrRecords: {
                  orderBy: { reportedAt: 'desc' },
                  select: {
                    id: true,
                    attemptNumber: true,
                    reason: true,
                    status: true,
                    actionRequired: true,
                    remarks: true,
                    nextAttemptDate: true,
                    reportedAt: true,
                    resolvedAt: true,
                  },
                },
              },
            }),
          ]);

          // Keep customer profile separate from its related records.
          const {
            wallet,
            walletRechargeRequests,
            refundRequests,
            supportTickets,
            customerDocuments,
            pickupLocations,
            childAccounts,
            invoices,
            invoiceSettings,
            shippingLabelSettings,
            taxSettings,
            apiKeys,
            ...customer
          } = customerData;

          return {
            customer,

            // Relations returned at top level for the dashboard.
            wallet,
            walletRechargeRequests,
            refundRequests,
            supportTickets,
            customerDocuments,
            pickupLocations,
            childAccounts,
            invoices,
            invoiceSettings,
            shippingLabelSettings,
            taxSettings,
            apiKeys,

            summary: {
              totalShipments,
              pending: pendingCount,
              confirmed: confirmedCount,
              pickup: pickedUpCount,
              inTransit: inTransitCount,
              outForDelivery: outForDeliveryCount,
              delivered: deliveredCount,
              cancelled: cancelledCount,
              ndrNpr: ndrCount,
              rto: rtoCount,
            },

            shipments,
          };
        })
      );

      return res.json({
        success: true,
        count: results.length,
        results,
      });
    } catch (error) {
      console.error('Admin customer shipment search error:', error);
if (
  error.code === 'SKYKING_DOCKETS_EXHAUSTED' ||
  error.code === 'SKYKING_DOCKET_CONFLICT'
) {
  return res.status(409).json({
    success: false,
    message: error.message,
  });
}
      return res.status(500).json({
        success: false,
        message: 'Unable to search customer shipment records.',
      });
    }
  }
);

// MAPPLS PINCODE COORDINATE LOOKUP WITH CACHE

const mapplsCoordinateCache = new Map();

async function getPincodeCoordinates(pincode) {
  const pin = String(pincode || '').trim();

  if (!/^\d{6}$/.test(pin)) return null;

  if (mapplsCoordinateCache.has(pin)) {
    return mapplsCoordinateCache.get(pin);
  }

  const apiKey = process.env.MAPPLS_API_KEY;

  if (!apiKey) {
    throw new Error('MAPPLS_API_KEY is missing.');
  }

  // Step 1: Convert PIN code to Mappls eLoc
  const geocodeUrl = new URL(
    'https://search.mappls.com/search/address/geocode'
  );

  geocodeUrl.searchParams.set('address', pin);
  geocodeUrl.searchParams.set('podFilter', 'pincode');
  geocodeUrl.searchParams.set('access_token', apiKey);

  const geocodeResponse = await fetch(geocodeUrl);
  if (!geocodeResponse.ok) {
    throw new Error(`Mappls geocoding failed: ${geocodeResponse.status}`);
  }

  const geocodeData = await geocodeResponse.json();
  const result = geocodeData.copResults;

  if (!result?.eLoc) return null;

  // Step 2: Resolve eLoc to coordinates
  const detailsUrl = new URL(
    `https://place.mappls.com/O2O/entity/place-details/${encodeURIComponent(result.eLoc)}`
  );

  detailsUrl.searchParams.set('access_token', apiKey);

  const detailsResponse = await fetch(detailsUrl);

  if (!detailsResponse.ok) {
    throw new Error(`Mappls place details failed: ${detailsResponse.status}`);
  }

  const details = await detailsResponse.json();

  const latitude = Number(details.latitude);
  const longitude = Number(details.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < 6 || latitude > 38 ||
    longitude < 68 || longitude > 98
  ) {
    return null;
  }

  const coordinates = {
    latitude,
    longitude,
    city: result.city || details.city || '',
    state: result.state || details.state || '',
    pincode: pin,
  };

  mapplsCoordinateCache.set(pin, coordinates);

  return coordinates;
}

// CUSTOMER SHIPMENT MAP LOCATIONS

router.get(
  '/map-locations',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const shipments = await prisma.shipment.findMany({
        where: {
          customerId: req.user.userId,
        },
        select: {
          id: true,
          trackingId: true,
          status: true,
          pickupPincode: true,
          deliveryPincode: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      const uniquePincodes = [
        ...new Set(
          shipments.flatMap((shipment) => [
            shipment.pickupPincode,
            shipment.deliveryPincode,
          ]).filter(Boolean)
        ),
      ];

      const locations = new Map();

      // Resolve PIN codes sequentially to avoid API bursts.
      for (const pin of uniquePincodes) {
        try {
          locations.set(pin, await getPincodeCoordinates(pin));
        } catch (error) {
          console.error(`Map location lookup failed for ${pin}:`, error.message);
          locations.set(pin, null);
        }
      }

      const mapShipments = shipments.map((shipment) => ({
        id: shipment.id,
        trackingId: shipment.trackingId,
        status: shipment.status,
        pickup: locations.get(shipment.pickupPincode) || null,
        delivery: locations.get(shipment.deliveryPincode) || null,
      }));

      return res.json({
        success: true,
        shipments: mapShipments,
      });
    } catch (error) {
      console.error('Shipment map locations error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to load shipment map locations.',
      });
    }
  }
);


// GET LOGGED-IN CUSTOMER'S SHIPMENTS WITH COMPLETE AVAILABLE DETAILS
router.get(
  '/my',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const shipments = await prisma.shipment.findMany({
        where: {
          customerId: req.user.userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          // Shipment identification
          id: true,
          trackingId: true,
          docketNumber: true,
          draftId: true,

          // Customer ownership
          customerId: true,
          childAccountId: true,

          // Shipment status and dates
          status: true,
          createdAt: true,
          updatedAt: true,
          processingDate: true,

          // Pickup details
          pickupName: true,
          pickupPhone: true,
          pickupAddress: true,
          pickupPincode: true,

          // Delivery details
          deliveryName: true,
          deliveryPhone: true,
          deliveryAddress: true,
          deliveryPincode: true,

          // Shipment information
          shippingMode: true,
          weightGrams: true,
          productValue: true,

          // Courier information
          courierPartner: true,
          courierAwb: true,
          awbAssignedAt: true,
          labelUrl: true,
          courierLabelQrUrl: true,

          // Pricing and payment
          shippingCharge: true,
          paymentMode: true,
          selectedRateOption: true,

          // COD information
          recipientPaymentMode: true,
          codAmount: true,
          codCharge: true,
          codNetAmount: true,
          codCollectionStatus: true,
          codCollectedAt: true,
          codRemittanceStatus: true,
          codRemittanceReference: true,
          codRemittedAt: true,
          codSettlementStatus: true,
          codSettlementReference: true,
          codSettledAt: true,

          // Cancellation information
          cancellationStatus: true,
          cancellationReason: true,
          cancellationNote: true,
          cancelledAt: true,

          // NDR history
          ndrRecords: {
            orderBy: {
              reportedAt: 'desc',
            },
            select: {
              id: true,
              attemptNumber: true,
              reason: true,
              status: true,
              actionRequired: true,
              remarks: true,
              nextAttemptDate: true,
              reportedAt: true,
              resolvedAt: true,
              createdAt: true,
              updatedAt: true,
            },
          },

          // RTO history
          rtoRecords: {
            orderBy: {
              initiatedAt: 'desc',
            },
            select: {
              id: true,
              reason: true,
              status: true,
              returnAwb: true,
              remarks: true,
              initiatedAt: true,
              deliveredAt: true,
              createdAt: true,
              updatedAt: true,
            },
          },

        },
      });

      return res.json({
        success: true,
        shipments,
      });
    } catch (error) {
      console.error('Get customer shipments error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to retrieve your shipments.',
      });
    }
  }
);

router.get(
  '/test-mappls/:pincode',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const pincode = req.params.pincode;

      if (!/^\d{6}$/.test(pincode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid PIN code',
        });
      }

      const url = new URL(
        'https://search.mappls.com/search/address/geocode'
      );

      url.searchParams.set('address', pincode);
      url.searchParams.set('podFilter', 'pincode');
      url.searchParams.set('access_token', process.env.MAPPLS_API_KEY);

      const response = await fetch(url);
      const data = await response.json();

      return res.status(response.status).json(data);
    } catch (error) {
      console.error('Mappls test error:', error);

      return res.status(500).json({
        success: false,
        message: 'Mappls geocoding test failed',
      });
    }
  }
);


function getDelhiveryShipNextStatus(trackingData) {
  const shipmentData = trackingData?.ShipmentData?.[0]?.Shipment;

  if (!shipmentData) return null;

  const scans = Array.isArray(shipmentData.Scans)
    ? shipmentData.Scans
        .map(item => item?.ScanDetail)
        .filter(Boolean)
    : [];

  scans.sort(
    (a, b) =>
      new Date(a.StatusDateTime || a.ScanDateTime).getTime() -
      new Date(b.StatusDateTime || b.ScanDateTime).getTime()
  );

  const latestScan = scans[scans.length - 1];
  const currentStatus = shipmentData.Status;

  const statusText = String(
    currentStatus?.Status || latestScan?.Scan || ''
  ).toLowerCase();

  const statusCode = String(
    currentStatus?.StatusCode || latestScan?.StatusCode || ''
  ).toUpperCase();

  const statusType = String(
    currentStatus?.StatusType || latestScan?.ScanType || ''
  ).toUpperCase();

  // Explicit exception events are not pickup confirmations.
  if (
    statusType === 'UD' ||
    /not ready for pickup|shipper unavailable|bad\/incomplete address/i.test(
      currentStatus?.Instructions || latestScan?.Instructions || ''
    )
  ) {
    return null;
  }

  if (/delivered/.test(statusText)) return 'DELIVERED';

  if (/out for delivery/.test(statusText)) {
    return 'OUT_FOR_DELIVERY';
  }

  if (/rto|return to origin/.test(statusText)) {
    return 'RTO';
  }

  if (/picked up|pickup completed|pickedup/.test(statusText)) {
    return 'PICKED_UP';
  }

  if (
    /in transit|reached destination hub|reached.*hub|arrived at hub|departed.*hub/i.test(
      statusText
    )
  ) {
    return 'IN_TRANSIT';
  }

  if (/manifested/.test(statusText)) {
    return 'CONFIRMED';
  }

  console.log('UNMAPPED DELHIVERY STATUS:', {
    statusText,
    statusCode,
    statusType,
  });

  return null;
}


function getEkartShipNextStatus(trackingData) {
  const track = trackingData?.track;

  if (!track) return null;

  const statusText = String(track.status || '').toLowerCase();

  // Courier cancellation before pickup
  if (
    /seller cancelled|shipment cancelled|order cancelled/.test(statusText)
  ) {
    return 'CANCELLED';
  }

  if (/delivered/.test(statusText)) return 'DELIVERED';

  if (/out for delivery/.test(statusText)) {
    return 'OUT_FOR_DELIVERY';
  }

  if (/picked up|pickup complete|shipment picked/.test(statusText)) {
    return 'PICKED_UP';
  }

  if (
    /in transit|reached hub|arrived at hub|departed hub|dispatched/.test(
      statusText
    )
  ) {
    return 'IN_TRANSIT';
  }

  if (/order placed|manifested|confirmed/.test(statusText)) {
    return 'CONFIRMED';
  }

  console.log('UNMAPPED EKART STATUS:', {
    status: track.status,
    description: track.desc,
  });

  return null;
}


// TRACK A SHIPMENT USING SHIPNEXT TRACKING ID

router.get('/track/:trackingId', async (req, res) => {
  try {
    const trackingId = req.params.trackingId.trim();

    const shipment = await prisma.shipment.findUnique({
      where: { trackingId },
      select: {
        trackingId: true,
        docketNumber: true,
        status: true,
        courierPartner: true,
        courierAwb: true,
        awbAssignedAt: true,
        pickupPincode: true,
        deliveryPincode: true,
        weightGrams: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: 'No shipment found with this tracking ID.',
      });
    }
console.log('\n========== DELHIVERY AWB CHECK ==========');

console.log({
  shipNextTrackingId: shipment.trackingId,
  courierPartner: shipment.courierPartner,
  courierAwb: shipment.courierAwb,
  awbAssignedAt: shipment.awbAssignedAt,
});

console.log(
  'Other Delhivery/order fields:',
  Object.fromEntries(
    Object.entries(shipment).filter(([key]) =>
      /delhivery|awb|order/i.test(key)
    )
  )
);

console.log('=========================================\n');
    let courierTracking = null;
    let courierTrackingError = null;

    // Fetch live tracking from Shadowfax
    if (
      shipment.courierPartner?.toUpperCase() === 'SHADOWFAX' &&
      shipment.courierAwb
    ) {
      try {
        courierTracking = await trackShadowfaxShipment(
          shipment.courierAwb
        );

console.log(
  'SHADOWFAX TRACKING RESPONSE:',
  JSON.stringify(courierTracking, null, 2)
);

// Read the latest tracking event
const trackingEvents = Array.isArray(courierTracking?.tracking_details)
  ? [...courierTracking.tracking_details]
  : [];

trackingEvents.sort(
  (a, b) => new Date(a.created) - new Date(b.created)
);

const latestEvent = trackingEvents[trackingEvents.length - 1];

const shadowfaxStatusMap = {
  picked: 'PICKED_UP',
  recd_at_rev_hub: 'PICKED_UP',
  bag_in_transit: 'IN_TRANSIT',
  bag_received: 'IN_TRANSIT',
  item_manifested: 'IN_TRANSIT',
  recd_at_fwd_dc: 'IN_TRANSIT',
  recd_at_fwd_hub: 'IN_TRANSIT',
  assigned_for_delivery: 'IN_TRANSIT',
  ofd: 'OUT_FOR_DELIVERY',
  delivered: 'DELIVERED',
};

const statusRank = {
  PENDING: 0,
  CONFIRMED: 1,
  PICKED_UP: 2,
  IN_TRANSIT: 3,
  OUT_FOR_DELIVERY: 4,
  DELIVERED: 5,
};

const newStatus = shadowfaxStatusMap[latestEvent?.status_id];

console.log('SHIPNEXT STATUS SYNC CHECK:', {
  currentStatus: shipment.status,
  latestEvent: latestEvent?.status_id,
  mappedStatus: newStatus,
  currentRank: statusRank[shipment.status],
  newRank: statusRank[newStatus],
});


if (
  newStatus &&
  !['CANCELLED', 'RTO'].includes(shipment.status) &&
  statusRank[newStatus] > statusRank[shipment.status]
) {
  await prisma.shipment.update({
    where: { trackingId },
    data: { status: newStatus },
  });

  console.log('SHIPNEXT STATUS UPDATED:', {
    trackingId,
    previousStatus: shipment.status,
    newStatus,
    shadowfaxEvent: latestEvent.status_id,
  });
}

        console.log(
  'SHADOWFAX TRACKING RESPONSE:',
  JSON.stringify(courierTracking, null, 2)
);
      } catch (error) {
        console.error('Shadowfax tracking error:', error.message);
        courierTrackingError = 'Unable to fetch the latest courier tracking update.';
      }
    }
      // Fetch live tracking from Delhivery
    if (
      shipment.courierPartner?.toUpperCase() === 'DELHIVERY' &&
      shipment.courierAwb
    ) {
      try {
        courierTracking = await trackDelhiveryShipment(
          shipment.courierAwb
        );
          console.log(
      'DELHIVERY TRACKING RESPONSE:',
      JSON.stringify(courierTracking, null, 2)
    );
     

const newStatus = getDelhiveryShipNextStatus(courierTracking);

const statusRank = {
  PENDING: 0,
  CONFIRMED: 1,
  PICKED_UP: 2,
  IN_TRANSIT: 3,
  OUT_FOR_DELIVERY: 4,
  DELIVERED: 5,
};

console.log('DELHIVERY STATUS SYNC CHECK:', {
  currentStatus: shipment.status,
  mappedStatus: newStatus,
});

if (
  newStatus &&
  !['CANCELLED', 'RTO'].includes(shipment.status) &&
  statusRank[newStatus] > (statusRank[shipment.status] ?? -1)
) {
  const updateResult = await prisma.shipment.updateMany({
    where: {
      trackingId,
      status: shipment.status,
    },
    data: {
      status: newStatus,
    },
  });

  console.log('DELHIVERY STATUS UPDATE:', {
    trackingId,
    newStatus,
    updated: updateResult.count === 1,
  });
}

      } catch (error) {
        console.error('Delhivery tracking error:', error.message);
        courierTrackingError =
          'Unable to fetch the latest Delhivery tracking update.';
      }
    }
   
// Fetch live tracking from Ekart
if (
  shipment.courierPartner?.toUpperCase() === 'EKART' &&
  shipment.courierAwb
) {
  try {
    courierTracking = await trackEkartShipment(shipment.courierAwb);

    console.log(
      'EKART TRACKING RESPONSE:',
      JSON.stringify(courierTracking, null, 2)
    );

    const newStatus = getEkartShipNextStatus(courierTracking);

    const statusRank = {
      PENDING: 0,
      CONFIRMED: 1,
      PICKED_UP: 2,
      IN_TRANSIT: 3,
      OUT_FOR_DELIVERY: 4,
      DELIVERED: 5,
    };

    console.log('EKART STATUS SYNC CHECK:', {
      currentStatus: shipment.status,
      mappedStatus: newStatus,
    });

    // Handle courier cancellation only before physical pickup
    if (
      newStatus === 'CANCELLED' &&
      ['PENDING', 'CONFIRMED'].includes(shipment.status)
    ) {
      const result = await prisma.shipment.updateMany({
        where: {
          trackingId,
          status: shipment.status,
        },
        data: {
          status: 'CANCELLED',
        },
      });

      console.log('EKART CANCELLATION SYNC:', {
        trackingId,
        updated: result.count === 1,
      });
    }

    // Normal forward status progression
    else if (
      newStatus &&
      statusRank[newStatus] !== undefined &&
      !['CANCELLED', 'RTO'].includes(shipment.status) &&
      statusRank[newStatus] > (statusRank[shipment.status] ?? -1)
    ) {
      const result = await prisma.shipment.updateMany({
        where: {
          trackingId,
          status: shipment.status,
        },
        data: {
          status: newStatus,
        },
      });

      console.log('EKART STATUS UPDATE:', {
        trackingId,
        newStatus,
        updated: result.count === 1,
      });
    }

  } catch (error) {
    console.error('Ekart tracking error:', error.message);

    courierTrackingError =
      'Unable to fetch the latest Ekart tracking update.';
  }
}

// Fetch live tracking from Skyking
if (
  shipment.courierPartner?.toUpperCase() === 'SKYKING' &&
  shipment.courierAwb
) {
  try {
    courierTracking = await trackSkykingShipment(
      shipment.courierAwb
    );

    console.log(
      'SKYKING TRACKING RESPONSE:',
      JSON.stringify(courierTracking, null, 2)
    );

  } catch (error) {
    console.error('Skyking tracking error:', error.message);

    courierTrackingError =
      'Unable to fetch the latest Skyking tracking update.';
  }
}
// Fetch live order details from ShippingXpress B2B.
// ShippingXpress does not generate an AWB.
// ShipNext tracking ID is used as its order_id.
if (
  shipment.courierPartner?.toUpperCase() === 'SHIPPINGXPRESS'
) {
  try {
    console.log('FETCHING SHIPPINGXPRESS ORDER DETAILS:', {
      trackingId: shipment.trackingId,
      orderId: shipment.trackingId,
    });

    courierTracking = await getShippingXpressOrderDetails(
      shipment.trackingId
    );

    console.log(
      'SHIPPINGXPRESS ORDER DETAILS RESPONSE:',
      JSON.stringify(courierTracking, null, 2)
    );

  } catch (error) {
    console.error(
      'ShippingXpress tracking error:',
      error.message
    );

    courierTrackingError =
      'Unable to fetch the latest ShippingXpress order details. Please try again later.';
  }
}
const trackedShipment = await prisma.shipment.findUnique({
  where: { trackingId },
  include: {
    parcels: true,
  },
});

return res.json({
  success: true,
  shipment: trackedShipment,
  courierTracking,
  courierTrackingError,
});
  } catch (error) {
    console.error('Track shipment error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to track this shipment.',
    });
  }
});



// VERIFY CHILD ACCOUNT BEFORE SHIPMENT BOOKING
// VERIFY CHILD ACCOUNT BEFORE SHIPMENT BOOKING
async function validateChildAccount(req, res, next) {
  try {
    const { childAccountId } = req.body;

    if (!childAccountId) {
      return next();
    }

    const child = await prisma.childAccount.findFirst({
      where: {
        id: childAccountId,
       parentId: req.user.userId,
      },
    });

    if (!child) {
      return res.status(403).json({
        success: false,
        message: 'Invalid child account.',
      });
    }

    if (child.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'This branch is inactive or suspended. Contact ShipNext Admin.',
      });
    }

    req.childAccount = child;
    next();

  } catch (error) {
    
    console.error('Child account validation error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to verify child account.',
    });
  }
}
// GET OFFICIAL COURIER SHIPPING LABEL
router.get(
  '/label/:shipmentId',
  authenticateToken,
  async (req, res) => {
    try {
      const { shipmentId } = req.params;

      const shipment = await prisma.shipment.findUnique({
        where: { id: shipmentId },
      });

      if (!shipment) {
        return res.status(404).json({
          success: false,
          message: 'Shipment not found.',
        });
      }

      // Allow only the shipment owner or an admin
      const role = String(req.user.role || '').toUpperCase();

      if (
        role !== 'ADMIN' &&
        String(shipment.customerId) !== String(req.user.userId)
      ) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to access this label.',
        });
      }

      if (!shipment.courierAwb) {
        return res.status(400).json({
          success: false,
          message: 'Courier AWB has not been assigned yet.',
        });
      }

      const courier = String(shipment.courierPartner || '').toUpperCase();
      const awb = String(shipment.courierAwb);

      // DELHIVERY
      if (courier === 'DELHIVERY') {
  const accountType =
  String(shipment.delhiveryAccountType || '').toUpperCase() === 'B2C_HEAVY'
    ? 'B2C_HEAVY'
    : 'B2C';
console.log('DELHIVERY LABEL DEBUG:', {
  awb,
  accountType,
  courier: shipment.courierPartner,
  shipmentId: shipment.id,
  shipmentAccountType: shipment.shipmentAccountType,
});
  const pdf = await generateDelhiveryLabel(awb, accountType);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `inline; filename="ShipNext-${shipment.trackingId}-label.pdf"`
        );

        return res.send(pdf);
      }

      // EKART
      if (courier === 'EKART') {
        const pdf = await generateEkartLabel([awb]);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `inline; filename="ShipNext-${shipment.trackingId}-label.pdf"`
        );

        return res.send(pdf);
      }
      // SHADOWFAX
// SHADOWFAX
if (courier === 'SHADOWFAX') {
  const labelResult = await generateLabel(awb);
  const labelUrl = labelResult?.label_url;

  if (!labelUrl || typeof labelUrl !== 'string') {
    throw new Error('Shadowfax did not return a valid label URL.');
  }

  // Download PDF through backend
  const response = await fetch(labelUrl);

  if (!response.ok) {
    throw new Error(`Shadowfax PDF download failed: ${response.status}`);
  }

  const pdfBuffer = Buffer.from(await response.arrayBuffer());

  if (!pdfBuffer.length) {
    throw new Error('Shadowfax returned an empty PDF.');
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="ShipNext-${shipment.trackingId}-label.pdf"`
  );

  return res.send(pdfBuffer);
}
      // SKYKING
      if (courier === 'SKYKING') {
        return res.status(501).json({
          success: false,
          message:
            'Skyking official label retrieval is not configured yet. Use the Skyking C-note for now.',
        });
      }

      return res.status(400).json({
        success: false,
        message: 'Official label retrieval is not configured for this courier.',
      });

    } catch (error) {
      console.error('COURIER LABEL DOWNLOAD ERROR:', error);

      return res.status(500).json({
  success: false,
  message: error.message || 'Unable to generate courier shipping label.',
});
    }
  }
);



router.post(
  '/:id/cancel',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { reason, note } = req.body;
      const customerId = req.user.userId;

      if (!reason || !String(reason).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a cancellation reason.',
        });
      }
      // VERIFY SHADOWFAX STATUS BEFORE ALLOWING CANCELLATION
const preCheckShipment = await prisma.shipment.findFirst({
  where: {
    id,
    customerId,
  },
});

if (!preCheckShipment) {
  return res.status(404).json({
    success: false,
    message: 'Shipment not found.',
  });
}

if (
  preCheckShipment.courierPartner?.toUpperCase() === 'SHADOWFAX' &&
  preCheckShipment.courierAwb
) {
  try {
    const shadowfaxTracking = await trackShadowfaxShipment(
      preCheckShipment.courierAwb
    );

    const events = Array.isArray(shadowfaxTracking?.tracking_details)
      ? [...shadowfaxTracking.tracking_details]
      : [];

    events.sort(
      (a, b) => new Date(a.created) - new Date(b.created)
    );

    const latestEvent = events[events.length - 1];

    const shadowfaxStatusMap = {
      picked: 'PICKED_UP',
      recd_at_rev_hub: 'IN_TRANSIT',
      item_manifested: 'IN_TRANSIT',
      bag_in_transit: 'IN_TRANSIT',
      bag_received: 'IN_TRANSIT',
      recd_at_fwd_dc: 'IN_TRANSIT',
      recd_at_fwd_hub: 'IN_TRANSIT',
      assigned_for_delivery: 'IN_TRANSIT',
      ofd: 'OUT_FOR_DELIVERY',
      delivered: 'DELIVERED',
    };

    const courierStatus =
      shadowfaxStatusMap[latestEvent?.status_id];

    const courierStatusRank = {
      PENDING: 0,
      CONFIRMED: 1,
      PICKED_UP: 2,
      IN_TRANSIT: 3,
      OUT_FOR_DELIVERY: 4,
      DELIVERED: 5,
    };

    if (
      courierStatus &&
      courierStatusRank[courierStatus] >= 2
    ) {
      await prisma.shipment.update({
        where: { id: preCheckShipment.id },
        data: { status: courierStatus },
      });

      return res.status(400).json({
        success: false,
        message:
          'This shipment cannot be cancelled because Shadowfax has already picked it up.',
      });
    }
  } catch (trackingError) {
    console.error(
      'SHADOWFAX CANCELLATION VERIFICATION ERROR:',
      trackingError.message
    );

    return res.status(503).json({
      success: false,
      message:
        'Unable to verify the courier status. Please try again shortly.',
    });
  }
}
      const result = await prisma.$transaction(async (tx) => {
        const shipment = await tx.shipment.findFirst({
          where: {
            id,
            customerId,
          },
        });

        if (!shipment) {
          throw new Error('SHIPMENT_NOT_FOUND');
        }

     

        // Do not cancel shipments already dispatched or delivered.
        const blockedStatuses = [
          'PICKED_UP',
          'IN_TRANSIT',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
          'RTO',
        ];

        if (
  shipment.status !== 'CANCELLED' &&
  blockedStatuses.includes(shipment.status)
) {
  throw new Error('SHIPMENT_NOT_CANCELLABLE');
}
// Atomically claim the cancellation before processing the refund.
if (shipment.status !== 'CANCELLED') {
  const cancellationUpdate = await tx.shipment.updateMany({
    where: {
      id: shipment.id,
      customerId,
      status: shipment.status,
    },
    data: {
      status: 'CANCELLED',
      cancellationStatus: 'APPROVED',
      cancellationReason: String(reason).trim(),
      cancellationNote: note ? String(note).trim() : null,
      cancelledAt: new Date(),
    },
  });

  if (cancellationUpdate.count !== 1) {
    throw new Error('SHIPMENT_STATUS_CHANGED');
  }
}

        const refundReference = `REFUND-SHIPMENT-${shipment.trackingId}`;

        let refundAmount = 0;

        const isCOD =
          String(shipment.recipientPaymentMode || '').toUpperCase() === 'COD';

        if (!isCOD) {
          const originalDebit = await tx.walletTransaction.findUnique({
            where: {
              reference: `SHIPMENT-${shipment.trackingId}`,
            },
          });

          if (!originalDebit || originalDebit.type !== 'DEBIT') {
            throw new Error('ORIGINAL_PAYMENT_NOT_FOUND');
          }

          const existingRefund = await tx.walletTransaction.findUnique({
            where: {
              reference: refundReference,
            },
          });

          if (!existingRefund) {
            const wallet = await tx.wallet.findUnique({
              where: {
                userId: customerId,
              },
            });

            if (!wallet) {
              throw new Error('WALLET_NOT_FOUND');
            }

            refundAmount = Number(originalDebit.amount);

            const balanceBefore = Number(wallet.balance);
            const balanceAfter = balanceBefore + refundAmount;

            await tx.wallet.update({
              where: {
                id: wallet.id,
              },
              data: {
                balance: {
                  increment: originalDebit.amount,
                },
              },
            });

            await tx.walletTransaction.create({
              data: {
                userId: customerId,
                walletId: wallet.id,
                type: 'CREDIT',
                amount: originalDebit.amount,
                description: `Automatic cancellation refund - ${shipment.trackingId}`,
                reference: refundReference,
                balanceBefore,
                balanceAfter,
                reason: String(reason).trim(),
              },
            });
          } else {
            refundAmount = Number(existingRefund.amount);
          }
        }

      const updatedShipment = await tx.shipment.findUnique({
  where: {
    id: shipment.id,
  },
});
        return {
          shipment: updatedShipment,
          refundAmount,
          isCOD,
        };
      });

      return res.json({
        success: true,
        message: result.isCOD
          ? 'Shipment cancelled successfully. No wallet refund was applicable.'
          : `Shipment cancelled successfully. ₹${result.refundAmount.toFixed(2)} has been refunded to your wallet.`,
        shipment: result.shipment,
        refundAmount: result.refundAmount,
      });
    } catch (error) {
      const errors = {
        SHIPMENT_NOT_FOUND: [404, 'Shipment not found.'],
        ALREADY_CANCELLED: [400, 'This shipment is already cancelled.'],
        SHIPMENT_NOT_CANCELLABLE: [
          400,
          'This shipment cannot be cancelled because it has already entered the courier delivery process.',
        ],
        ORIGINAL_PAYMENT_NOT_FOUND: [
          400,
          'Original wallet payment was not found. Please contact support.',
        ],
        WALLET_NOT_FOUND: [404, 'Wallet not found.'],

        SHIPMENT_STATUS_CHANGED: [
  409,
  'Shipment status changed while cancellation was being processed. Please refresh and try again.',
],
      };

      const mapped = errors[error.message];

      if (mapped) {
        return res.status(mapped[0]).json({
          success: false,
          message: mapped[1],
        });
      }

      console.error('CUSTOMER SHIPMENT CANCELLATION ERROR:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to cancel shipment. Please try again.',
      });
    }
  }
);

module.exports = router;
