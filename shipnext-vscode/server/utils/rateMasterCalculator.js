
const normalizeState = (value) =>
  String(value || '').trim().toUpperCase();

const normalizeDistrict = (value) =>
  String(value || '').trim().toLowerCase();

const METRO_DISTRICTS = {
  DL: ['central delhi', 'delhi', 'delhi ncr', 'east delhi', 'new delhi',
    'north delhi', 'north west delhi', 'south delhi',
    'south west delhi', 'west delhi'],
  MH: ['mumbai', 'thane', 'pune'],
  KA: ['bengaluru', 'bangalore', 'bangalore urban'],
  TN: ['chennai'],
  WB: ['kolkata'],
  TS: ['hyderabad'],
  GJ: ['ahmedabad'],
};

const NORTH_EAST_STATES = [
  'AR', 'AS', 'MN', 'ML', 'MZ', 'NL', 'SK', 'TR',
];

function getRateMasterZone(pickup, delivery) {
  const pickupState = normalizeState(pickup.stateCode);
  const deliveryState = normalizeState(delivery.stateCode);

  const pickupDistrict = normalizeDistrict(pickup.district);
  const deliveryDistrict = normalizeDistrict(delivery.district);

  // Same district = Local
  if (
    pickupState &&
    pickupState === deliveryState &&
    pickupDistrict &&
    pickupDistrict === deliveryDistrict
  ) {
    return 'LOCAL';
  }

  // North-East destinations
  if (
    NORTH_EAST_STATES.includes(deliveryState) ||
    deliveryState === 'JK' ||
    deliveryState === 'LA'
  ) {
    return 'NE_JK';
  }

  // Both pickup and delivery are listed metro districts
  const pickupMetro = (METRO_DISTRICTS[pickupState] || [])
    .includes(pickupDistrict);

  const deliveryMetro = (METRO_DISTRICTS[deliveryState] || [])
    .includes(deliveryDistrict);

  if (pickupMetro && deliveryMetro) {
    return 'METRO';
  }

  // Same state, different district = Zonal
  if (pickupState && pickupState === deliveryState) {
    return 'ZONAL';
  }

  return 'ROI';
}


// RATE MASTER WORKBOOK — B2C SHEET

const B2C_RATES = {
  EKART: {
    first500g: [35, 35, 38, 45, 55],
    additional500g: [12, 15, 20, 22, 35],
  },

  SHADOWFAX: {
    upTo2kg: [45, 60, 68, 70, 80],
  },

  DELHIVERY_C2C: {
    first500g: [36, 38, 42, 45, 60],
    additional500g: [10, 15, 22, 25, 28],
  },

  DELHIVERY_STANDARD: {
    base0to2kg: [80, 90, 100, 150, 160],
    additional2to4kg: [35, 40, 45, 65, 89],
    base4to5kg: [120, 150, 190, 270, 320],
    additional5to6kg: [25, 28, 30, 45, 60],
    base9to10kg: [200, 240, 300, 400, 440],
    additionalAbove10kg: [20, 24, 28, 40, 50],
  },
};

// RATE MASTER WORKBOOK — B2B SHEET

const B2B_RATES = {
  EKART: {
    base0to10kg: [220, 230, 250, 260, 300],
    additionalPerKg: [15, 18, 22, 24, 30],
  },
};

// RATE MASTER WORKBOOK — SKYKING SHEET

const SKYKING_RATES = {
  DOCS: {
    first500g: [22, 22, 22, 25, 28],
  },

  NON_DOCS_AIR: {
    first500g: [62, 62, 62, 62, 62],
    perKg: [87, 87, 87, 87, 87],
  },

  SURFACE: {
    first500g: [25, 25, 25, 25, 30],
    additional500g: [15, 15, 15, 15, 20],
    above3kgPerKg: [45, 45, 45, 45, 45],
  },
};

const RATE_ZONE_INDEX = {
  LOCAL: 0,
  ZONAL: 1,
  METRO: 2,
  ROI: 3,
  NE_JK: 4,
};

