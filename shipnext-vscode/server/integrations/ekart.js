
require('dotenv').config();

const BASE_URL = 'https://app.elite.ekartlogistics.in';

// EKART LARGE SERVICEABILITY CACHE
let ekartLargeServiceabilityCache = {
  records: null,
  expiresAt: 0,
};

const EKART_LARGE_CACHE_DURATION = 6 * 60 * 60 * 1000;
// Separate token caches for B2C and B2B
const tokenCache = {
  B2C: {
    token: null,
    expiresAt: 0,
  },
  B2B: {
    token: null,
    expiresAt: 0,
  },
};

// GET EKART CREDENTIALS
function getEkartCredentials(accountType = 'B2C') {
  const type = String(accountType).toUpperCase();

  if (!['B2C', 'B2B'].includes(type)) {
    throw new Error('Invalid Ekart account type. Use B2C or B2B.');
  }

  const prefix = type === 'B2B' ? 'EKART_B2B_' : 'EKART_';

  const credentials = {
    clientId: process.env[`${prefix}CLIENT_ID`],
    username: process.env[`${prefix}USERNAME`],
    password: process.env[`${prefix}PASSWORD`],
  };

  if (
    !credentials.clientId ||
    !credentials.username ||
    !credentials.password
  ) {
    throw new Error(
      `Ekart ${type} credentials are not configured.`
    );
  }

  return credentials;
}

