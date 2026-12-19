
const express = require('express');
const prisma = require('../prisma');

const {
  authenticateToken,
  authorizeRole,
} = require('../middleware/auth');

const {
  calculateCourierRate,
  calculateShippingCharge,
  calculateDelhiveryExpress,
  calculateDelhiveryStandard,
  calculateSkykingStandard,
  calculateShadowfaxStandard,
} = require('../utils/shippingPricing');

const {
  getRateMasterZone,
  calculateRateMaster,
} = require('../utils/rateMasterCalculator');
const {
  getPincodeZone,
  getPickupAndDeliveryZones,
} = require('../utils/shippingZone');

const {
  calculateCustomerCharges,
} = require('../utils/customerPricing');

const {
  calculateAssignedCustomerRate,
} = require('../utils/customerRateMaster');

const {
  checkServiceability: checkShadowfaxServiceability,
  getAvailableServices,
} = require('../integrations/shadowfax');

const {
  checkServiceability: checkDelhiveryServiceability,
  registerDelhiveryPickupLocation,
  createDelhiveryShipment,
  createDelhiveryHeavyShipment,
} = require('../integrations/delhivery');

const {
  checkServiceability: checkEkartServiceability,
  checkV3Serviceability,
  checkEkartLargeServiceability,
} = require('../integrations/ekart');

const router = express.Router();

function validateAdditionalShipments(shipments) {
  if (!Array.isArray(shipments)) {
    return {
      error: 'Invalid additional parcel list.',
      data: [],
    };
  }

  if (shipments.length > 20) {
    return {
      error: 'You can add a maximum of 20 additional parcels.',
      data: [],
    };
  }

  const normalized = [];

  for (let i = 0; i < shipments.length; i++) {
    const parcel = shipments[i];

    const weight = Number(parcel?.weight);
    const productValue = Number(parcel?.productValue);
    const quantity = Number(parcel?.quantity ?? 1);

    if (!Number.isFinite(weight) || weight < 0.5) {
      return {
        error: `Additional parcel ${i + 1}: minimum weight is 0.5 kg.`,
        data: [],
      };
    }

    if (!Number.isFinite(productValue) || productValue <= 0) {
      return {
        error: `Additional parcel ${i + 1}: enter a valid product value.`,
        data: [],
      };
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      return {
        error: `Additional parcel ${i + 1}: invalid quantity.`,
        data: [],
      };
    }

    normalized.push({
      ...parcel,
      weight,
      productValue,
      quantity,
    });
  }

  return {
    error: null,
    data: normalized,
  };
}
const VALID_MODES = ['AIR', 'SURFACE'];

const COURIERS = [
  'DELHIVERY',
  'SKYKING',
];
const ALLOWED_COURIERS = [
  ...COURIERS,
  'SHADOWFAX',
  'EKART',
];

function validPincode(pin) {
  return /^\d{6}$/.test(String(pin || '').trim());
}
// Check Delhivery live PIN-code serviceability.
async function getDelhiveryPinStatus(pincode) {
  const response = await checkDelhiveryServiceability(pincode);

  const postalCode = response?.delivery_codes
    ?.map((item) => item.postal_code)
    ?.find(
      (item) => String(item?.pin) === String(pincode)
    );

  if (!postalCode) {
    return { available: false };
  }

  const remarks = String(
    postalCode.remarks ?? postalCode.remark ?? ''
  ).trim();

  const available =
    remarks.toLowerCase() !== 'embargo';

  return {
    available,
    pickup: available && postalCode.pickup === 'Y',
    prepaid: postalCode.pre_paid === 'Y',
    cod: postalCode.cod === 'Y',
    repl: postalCode.repl === 'Y',
    cash: postalCode.cash === 'Y',
    district: postalCode.district || null,
    stateCode: postalCode.state_code || null,
    remarks,
  };
}

// Normalize courier names between blockage records and serviceability data.
function getBlockageCourierKey(courier) {
  return courier;
}

// Fetch all blockage records for the requested PIN codes.
async function getBlockedPincodes(pincodes) {
  return prisma.blockedPincode.findMany({
    where: {
      pincode: { in: pincodes },
    },
    select: {
      pincode: true,
      courierPartner: true,
      reason: true,
    },
  });
}

// Return only blockage records applicable to the selected courier.
function getCourierBlockages(blockedRecords, pincodes, courier) {
  const courierKey = getBlockageCourierKey(courier);

  return blockedRecords.filter((item) =>
    pincodes.includes(item.pincode) &&
    (
      item.courierPartner === 'ALL' ||
      item.courierPartner === courierKey
    )
  );
}

async function getPincodeLocations(pincodes) {
  const records = await prisma.courierPincodeServiceability.findMany({
    where: {
      pincode: { in: pincodes },
    },
    select: {
      pincode: true,
      district: true,
      stateCode: true,
    },
  });

  const locationMap = new Map();

  records.forEach((record) => {
    if (!locationMap.has(record.pincode)) {
      locationMap.set(record.pincode, {
        pincode: record.pincode,
        district: record.district,
        stateCode: record.stateCode,
      });
    }
  });

  return {
    pickupLocation: locationMap.get(pincodes[0]) || null,
    deliveryLocation: locationMap.get(pincodes[1]) || null,
  };
}

function getSkykingStatus(record) {
  return record?.serviceabilityStatus || 'Serviceable';
}

function isCourierPinUsable(record, courier) {
  if (!record) return false;

  if (courier === 'SKYKING') {
    return getSkykingStatus(record) !== 'No Service';
  }

  return true;
}

function isPartiallyServiceable(record, courier) {
  return (
    courier === 'SKYKING' &&
    getSkykingStatus(record) === 'Partially Serviceable'
  );
}

function hasShadowfaxTier(response, pin, tier) {
  if (!Array.isArray(response)) return false;

  const result = response.find(
    (item) => String(item.code) === String(pin)
  );

  return result?.services?.includes(tier) || false;
}

async function checkShadowfaxMode(
  pickupPincode,
  deliveryPincode,
  mode
) {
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
// =====================================================
// PUBLIC: Check PIN-code availability for all couriers
// =====================================================

router.post(
  '/couriers/check',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
  try {
    const pickupPincode = String(
      req.body.pickupPincode || ''
    ).trim();

    const deliveryPincode = String(
      req.body.deliveryPincode || ''
    ).trim();

    if (
      !validPincode(pickupPincode) ||
      !validPincode(deliveryPincode)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter valid six-digit pickup and delivery PIN codes.',
      });
    }

  
const assignment = await prisma.customerRateAssignment.findUnique({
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
      },
    },
    couriers: {
      select: {
        courierPartner: true,
      },
    },
  },
});

// No special Rate Master assignment:
// This is a normal customer.
if (!assignment) {
  // null means no special courier restriction.
} else {
  // An existing assignment must have a valid Rate Master.
  const rateMaster = assignment.rateMaster;
  const now = new Date();

  if (
    !rateMaster ||
    !rateMaster.isActive ||
    (rateMaster.effectiveFrom &&
      new Date(rateMaster.effectiveFrom) > now) ||
    (rateMaster.effectiveTo &&
      new Date(rateMaster.effectiveTo) < now)
  ) {
    return res.status(403).json({
      success: false,
      message: 'Your assigned Rate Master is inactive or outside its validity period. Please contact ShipNext Admin.',
    });
  }

  if (!assignment.couriers || assignment.couriers.length === 0) {
    return res.status(403).json({
      success: false,
      message: 'No courier companies have been assigned to your special Rate Master. Please contact ShipNext Admin.',
    });
  }
}

