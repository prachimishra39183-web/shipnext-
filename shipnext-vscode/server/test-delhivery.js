
require('dotenv').config();
const token = process.env.DELHIVERY_API_TOKEN || '';

console.log('Token diagnostic:', {
  exists: Boolean(token),
  length: token.length,
  dotSegments: token.split('.').length,
  containsPlaceholder: /your_existing_token|paste_your_token/i.test(token),
  hasWhitespace: /\s/.test(token),
});

const {
  checkServiceability,
} = require('./integrations/delhivery');

async function testDelhivery() {
  try {
    console.log('Testing Delhivery API...');

    const result = await checkServiceability('400001');

    console.log('Delhivery API response:');
    console.dir(result, { depth: null });

  } catch (error) {
    console.error('Delhivery test failed:', error.message);
  }
}

testDelhivery();
