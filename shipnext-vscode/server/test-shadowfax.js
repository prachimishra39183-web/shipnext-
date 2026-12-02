require('dotenv').config();

const {
  testShadowfaxPickup,
} = require('./integrations/shadowfax');

async function runTest() {
  try {
    await testShadowfaxPickup('110001');
  } catch (error) {
    console.error('Shadowfax test failed:', error.message);
  }
}

runTest();