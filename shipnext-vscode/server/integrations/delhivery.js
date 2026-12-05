
require('dotenv').config();

const BASE_URL =
  process.env.DELHIVERY_BASE_URL ||
  'https://track.delhivery.com';

async function delhiveryRequest(path, options = {}) {
  const token = process.env.DELHIVERY_API_TOKEN;

  if (!token) {
    throw new Error('Delhivery API token is not configured.');
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Token ${token}`,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await response.text();

  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Invalid response from Delhivery.');
  }

  if (!response.ok) {
    console.error('Delhivery API error:', {
      status: response.status,
      data,
    });

    throw new Error(
      data.message ||
      data.detail ||
      JSON.stringify(data) ||
      `Delhivery API error: ${response.status}`
    );
  }

  return data;
}

// CHECK PINCODE SERVICEABILITY
async function checkServiceability(pincode) {
  if (!/^\d{6}$/.test(String(pincode))) {
    throw new Error('Invalid delivery pincode.');
  }

  return delhiveryRequest(
    `/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(pincode)}`
  );
}

// CREATE DELHIVERY SHIPMENT
async function createDelhiveryShipment(shipment) {
  const payload = {
    shipments: [shipment],
    pickup_location: {
      name: 'SHIPNEXT C2C',
    },
  };

  const body = new URLSearchParams({
    format: 'json',
    data: JSON.stringify(payload),
  });

  return delhiveryRequest('/api/cmu/create.json', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });
}
async function generateDelhiveryLabel(awbNumber) {
  if (!awbNumber) {
    throw new Error('Delhivery AWB number is required');
  }

  const token = process.env.DELHIVERY_API_TOKEN;

  const url = new URL(
    'https://track.delhivery.com/api/p/packing_slip'
  );

  url.searchParams.set('wbns', awbNumber);
  url.searchParams.set('pdf', 'True');

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Token ${token}`,
      Accept: 'application/pdf',
    },
  });

  if (!response.ok) {
    throw new Error(
      `Delhivery label failed: ${response.status} ${await response.text()}`
    );
  }

  return Buffer.from(await response.arrayBuffer());
}
// TRACK DELHIVERY SHIPMENT
async function trackDelhiveryShipment(awbNumber) {
  if (!awbNumber || !String(awbNumber).trim()) {
    throw new Error('Delhivery AWB number is required.');
  }

  return delhiveryRequest(
    `/api/v1/packages/json/?waybill=${encodeURIComponent(
      String(awbNumber).trim()
    )}&ref_ids=`
  );
}

module.exports = {
  delhiveryRequest,
  checkServiceability,
  createDelhiveryShipment,
  trackDelhiveryShipment,
  generateDelhiveryLabel,
};