const assignedCouriers = assignment
  ? new Set(
      assignment.couriers.map(item =>
        String(item.courierPartner).trim().toUpperCase()
      )
    )
  : null;

    const { pickupLocation, deliveryLocation } =
      await getPincodeLocations([
        pickupPincode,
        deliveryPincode,
      ]);

    const blockedRecords = await getBlockedPincodes([
      pickupPincode,
      deliveryPincode,
    ]);

    const records = await prisma.courierPincodeServiceability.findMany({
  where: {
    courier: {
      in: ['SKYKING'],
    },
    pincode: {
      in: [pickupPincode, deliveryPincode],
    },
  },
});

    const recordMap = new Map(
      records.map((record) => [
        `${record.courier}:${record.pincode}`,
        record,
      ])
    );

    const courierResults = COURIERS
  .filter((courier) => courier !== 'DELHIVERY')
  .map((courier) => {
      const pickup = recordMap.get(
        `${courier}:${pickupPincode}`
      );

      const delivery = recordMap.get(
        `${courier}:${deliveryPincode}`
      );

      const pickupUsable = isCourierPinUsable(
        pickup,
        courier
      );

      const deliveryUsable = isCourierPinUsable(
        delivery,
        courier
      );

      const courierBlocked = getCourierBlockages(
        blockedRecords,
        [pickupPincode, deliveryPincode],
        courier
      );

      return {
        courier,

        serviceable:
          courierBlocked.length === 0 &&
          pickupUsable &&
          deliveryUsable,

        blocked: courierBlocked.length > 0,
        blockedPincodes: courierBlocked,

        partiallyServiceable:
          isPartiallyServiceable(pickup, courier) ||
          isPartiallyServiceable(delivery, courier),

        pickup: pickup
          ? {
              available: pickupUsable,
              serviceabilityStatus:
                courier === 'SKYKING'
                  ? getSkykingStatus(pickup)
                  : null,
              district: pickup.district,
              stateCode: pickup.stateCode,
              prepaid: pickup.prepaid,
              reversePickup: pickup.reversePickup,
              repl: pickup.repl,
              cod: pickup.cod,
              cash: pickup.cash,
            }
          : { available: false },

        delivery: delivery
          ? {
              available: deliveryUsable,
              serviceabilityStatus:
                courier === 'SKYKING'
                  ? getSkykingStatus(delivery)
                  : null,
              district: delivery.district,
              stateCode: delivery.stateCode,
              prepaid: delivery.prepaid,
              reversePickup: delivery.reversePickup,
              repl: delivery.repl,
              cod: delivery.cod,
              cash: delivery.cash,
            }
          : { available: false },
      };
    });

    // Shadowfax live serviceability
    
    // Shadowfax live serviceability
    try {
      const [pickupResponse, deliveryResponse] =
        await Promise.all([
          checkShadowfaxServiceability(
            pickupPincode,
            'seller_pickup'
          ),
          checkShadowfaxServiceability(
            deliveryPincode,
            'customer_delivery'
          ),
        ]);

      const surfacePickup = hasShadowfaxTier(
        pickupResponse,
        pickupPincode,
        'Surface_Mkt'
      );

      const surfaceDelivery = hasShadowfaxTier(
        deliveryResponse,
        deliveryPincode,
        'Surface'
      );

      const shadowfaxBlocked = getCourierBlockages(
        blockedRecords,
        [pickupPincode, deliveryPincode],
        'SHADOWFAX'
      );

      const surfaceAvailable =
        surfacePickup &&
        surfaceDelivery &&
        shadowfaxBlocked.length === 0;

      courierResults.push({
        courier: 'SHADOWFAX',
        serviceable: surfaceAvailable,
        blocked: shadowfaxBlocked.length > 0,
        blockedPincodes: shadowfaxBlocked,
        partiallyServiceable:
          surfacePickup || surfaceDelivery,

        pickup: {
          available: surfacePickup,
          surface: surfacePickup,
        },

        delivery: {
          available: surfaceDelivery,
          surface: surfaceDelivery,
        },
              availableModes: surfaceAvailable
  ? ['SURFACE']
  : [],

        checkStatus: 'COMPLETED',
      });

    } catch (error) {
      console.error(
        'Shadowfax serviceability error:',
        error.message
      );

      const shadowfaxBlocked = getCourierBlockages(
        blockedRecords,
        [pickupPincode, deliveryPincode],
        'SHADOWFAX'
      );

      courierResults.push({
        courier: 'SHADOWFAX',
        serviceable: false,
        blocked: shadowfaxBlocked.length > 0,
        blockedPincodes: shadowfaxBlocked,
        partiallyServiceable: false,
        pickup: { available: false },
        delivery: { available: false },
        availableModes: [],
        checkStatus: 'UNAVAILABLE',
      });
    }

// Delhivery live serviceability
try {
  const [pickupStatus, deliveryStatus] = await Promise.all([
    getDelhiveryPinStatus(pickupPincode),
    getDelhiveryPinStatus(deliveryPincode),
  ]);

  const delhiveryBlocked = getCourierBlockages(
    blockedRecords,
    [pickupPincode, deliveryPincode],
    'DELHIVERY'
  );

  const serviceable =
    pickupStatus.available &&
    deliveryStatus.available &&
    pickupStatus.pickup &&
    delhiveryBlocked.length === 0;

  courierResults.push({
    courier: 'DELHIVERY',
    serviceable,
    blocked: delhiveryBlocked.length > 0,
    blockedPincodes: delhiveryBlocked,
    partiallyServiceable:
      pickupStatus.available || deliveryStatus.available,

    pickup: pickupStatus,
    delivery: deliveryStatus,

    availableModes: serviceable
  ? ['SURFACE']
  : [],

    checkStatus: 'COMPLETED',
  });

} catch (error) {
  console.error('Delhivery serviceability error:', error.message);

  const delhiveryBlocked = getCourierBlockages(
    blockedRecords,
    [pickupPincode, deliveryPincode],
    'DELHIVERY'
  );

  courierResults.push({
    courier: 'DELHIVERY',
    serviceable: false,
    blocked: delhiveryBlocked.length > 0,
    blockedPincodes: delhiveryBlocked,
    partiallyServiceable: false,
    pickup: { available: false },
    delivery: { available: false },
    availableModes: [],
    checkStatus: 'UNAVAILABLE',
  });
}
// EKART V2 PIN SERVICEABILITY
try {
  const [pickupResponse, deliveryResponse] =
    await Promise.all([
      checkEkartServiceability(pickupPincode),
      checkEkartServiceability(deliveryPincode),
    ]);

  const pickupDetails = pickupResponse.details || {};
  const deliveryDetails = deliveryResponse.details || {};

  const pickupAvailable =
    pickupResponse.status === true &&
    pickupDetails.forward_pickup === true;

  const deliveryAvailable =
    deliveryResponse.status === true &&
    deliveryDetails.forward_drop === true;

  const ekartBlocked = getCourierBlockages(
    blockedRecords,
    [pickupPincode, deliveryPincode],
    'EKART'
  );

  courierResults.push({
    courier: 'EKART',

    // V2 confirms individual PINs, NOT the complete route.
    // Do not show Ekart as available until V3 verifies the route.
    serviceable: false,

    blocked: ekartBlocked.length > 0,
    blockedPincodes: ekartBlocked,

    partiallyServiceable:
      pickupAvailable || deliveryAvailable,

    pickup: {
      available: pickupAvailable,
      cod: pickupDetails.cod === true,
      city: pickupDetails.city,
      state: pickupDetails.state,
    },

    delivery: {
      available: deliveryAvailable,
      cod: deliveryDetails.cod === true,
      city: deliveryDetails.city,
      state: deliveryDetails.state,
    },

    availableModes: [],
    checkStatus: 'ROUTE_NOT_VERIFIED',
  });

} catch (error) {
  console.error('Ekart serviceability error:', error.message);

  const ekartBlocked = getCourierBlockages(
    blockedRecords,
    [pickupPincode, deliveryPincode],
    'EKART'
  );

  courierResults.push({
    courier: 'EKART',
    serviceable: false,
    blocked: ekartBlocked.length > 0,
    blockedPincodes: ekartBlocked,
    partiallyServiceable: false,
    pickup: { available: false },
    delivery: { available: false },
    availableModes: [],
    checkStatus: 'UNAVAILABLE',
  });
}
const visibleCourierResults = courierResults.filter((item) =>
  !assignedCouriers || assignedCouriers.has(item.courier)
);

    return res.json({
      success: true,
      pickupPincode,
      deliveryPincode,
     courierResults: visibleCourierResults,
      pickupLocation,
      deliveryLocation,
      message: 'Courier PIN-code check completed.',
    });
  } catch (error) {
    console.error('Courier PIN-code check error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to check courier PIN-code availability.',
    });
  }
});

