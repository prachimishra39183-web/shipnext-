require('dotenv').config();

const {
  createShippingXpressOrder,
  buildShippingXpressOrderPayload,
} = require('../integrations/shippingxpress');

async function test() {
  try {
    const draft = {
      deliveryName: 'ShipNext API Test',
      deliveryEmail: 'test@example.com',
      deliveryPhone: '9999999999',
      deliveryAddress: 'Test Address',
      deliveryState: 'Maharashtra',
      deliveryCity: 'Mumbai',
      deliveryPincode: '400086',

      pickupName: process.env.SHIPPINGXPRESS_WAREHOUSE_NAME,
      pickupPhone: process.env.SHIPPINGXPRESS_PICKUP_CONTACT,
      pickupAddress: process.env.SHIPPINGXPRESS_PICKUP_ADDRESS,
      pickupCity: process.env.SHIPPINGXPRESS_PICKUP_CITY,
      pickupPincode: '400086',

      paymentMode: 'PREPAID',
      productValue: 100,
      weightGrams: 25000,
      length: 50,
      width: 40,
      height: 30,
      itemName: 'API Test Shipment',
      itemDescription: 'Delhivery B2B integration test',
    };

    const orderId = `SN-B2B-TEST-${Date.now()}`;

    const payload = buildShippingXpressOrderPayload(
      draft,
      orderId,
      'DELHIVERY_B2B'
    );

    console.log('Submitting test payload to ShippingXpress...');
    console.log('Pickup state from .env:', process.env.SHIPPINGXPRESS_PICKUP_STATE);
console.log('Pickup state in payload:', payload.pickup_location.state);
console.log('Pickup location payload:', payload.pickup_location);

    const result = await createShippingXpressOrder(payload);

    console.log('API RESPONSE:');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('B2B API TEST FAILED:', error.message);
  }
}

test();