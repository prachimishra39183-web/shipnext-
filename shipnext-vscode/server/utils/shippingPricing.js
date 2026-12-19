
/*
 * SHIPNEXT — NEW COURIER RATE ENGINE
 * All rates will be added card by card.
 */

// DELHIVERY B2C
const DELHIVERY_B2C = {
  api: 'SHIPNEXTC2C',
  maxWeight: 1.5,

  baseRates: {
    A: 39,
    B: 42,
    C: 48,
    D: 54,
    E: 72,
  },

  additionalRates: {
    A: 12,
    B: 18,
    C: 30,
    D: 35,
    E: 45,
  },
};

function calculateDelhiveryB2C(weightGrams, zone) {
  const weight = Number(weightGrams);
  const selectedZone = String(zone).toUpperCase();

  if (!Number.isFinite(weight) || weight < 1) {
    throw new Error('Valid shipment weight is required.');
  }

  if (weight > DELHIVERY_B2C.maxWeight * 1000) {
    throw new Error('Delhivery B2C maximum weight is 1.5 kg.');
  }

  if (DELHIVERY_B2C.baseRates[selectedZone] === undefined) {
    throw new Error('Invalid Delhivery B2C zone.');
  }

  const additionalSlabs = Math.ceil(
    Math.max(0, weight - 500) / 500
  );

  const baseRate = DELHIVERY_B2C.baseRates[selectedZone];
  const additionalRate =
    DELHIVERY_B2C.additionalRates[selectedZone];

  const total =
    baseRate + additionalSlabs * additionalRate;

  return {
    courier: 'Delhivery',
    serviceType: 'B2C',
    api: DELHIVERY_B2C.api,
    zone: selectedZone,
    weightGrams: weight,
    baseRate,
    additionalSlabs,
    additionalRate,
    total,
  };
}

// DELHIVERY B2C LARGE
const DELHIVERY_B2C_LARGE = {
  api: 'SHIPNEXTC2C HEAVY',
  maxWeight: 19.99,

  base2kg: {
    A: 98, B: 113, C: 125, D: 147, E: 207,
  },

  additional2to4: {
    A: 39, B: 48, C: 59, D: 65, E: 93,
  },

  base5kg: {
    A: 150, B: 188, C: 248, D: 255, E: 390,
  },

  additional5to9: {
    A: 30, B: 33, C: 38, D: 44, E: 68,
  },

  base10kg: {
    A: 240, B: 300, C: 375, D: 390, E: 570,
  },

  additionalAbove10: {
    A: 21, B: 27, C: 32, D: 33, E: 53,
  },
};

function calculateDelhiveryB2CLarge(weightGrams, zone) {
  const weight = Number(weightGrams);
  const selectedZone = String(zone).toUpperCase();
  const kg = weight / 1000;
  const rates = DELHIVERY_B2C_LARGE;

  if (!Number.isFinite(weight) || weight < 1) {
    throw new Error('Valid shipment weight is required.');
  }

  if (kg > rates.maxWeight) {
    throw new Error('Maximum Delhivery B2C Large weight is 19.99 kg.');
  }

  if (rates.base2kg[selectedZone] === undefined) {
    throw new Error('Invalid Delhivery B2C Large zone.');
  }

  let total;

  if (kg <= 2) {
    total = rates.base2kg[selectedZone];
  } else if (kg <= 4) {
    total =
      rates.base2kg[selectedZone] +
      Math.ceil(kg - 2) * rates.additional2to4[selectedZone];
  } else if (kg <= 5) {
    total = rates.base5kg[selectedZone];
  } else if (kg < 9) {
    total =
      rates.base5kg[selectedZone] +
      Math.ceil(kg - 5) * rates.additional5to9[selectedZone];
  } else if (kg <= 10) {
    total = rates.base10kg[selectedZone];
  } else {
    total =
      rates.base10kg[selectedZone] +
      Math.ceil(kg - 10) * rates.additionalAbove10[selectedZone];
  }

  return {
    courier: 'Delhivery',
    serviceType: 'B2C LARGE',
    api: rates.api,
    zone: selectedZone,
    weightGrams: weight,
    total,
  };
}


const SHADOWFAX_B2C = {
  name: 'Shadowfax B2C',
  maxWeight: 2,
  baseRates: {
    A: 63,
    B: 63,
    C: 78,
    D: 93,
    E: 108,
  },
};