// =====================================================
// PUBLIC: Check serviceability and available modes
// =====================================================

router.post('/check', async (req, res) => {
  try {
    const pickupPincode = String(
      req.body.pickupPincode || ''
    ).trim();

    const deliveryPincode = String(
      req.body.deliveryPincode || ''
    ).trim();

    if (
      !validPincode(pickupPincode) ||
      !validPincode(deliveryPincode)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Enter valid six-digit pickup and delivery PIN codes.',
      });
    }

    const { pickupLocation, deliveryLocation } =
      await getPincodeLocations([
        pickupPincode,
        deliveryPincode,
      ]);

    const blockedRecords = await getBlockedPincodes([
      pickupPincode,
      deliveryPincode,
    ]);

    const records = await prisma.courierPincodeServiceability.findMany({
      where: {
      courier: { in: ['SKYKING'] },
        pincode: { in: [pickupPincode, deliveryPincode] },
      },
    });

    const courierResults = ['SKYKING'].map((courier) => {
      const pickup = records.find(
        (item) =>
          item.courier === courier &&
          item.pincode === pickupPincode
      );

      const delivery = records.find(
        (item) =>
          item.courier === courier &&
          item.pincode === deliveryPincode
      );

      const pickupAvailable = isCourierPinUsable(
        pickup,
        courier
      );

      const deliveryAvailable = isCourierPinUsable(
        delivery,
        courier
      );

      const courierBlocked = getCourierBlockages(
        blockedRecords,
        [pickupPincode, deliveryPincode],
        courier
      );

      const surfaceServiceable =
        pickupAvailable && deliveryAvailable;

      // Air shipments are Skyking-only.
      // Skyking requires First Mile pickup and Last Mile delivery.
      const airServiceable =
        courier === 'SKYKING' &&
        surfaceServiceable &&
        pickup?.firstMile === true &&
        delivery?.lastMile === true;

      const availableModes = [];

      if (airServiceable) {
  availableModes.push('AIR');
}

if (surfaceServiceable) {
  availableModes.push('SURFACE');
}
      

      return {
        courier,
        serviceable: availableModes.length > 0,
        blocked: courierBlocked.length > 0,
        blockedPincodes: courierBlocked,
        availableModes,

      pickup: {
  available: pickupAvailable,
  firstMile: pickup?.firstMile ?? null,
  prepaid: pickup?.prepaid ?? false,
  reversePickup: pickup?.reversePickup ?? false,
  repl: pickup?.repl ?? false,
  cod: pickup?.cod ?? false,
  cash: pickup?.cash ?? false,
  district: pickup?.district ?? null,
  stateCode: pickup?.stateCode ?? null,
},

delivery: {
  available: deliveryAvailable,
  lastMile: delivery?.lastMile ?? null,
  prepaid: delivery?.prepaid ?? false,
  reversePickup: delivery?.reversePickup ?? false,
  repl: delivery?.repl ?? false,
  cod: delivery?.cod ?? false,
  cash: delivery?.cash ?? false,
  district: delivery?.district ?? null,
  stateCode: delivery?.stateCode ?? null,
},
      };
    });

    // Shadowfax live serviceability
   try {
  const [pickupResponse, deliveryResponse] = await Promise.all([
    checkShadowfaxServiceability(pickupPincode, 'seller_pickup'),
    checkShadowfaxServiceability(deliveryPincode, 'customer_delivery'),
  ]);

  const pickupAvailable = hasShadowfaxTier(
    pickupResponse,
    pickupPincode,
    'Surface_Mkt'
  );

  const deliveryAvailable = hasShadowfaxTier(
    deliveryResponse,
    deliveryPincode,
    'Surface'
  );

  const surfaceAvailable = pickupAvailable && deliveryAvailable;

const shadowfaxBlocked = getCourierBlockages(
  blockedRecords,
  [pickupPincode, deliveryPincode],
  'SHADOWFAX'
);

  const shadowfaxModes = [];

  if (surfaceAvailable && shadowfaxBlocked.length === 0) {
    shadowfaxModes.push('SURFACE');
  }

  courierResults.push({
    courier: 'SHADOWFAX',
    serviceable: shadowfaxModes.length > 0,
    blocked: shadowfaxBlocked.length > 0,
    blockedPincodes: shadowfaxBlocked,
    partiallyServiceable: pickupAvailable || deliveryAvailable,
    pickup: {
      available: pickupAvailable,
    },
    delivery: {
      available: deliveryAvailable,
    },
    availableModes: shadowfaxModes,
    checkStatus: 'COMPLETED',
  });
}

    catch (error) {
      console.error(
        'Shadowfax serviceability error:',
        error.message
      );

      const shadowfaxBlocked = getCourierBlockages(
        blockedRecords,
        [pickupPincode, deliveryPincode],
        'SHADOWFAX'
      );

      courierResults.push({
        courier: 'SHADOWFAX',
        serviceable: false,
        blocked: shadowfaxBlocked.length > 0,
        blockedPincodes: shadowfaxBlocked,
        availableModes: [],
        pickup: { available: false },
        delivery: { available: false },
        checkStatus: 'UNAVAILABLE',
      });
    }
// Delhivery live serviceability
try {
  const [pickupStatus, deliveryStatus] = await Promise.all([
    getDelhiveryPinStatus(pickupPincode),
    getDelhiveryPinStatus(deliveryPincode),
  ]);

  const delhiveryBlocked = getCourierBlockages(
    blockedRecords,
    [pickupPincode, deliveryPincode],
    'DELHIVERY'
  );

  const surfaceAvailable =
    pickupStatus.available &&
    deliveryStatus.available &&
    pickupStatus.pickup;

  const delhiveryModes = [];

  if (surfaceAvailable && delhiveryBlocked.length === 0) {
   delhiveryModes.push('SURFACE');
  }

  courierResults.push({
    courier: 'DELHIVERY',
    serviceable: delhiveryModes.length > 0,
    blocked: delhiveryBlocked.length > 0,
    blockedPincodes: delhiveryBlocked,
    partiallyServiceable:
      pickupStatus.available || deliveryStatus.available,

    pickup: pickupStatus,
    delivery: deliveryStatus,

    availableModes: delhiveryModes,
    checkStatus: 'COMPLETED',
  });

} catch (error) {
  console.error('Delhivery serviceability error:', error.message);

  const delhiveryBlocked = getCourierBlockages(
    blockedRecords,
    [pickupPincode, deliveryPincode],
    'DELHIVERY'
  );

  courierResults.push({
    courier: 'DELHIVERY',
    serviceable: false,
    blocked: delhiveryBlocked.length > 0,
    blockedPincodes: delhiveryBlocked,
    partiallyServiceable: false,
    pickup: { available: false },
    delivery: { available: false },
    availableModes: [],
    checkStatus: 'UNAVAILABLE',
  });
}
    const serviceableCouriers = courierResults.filter(
      (item) => item.serviceable
    );

    const availableModes = [
      ...new Set(
        courierResults.flatMap(
          (item) => item.availableModes || []
        )
      ),
    ];

    return res.json({
      success: true,
      serviceable: serviceableCouriers.length > 0,
      pickupPincode,
      deliveryPincode,
      availableModes,
      courierResults,
      pickupLocation,
      deliveryLocation,
      message: 'Courier serviceability check completed.',
    });

  } catch (error) {
    console.error('Serviceability check error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to check serviceability.',
    });
  }
});

// =====================================================
// PUBLIC: Calculate shipping charge for selected courier
// =====================================================

