require('dotenv').config();

const {
  getShippingXpressOrderDetails,
} = require('../integrations/shippingxpress');

async function test() {
  try {
    const orderId = 'SN-B2B-TEST-1796660717170';

    console.log('Checking ShippingXpress order details...');

    const result = await getShippingXpressOrderDetails(orderId);

    console.log(
      'ORDER DETAILS:',
      JSON.stringify(result, null, 2)
    );

  } catch (error) {
    console.error('ORDER DETAILS TEST FAILED:', error.message);
  }
}

test();