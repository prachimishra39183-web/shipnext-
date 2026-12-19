
const BASE_URL = (
  process.env.SHIPPINGXPRESS_BASE_URL ||
  'https://shippingxpress.in/ship'
).replace(/\/+$/, '');

function getHeaders() {
  const token = process.env.SHIPPINGXPRESS_API_TOKEN;

  if (!token) {
    throw new Error('ShippingXpress API token is not configured.');
  }

  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function shippingXpressRequest(endpoint, payload) {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });

  const responseText = await response.text();

  let data;
  try {
    data = responseText ? JSON.parse(responseText) : {};
  } catch {
    data = { rawResponse: responseText };
  }

  if (!response.ok) {
  console.error(
    'ShippingXpress validation response:',
    JSON.stringify(data, null, 2)
  );

  throw new Error(
    `ShippingXpress API error (${response.status}): ${responseText}`
  );
}

  return data;
}

async function createShippingXpressOrder(orderData) {
  console.log('ShippingXpress B2B booking request:', {
    order_id: orderData.order_id,
    weight: orderData.weight,
    shipping_mode: orderData.shipping_mode,
    pickup_pincode: orderData.pickup_location?.pincode,
    delivery_pincode: orderData.customer?.zip_code,
  });

  const result = await shippingXpressRequest(
    '/api/order/store',
    orderData
  );

  console.log(
    'ShippingXpress B2B booking response:',
    JSON.stringify(result, null, 2)
  );

  return result;
}

async function trackShippingXpressOrder(awbNumber) {
  if (!awbNumber) {
    throw new Error('ShippingXpress AWB number is required.');
  }

  return shippingXpressRequest('/api/order/tracking', {
    awb_number: String(awbNumber).trim(),
  });
}

async function getShippingXpressOrderDetails(orderId) {
  if (!orderId) {
    throw new Error('ShippingXpress order ID is required.');
  }

  return shippingXpressRequest('/api/order/details', {
    order_id: String(orderId).trim(),
  });
}
function buildShippingXpressOrderPayload(
  draft,
  orderId,
  serviceType = 'SHIPPINGXPRESS'
) {
  const allowedServices = ['DELHIVERY_B2B', 'SHIPPINGXPRESS'];

  if (!allowedServices.includes(serviceType)) {
    throw new Error('Invalid ShippingXpress service type.');
  }
  const nameParts = String(draft.deliveryName || '')
    .trim()
    .split(/\s+/);

  const firstName = nameParts.shift() || 'Customer';
  const lastName = nameParts.join(' ') || '-';

  return {
    customer: {
      first_name: firstName,
      last_name: lastName,
      email: draft.deliveryEmail,
      mobile: draft.deliveryPhone,
      address: draft.deliveryAddress,
      country: 'India',
      state: draft.deliveryState,
      city: draft.deliveryCity,
      zip_code: draft.deliveryPincode,
    },
pickup_location: {
  warehouse_name: draft.pickupName,
  contact: draft.pickupPhone,
  address_line_1: draft.pickupAddress,
  address_line_2: '',
  city: draft.pickupCity,
  state: process.env.SHIPPINGXPRESS_PICKUP_STATE || '',
  pincode: draft.pickupPincode,
},

    shipping_mode: 'Surface',
    order_date: new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
    }).format(new Date()),

    order_id: orderId,
    order_type:
      draft.paymentMode === 'COD' ? 'cod' : 'prepaid',

    total_amount: Number(draft.productValue || 0),
    weight: Number(draft.weightGrams) / 1000,

    length: Number(draft.length),
    width: Number(draft.width),
    height: Number(draft.height),

    items: [
      {
        product_name: draft.itemName || draft.itemCategory || 'Shipment',
        product_discription: draft.itemDescription || '',
        amount: Number(draft.productValue || 0),
        quantity: 1,
      },
    ],
  };
}
module.exports = {
  createShippingXpressOrder,
  trackShippingXpressOrder,
  getShippingXpressOrderDetails,
  buildShippingXpressOrderPayload,
};