router.post(
  '/quote',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
  try {
    const pickupPincode = String(
      req.body.pickupPincode || ''
    ).trim();

    const deliveryPincode = String(
      req.body.deliveryPincode || ''
    ).trim();

    const { weight, mode } = req.body;

    const courier = String(
      req.body.courier || ''
    ).toUpperCase();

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

    if (!ALLOWED_COURIERS.includes(courier)) {
      return res.status(400).json({
        success: false,
        message: 'Select a valid courier partner.',
      });
    }

    if (
      !Number.isFinite(Number(weight)) ||
      Number(weight) < 0.5
    ) {
      return res.status(400).json({
        success: false,
        message: 'Minimum shipment weight is 500 grams.',
      });
    }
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
  !Number.isFinite(shipmentValue) ||
  shipmentValue <= 0
) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a valid shipment value.',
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
// Check whether this customer has an individually assigned Rate Master.
const customerAssignment =
  await prisma.customerRateAssignment.findUnique({
    where: { customerId: req.user.userId },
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

// Special customers can use only their Admin-assigned couriers.
if (customerAssignment) {
  const assignedCouriers =
    customerAssignment.couriers.map(
      (item) => item.courierPartner
    );

  if (!assignedCouriers.includes(courier)) {
    return res.status(403).json({
      success: false,
      unavailable: true,
      message: 'This courier partner is not assigned to your account.',
    });
  }
}
// =====================================================
// EKART: LIVE V3 SHIPPING QUOTE
// =====================================================
if (courier === 'EKART') {
  if (mode !== 'SURFACE') {
    return res.status(400).json({
      success: false,
      message: 'Ekart currently supports Surface shipments only.',
    });
  }

  const length = Number(req.body.length);
  const width = Number(req.body.width);
  const height = Number(req.body.height);
  const shipmentValue = Number(req.body.shipmentValue);
  const paymentMode = String(
    req.body.paymentMode || 'PREPAID'
  ).toUpperCase();
  const codAmount = Number(req.body.codAmount || 0);

  if (
    !Number.isFinite(length) || length <= 0 ||
    !Number.isFinite(width) || width <= 0 ||
    !Number.isFinite(height) || height <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter valid parcel length, width and height.',
    });
  }

  if (
    !Number.isFinite(shipmentValue) ||
    shipmentValue <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid shipment value.',
    });
  }

  if (!['PREPAID', 'COD'].includes(paymentMode)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid payment mode.',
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
  // Ekart pickup is from the registered ShipNext warehouse.
  const ekartPickupPincode = '395010';

  const blockedRecords = await getBlockedPincodes([
    ekartPickupPincode,
    deliveryPincode,
  ]);

  const courierBlocked = getCourierBlockages(
    blockedRecords,
    [ekartPickupPincode, deliveryPincode],
    'EKART'
  );

  if (courierBlocked.length > 0) {
    return res.status(400).json({
      success: false,
      blocked: true,
      message: 'Ekart service is blocked for this route.',
      blockedPincodes: courierBlocked,
    });
  }

  const ekartResult = await checkV3Serviceability({
    pickupPincode: ekartPickupPincode,
    dropPincode: deliveryPincode,
    length,
    width,
    height,
    weight: Number(weight),
    paymentMode,
    invoiceAmount: shipmentValue,
    codAmount: paymentMode === 'COD' ? codAmount : 0,
     serviceType: 'SURFACE',
  });

  console.log(
    'EKART QUOTE RESPONSE:',
    JSON.stringify(ekartResult, null, 2)
  );

  const partners = Array.isArray(ekartResult)
    ? ekartResult
    : Array.isArray(ekartResult?.data)
      ? ekartResult.data
      : [];

  const validQuotes = partners
    .map((partner) => ({
      partner,
      total: Number(
        partner?.forwardDeliveredCharges
          ?.totalForwardDeliveredEstimate
      ),
    }))
    .filter(
      (quote) =>
        Number.isFinite(quote.total) &&
        quote.total >= 0
    )
    .sort((a, b) => a.total - b.total);

  if (validQuotes.length === 0) {
    return res.status(404).json({
      success: false,
      unavailable: true,
      message: 'Ekart has no available service for this route and parcel.',
    });
  }
// Get the new A–E delivery zone.
const deliveryZone = await getPincodeZone(deliveryPincode);

if (!deliveryZone) {
  return res.status(404).json({
    success: false,
    unavailable: true,
    message: 'Unable to determine the delivery rate zone.',
  });
}
let shippingCharge;
let pricingBasis = 'NEW_PRICING';

if (customerAssignment) {
  const assignedRate = await calculateAssignedCustomerRate({
    db: prisma,
    customerId: req.user.userId,
    weightGrams: Math.round(Number(weight) * 1000),
    deliveryZone,
  });

  shippingCharge = assignedRate.shippingCharge;
  pricingBasis = assignedRate.pricingBasis;
} else {
  const rateResult = calculateCourierRate({
    courier: 'EKART',
    weight: Number(weight),
    deliveryZone,
    shipmentType: req.body.shipmentType || 'NON_DOCUMENT',
    mode,
  });

  if (rateResult == null) {
    return res.status(400).json({
      success: false,
      unavailable: true,
      message: 'No applicable Ekart rate card is available for this weight.',
    });
  }

  shippingCharge =
    typeof rateResult === 'number'
      ? rateResult
      : Number(rateResult.total ?? rateResult.shippingCharge);
}

const selectedQuote = validQuotes[0];
const rateMasterDetails = customerAssignment?.rateMaster
  ? {
      pricingBasis,
      rateMasterName: customerAssignment.rateMaster.name,
      slabCalculationMethod:
        customerAssignment.rateMaster.slabCalculationMethod,
    }
  : {
      pricingBasis: 'NEW_PRICING',
      rateMasterName: null,
      slabCalculationMethod: null,
    };

return res.json({
  success: true,
  courier: 'EKART',
  mode,
  weight: Number(weight),
 total: shippingCharge,
base: shippingCharge,
additionalSlabs: 0,
additionalCharge: 0,
...rateMasterDetails,
rateZone: deliveryZone,
  tat: selectedQuote.partner?.tat || null,
  message: 'Ekart shipping charge calculated successfully.',
});
}
    // Check global and courier-specific blockage.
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
        message: `Service is blocked for ${courier} on one or both PIN codes.`,
        blockedPincodes: courierBlocked,
      });
    }

   
const isAirMode = mode === 'AIR';

// Skyking is the only supported Air courier.
if (isAirMode && courier !== 'SKYKING') {
  return res.status(400).json({
    success: false,
    message: 'Air shipments are currently available only through Skyking.',
  });
}

// Delhivery and Shadowfax are Surface-only.
if (
  (courier === 'DELHIVERY' || courier === 'SHADOWFAX') &&
  isAirMode
) {
  return res.status(400).json({
    success: false,
    message: `${courier} Air service is not currently enabled.`,
  });
}


  
const locationRecords =
  await prisma.courierPincodeServiceability.findMany({
    where: {
      courier: { in: COURIERS },
      pincode: {
        in: [pickupPincode, deliveryPincode],
      },
    },
  });

  
let zonePickup;
let zoneDelivery;