// GENERATE AND CACHE EKART ACCESS TOKEN
async function getEkartToken(accountType = 'B2C') {
  const type = String(accountType).toUpperCase();

  if (!['B2C', 'B2B'].includes(type)) {
    throw new Error('Invalid Ekart account type.');
  }

  const cache = tokenCache[type];

  // Reuse token until 5 minutes before expiry
  if (
    cache.token &&
    Date.now() < cache.expiresAt - 5 * 60 * 1000
  ) {
    return cache.token;
  }

  const { clientId, username, password } =
    getEkartCredentials(type);
 
    console.log('Ekart credential configuration:', {
  accountType: type,
  clientIdPresent: Boolean(clientId),
  usernamePresent: Boolean(username),
  passwordPresent: Boolean(password),
});
  const response = await fetch(
    `${BASE_URL}/integrations/v2/auth/token/${encodeURIComponent(clientId)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        username,
        password,
      }),
    }
  );

  const text = await response.text();

  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Invalid authentication response from Ekart.');
  }

  if (!response.ok) {
    console.error(`Ekart ${type} authentication failed:`, {
      status: response.status,
      message: data.message || data.error || 'Authentication failed',
    });

    throw new Error(
      data.message || data.error ||
      `Ekart ${type} authentication failed.`
    );
  }

  if (!data.access_token) {
    throw new Error('Ekart did not return an access token.');
  }

  cache.token = data.access_token;

  cache.expiresAt =
    Date.now() + Number(data.expires_in || 86400) * 1000;

  console.log(`Ekart ${type} authentication successful.`);

  return cache.token;
}

// COMMON EKART API REQUEST
async function ekartRequest(
  path,
  options = {},
  accountType = 'B2C'
) {
  const token = await getEkartToken(accountType);

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await response.text();

  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Invalid response from Ekart.');
  }

  if (!response.ok) {
    console.error(`Ekart ${accountType} API error:`, {
      status: response.status,
      data,
    });

    throw new Error(
      data.message ||
      data.error ||
      JSON.stringify(data) ||
      `Ekart API error: ${response.status}`
    );
  }

  return data;
}

// CHECK EKART PINCODE SERVICEABILITY
async function checkServiceability(
  pincode,
  accountType = 'B2C'
) {
  const pin = String(pincode || '').trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error('Enter a valid 6-digit PIN code.');
  }

  const response = await ekartRequest(
    `/api/v2/serviceability/${encodeURIComponent(pin)}`,
    {},
    accountType
  );

  return response;
}

// CHECK EKART V3 SERVICEABILITY AND ESTIMATED CHARGES
async function checkV3Serviceability({
  pickupPincode,
  dropPincode,
  length,
  width,
  height,
  weight,
  paymentMode,
  invoiceAmount,
  codAmount,
  serviceType,
  accountType = 'B2C',
}) {
  const pickupPin = String(pickupPincode || '').trim();
  const dropPin = String(dropPincode || '').trim();
const weightKg = Number(weight);

if (!Number.isFinite(weightKg) || weightKg <= 0) {
  throw new Error('Invalid shipment weight.');
}

const selectedAccountType =
  weightKg > 5 ? 'B2B' : 'B2C';
  if (
    !/^\d{6}$/.test(pickupPin) ||
    !/^\d{6}$/.test(dropPin)
  ) {
    throw new Error(
      'Valid 6-digit pickup and delivery PIN codes are required.'
    );
  }

  if (
    ![length, width, height, weight].every(
      value =>
        Number.isFinite(Number(value)) &&
        Number(value) > 0
    )
  ) {
    throw new Error(
      'Valid parcel dimensions and weight are required.'
    );
  }

  if (!['COD', 'PREPAID'].includes(paymentMode)) {
    throw new Error('Payment mode must be COD or PREPAID.');
  }

  if (!['SURFACE', 'EXPRESS'].includes(serviceType)) {
    throw new Error(
      'Ekart service type must be SURFACE or EXPRESS.'
    );
  }

  const payload = {
    pickupPincode: pickupPin,
    dropPincode: dropPin,
    length: String(length),
    width: String(width),
    height: String(height),
    weight: String(Math.round(Number(weight) * 1000)),
    paymentType: paymentMode === 'COD' ? 'COD' : 'Prepaid',
    invoiceAmount: String(invoiceAmount),
    serviceType,
  };

  if (paymentMode === 'COD') {
    if (
      !Number.isFinite(Number(codAmount)) ||
      Number(codAmount) <= 0
    ) {
      throw new Error(
        'A valid COD amount is required for COD shipments.'
      );
    }

    payload.codAmount = String(codAmount);
  }

  console.log(
  `Ekart ${selectedAccountType} V3 serviceability request.`,
  { weightKg }
);

  return ekartRequest(
    '/data/v3/serviceability',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
    selectedAccountType
  );
}

// TEST EKART LARGE SHIPMENT SERVICEABILITY ACCESS
// TEST EKART LARGE SHIPMENT SERVICEABILITY ACCESS
async function testEkartLargeAccess() {
  return ekartRequest(
    '/data/serviceability/bulk/LARGE?format=JSON',
    {},
    'B2C'
  );
}
// CHECK EKART LARGE PINCODE SERVICEABILITY
async function checkEkartLargeServiceability({
  pickupPincode,
  dropPincode,
  paymentMode,
}) {
  const now = Date.now();

  // DOWNLOAD DATA ONLY WHEN CACHE IS EMPTY OR EXPIRED
  if (
    !ekartLargeServiceabilityCache.records ||
    now >= ekartLargeServiceabilityCache.expiresAt
  ) {
    const data = await testEkartLargeAccess();

    const records = Array.isArray(data?.serviceability)
      ? data.serviceability
      : [];

    if (!records.length) {
      throw new Error(
        'Ekart LARGE serviceability data is unavailable.'
      );
    }

    ekartLargeServiceabilityCache.records = new Map(
      records.map(item => [
        String(item.pincode),
        item,
      ])
    );

    ekartLargeServiceabilityCache.expiresAt =
      now + EKART_LARGE_CACHE_DURATION;
  }

  const records = ekartLargeServiceabilityCache.records;

  const pickup = records.get(String(pickupPincode));
  const delivery = records.get(String(dropPincode));

  const isCOD = paymentMode === 'COD';

  const pickupServiceable = pickup?.fm === true;

  const deliveryServiceable = isCOD
    ? delivery?.lmCod === true
    : delivery?.lmPrepaid === true;

  return {
    serviceable: pickupServiceable && deliveryServiceable,
    pickupServiceable,
    deliveryServiceable,
    pickupPincode,
    dropPincode,
  };
}
// GET EKART B2B SHIPPING RATE ESTIMATE
async function getEkartShippingRateEstimate({
  pickupPincode,
  dropPincode,
  invoiceAmount,
  weight,
  length,
  width,
  height,
  serviceType,
  codAmount,
  accountType = 'B2B',
}) {
  const pickupPin = String(pickupPincode || '').trim();
  const dropPin = String(dropPincode || '').trim();
  const weightKg = Number(weight);

  if (!/^\d{6}$/.test(pickupPin) || !/^\d{6}$/.test(dropPin)) {
    throw new Error('Valid pickup and delivery PIN codes are required.');
  }

  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new Error('Invalid shipment weight.');
  }

  if (!['SURFACE', 'EXPRESS'].includes(serviceType)) {
    throw new Error('Invalid Ekart service type.');
  }

  const payload = {
    pickupPincode: Number(pickupPin),
    dropPincode: Number(dropPin),
    invoiceAmount: Number(invoiceAmount || 0),
    weight: Math.round(weightKg * 1000),
    length: Number(length),
    height: Number(height),
    width: Number(width),
    serviceType,
  };

  if (codAmount !== undefined && codAmount !== null) {
    payload.codAmount = Number(codAmount);
  }

  return ekartRequest(
    '/data/pricing/estimate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    accountType
  );
}

// REGISTER PICKUP ADDRESS WITH EKART
async function registerEkartPickupLocation(
  pickupLocation,
  accountType = 'B2C'
) {
  const type = String(accountType).toUpperCase();

  if (!['B2C', 'B2B'].includes(type)) {
    throw new Error('Invalid Ekart account type.');
  }

  if (!pickupLocation || typeof pickupLocation !== 'object') {
    throw new Error('Pickup location details are required.');
  }

  const {
    locationName,
    contactName,
    phone,
    address,
    landmark,
    city,
    state,
    pincode,
  } = pickupLocation;

  const pin = String(pincode || '').trim();
  const phoneNumber = String(phone || '').trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error('Valid 6-digit pickup PIN code is required.');
  }

  if (!/^\d{10}$/.test(phoneNumber)) {
    throw new Error('Valid 10-digit pickup phone number is required.');
  }

  if (!address || !city || !state) {
    throw new Error('Pickup address, city and state are required.');
  }

  const alias = String(locationName || contactName || '').trim();

  if (!alias) {
    throw new Error('Pickup location name is required.');
  }

  const payload = {
    alias,
    phone: Number(phoneNumber),
    address_line1: String(address).trim(),
    address_line2: String(landmark || '').trim(),
    pincode: Number(pin),
    city: String(city).trim(),
    state: String(state).trim(),
    country: 'India',
  };

  const response = await ekartRequest(
    '/api/v2/address',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
    type
  );

  if (response?.status !== true) {
    throw new Error(
      response?.message || 'Ekart pickup registration failed.'
    );
  }

  return {
    success: true,
    alias: response.alias || alias,
    accountType: type,
    response,
  };
}


// CREATE EKART SHIPMENT
async function createEkartShipment(
  shipmentPayload,
  accountType = 'B2C'
) {
  if (
    !shipmentPayload ||
    typeof shipmentPayload !== 'object'
  ) {
    throw new Error(
      'Valid Ekart shipment details are required.'
    );
  }

  return ekartRequest(
    '/api/v1/package/create',
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(shipmentPayload),
    },
    accountType
  );
}

// CANCEL EKART SHIPMENT
async function cancelEkartShipment(
  trackingId,
  accountType = 'B2C'
) {
  if (!trackingId) {
    throw new Error('Ekart tracking ID is required.');
  }

  return ekartRequest(
    `/api/v1/package/cancel?tracking_id=${encodeURIComponent(trackingId)}`,
    { method: 'DELETE' },
    accountType
  );
}

// TRACK EKART SHIPMENT
async function trackEkartShipment(
  trackingId,
  accountType = 'B2C'
) {
  if (!trackingId) {
    throw new Error('Ekart tracking ID is required.');
  }

  return ekartRequest(
    `/api/v1/track/${encodeURIComponent(trackingId)}`,
    {},
    accountType
  );
}

// GENERATE EKART SHIPPING LABEL
async function generateEkartLabel(
  waybillNumbers,
  accountType = 'B2C'
) {
  if (
    !Array.isArray(waybillNumbers) ||
    waybillNumbers.length === 0 ||
    waybillNumbers.length > 100
  ) {
    throw new Error(
      'Provide between 1 and 100 Ekart waybill numbers.'
    );
  }

  const token = await getEkartToken(accountType);

  const response = await fetch(
    `${BASE_URL}/api/v1/package/label`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/pdf',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ids: waybillNumbers,
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();

    throw new Error(
      errorText || 'Unable to generate Ekart label.'
    );
  }

  return Buffer.from(await response.arrayBuffer());
}

module.exports = {
  getEkartCredentials,
  getEkartToken,
  ekartRequest,
  checkServiceability,
  checkV3Serviceability,
  testEkartLargeAccess,
  checkEkartLargeServiceability,
  getEkartShippingRateEstimate,
  registerEkartPickupLocation,
  createEkartShipment,
  cancelEkartShipment,
  trackEkartShipment,
  generateEkartLabel,
};