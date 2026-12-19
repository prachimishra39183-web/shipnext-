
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


async function delhiveryRequestWithToken(
  baseUrl,
  path,
  token,
  authType = 'Token',
  options = {}
) {
  if (!token) {
    throw new Error('Delhivery API token is not configured.');
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    method: options.method || 'GET',
    headers: {
      Authorization: `${authType} ${token}`,
      Accept: 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(60000),
  });

  const responseText = await response.text();

  let data;

  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error('Invalid response from Delhivery.');
  }

  if (!response.ok) {
    const errorDetails =
      data.message ||
      (typeof data.error === 'object'
        ? JSON.stringify(data.error)
        : data.error) ||
      JSON.stringify(data);

    throw new Error(
      `Delhivery API error (${response.status}): ${errorDetails}`
    );
  }

  return data;
}

const DELHIVERY_HEAVY_BASE_URL =
  process.env.DELHIVERY_HEAVY_BASE_URL ||
  'https://track.delhivery.com';

const DELHIVERY_B2B_BASE_URL =
  process.env.DELHIVERY_B2B_BASE_URL ||
  'https://ltl-clients-api.delhivery.com';

// CHECK DELHIVERY B2C HEAVY SERVICEABILITY
async function checkDelhiveryHeavyServiceability(pincode) {
  const pin = String(pincode).trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error('Invalid delivery pincode.');
  }

  const params = new URLSearchParams({
    product_type: 'Heavy',
    pincode: pin,
  });

  return delhiveryRequestWithToken(
    DELHIVERY_HEAVY_BASE_URL,
    `/api/dc/fetch/serviceability/pincode?${params}`,
    process.env.DELHIVERY_HEAVY_API_TOKEN,
    'Token'
  );
}


// CHECK DELHIVERY B2B SERVICEABILITY
async function checkDelhiveryB2BServiceability(pincode, weight) {
  const pin = String(pincode).trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error('Invalid delivery pincode.');
  }

  const params = new URLSearchParams();

  if (weight !== undefined && weight !== null) {
    const weightValue = Number(weight);

    if (!Number.isFinite(weightValue) || weightValue <= 0) {
      throw new Error('Invalid shipment weight.');
    }

    params.set('weight', String(weightValue));
  }

  const query = params.toString() ? `?${params}` : '';

  return delhiveryRequestWithToken(
    DELHIVERY_B2B_BASE_URL,
    `/pincode-service/${encodeURIComponent(pin)}${query}`,
    process.env.DELHIVERY_B2B_API_TOKEN,
    'Bearer'
  );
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