if (courier === 'SHADOWFAX') {
  const [
    pickupResponse,
    deliveryResponse,
  ] = await Promise.all([
    checkShadowfaxServiceability(
      pickupPincode,
      'seller_pickup'
    ),
    checkShadowfaxServiceability(
      deliveryPincode,
      'customer_delivery'
    ),
  ]);

  const pickupAvailable = hasShadowfaxTier(
    pickupResponse,
    pickupPincode,
    'Surface_Mkt'
  );

  const deliveryAvailable = hasShadowfaxTier(
    deliveryResponse,
    deliveryPincode,
    'Surface'
  );

  if (!pickupAvailable || !deliveryAvailable) {
    return res.status(404).json({
      success: false,
      message: 'Shadowfax Surface service is not available for this PIN combination.',
    });
  }

  // Use existing PIN location data to determine the ShipNext zone.
  const zoneCourier = COURIERS.find((name) => {
    const pickup = locationRecords.find(
      (item) =>
        item.courier === name &&
        item.pincode === pickupPincode
    );

    const delivery = locationRecords.find(
      (item) =>
        item.courier === name &&
        item.pincode === deliveryPincode
    );

    return pickup && delivery;
  });

  if (!zoneCourier) {
    return res.status(404).json({
      success: false,
      message: 'Unable to determine the shipping zone for this route.',
    });
  }

  zonePickup = locationRecords.find(
    (item) =>
      item.courier === zoneCourier &&
      item.pincode === pickupPincode
  );

  zoneDelivery = locationRecords.find(
    (item) =>
      item.courier === zoneCourier &&
      item.pincode === deliveryPincode
  );

} else {
  // Skyking, Delhivery  use their own PIN records.
  zonePickup = locationRecords.find(
    (item) =>
      item.courier === courier &&
      item.pincode === pickupPincode
  );

  zoneDelivery = locationRecords.find(
    (item) =>
      item.courier === courier &&
      item.pincode === deliveryPincode
  );

  if (
    !isCourierPinUsable(zonePickup, courier) ||
    !isCourierPinUsable(zoneDelivery, courier)
  ) {
    return res.status(404).json({
      success: false,
      message: `${courier} does not serve both PIN codes.`,
    });
  }

  // Skyking Air requires First Mile pickup and Last Mile delivery.
  if (
    courier === 'SKYKING' &&
    isAirMode &&
    (
      zonePickup?.firstMile !== true ||
      zoneDelivery?.lastMile !== true
    )
  ) {
    return res.status(404).json({
      success: false,
      message: 'Skyking Air requires First Mile pickup and Last Mile delivery serviceability.',
    });
  }

  // Verify Delhivery PIN codes using its live API.
  if (courier === 'DELHIVERY') {
    const [pickupStatus, deliveryStatus] = await Promise.all([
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
        message: 'Delhivery does not support pickup and delivery for this PIN combination.',
      });
    }
  }
}

const parcelWeight = Number(weight);

try {
  // Resolve the new A–E zones from the PIN-code master.
  const {
    pickupZone,
    deliveryZone,
  } = await getPickupAndDeliveryZones(
    pickupPincode,
    deliveryPincode
  );

  if (!pickupZone || !deliveryZone) {
    return res.status(404).json({
      success: false,
      courier,
      unavailable: true,
      message: 'Unable to determine the new shipping zones for this route.',
    });
  }

  // Calculate using the selected courier's own rate card.
  let shippingCharge;
let pricingBasis = 'NEW_PRICING';

if (customerAssignment) {
  // Use the customer's individually assigned Rate Master.
  const assignedRate = await calculateAssignedCustomerRate({
    db: prisma,
    customerId: req.user.userId,
    weightGrams: Math.round(parcelWeight * 1000),
    deliveryZone,
  });

  shippingCharge = assignedRate.shippingCharge;
  pricingBasis = assignedRate.pricingBasis;
} else {
  // Normal customers continue using the existing courier rate cards.
  const rateResult = calculateCourierRate({
    courier,
    weight: parcelWeight,
    pickupZone,
    deliveryZone,
    shipmentType: req.body.shipmentType || 'NON_DOCUMENT',
    mode,
    length: Number(req.body.length),
    breadth: Number(req.body.width || req.body.breadth),
    height: Number(req.body.height),
  });

  if (rateResult == null) {
    return res.status(400).json({
      success: false,
      courier,
      unavailable: true,
      message: 'No applicable rate card is available for this courier and shipment weight.',
    });
  }

  shippingCharge =
    typeof rateResult === 'number'
      ? rateResult
      : Number(
          rateResult.total ?? rateResult.shippingCharge
        );
}
 

  if (!Number.isFinite(shippingCharge) || shippingCharge <= 0) {
    return res.status(400).json({
      success: false,
      courier,
      unavailable: true,
      message: 'Unable to calculate a valid shipping charge.',
    });
  }
const rateMasterDetails = customerAssignment?.rateMaster
  ? {
      pricingBasis,
      rateMasterName: customerAssignment.rateMaster.name,
      slabCalculationMethod:
        customerAssignment.rateMaster.slabCalculationMethod,
    }
  : {
      pricingBasis: 'NEW_PRICING',
      rateMasterName: null,
      slabCalculationMethod: null,
    };
const customerCharges = calculateCustomerCharges({
  shippingCharge,
  paymentMode,
  codAmount,
  courier,
});
console.log('COD GST DEBUG:', {
  courier,
  paymentMode,
  shippingCharge,
  codAmount,
  customerCharges,
});

return res.json({
  success: true,
  courier,
  mode,
  weight: parcelWeight,

  base: customerCharges.shippingCharge,
  shippingCharge: customerCharges.shippingCharge,
  total: customerCharges.totalPayable,
  ...customerCharges,

  additionalSlabs: 0,
  additionalCharge: 0,

  pickupZone,
  deliveryZone,

  ...rateMasterDetails,

  message: 'Shipping charge calculated successfully.',
});

} catch (error) {
  console.error('New courier pricing error:', error);

  return res.status(400).json({
    success: false,
    courier,
    unavailable: true,
    message: error.message || 'Unable to calculate shipping charge.',
  });
}
  } catch (error) {
    console.error('Shipping quote error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to calculate shipping charge.',
    });
  }
});

// =====================================================
// CUSTOMER-SPECIFIC SHIPPING QUOTE — NO DRAFT REQUIRED
// =====================================================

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

      const mode = req.body.mode;

      const courier = String(
  req.body.courier || ''
).toUpperCase();

const paymentMode = String(
  req.body.paymentMode || ''
).toUpperCase();

const codAmount = Number(req.body.codAmount || 0);

const weightKg = Number(req.body.weight);

      // Validate PIN codes
      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Enter valid six-digit PIN codes.',
        });
      }

      // Validate mode
      if (!VALID_MODES.includes(mode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid shipping mode.',
        });
      }
      

      // This endpoint handles the existing Delhivery
      // and Skyking quote flow.
    if (!ALLOWED_COURIERS.includes(courier)) {
  return res.status(400).json({
    success: false,
    message: 'Select a valid courier company.',
  });
}

// Validate payment mode.
if (!['PREPAID', 'COD'].includes(paymentMode)) {
  return res.status(400).json({
    success: false,
    message: 'Please select a valid payment mode.',
  });
}

// Skyking supports prepaid only.
if (courier === 'SKYKING' && paymentMode === 'COD') {
  return res.status(400).json({
    success: false,
    message: 'Skyking shipments are available only with Prepaid payment.',
  });
}

// Validate COD amount.
if (
  paymentMode === 'COD' &&
  (!Number.isFinite(codAmount) || codAmount <= 0)
) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a valid COD amount.',
  });
}
      // Validate weight
      if (
        !Number.isFinite(weightKg) ||
        weightKg < 0.5
      ) {
        return res.status(400).json({
          success: false,
          message: 'Minimum shipment weight is 500 grams.',
        });
      }
      // Validate and prepare additional parcels.
const additionalValidation = validateAdditionalShipments(
  req.body.additionalShipments || []
);

if (additionalValidation.error) {
  return res.status(400).json({
    success: false,
    message: additionalValidation.error,
  });
}

// Main parcel + additional parcels.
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

      const isAirMode = mode === 'AIR';

      // Skyking is the only Air courier.
      if (isAirMode && courier !== 'SKYKING') {
        return res.status(400).json({
          success: false,
          message: 'Air shipments are available only through Skyking.',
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
// Verify courier PIN coverage.
let pickup;
let delivery;

if (courier === 'SHADOWFAX') {
  // Check Shadowfax using its live serviceability API.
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
  // Other couriers continue using local PIN records.
  const locationRecords =
    await prisma.courierPincodeServiceability.findMany({
      where: {
        courier,
        pincode: {
          in: [pickupPincode, deliveryPincode],
        },
      },
    });

  pickup = locationRecords.find(
    item => item.pincode === pickupPincode
  );

  delivery = locationRecords.find(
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
      // Verify Delhivery PIN codes using its live API.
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

      // Resolve existing A-E shipping zones.
      const {
        pickupZone,
        deliveryZone,
      } = await getPickupAndDeliveryZones(
        pickupPincode,
        deliveryPincode
      );

      if (!pickupZone || !deliveryZone) {
        return res.status(404).json({
          success: false,
          message: 'Unable to determine the shipping zones.',
        });
      }
// ================================================
// VERIFY COURIER ASSIGNMENT AND LOAD RATE MASTER
// ================================================

// ================================================
// VERIFY COURIER ASSIGNMENT AND LOAD RATE MASTER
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
        },
      },
    },
  });