function roundRate(value) {
  return Number(value.toFixed(2));
}
function calculateRateMaster({
  courier,
  weight,
  zone,
  shipmentType = 'NON_DOCUMENT',
  mode = 'NORMAL_AIR',
}) {
  const kg = Number(weight);
  const selectedCourier = String(courier).toUpperCase();
  const selectedMode = String(mode).toUpperCase();
  const selectedShipmentType = String(shipmentType).toUpperCase();

  if (!Number.isFinite(kg) || kg < 0.5) {
    throw new Error('Minimum shipment weight is 500 grams.');
  }

  const zoneIndex = RATE_ZONE_INDEX[zone];

  if (zoneIndex === undefined) {
    throw new Error('Invalid rate-master zone.');
  }

  const rate = (values) => values[zoneIndex];

  let total;
  let category;

  switch (selectedCourier) {
    case 'EKART':
      if (kg <= 3) {
        category = 'EKART_B2C';

        const slabs = Math.ceil(kg / 0.5);

        total =
          rate(B2C_RATES.EKART.first500g) +
          (slabs - 1) * rate(B2C_RATES.EKART.additional500g);
      } else {
        category = 'EKART_LARGE';

        total =
          rate(B2B_RATES.EKART.base0to10kg) +
          Math.max(0, Math.ceil(kg) - 10) *
            rate(B2B_RATES.EKART.additionalPerKg);
      }
      break;

    case 'DELHIVERY':
      if (kg <= 1.5) {
        category = 'DELHIVERY_C2C';

        const slabs = Math.ceil(kg / 0.5);

        total =
          rate(B2C_RATES.DELHIVERY_C2C.first500g) +
          (slabs - 1) *
            rate(B2C_RATES.DELHIVERY_C2C.additional500g);
      } else {
        category = kg >= 20
          ? 'DELHIVERY_B2B'
          : 'DELHIVERY_C2C_HEAVY';

        if (kg > 6 && kg < 9) {
          throw new Error(
            'Delhivery Standard rate unavailable between 6 kg and 9 kg.'
          );
        }

        if (kg <= 2) {
          total = rate(B2C_RATES.DELHIVERY_STANDARD.base0to2kg);
        } else if (kg <= 4) {
          total =
            rate(B2C_RATES.DELHIVERY_STANDARD.base0to2kg) +
            Math.ceil(kg - 2) *
              rate(B2C_RATES.DELHIVERY_STANDARD.additional2to4kg);
        } else if (kg <= 5) {
          total = rate(B2C_RATES.DELHIVERY_STANDARD.base4to5kg);
        } else if (kg <= 6) {
          total =
            rate(B2C_RATES.DELHIVERY_STANDARD.base4to5kg) +
            Math.ceil(kg - 5) *
              rate(B2C_RATES.DELHIVERY_STANDARD.additional5to6kg);
        } else if (kg <= 10) {
          total = rate(B2C_RATES.DELHIVERY_STANDARD.base9to10kg);
        } else {
          total =
            rate(B2C_RATES.DELHIVERY_STANDARD.base9to10kg) +
            Math.ceil(kg - 10) *
              rate(B2C_RATES.DELHIVERY_STANDARD.additionalAbove10kg);
        }
      }
      break;

    case 'SHADOWFAX':
      category = 'SHADOWFAX_B2C';

      if (kg > 2) {
        throw new Error(
          'Shadowfax rate above 2 kg is unavailable in the workbook.'
        );
      }

      total = rate(B2C_RATES.SHADOWFAX.upTo2kg);
      break;

    case 'SKYKING':
      if (
        selectedShipmentType === 'DOCUMENT'
      ) {
        if (kg > 0.5) {
          throw new Error(
            'Skyking document rate is available only up to 500 grams.'
          );
        }

        category = 'SKYKING_DOCS';
        total = rate(SKYKING_RATES.DOCS.first500g);
      } else if (
        selectedMode === 'NORMAL_SURFACE' ||
        selectedMode === 'EXPRESS_SURFACE'
      ) {
        category = 'SKYKING_SURFACE';

        if (kg <= 0.5) {
          total = rate(SKYKING_RATES.SURFACE.first500g);
        } else if (kg <= 1) {
          total =
            rate(SKYKING_RATES.SURFACE.first500g) +
            rate(SKYKING_RATES.SURFACE.additional500g);
        } else if (kg <= 3) {
          throw new Error(
            'Skyking Surface rate between 1 kg and 3 kg is unavailable in the workbook.'
          );
        } else {
          total =
            Math.ceil(kg) *
            rate(SKYKING_RATES.SURFACE.above3kgPerKg);
        }
      } else {
        category = 'SKYKING_NON_DOCS_AIR';

        total =
          rate(SKYKING_RATES.NON_DOCS_AIR.first500g) +
          Math.ceil(Math.max(0, kg - 0.5)) *
            rate(SKYKING_RATES.NON_DOCS_AIR.perKg);
      }
      break;

    default:
      throw new Error(
        'Unsupported courier for rate-master calculation.'
      );
  }

  return {
    courier: selectedCourier,
    category,
    zone,
    weight: kg,
    shippingCharge: roundRate(total),
  };
}

module.exports = {
  getRateMasterZone,
  calculateRateMaster,
  RATE_ZONE_INDEX,
  B2C_RATES,
  B2B_RATES,
  SKYKING_RATES,
};