function calculateShadowfaxB2C(weight, zone) {
  const normalizedZone = String(zone || '').trim().toUpperCase();

  if (!Number.isFinite(Number(weight)) || Number(weight) <= 0) {
    throw new Error('Invalid shipment weight.');
  }

  if (Number(weight) > SHADOWFAX_B2C.maxWeight) {
    return null;
  }

  const rate = SHADOWFAX_B2C.baseRates[normalizedZone];

  if (rate === undefined) {
    throw new Error('Invalid Shadowfax pricing zone.');
  }

  return rate;
}

const EKART_B2C = {
  name: 'Ekart B2C',
  maxWeight: 5,
  baseWeight: 0.5,
  baseRates: {
    A: 35,
    B: 35,
    C: 38,
    D: 45,
    E: 55,
  },
  additionalRates: {
    A: 12,
    B: 15,
    C: 20,
    D: 22,
    E: 35,
  },
};

function calculateEkartB2C(weight, zone) {
  const shipmentWeight = Number(weight);
  const normalizedZone = String(zone || '').trim().toUpperCase();

  if (!Number.isFinite(shipmentWeight) || shipmentWeight <= 0) {
    throw new Error('Invalid shipment weight.');
  }

  if (shipmentWeight > EKART_B2C.maxWeight) {
    return null;
  }

  const baseRate = EKART_B2C.baseRates[normalizedZone];
  const additionalRate = EKART_B2C.additionalRates[normalizedZone];

  if (baseRate === undefined || additionalRate === undefined) {
    throw new Error('Invalid Ekart pricing zone.');
  }

  const additionalSlabs = Math.ceil(
    Math.max(0, shipmentWeight - EKART_B2C.baseWeight) / 0.5
  );

  return baseRate + additionalSlabs * additionalRate;
}

const EKART_B2B = {
  name: 'Ekart B2B',
  baseWeight: 10,
  baseRates: {
    A: 260,
    B: 270,
    C: 300,
    D: 320,
    E: 350,
  },
  additionalRates: {
    A: 20,
    B: 25,
    C: 30,
    D: 35,
    E: 40,
  },
};

function calculateEkartB2B(weight, zone) {
  const shipmentWeight = Number(weight);
  const normalizedZone = String(zone || '').trim().toUpperCase();

  if (!Number.isFinite(shipmentWeight) || shipmentWeight <= 0) {
    throw new Error('Invalid shipment weight.');
  }

  const baseRate = EKART_B2B.baseRates[normalizedZone];
  const additionalRate = EKART_B2B.additionalRates[normalizedZone];

  if (baseRate === undefined || additionalRate === undefined) {
    throw new Error('Invalid Ekart B2B pricing zone.');
  }

  const additionalKg = Math.ceil(
    Math.max(0, shipmentWeight - EKART_B2B.baseWeight)
  );

  return baseRate + additionalKg * additionalRate;
}

// ==========================================
// SKYKING RATE CARD
// ==========================================

// SKYKING DOCS
const SKYKING_DOCS = {
  name: 'Skyking DOCS',
  maxWeight: 0.5,
  baseRates: {
    A: 33,
    B: 33,
    C: 33,
    D: 42,
    E: 53,
  },
};

function calculateSkykingDocs(weight, zone) {
  const shipmentWeight = Number(weight);
  const normalizedZone = String(zone || '').trim().toUpperCase();

  if (!Number.isFinite(shipmentWeight) || shipmentWeight <= 0) {
    throw new Error('Invalid Skyking DOCS weight.');
  }

  if (shipmentWeight > SKYKING_DOCS.maxWeight) {
    return null;
  }

  const rate = SKYKING_DOCS.baseRates[normalizedZone];

  if (rate === undefined) {
    throw new Error('Invalid Skyking DOCS zone.');
  }

  return rate;
}

// SKYKING NON-DOCS / AIR
const SKYKING_NON_DOCS_AIR = {
  name: 'Skyking NON-DOCS AIR',
  baseWeight: 0.5,
  baseRate: 93,
  additionalPerKg: 131,
};

function calculateSkykingNonDocsAir(weight) {
  const shipmentWeight = Number(weight);
  const rates = SKYKING_NON_DOCS_AIR;

  if (!Number.isFinite(shipmentWeight) || shipmentWeight <= 0) {
    throw new Error('Invalid Skyking AIR weight.');
  }

  const additionalKg = Math.ceil(
    Math.max(0, shipmentWeight - rates.baseWeight)
  );

  return rates.baseRate + additionalKg * rates.additionalPerKg;
}

// SKYKING SURFACE
const SKYKING_SURFACE = {
  name: 'Skyking SURFACE',
  baseWeight: 0.5,

  baseRates: {
    A: 38,
    B: 38,
    C: 38,
    D: 45,
    E: 45,
  },

  additional500g: {
    A: 23,
    B: 23,
    C: 23,
    D: 30,
    E: 30,
  },

  additionalAbove3Kg: 68,
};

