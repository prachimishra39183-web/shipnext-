
require('dotenv').config();

const BASE_URL = 'https://app.elite.ekartlogistics.in';

let cachedToken = null;
let tokenExpiresAt = 0;

// GENERATE AND CACHE EKART ACCESS TOKEN
async function getEkartToken() {
  // Reuse token until 5 minutes before expiry
  if (cachedToken && Date.now() < tokenExpiresAt - 5 * 60 * 1000) {
    return cachedToken;
  }

  const clientId = process.env.EKART_CLIENT_ID;
  const username = process.env.EKART_USERNAME;
  const password = process.env.EKART_PASSWORD;

  if (!clientId || !username || !password) {
    throw new Error('Ekart credentials are not configured.');
  }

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
    console.error('Ekart authentication error:', {
      status: response.status,
      message: data.message || data.error || 'Authentication failed',
    });

    throw new Error(
      data.message || data.error || 'Ekart authentication failed.'
    );
  }

  if (!data.access_token) {
    throw new Error('Ekart did not return an access token.');
  }

  cachedToken = data.access_token;

  tokenExpiresAt =
    Date.now() + Number(data.expires_in || 86400) * 1000;

  return cachedToken;
}

// COMMON EKART API REQUEST
async function ekartRequest(path, options = {}) {
  const token = await getEkartToken();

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
    console.error('Ekart API error:', {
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
// CHECK EKART PINCODE SERVICEABILITY
async function checkServiceability(pincode) {
  const pin = String(pincode || '').trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error('Enter a valid 6-digit PIN code.');
  }

  const response = await ekartRequest(
    `/api/v2/serviceability/${encodeURIComponent(pin)}`
  );

  console.log(
    'EKART V2 SERVICEABILITY:',
    JSON.stringify(response, null, 2)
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
}) {
  const pickupPin = String(pickupPincode || '').trim();
  const dropPin = String(dropPincode || '').trim();

  if (!/^\d{6}$/.test(pickupPin) || !/^\d{6}$/.test(dropPin)) {
    throw new Error('Valid 6-digit pickup and delivery PIN codes are required.');
  }

  if (![length, width, height, weight].every(
    value => Number.isFinite(Number(value)) && Number(value) > 0
  )) {
    throw new Error('Valid parcel dimensions and weight are required.');
  }

  if (!['COD', 'PREPAID'].includes(paymentMode)) {
    throw new Error('Payment mode must be COD or PREPAID.');
  }

  if (!['SURFACE', 'EXPRESS'].includes(serviceType)) {
    throw new Error('Ekart service type must be SURFACE or EXPRESS.');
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
    if (!Number.isFinite(Number(codAmount)) || Number(codAmount) <= 0) {
      throw new Error('A valid COD amount is required for COD shipments.');
    }

    payload.codAmount = String(codAmount);
  }
console.log('EKART V3 REQUEST PAYLOAD:', payload);
  return ekartRequest('/data/v3/serviceability', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

// CREATE EKART SHIPMENT
async function createEkartShipment(shipmentPayload) {
  if (!shipmentPayload || typeof shipmentPayload !== 'object') {
    throw new Error('Valid Ekart shipment details are required.');
  }

  return ekartRequest('/api/v1/package/create', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(shipmentPayload),
  });
}

// CANCEL EKART SHIPMENT
async function cancelEkartShipment(trackingId) {
  if (!trackingId) {
    throw new Error('Ekart tracking ID is required.');
  }

  return ekartRequest(
    `/api/v1/package/cancel?tracking_id=${encodeURIComponent(trackingId)}`,
    { method: 'DELETE' }
  );
}

// TRACK EKART SHIPMENT
async function trackEkartShipment(trackingId) {
  if (!trackingId) {
    throw new Error('Ekart tracking ID is required.');
  }

  return ekartRequest(
    `/api/v1/track/${encodeURIComponent(trackingId)}`
  );
}

// GENERATE EKART SHIPPING LABEL
async function generateEkartLabel(waybillNumbers) {
  if (
    !Array.isArray(waybillNumbers) ||
    waybillNumbers.length === 0 ||
    waybillNumbers.length > 100
  ) {
    throw new Error('Provide between 1 and 100 Ekart waybill numbers.');
  }

  const token = await getEkartToken();

  const response = await fetch(
    `${BASE_URL}/api/v1/package/label`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/pdf',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: waybillNumbers }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || 'Unable to generate Ekart label.');
  }

  return Buffer.from(await response.arrayBuffer());
}
module.exports = {
  getEkartToken,
  ekartRequest,
  checkServiceability,
  checkV3Serviceability,
  createEkartShipment,
  cancelEkartShipment,
  trackEkartShipment,
  generateEkartLabel,
};