async function registerDelhiveryPickupLocation(
  {
    name,
    phone,
    pincode,
    address,
    city,
    email,
    registeredName,
    returnAddress,
    returnCity,
    returnPincode,
    returnState,
  },
  accountType = 'B2C'
) {
  if (!name || !phone || !pincode || !address || !returnAddress) {
    throw new Error('Required Delhivery warehouse details are missing.');
  }

  if (!/^\d{10}$/.test(String(phone).trim())) {
    throw new Error('Invalid pickup phone number.');
  }

  if (!/^\d{6}$/.test(String(pincode).trim())) {
    throw new Error('Invalid pickup pincode.');
  }

  const payload = {
    name: String(name).trim(),
    phone: String(phone).trim(),
    pin: String(pincode).trim(),
    address: String(address).trim(),
    city: String(city || '').trim(),
    country: 'India',
    return_address: String(returnAddress).trim(),
    return_city: String(returnCity || city || '').trim(),
    return_pin: String(returnPincode || pincode).trim(),
    return_state: String(returnState || '').trim(),
    return_country: 'India',
    ...(email ? { email: String(email).trim() } : {}),
    ...(registeredName
      ? { registered_name: String(registeredName).trim() }
      : {}),
  };

  if (accountType === 'B2C_HEAVY') {
    return delhiveryRequestWithToken(
      DELHIVERY_HEAVY_BASE_URL,
      '/api/backend/clientwarehouse/create/',
      process.env.DELHIVERY_HEAVY_API_TOKEN,
      'Token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
  }

  if (accountType !== 'B2C') {
    throw new Error('Invalid Delhivery pickup account type.');
  }

  return delhiveryRequest(
    '/api/backend/clientwarehouse/create/',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
}


// CREATE DELHIVERY SHIPMENT

async function createDelhiveryShipment(shipment, pickupWarehouseName) {
  if (!pickupWarehouseName) {
    throw new Error('Delhivery pickup warehouse name is required.');
  }

  const payload = {
    shipments: [shipment],
    pickup_location: {
      name: pickupWarehouseName,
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

async function createDelhiveryHeavyShipment(shipment, pickupWarehouseName) {
  if (!pickupWarehouseName) {
    throw new Error('Delhivery pickup warehouse name is required.');
  }

  const payload = {
    shipments: [shipment],
    pickup_location: {
      name: pickupWarehouseName,
    },
  };

  const body = new URLSearchParams({
    format: 'json',
    data: JSON.stringify(payload),
  });

  return delhiveryRequestWithToken(
    DELHIVERY_HEAVY_BASE_URL,
    '/api/cmu/create.json',
    process.env.DELHIVERY_HEAVY_API_TOKEN,
    'Token',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    }
  );
}
  



 
async function generateDelhiveryLabel(
  awbNumber,
  accountType = 'B2C'
) {
  if (!awbNumber || !String(awbNumber).trim()) {
    throw new Error('Delhivery AWB number is required.');
  }

  const isHeavy = accountType === 'B2C_HEAVY';

  const token = isHeavy
    ? process.env.DELHIVERY_HEAVY_API_TOKEN
    : process.env.DELHIVERY_API_TOKEN;

  const baseUrl = isHeavy
    ? DELHIVERY_HEAVY_BASE_URL
    : BASE_URL;

  if (!token) {
    throw new Error(
      `Delhivery ${accountType} API token is missing.`
    );
  }

  const url = new URL(
    '/api/p/packing_slip',
    baseUrl
  );

  url.searchParams.set('wbns', String(awbNumber).trim());
  url.searchParams.set('pdf', 'True');

  console.log('DELHIVERY LABEL API DEBUG:', {
  accountType,
  awb: String(awbNumber).trim(),
  baseUrl,
  endpoint: url.toString(),
  heavyTokenConfigured: Boolean(process.env.DELHIVERY_HEAVY_API_TOKEN),
  standardTokenConfigured: Boolean(process.env.DELHIVERY_API_TOKEN),
});
  // Request the label from Delhivery
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Token ${token}`,
      Accept: 'application/pdf, application/json',
    },
    signal: AbortSignal.timeout(60000),
  });

  if (!response.ok) {
    const errorText = await response.text();

    throw new Error(
      `Delhivery label failed: ${response.status} ${errorText}`
    );
  }

  const contentType = (
    response.headers.get('content-type') || ''
  ).toLowerCase();

  let pdfBuffer;

  // CASE 1: Delhivery directly returns the PDF
  if (contentType.includes('application/pdf')) {
    pdfBuffer = Buffer.from(await response.arrayBuffer());
  }

  // CASE 2: Delhivery returns JSON with a PDF download link
  else if (contentType.includes('application/json')) {
    const data = await response.json();
console.log('DELHIVERY LABEL API RESPONSE:', {
  accountType,
  awb: String(awbNumber).trim(),
  response: data,
});
    const pdfUrl =
      data?.packages?.[0]?.pdf_download_link;

    if (!pdfUrl) {
      throw new Error(
        `Delhivery did not provide a PDF download link: ${JSON.stringify(data)}`
      );
    }

    let downloadUrl;

    try {
      downloadUrl = new URL(pdfUrl);
    } catch {
      throw new Error('Delhivery returned an invalid PDF download URL.');
    }

    if (downloadUrl.protocol !== 'https:') {
      throw new Error('Invalid Delhivery PDF download URL.');
    }

    // Download the actual PDF.
    // Do not forward the API token to the download host.
    const pdfResponse = await fetch(downloadUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/pdf',
      },
      signal: AbortSignal.timeout(60000),
    });

    if (!pdfResponse.ok) {
      const errorText = await pdfResponse.text();

      throw new Error(
        `Delhivery PDF download failed: ${pdfResponse.status} ${errorText}`
      );
    }

    pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer());
  } else {
    const responseText = await response.text();

    throw new Error(
      `Unexpected Delhivery label response (${contentType}): ${responseText}`
    );
  }

  // Verify that the downloaded file is actually a PDF.
  if (
    !pdfBuffer ||
    pdfBuffer.length < 5 ||
    pdfBuffer.subarray(0, 5).toString() !== '%PDF-'
  ) {
    throw new Error('Downloaded Delhivery label is not a valid PDF.');
  }

  return pdfBuffer;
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
  checkDelhiveryHeavyServiceability,
  checkDelhiveryB2BServiceability,
  createDelhiveryShipment,
  trackDelhiveryShipment,
  generateDelhiveryLabel,
  createDelhiveryHeavyShipment,
  registerDelhiveryPickupLocation,
};