function calculateSkykingSurface(weight, zone) {
  const shipmentWeight = Number(weight);
  const normalizedZone = String(zone || '').trim().toUpperCase();
  const rates = SKYKING_SURFACE;

  if (!Number.isFinite(shipmentWeight) || shipmentWeight <= 0) {
    throw new Error('Invalid Skyking SURFACE weight.');
  }

  const baseRate = rates.baseRates[normalizedZone];
  const additionalRate = rates.additional500g[normalizedZone];

  if (baseRate === undefined || additionalRate === undefined) {
    throw new Error('Invalid Skyking SURFACE zone.');
  }

  let total;

  if (shipmentWeight <= 3) {
    const additionalSlabs = Math.ceil(
      Math.max(0, shipmentWeight - rates.baseWeight) / 0.5
    );

    total = baseRate + additionalSlabs * additionalRate;
  } else {
    const slabsUpTo3Kg = Math.ceil(
      (3 - rates.baseWeight) / 0.5
    );

    const rateAt3Kg =
      baseRate + slabsUpTo3Kg * additionalRate;

    const additionalKg = Math.ceil(shipmentWeight - 3);

    total =
      rateAt3Kg +
      additionalKg * rates.additionalAbove3Kg;
  }

  return total;
}


// ==========================================
// SHIPPING EXPRESS
// ==========================================


const SHIPPING_EXPRESS = {
  name: 'Shipping Express',
  minimumWeight: 20,
  additionalPerKg: 20,
  volumetricDivisor: 27500,
  volumetricMultiplier: 6,

  zones: ['A', 'B', 'C', 'D', 'E'],

  rates: {
    A: {
      A: 154,
      B: 291,
      C: 378,
      D: 350,
      E: 630,
    },
    B: {
      A: 230,
      B: 249,
      C: 378,
      D: 300,
      E: 638,
    },
    C: {
      A: 314,
      B: 350,
      C: 249,
      D: 445,
      E: 602,
    },
    D: {
      A: 344,
      B: 325,
      C: 484,
      D: 232,
      E: 644,
    },
    E: {
      A: 406,
      B: 381,
      C: 426,
      D: 504,
      E: 274,
    },
  },
};

function calculateShippingExpress({
  actualWeight,
  length,
  breadth,
  height,
  pickupZone,
  deliveryZone,
}) {
  const rates = SHIPPING_EXPRESS;

  const actual = Number(actualWeight);
  const l = Number(length);
  const b = Number(breadth);
  const h = Number(height);

  const from = String(pickupZone || '').trim().toUpperCase();
  const to = String(deliveryZone || '').trim().toUpperCase();

  if (!Number.isFinite(actual) || actual <= 0) {
    throw new Error('Valid actual shipment weight is required.');
  }

  if (
    !Number.isFinite(l) || l <= 0 ||
    !Number.isFinite(b) || b <= 0 ||
    !Number.isFinite(h) || h <= 0
  ) {
    throw new Error('Valid parcel dimensions are required.');
  }

  if (!rates.zones.includes(from) || !rates.zones.includes(to)) {
    throw new Error('Invalid Shipping Express zone.');
  }

  const volumetricWeight =
    ((l * b * h) / rates.volumetricDivisor) *
    rates.volumetricMultiplier;

  const chargeableWeight = Math.max(actual, volumetricWeight);

  const billingWeight = Math.max(
    rates.minimumWeight,
    Math.ceil(chargeableWeight)
  );

  const baseRate = rates.rates[from][to];

  const additionalKg = billingWeight - rates.minimumWeight;

  const additionalCharge =
    additionalKg * rates.additionalPerKg;

  const total = baseRate + additionalCharge;

  return {
    courier: 'Shipping Express',
    pickupZone: from,
    deliveryZone: to,
    actualWeight: actual,
    volumetricWeight: Number(volumetricWeight.toFixed(3)),
    chargeableWeight: Number(chargeableWeight.toFixed(3)),
    billingWeight,
    baseRate,
    additionalKg,
    additionalCharge,
    total,
  };

}
const DELHIVERY_B2B = {
  ...SHIPPING_EXPRESS,
  name: 'Delhivery B2B',
};
function calculateDelhiveryB2B({
  actualWeight,
  length,
  breadth,
  height,
  pickupZone,
  deliveryZone,
}) {
  const rates = DELHIVERY_B2B;

  const actual = Number(actualWeight);
  const l = Number(length);
  const b = Number(breadth);
  const h = Number(height);

  const from = String(pickupZone || '').trim().toUpperCase();
  const to = String(deliveryZone || '').trim().toUpperCase();

  if (!Number.isFinite(actual) || actual <= 0) {
    throw new Error('Valid actual shipment weight is required.');
  }
if (actual < rates.minimumWeight) {
  throw new Error('Delhivery B2B minimum weight is 20 kg.');
}
  if (
    !Number.isFinite(l) || l <= 0 ||
    !Number.isFinite(b) || b <= 0 ||
    !Number.isFinite(h) || h <= 0
  ) {
    throw new Error('Valid parcel dimensions are required.');
  }

  if (!rates.zones.includes(from) || !rates.zones.includes(to)) {
    throw new Error('Invalid Delhivery B2B zone.');
  }

  const volumetricWeight =
    ((l * b * h) / rates.volumetricDivisor) *
    rates.volumetricMultiplier;

  const chargeableWeight = Math.max(actual, volumetricWeight);

  const billingWeight = Math.max(
    rates.minimumWeight,
    Math.ceil(chargeableWeight)
  );

  const baseRate = rates.rates[from][to];

  const additionalKg = billingWeight - rates.minimumWeight;

  const additionalCharge =
    additionalKg * rates.additionalPerKg;

  const total = baseRate + additionalCharge;

  return {
    courier: 'Delhivery B2B',
    pickupZone: from,
    deliveryZone: to,
    actualWeight: actual,
    volumetricWeight: Number(volumetricWeight.toFixed(3)),
    chargeableWeight: Number(chargeableWeight.toFixed(3)),
    billingWeight,
    baseRate,
    additionalKg,
    additionalCharge,
    total,
  };
}