// Normal customers have no special Rate Master.
// They continue to the existing normal pricing calculation.
if (!customerRateAssignment) {

  // ================================================
  // APPLY EXISTING NORMAL BOOKING PAGE PRICING
  // ================================================

  const shipmentType = String(
    req.body.shipmentType || 'NON_DOCUMENT'
  ).trim().toUpperCase();

  const length = Number(req.body.length || 0);
  const breadth = Number(req.body.breadth || 0);
  const height = Number(req.body.height || 0);

  // Use the existing normal courier pricing engine.
 

  // Calculate normal courier pricing for every parcel.
  let shippingCharge = 0;
  const parcelCharges = [];

  for (let i = 0; i < parcels.length; i++) {
    const parcel = parcels[i];

    const rateResult = calculateCourierRate({
      courier,
      weight: Number(parcel.weight),
      zone: deliveryZone,
      pickupZone,
      deliveryZone,
      shipmentType: parcel.shipmentType || 'NON_DOCUMENT',
      mode,

      // Dimensions are currently collected only for the main parcel.
      length: i === 0 ? length : 0,
      breadth: i === 0 ? breadth : 0,
      height: i === 0 ? height : 0,
    });

    const parcelShippingCharge =
      typeof rateResult === 'number'
        ? rateResult
        : Number(
            rateResult?.total ??
            rateResult?.shippingCharge ??
            0
          );

    if (
      !Number.isFinite(parcelShippingCharge) ||
      parcelShippingCharge <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: `Unable to calculate a valid shipping rate for parcel ${i + 1}.`,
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
  const customerCharges = calculateCustomerCharges({
  shippingCharge,
  paymentMode,
  codAmount,
  courier,

  riskParcels: parcels.map(parcel => ({
    riskType: parcel.riskType,
    productValue: Number(parcel.productValue || 0),
  })),
});

return res.json({
  success: true,
  courier,
  mode,
  weight: weightKg,
  total: customerCharges.totalPayable,
  base: customerCharges.shippingCharge,
  ...customerCharges,
  parcelCharges,
  pricingBasis: 'NORMAL_RATE',
  pickupZone,
  deliveryZone,
  message: 'Shipping charges calculated successfully.',
});

} else {
  const assignedCouriers = new Set(
    customerRateAssignment.couriers.map(item =>
      String(item.courierPartner).trim().toUpperCase()
    )
  );

  if (assignedCouriers.size === 0) {
    return res.status(403).json({
      success: false,
      message: 'No courier companies have been assigned to your special Rate Master. Please contact ShipNext Admin.',
    });
  }

  if (!assignedCouriers.has(courier)) {
    return res.status(403).json({
      success: false,
      message: 'This courier company is not assigned to your account.',
    });
  }

  // ================================================
  // APPLY ASSIGNED CUSTOMER RATE MASTER
  // ================================================

  const rateMaster = customerRateAssignment.rateMaster;
  const now = new Date();

  if (
    !rateMaster ||
    !rateMaster.isActive ||
    (rateMaster.effectiveFrom &&
      new Date(rateMaster.effectiveFrom) > now) ||
    (rateMaster.effectiveTo &&
      new Date(rateMaster.effectiveTo) < now)
  ) {
    return res.status(409).json({
      success: false,
      message: 'Your assigned Rate Master is inactive or expired. Please contact ShipNext Admin.',
    });
  }

  const weightGrams = weightKg * 1000;

  const applicableSlab = rateMaster.slabs.find(
    slab =>
      weightGrams > Number(slab.startsAfterWeightGrams) &&
      weightGrams <= Number(slab.endsAtWeightGrams)
  );

  if (!applicableSlab) {
    return res.status(400).json({
      success: false,
      message: 'No matching weight slab exists in your assigned Rate Master.',
    });
  }

  const applicableZoneRate =
    applicableSlab.zoneRates.find(
      item => item.zone === deliveryZone
    );

  if (!applicableZoneRate) {
    return res.status(400).json({
      success: false,
      message: `No rate is configured for delivery Zone ${deliveryZone}.`,
    });
  }

  let shippingCharge = 0;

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

      shippingCharge += Number(zoneRate.rate);
    }
  } else {
    shippingCharge = Number(applicableZoneRate.rate);
  }

  if (
    !Number.isFinite(shippingCharge) ||
    shippingCharge <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'The assigned Rate Master has an invalid shipping rate.',
    });
  }

  const customerCharges = calculateCustomerCharges({
    shippingCharge,
    paymentMode,
    codAmount,
    courier,
  });

  return res.json({
    success: true,
    courier,
    mode,
    weight: weightKg,
    total: customerCharges.totalPayable,
    base: customerCharges.shippingCharge,
    ...customerCharges,
    additionalSlabs: 0,
    additionalCharge: 0,
    pricingBasis: 'RATE_MASTER',
    rateMasterName: rateMaster.name,
    deliveryZone,
    slabCalculationMethod:
      rateMaster.slabCalculationMethod,
    message: 'Your assigned shipping rate was calculated successfully.',
  });
}


     
    } catch (error) {
      console.error(
        'Customer shipping quote error:',
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          'Unable to calculate shipping charges.',
      });
    }
  }
);

// EKART: Verify complete PIN-to-PIN route
router.post(
  '/ekart/verify-route',
  authenticateToken,
  authorizeRole('CUSTOMER'),
  async (req, res) => {
    try {
      const {
        pickupPincode,
        deliveryPincode,
        length,
        width,
        height,
        weight,
        paymentMode,
        productValue,
        codAmount,
        mode,
      } = req.body;

      const weightKg = Number(weight);

      // Validate weight
      if (!Number.isFinite(weightKg) || weightKg <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid shipment weight.',
        });
      }

      // Select account based on weight
      const accountType = weightKg <= 5 ? 'B2C' : 'B2B';

      // Validate PIN codes
      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Valid pickup and delivery PIN codes are required.',
        });
      }

      // Ekart supports Surface only
      if (mode !== 'SURFACE') {
        return res.status(400).json({
          success: false,
          message: 'Ekart supports Surface shipments only.',
        });
      }

      // Validate assigned Rate Master
      const assignment =
        await prisma.customerRateAssignment.findUnique({
          where: {
            customerId: req.user.userId,
          },
          include: {
            rateMaster: {
              select: {
                isActive: true,
                effectiveFrom: true,
                effectiveTo: true,
              },
            },
            couriers: {
              select: {
                courierPartner: true,
              },
            },
          },
        });

      const assignedCouriers = assignment
        ? new Set(
            assignment.couriers.map((item) =>
              String(item.courierPartner)
                .trim()
                .toUpperCase()
            )
          )
        : null;

      if (assignment) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const rateMaster = assignment.rateMaster;

        if (
          !rateMaster ||
          !rateMaster.isActive ||
          (rateMaster.effectiveFrom &&
            new Date(rateMaster.effectiveFrom) > today) ||
          (rateMaster.effectiveTo &&
            new Date(rateMaster.effectiveTo) < today)
        ) {
          return res.status(403).json({
            success: false,
            message:
              'Your assigned Rate Master is inactive or expired. Please contact ShipNext Admin.',
          });
        }

        if (assignedCouriers.size === 0) {
          return res.status(403).json({
            success: false,
            message:
              'No courier companies have been assigned to your special Rate Master. Please contact ShipNext Admin.',
          });
        }

        if (!assignedCouriers.has('EKART')) {
          return res.status(403).json({
            success: false,
            message:
              'Ekart is not assigned to your special Rate Master.',
          });
        }
      }

      let serviceable = false;
      let serviceabilityDetails = null;

      if (weightKg <= 5) {
        // B2C: Route-specific V3 serviceability
        const result = await checkV3Serviceability({
          pickupPincode,
          dropPincode: deliveryPincode,
          length,
          width,
          height,
          weight: weightKg,
          paymentMode,
          invoiceAmount: productValue,
          codAmount,
          serviceType: 'SURFACE',
          accountType: 'B2C',
        });

        console.log(
          'EKART B2C V3 ROUTE RESPONSE:',
          JSON.stringify(result, null, 2)
        );

        const partners = Array.isArray(result)
          ? result
          : Array.isArray(result?.data)
            ? result.data
            : [];

        serviceable = partners.length > 0;

        serviceabilityDetails = {
          accountType: 'B2C',
          availablePartners: partners.length,
        };
      } else {
        // B2B: LARGE pincode dataset serviceability
        const result = await checkEkartLargeServiceability({
          pickupPincode,
          dropPincode: deliveryPincode,
          paymentMode: String(paymentMode || 'PREPAID')
            .trim()
            .toUpperCase(),
        });

        console.log('EKART B2B LARGE ROUTE RESPONSE:', result);

        serviceable = result.serviceable === true;

        serviceabilityDetails = {
          accountType: 'B2B',
          pickupServiceable: result.pickupServiceable,
          deliveryServiceable: result.deliveryServiceable,
        };
      }

      if (!serviceable) {
        return res.status(422).json({
          success: false,
          serviceable: false,
          message:
            `Ekart ${accountType} is not serviceable for this PIN-to-PIN route.`,
          ...serviceabilityDetails,
        });
      }

      return res.json({
        success: true,
        serviceable: true,
        accountType,
        message: 'Ekart route verified successfully.',
        ...serviceabilityDetails,
      });
    } catch (error) {
      console.error('Ekart route verification error:', error);

      return res.status(400).json({
        success: false,
        serviceable: false,
        message:
          error.message || 'Ekart route verification failed.',
      });
    }
  }
);

