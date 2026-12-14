
const BASE_URL =
  process.env.SHADOWFAX_BASE_URL ||
  'https://dale.shadowfax.in/api';

function getHeaders() {
  const token = process.env.SHADOWFAX_API_TOKEN;

  if (!token) {
    throw new Error('Shadowfax API token is not configured.');
  }

  return {
    Authorization: `Token ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function shadowfaxRequest(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...getHeaders(),
      ...(options.headers || {}),
    },
  });

  const text = await response.text();

  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Shadowfax returned an invalid response.');
  }

  if (!response.ok) {
  console.error('Shadowfax API response:', {
    status: response.status,
    data,
  });

  throw new Error(
    data.message ||
    data.detail ||
    JSON.stringify(data) ||
    `Shadowfax API error: ${response.status}`
  );
}

  return data;
}


async function checkServiceability(pincode, service = 'marketplace') {
  const allowedServices = [
    'marketplace',
    'regular',
    'seller_pickup',
    'seller_delivery',
    'customer_delivery',
    'warehouse_pickup',
    'warehouse_return',
    'customer_pickup',
  ];

  if (!allowedServices.includes(service)) {
    throw new Error('Invalid Shadowfax service type.');
  }

  const pin = String(pincode).trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error('Enter a valid 6-digit PIN code.');
  }

  const query = new URLSearchParams({
    service,
    pincodes: pin,
  });

   const response = await shadowfaxRequest(
    `/v1/clients/serviceability/?${query.toString()}`
  );

console.log('SHADOWFAX LIVE SERVICEABILITY:', {
  pincode: pin,
  service,
  response: JSON.stringify(response, null, 2),
});

  return response;
}


function getAvailableServices(response, pincode) {
  const result = Array.isArray(response)
    ? response.find(
        item => String(item.code) === String(pincode)
      )
    : null;

  const services = Array.isArray(result?.services)
    ? result.services
    : [];

  return {
    serviceable: Boolean(result),
    services,
    regular: services.includes('Regular'),
    surface: services.includes('Surface'),
    marketplace: services.includes('Marketplace'),
    surfaceMarketplace: services.includes('Surface_Mkt'),
    rts: services.includes('RTS'),
    surfaceRts: services.includes('Surface_RTS'),
    large: services.includes('Large'),
  };
}

// 2. Create forward shipment
async function createShipment(payload) {
  const result = await shadowfaxRequest(
    '/v3/clients/orders/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );

  if (result.message !== 'Success' || !result.data?.awb_number) {
    throw new Error(
      result.errors?.message ||
      result.message ||
      'Shadowfax rejected the shipment.'
    );
  }

  return result.data;
}
async function createShipment(payload) {
  const result = await shadowfaxRequest(
    '/v3/clients/orders/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );

  // TEMPORARY DEBUG LOG
  console.log(
    'SHADOWFAX FULL BOOKING RESPONSE:',
    JSON.stringify(result, null, 2)
  );

  if (result.message !== 'Success' || !result.data?.awb_number) {
    throw new Error(
      result.errors?.message ||
      result.message ||
      'Shadowfax rejected the shipment.'
    );
  }

  return result.data;
}
async function generateShadowfaxLabel(awbNumber) {
  if (!awbNumber) {
    throw new Error('Shadowfax AWB number is required');
  }
  

  const baseUrl =
    process.env.SHADOWFAX_BASE_URL ||
    'https://dale.shadowfax.in/api';

  const response = await fetch(
    `${baseUrl}/client/generate_label/`,
    {
      method: 'POST',
      headers: {
        Authorization: `Token ${process.env.SHADOWFAX_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        awb_number: awbNumber,
        file_type: 'pdf',
      }),
    }
  );

  const result = await response.json();

  if (!response.ok || result.message !== 'Success') {
    throw new Error(
      result.message || 'Shadowfax label generation failed'
    );
  }

  return result.data.label_url;
}
// 3. Generate official Shadowfax shipping label
async function generateLabel(awbNumber, fileType = 'pdf') {
  const awb = String(awbNumber || '').trim();

  if (!awb) {
    throw new Error('Shadowfax AWB number is required to generate a label.');
  }

  if (!['pdf', 'prn'].includes(fileType)) {
    throw new Error('Invalid label file type.');
  }

  const result = await shadowfaxRequest(
    '/client/generate_label/',
    {
      method: 'POST',
      body: JSON.stringify({
        awb_number: awb,
        file_type: fileType,
      }),
    }
  );

  if (result.message !== 'Success' || !result.data?.label_url) {
    throw new Error(
      result.errors?.message ||
      result.message ||
      'Shadowfax label generation failed.'
    );
  }

  return result.data;
}
// 3. Track shipment
async function trackShipment(awbNumber) {
  return shadowfaxRequest(
    `/v4/clients/orders/${encodeURIComponent(awbNumber)}/track/`
  );
}
async function testShadowfaxPickup(pincode) {
  const services = [
    'seller_pickup',
    'seller_delivery',
    'regular',
    'warehouse_pickup',
  ];

  for (const service of services) {
    try {
      const response = await checkServiceability(pincode, service);

      console.log('SHADOWFAX PICKUP TEST:', {
        pincode,
        service,
        response,
      });
    } catch (error) {
      console.error('SHADOWFAX PICKUP TEST ERROR:', {
        pincode,
        service,
        message: error.message,
      });
    }
  }
}
// 4. Cancel shipment
async function cancelShipment(awbNumber, remarks = 'ShipNext test order cancellation') {
  const awb = String(awbNumber || '').trim();

  if (!awb) {
    throw new Error('Shadowfax AWB number is required.');
  }

  const result = await shadowfaxRequest(
    '/v3/clients/orders/cancel/',
    {
      method: 'POST',
      body: JSON.stringify({
        request_id: awb,
        cancel_remarks: remarks,
      }),
    }
  );

  if (Number(result.responseCode) !== 200) {
    throw new Error(
      result.responseMsg || 'Shadowfax cancellation was not confirmed.'
    );
  }

  console.log('SHADOWFAX CANCELLATION CONFIRMED:', result);

  return result;
}
module.exports = {
  checkServiceability,
  getAvailableServices,
  createShipment,
    generateLabel,
  trackShipment,
  cancelShipment,
  testShadowfaxPickup,
};