function calculateCourierRate({
  courier,
  weight,
  zone,
  pickupZone,
  deliveryZone,
  shipmentType,
  mode,
  length,
  breadth,
  height,
}) {
  const selectedCourier = String(courier || '')
    .trim()
    .toUpperCase();

  const selectedShipmentType = String(shipmentType || '')
    .trim()
    .toUpperCase();

  const selectedMode = String(mode || '')
    .trim()
    .toUpperCase();

  const weightKg = Number(weight);
  const weightGrams = weightKg * 1000;
  const destinationZone = deliveryZone || zone;

  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return null;
  }

  switch (selectedCourier) {
    case 'EKART':
      // Up to 5 kg: B2C; above 5 kg: B2B.
      if (weightKg <= EKART_B2C.maxWeight) {
        return calculateEkartB2C(weightKg, destinationZone);
      }

      return calculateEkartB2B(weightKg, destinationZone);

    case 'DELHIVERY':
      // Up to 1.5 kg: B2C.
      if (weightKg <= DELHIVERY_B2C.maxWeight) {
        return calculateDelhiveryB2C(
          weightGrams,
          destinationZone
        );
      }

      // Above 1.5 kg: B2C Large, up to its existing limit.
      if (weightKg <= DELHIVERY_B2C_LARGE.maxWeight) {
        return calculateDelhiveryB2CLarge(
          weightGrams,
          destinationZone
        );
      }

      // Above the B2C Large limit: use the existing B2B card.
      return calculateDelhiveryB2B({
        actualWeight: weightKg,
        length,
        breadth,
        height,
        pickupZone,
        deliveryZone,
      });

    case 'SHADOWFAX':
      return calculateShadowfaxB2C(weightKg, destinationZone);

    case 'SKYKING':
      if (selectedShipmentType === 'DOCUMENT') {
        return calculateSkykingDocs(weightKg, destinationZone);
      }

      return selectedMode === 'AIR'
        ? calculateSkykingNonDocsAir(weightKg)
        : calculateSkykingSurface(weightKg, destinationZone);

    case 'SHIPPING EXPRESS':
      return calculateShippingExpress({
        actualWeight: weightKg,
        length,
        breadth,
        height,
        pickupZone,
        deliveryZone,
      });

    default:
      return null;
  }
}


module.exports = {
  DELHIVERY_B2C,
  calculateDelhiveryB2C,

  DELHIVERY_B2C_LARGE,
  calculateDelhiveryB2CLarge,

   DELHIVERY_B2B,
  calculateDelhiveryB2B,

  SHADOWFAX_B2C,
  calculateShadowfaxB2C,

  EKART_B2C,
  calculateEkartB2C,

  EKART_B2B,
  calculateEkartB2B,

  SKYKING_DOCS,
  calculateSkykingDocs,

  SKYKING_NON_DOCS_AIR,
  calculateSkykingNonDocsAir,

  SKYKING_SURFACE,
  calculateSkykingSurface,

  SHIPPING_EXPRESS,
calculateShippingExpress,

calculateCourierRate,
};