// =====================================================
// ADMIN: Add one shipping mode to a PIN-to-PIN route
// =====================================================

router.post(
  '/admin/routes',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const {
        pickupPincode,
        deliveryPincode,
        mode,
        priority = 1,
        isActive = true,
      } = req.body;

      if (
        !validPincode(pickupPincode) ||
        !validPincode(deliveryPincode)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Both PIN codes must contain six digits.',
        });
      }

      if (!VALID_MODES.includes(mode)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid shipping mode.',
        });
      }

      if (
        !Number.isInteger(priority) ||
        priority < 1 ||
        typeof isActive !== 'boolean'
      ) {
        return res.status(400).json({
          success: false,
          message: 'Priority must be a positive integer and isActive must be boolean.',
        });
      }

      const route = await prisma.serviceabilityMode.create({
        data: {
          pickupPincode,
          deliveryPincode,
          mode,
          priority,
          isActive,
        },
      });

      return res.status(201).json({
        success: true,
        message: 'Shipping mode added to route.',
        route,
      });

    } catch (error) {
      if (error.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'This shipping mode is already configured for this route.',
        });
      }

      console.error('Create serviceability route error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to add shipping mode.',
      });
    }
  }
);

// =====================================================
// ADMIN: Update priority or activate/deactivate a mode
// =====================================================

router.patch(
  '/admin/routes/:id',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      const { priority, isActive } = req.body;

      if (
        priority === undefined &&
        isActive === undefined
      ) {
        return res.status(400).json({
          success: false,
          message: 'Provide priority or isActive to update.',
        });
      }

      if (
        priority !== undefined &&
        (!Number.isInteger(priority) || priority < 1)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Priority must be a positive integer.',
        });
      }

      if (
        isActive !== undefined &&
        typeof isActive !== 'boolean'
      ) {
        return res.status(400).json({
          success: false,
          message: 'isActive must be true or false.',
        });
      }

      const route = await prisma.serviceabilityMode.update({
        where: { id: req.params.id },
        data: {
          ...(priority !== undefined && { priority }),
          ...(isActive !== undefined && { isActive }),
        },
      });

      return res.json({
        success: true,
        message: 'Serviceability route updated.',
        route,
      });

    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({
          success: false,
          message: 'Serviceability route not found.',
        });
      }

      console.error('Update serviceability route error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to update route.',
      });
    }
  }
);

// =====================================================
// ADMIN: Delete a configured shipping mode
// =====================================================

router.delete(
  '/admin/routes/:id',
  authenticateToken,
  authorizeRole('ADMIN'),
  async (req, res) => {
    try {
      await prisma.serviceabilityMode.delete({
        where: { id: req.params.id },
      });

      return res.json({
        success: true,
        message: 'Shipping mode removed from route.',
      });

    } catch (error) {
      if (error.code === 'P2025') {
        return res.status(404).json({
          success: false,
          message: 'Serviceability route not found.',
        });
      }

      console.error('Delete serviceability route error:', error);

      return res.status(500).json({
        success: false,
        message: 'Unable to delete route.',
      });
    }
  }
);


router.post(
  '/public-quote',
  async (req, res) => {
  try {
    const pickupPincode = String(
      req.body.pickupPincode || ''
    ).trim();

    const deliveryPincode = String(
      req.body.deliveryPincode || ''
    ).trim();

    const { weight, mode } = req.body;

    const courier = String(
      req.body.courier || ''
    ).toUpperCase();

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

    if (!ALLOWED_COURIERS.includes(courier)) {
      return res.status(400).json({
        success: false,
        message: 'Select a valid courier partner.',
      });
    }

    if (
      !Number.isFinite(Number(weight)) ||
      Number(weight) < 0.5
    ) {
      return res.status(400).json({
        success: false,
        message: 'Minimum shipment weight is 500 grams.',
      });
    }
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
  !Number.isFinite(shipmentValue) ||
  shipmentValue <= 0
) {
  return res.status(400).json({
    success: false,
    message: 'Please enter a valid shipment value.',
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
// Check whether this customer has an individually assigned Rate Master.

// =====================================================
// EKART: LIVE V3 SHIPPING QUOTE
// =====================================================
if (courier === 'EKART') {
  if (mode !== 'SURFACE') {
    return res.status(400).json({
      success: false,
      message: 'Ekart currently supports Surface shipments only.',
    });
  }

  const length = Number(req.body.length);
  const width = Number(req.body.width);
  const height = Number(req.body.height);
  const shipmentValue = Number(req.body.shipmentValue);
  const paymentMode = String(
    req.body.paymentMode || 'PREPAID'
  ).toUpperCase();
  const codAmount = Number(req.body.codAmount || 0);

  if (
    !Number.isFinite(length) || length <= 0 ||
    !Number.isFinite(width) || width <= 0 ||
    !Number.isFinite(height) || height <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter valid parcel length, width and height.',
    });
  }

  if (
    !Number.isFinite(shipmentValue) ||
    shipmentValue <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid shipment value.',
    });
  }

  if (!['PREPAID', 'COD'].includes(paymentMode)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid payment mode.',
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
  // Ekart pickup is from the registered ShipNext warehouse.
  const ekartPickupPincode = '395010';

  const blockedRecords = await getBlockedPincodes([
    ekartPickupPincode,
    deliveryPincode,
  ]);

  const courierBlocked = getCourierBlockages(
    blockedRecords,
    [ekartPickupPincode, deliveryPincode],
    'EKART'
  );

  if (courierBlocked.length > 0) {
    return res.status(400).json({
      success: false,
      blocked: true,
      message: 'Ekart service is blocked for this route.',
      blockedPincodes: courierBlocked,
    });
  }

  const ekartResult = await checkV3Serviceability({
    pickupPincode: ekartPickupPincode,
    dropPincode: deliveryPincode,
    length,
    width,
    height,
    weight: Number(weight),
    paymentMode,
    invoiceAmount: shipmentValue,
    codAmount: paymentMode === 'COD' ? codAmount : 0,
     serviceType: 'SURFACE',
  });

  console.log(
    'EKART QUOTE RESPONSE:',
    JSON.stringify(ekartResult, null, 2)
  );

  const partners = Array.isArray(ekartResult)
    ? ekartResult
    : Array.isArray(ekartResult?.data)
      ? ekartResult.data
      : [];

  const validQuotes = partners
    .map((partner) => ({
      partner,
      total: Number(
        partner?.forwardDeliveredCharges
          ?.totalForwardDeliveredEstimate
      ),
    }))
    .filter(
      (quote) =>
        Number.isFinite(quote.total) &&
        quote.total >= 0
    )
    .sort((a, b) => a.total - b.total);

  if (validQuotes.length === 0) {
    return res.status(404).json({
      success: false,
      unavailable: true,
      message: 'Ekart has no available service for this route and parcel.',
    });
  }
// Get the new A–E delivery zone.
const deliveryZone = await getPincodeZone(deliveryPincode);

if (!deliveryZone) {
  return res.status(404).json({
    success: false,
    unavailable: true,
    message: 'Unable to determine the delivery rate zone.',
  });
}

const rateResult = calculateCourierRate({
  courier: 'EKART',
  weight: Number(weight),
  deliveryZone,
  shipmentType: req.body.shipmentType || 'NON_DOCUMENT',
  mode,
});

if (rateResult == null) {
  return res.status(400).json({
    success: false,
    unavailable: true,
    message: 'No applicable Ekart rate card is available for this weight.',
  });
}

const shippingCharge =
  typeof rateResult === 'number'
    ? rateResult
    : Number(rateResult.total ?? rateResult.shippingCharge);

const selectedQuote = validQuotes[0];

return res.json({
  success: true,
  courier: 'EKART',
  mode,
  weight: Number(weight),
 total: shippingCharge,
base: shippingCharge,
additionalSlabs: 0,
additionalCharge: 0,
rateZone: deliveryZone,
  tat: selectedQuote.partner?.tat || null,
  message: 'Ekart shipping charge calculated successfully.',
});
}
    // Check global and courier-specific blockage.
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
        message: `Service is blocked for ${courier} on one or both PIN codes.`,
        blockedPincodes: courierBlocked,
      });
    }

   
