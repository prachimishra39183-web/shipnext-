require('dotenv').config();

const { getEkartToken } = require('./integrations/ekart');

async function test() {
  try {
    const token = await getEkartToken('B2B');

    console.log('EKART B2B AUTHENTICATION SUCCESS');
    console.log('Token received:', Boolean(token));
  } catch (error) {
    console.error('EKART B2B AUTHENTICATION FAILED:', error.message);
  }
}

test();