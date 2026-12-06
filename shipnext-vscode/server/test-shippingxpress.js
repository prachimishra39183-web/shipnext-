require('dotenv').config();

const {
  getShippingXpressOrderDetails,
} = require('./integrations/shippingxpress');

async function testOrderDetails() {
  try {
    const orderId = 'SN-TEST-1796484502942';

    console.log('Fetching ShippingXpress order details...');

    const result =
      await getShippingXpressOrderDetails(orderId);

    console.log('\nOrder details response:');
    console.dir(result, { depth: null });

  } catch (error) {
    console.error('Order details test failed:');
    console.error(error.message);
  }
}

testOrderDetails();