const isAirMode = mode === 'AIR';

// Skyking is the only supported Air courier.
if (isAirMode && courier !== 'SKYKING') {
  return res.status(400).json({
    success: false,
    message: 'Air shipments are currently available only through Skyking.',
  });
}

// Delhivery and Shadowfax are Surface-only.
if (
  (courier === 'DELHIVERY' || courier === 'SHADOWFAX') &&
  isAirMode
) {
  return res.status(400).json({
    success: false,
    message: `${courier} Air service is not currently enabled.`,
  });
}


  
const locationRecords =
  await prisma.courierPincodeServiceability.findMany({
    where: {
      courier: { in: COURIERS },
      pincode: {
        in: [pickupPincode, deliveryPincode],
      },
    },
  });

  
let zonePickup;
let zoneDelivery;

if (courier === 'SHADOWFAX') {
  const [
    pickupResponse,
    deliveryResponse,
  ] = await Promise.all([
    checkShadowfaxServiceability(
      pickupPincode,
      'seller_pickup'
    ),
    checkShadowfaxServiceability(
      deliveryPincode,
      'customer_delivery'
    ),
  ]);

  const pickupAvailable = hasShadowfaxTier(
    pickupResponse,
    pickupPincode,
    'Surface_Mkt'
  );

  const deliveryAvailable = hasShadowfaxTier(
    deliveryResponse,
    deliveryPincode,
    'Surface'
  );

  if (!pickupAvailable || !deliveryAvailable) {
    return res.status(404).json({
      success: false,
      message: 'Shadowfax Surface service is not available for this PIN combination.',
    });
  }

  // Use existing PIN location data to determine the ShipNext zone.
  const zoneCourier = COURIERS.find((name) => {
    const pickup = locationRecords.find(
      (item) =>
        item.courier === name &&
        item.pincode === pickupPincode
    );

    const delivery = locationRecords.find(
      (item) =>
        item.courier === name &&
        item.pincode === deliveryPincode
    );

    return pickup && delivery;
  });

  if (!zoneCourier) {
    return res.status(404).json({
      success: false,
      message: 'Unable to determine the shipping zone for this route.',
    });
  }

  zonePickup = locationRecords.find(
    (item) =>
      item.courier === zoneCourier &&
      item.pincode === pickupPincode
  );

  zoneDelivery = locationRecords.find(
    (item) =>
      item.courier === zoneCourier &&
      item.pincode === deliveryPincode
  );

} else {
  // Skyking, Delhivery  use their own PIN records.
  zonePickup = locationRecords.find(
    (item) =>
      item.courier === courier &&
      item.pincode === pickupPincode
  );

  zoneDelivery = locationRecords.find(
    (item) =>
      item.courier === courier &&
      item.pincode === deliveryPincode
  );

  if (
    !isCourierPinUsable(zonePickup, courier) ||
    !isCourierPinUsable(zoneDelivery, courier)
  ) {
    return res.status(404).json({
      success: false,
      message: `${courier} does not serve both PIN codes.`,
    });
  }

  // Skyking Air requires First Mile pickup and Last Mile delivery.
  if (
    courier === 'SKYKING' &&
    isAirMode &&
    (
      zonePickup?.firstMile !== true ||
      zoneDelivery?.lastMile !== true
    )
  ) {
    return res.status(404).json({
      success: false,
      message: 'Skyking Air requires First Mile pickup and Last Mile delivery serviceability.',
    });
  }

  // Verify Delhivery PIN codes using its live API.
  if (courier === 'DELHIVERY') {
    const [pickupStatus, deliveryStatus] = await Promise.all([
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
        message: 'Delhivery does not support pickup and delivery for this PIN combination.',
      });
    }
  }
}

const parcelWeight = Number(weight);

try {
  // Resolve the new A–E zones from the PIN-code master.
  const {
    pickupZone,
    deliveryZone,
  } = await getPickupAndDeliveryZones(
    pickupPincode,
    deliveryPincode
  );

  if (!pickupZone || !deliveryZone) {
    return res.status(404).json({
      success: false,
      courier,
      unavailable: true,
      message: 'Unable to determine the new shipping zones for this route.',
    });
  }
let shippingCharge;

const rateResult = calculateCourierRate({
  courier,
  weight: parcelWeight,
  pickupZone,
  deliveryZone,
  shipmentType: req.body.shipmentType || 'NON_DOCUMENT',
  mode,
  length: Number(req.body.length),
  breadth: Number(req.body.width || req.body.breadth),
  height: Number(req.body.height),
});

if (rateResult == null) {
  return res.status(400).json({
    success: false,
    courier,
    unavailable: true,
    message: 'No applicable rate card is available for this courier and shipment weight.',
  });
}

shippingCharge =
  typeof rateResult === 'number'
    ? rateResult
    : Number(rateResult.total ?? rateResult.shippingCharge);

  if (!Number.isFinite(shippingCharge) || shippingCharge <= 0) {
    return res.status(400).json({
      success: false,
      courier,
      unavailable: true,
      message: 'Unable to calculate a valid shipping charge.',
    });
  }
const customerCharges = calculateCustomerCharges({
  shippingCharge,
  paymentMode,
  codAmount,
  courier,
});
console.log('COD GST DEBUG:', {
  courier,
  paymentMode,
  shippingCharge,
  codAmount,
  customerCharges,
});
return res.json({
  success: true,
  courier,
  mode,
  weight: parcelWeight,

  base: customerCharges.shippingCharge,
  total: customerCharges.totalPayable,
  ...customerCharges,

  additionalSlabs: 0,
  additionalCharge: 0,
    additionalCharge: 0,
  pickupZone,
  deliveryZone,
  message: 'Shipping charge calculated successfully.',
});

} catch (error) {
  console.error('New courier pricing error:', error);

  return res.status(400).json({
    success: false,
    courier,
    unavailable: true,
    message: error.message || 'Unable to calculate shipping charge.',
  });
}
  } catch (error) {
    console.error('Shipping quote error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to calculate shipping charge.',
    });
  }
});


module.exports = router;
