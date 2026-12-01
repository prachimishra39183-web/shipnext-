
const SHIPPING_RATES = {
  METRO: {
    standard: 35,
    AIR: { base: 80, perKg: 120 },
    SURFACE: { base: 50, perKg: 70 },
  },
  ROI: {
    standard: 40,
    AIR: { base: 90, perKg: 130 },
    SURFACE: { base: 60, perKg: 90 },
  },
  NE: {
    standard: 60,
    AIR: { base: 120, perKg: 180 },
    SURFACE: { base: 90, perKg: 120 },
  },
};

// EXISTING SHIPNEXT CALCULATOR — UNCHANGED
function calculateShippingCharge(zone, mode, weight) {
  const rates = SHIPPING_RATES[zone]?.[mode];

  if (!rates) {
    throw new Error('Invalid shipping zone or mode.');
  }

  const parcelWeight = Number(weight);

  if (!Number.isFinite(parcelWeight) || parcelWeight < 0.5) {
    throw new Error('Minimum shipment weight is 500 grams.');
  }

  const additionalSlabs = Math.ceil(
    (parcelWeight - 0.5) / 0.5
  );

  const additionalCharge =
    additionalSlabs * (rates.perKg / 2);

  const total = rates.base + additionalCharge;

  return {
    zone,
    mode,
    weight: parcelWeight,
    base: rates.base,
    additionalSlabs,
    additionalCharge,
    total,
    standardRate: SHIPPING_RATES[zone].standard,
  };
}

// DELHIVERY EXPRESS — EXISTING RATES UNCHANGED
const DELHIVERY_EXPRESS_RATES = {
  A: { first500g: 31, additional500g: 12 },
  B: { first500g: 35, additional500g: 15 },
  C: { first500g: 37, additional500g: 34 },
  D: { first500g: 41, additional500g: 38 },
  E: { first500g: 50, additional500g: 41 },
  F: { first500g: 56, additional500g: 48 },
};

// DELHIVERY GROUND STANDARD — WEBSITE RATES SHEET2
const DELHIVERY_STANDARD_RATES = {
  A:  { base2kg: 106.4, slab2to4: 40.6, base5kg: 168, slab5to6: 32.2, base10kg: 275.8, above10: 23.8 },
  B:  { base2kg: 120.4, slab2to4: 50, base5kg: 200, slab5to6: 35, base10kg: 330, above10: 30 },
  C1: { base2kg: 135, slab2to4: 60, base5kg: 280, slab5to6: 40, base10kg: 410, above10: 40 },
  C2: { base2kg: 135, slab2to4: 60, base5kg: 280, slab5to6: 40, base10kg: 410, above10: 40 },
  D1: { base2kg: 150, slab2to4: 65, base5kg: 280, slab5to6: 44.8, base10kg: 420, above10: 40 },
  D2: { base2kg: 155, slab2to4: 65, base5kg: 280, slab5to6: 44.8, base10kg: 420, above10: 40 },
  E:  { base2kg: 195, slab2to4: 85, base5kg: 380, slab5to6: 60, base10kg: 530, above10: 60 },
  F:  { base2kg: 220, slab2to4: 100, base5kg: 420, slab5to6: 70, base10kg: 100, above10: 70 },
};

// SKYKING STANDARD AIR — WEBSITE RATES SHEET2
const SKYKING_STANDARD_RATES = {
  C1: { first500g: 120, additionalPerKg: 180 },
  C2: { first500g: 120, additionalPerKg: 180 },
  D1: { first500g: 130.2, additionalPerKg: 190 },
  D2: { first500g: 130.2, additionalPerKg: 190 },
  E: { first500g: 180, additionalPerKg: 270 },
  F: { first500g: 180, additionalPerKg: 270 },
};

// SHADOWFAX GROUND STANDARD — WEBSITE RATES SHEET2
const SHADOWFAX_STANDARD_RATES = {
  A: 58.8,
  B: 60,
  C1: 90,
  C2: 90,
  D1: 90,
  D2: 90,
  E: 110,
  F: 110,
};

function roundRate(value) {
  return Number(value.toFixed(2));
}

// DELHIVERY EXPRESS
function calculateDelhiveryExpress(weightGrams, zone) {
  const weight = Number(weightGrams);
  const rates = DELHIVERY_EXPRESS_RATES[zone];

  if (!Number.isFinite(weight) || weight < 500) {
    throw new Error('Delhivery Express requires at least 500 grams.');
  }

  if (!rates) {
    throw new Error('Invalid Delhivery Express zone.');
  }

  const slabs = Math.ceil(weight / 500);

  return roundRate(
    rates.first500g +
    Math.max(0, slabs - 1) * rates.additional500g
  );
}

// DELHIVERY GROUND STANDARD
function calculateDelhiveryStandard(weightGrams, zone) {
  const weight = Number(weightGrams);
  const rates = DELHIVERY_STANDARD_RATES[zone];

  if (!Number.isFinite(weight) || weight < 500) {
    throw new Error('Delhivery Standard requires at least 500 grams.');
  }

  if (!rates) {
    throw new Error('Invalid Delhivery Standard zone.');
  }

  const kg = weight / 1000;
  let total;

  if (kg <= 2) {
    total = rates.base2kg;
  } else if (kg <= 4) {
    total =
      rates.base2kg +
      Math.ceil(kg - 2) * rates.slab2to4;
  } else if (kg <= 5) {
    total = rates.base5kg;
  } else if (kg <= 6) {
    total =
      rates.base5kg +
      Math.ceil(kg - 5) * rates.slab5to6;
  } else if (kg < 9) {
    throw new Error(
      'Delhivery Standard rate unavailable between 6 kg and 9 kg in Sheet2.'
    );
  } else if (kg <= 10) {
    total = rates.base10kg;
  } else {
    total =
      rates.base10kg +
      Math.ceil(kg - 10) * rates.above10;
  }

  return roundRate(total);
}

// SKYKING STANDARD AIR
function calculateSkykingStandard(weightGrams, zone) {
  const weight = Number(weightGrams);
  const rates = SKYKING_STANDARD_RATES[zone];

  if (!Number.isFinite(weight) || weight < 500) {
    throw new Error('Skyking Standard requires at least 500 grams.');
  }

  if (!rates) {
    throw new Error(
      'Skyking Standard rate is unavailable for this zone.'
    );
  }

  const additionalKg = Math.ceil(
    Math.max(0, weight - 500) / 1000
  );

  return roundRate(
    rates.first500g +
    additionalKg * rates.additionalPerKg
  );
}

// SHADOWFAX GROUND STANDARD
function calculateShadowfaxStandard(weightGrams, zone) {
  const weight = Number(weightGrams);
  const rate = SHADOWFAX_STANDARD_RATES[zone];

  if (!Number.isFinite(weight) || weight < 500) {
    throw new Error('Shadowfax Standard requires at least 500 grams.');
  }

  if (rate === undefined) {
    throw new Error('Invalid Shadowfax Standard zone.');
  }

  if (weight > 2000) {
    throw new Error(
      'Shadowfax Standard rate above 2 kg is not specified in Sheet2.'
    );
  }

  return roundRate(rate);
}

module.exports = {
  SHIPPING_RATES,
  calculateShippingCharge,

  DELHIVERY_EXPRESS_RATES,
  DELHIVERY_STANDARD_RATES,
  SKYKING_STANDARD_RATES,
  SHADOWFAX_STANDARD_RATES,

  calculateDelhiveryExpress,
  calculateDelhiveryStandard,
  calculateSkykingStandard,
  calculateShadowfaxStandard,
};
