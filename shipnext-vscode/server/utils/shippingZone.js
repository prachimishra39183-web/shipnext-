
const NORTH_EAST_STATES = [
  'AR', 'AS', 'MN', 'ML', 'MZ', 'NL', 'SK', 'TR',
];

const ZONE_E_STATES = [
  'HP', 'AR', 'AS', 'ML', 'MZ', 'NL', 'SK', 'TR',
];

const ZONE_F_STATES = [
  'JK',  // JK only if your database uses this code for Jammu & Kashmir
  'LA',
  'MN',
  'AN',
];

const METRO_DISTRICTS = {
  DL: [
    'Central Delhi', 'Delhi', 'Delhi NCR', 'East Delhi',
    'New Delhi', 'North Delhi', 'North West Delhi',
    'South Delhi', 'South West Delhi', 'West Delhi',
  ],
  MH: ['Mumbai', 'Thane', 'Pune'],
  KA: ['Bengaluru', 'Bangalore', 'Bangalore Urban'],
  TN: ['Chennai'],
  WB: ['Kolkata'],
  TS: ['Hyderabad'],
  GJ: ['Ahmedabad'],
};

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

// EXISTING SHIPNEXT ZONE LOGIC — PRESERVED
function getShippingZone(pickup, delivery) {
  const pickupState = String(pickup.stateCode || '').toUpperCase();
  const deliveryState = String(delivery.stateCode || '').toUpperCase();

  if (
    NORTH_EAST_STATES.includes(pickupState) ||
    NORTH_EAST_STATES.includes(deliveryState)
  ) {
    return 'NE';
  }

  const deliveryDistrict = normalize(delivery.district);
  const metroDistricts = METRO_DISTRICTS[deliveryState] || [];

  if (
    metroDistricts.some(
      (district) => normalize(district) === deliveryDistrict
    )
  ) {
    return 'METRO';
  }

  return 'ROI';
}

// PROVISIONAL PARTNER PRICING ZONE
function getPartnerPricingZone(pickup, delivery) {
  const pickupState = String(pickup.stateCode || '').toUpperCase();
  const deliveryState = String(delivery.stateCode || '').toUpperCase();

  const pickupDistrict = normalize(pickup.district);
  const deliveryDistrict = normalize(delivery.district);

  // Zone F: special remote destinations
  if (
    ZONE_F_STATES.includes(pickupState) ||
    ZONE_F_STATES.includes(deliveryState)
  ) {
    return 'F';
  }

  // Zone E: Himachal Pradesh and North-East (excluding Manipur)
  if (
    ZONE_E_STATES.includes(pickupState) ||
    ZONE_E_STATES.includes(deliveryState)
  ) {
    return 'E';
  }

  // Zone A: same state and district
  if (
    pickupState &&
    deliveryState &&
    pickupDistrict &&
    deliveryDistrict &&
    pickupState === deliveryState &&
    pickupDistrict === deliveryDistrict
  ) {
    return 'A';
  }

  // Zone C1: metro-to-metro (provisional)
  const pickupIsMetro = (
    METRO_DISTRICTS[pickupState] || []
  ).some((district) => normalize(district) === pickupDistrict);

  const deliveryIsMetro = (
    METRO_DISTRICTS[deliveryState] || []
  ).some((district) => normalize(district) === deliveryDistrict);

  if (pickupIsMetro && deliveryIsMetro) {
    return 'C1';
  }

  // Provisional fallback: Rest of India
  return 'D1';
}

module.exports = {
  getShippingZone,
  getPartnerPricingZone,
};
