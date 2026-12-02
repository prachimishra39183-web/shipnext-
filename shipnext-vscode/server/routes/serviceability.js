
const express = require('express');
const prisma = require('../prisma');

const {
  authenticateToken,
  authorizeRole,
} = require('../middleware/auth');

const {
  calculateShippingCharge,
  calculateDelhiveryExpress,
  calculateDelhiveryStandard,
  calculateSkykingStandard,
  calculateShadowfaxStandard,
} = require('../utils/shippingPricing');

const {
  getShippingZone,
  getPartnerPricingZone,
} = require('../utils/shippingZone');

const {
  checkServiceability: checkShadowfaxServiceability,
} = require('../integrations/shadowfax');
const {
  checkServiceability: checkDelhiveryServiceability,
} = require('../integrations/delhivery');

const router = express.Router();

const VALID_MODES = [
  'EXPRESS_AIR',
  'NORMAL_AIR',
  'EXPRESS_SURFACE',
  'NORMAL_SURFACE',
];

const COURIERS = [
  'DELHIVERY',
  'SKYKING',
  'BLUEDART',
];

const ALLOWED_COURIERS = [
  ...COURIERS,
  'SHADOWFAX',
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
  return courier === 'BLUEDART' ? 'BLUE_DART' : courier;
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

// =====================================================
// PUBLIC: Check PIN-code availability for all couriers
// =====================================================

router.post('/couriers/check', async (req, res) => {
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
        courier: { in: COURIERS },
        pincode: { in: [pickupPincode, deliveryPincode] },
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
          ? ['EXPRESS_SURFACE']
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
      ? ['EXPRESS_SURFACE', 'NORMAL_SURFACE']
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
    return res.json({
      success: true,
      pickupPincode,
      deliveryPincode,
      courierResults,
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
        courier: { in: COURIERS },
        pincode: { in: [pickupPincode, deliveryPincode] },
      },
    });

    const courierResults = COURIERS
  .filter((courier) => courier !== 'DELHIVERY')
  .map((courier) => {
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

      if (courierBlocked.length === 0) {
        if (airServiceable) {
          availableModes.push(
            'EXPRESS_AIR',
            'NORMAL_AIR'
          );
        }

        if (surfaceServiceable) {
          availableModes.push(
            'EXPRESS_SURFACE',
            'NORMAL_SURFACE'
          );
        }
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
    shadowfaxModes.push('EXPRESS_SURFACE');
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
    delhiveryModes.push(
      'EXPRESS_SURFACE',
      'NORMAL_SURFACE'
    );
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

router.post('/quote', async (req, res) => {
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

   
const isAirMode = mode.endsWith('_AIR');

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
  // Skyking, Delhivery and Blue Dart use their own PIN records.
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
const weightGrams = parcelWeight * 1000;

let total;
let pricingBasis;

// NORMAL SHIPMENTS — COURIER STANDARD RATES
if (mode === 'NORMAL_AIR' && courier === 'SKYKING') {
  const pricingZone = getPartnerPricingZone(
    zonePickup,
    zoneDelivery
  );

 try {
  total = calculateSkykingStandard(
    weightGrams,
    pricingZone
  );

  pricingBasis = 'SKYKING_STANDARD';
} catch (error) {
  console.warn(
    'Skyking rate unavailable:',
    error.message
  );

  return res.status(400).json({
    success: false,
    courier: 'SKYKING',
    unavailable: true,
    message: 'Skyking rate is unavailable for this zone.',
  });
}
} else if (
  mode === 'NORMAL_SURFACE' &&
  courier === 'DELHIVERY'
) {
  const pricingZone = getPartnerPricingZone(
    zonePickup,
    zoneDelivery
  );

  total = calculateDelhiveryStandard(
    weightGrams,
    pricingZone
  );

  pricingBasis = 'DELHIVERY_STANDARD';
} else if (
  mode === 'NORMAL_SURFACE' &&
  courier === 'SHADOWFAX'
) {
  const pricingZone = getPartnerPricingZone(
    zonePickup,
    zoneDelivery
  );

  total = calculateShadowfaxStandard(
    weightGrams,
    pricingZone
  );

  pricingBasis = 'SHADOWFAX_STANDARD';
} else {
  // EXISTING SHIPNEXT CALCULATOR
  // Preserves Express calculations and Blue Dart pricing.
  const shipNextZone = getShippingZone(
    zonePickup,
    zoneDelivery
  );

  const pricingMode = isAirMode ? 'AIR' : 'SURFACE';

  const existingCharge = calculateShippingCharge(
    shipNextZone,
    pricingMode,
    parcelWeight
  );

  total = existingCharge.total;
  pricingBasis = 'SHIPNEXT_TARIFF';
}

return res.json({
  success: true,
  courier,
  mode,
  weight: parcelWeight,
  total,
  base: total,
  additionalSlabs: 0,
  additionalCharge: 0,
  pricingBasis,
  message: 'Shipping charge calculated successfully.',
});


  } catch (error) {
    console.error('Shipping quote error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to calculate shipping charge.',
    });
  }
});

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

module.exports = router;
