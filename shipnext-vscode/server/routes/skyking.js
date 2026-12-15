
const express = require('express');
const router = express.Router();

const { authenticateToken } = require('../middleware/auth');

const SKYKING_TRACKING_URL = process.env.SKYKING_TRACKING_URL;
const SKYKING_EMAIL = process.env.SKYKING_EMAIL;
const SKYKING_API_KEY = process.env.SKYKING_API_KEY;

// REUSABLE SKYKING TRACKING FUNCTION
async function trackSkykingShipment(cnote) {
  cnote = String(cnote || '').trim();

  if (!cnote || !/^[a-zA-Z0-9-]+$/.test(cnote)) {
    throw new Error('A valid Skyking consignment number is required.');
  }

  if (!SKYKING_TRACKING_URL || !SKYKING_EMAIL || !SKYKING_API_KEY) {
    throw new Error('Skyking tracking configuration is missing.');
  }

  const url = new URL(SKYKING_TRACKING_URL);

  url.searchParams.set('cnote', cnote);
  url.searchParams.set('key', SKYKING_API_KEY);
  url.searchParams.set('email', SKYKING_EMAIL);

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(20000),
  });

  const responseText = await response.text();

  let trackingData;

  try {
    trackingData = JSON.parse(responseText);
  } catch {
    throw new Error('Skyking returned an invalid tracking response.');
  }

  if (!response.ok) {
    throw new Error('Unable to retrieve tracking from Skyking.');
  }

  return trackingData;
  console.log('SKYKING RAW API RESPONSE:', responseText);
}

// EXISTING SKYKING TRACKING ENDPOINT
router.get('/track/:cnote', authenticateToken, async (req, res) => {
  try {
    const cnote = String(req.params.cnote || '').trim();

    const trackingData = await trackSkykingShipment(cnote);

    return res.json({
      success: true,
      courier: 'SKYKING',
      consignmentNumber: cnote,
      tracking: trackingData,
    });

  } catch (error) {
    console.error('Skyking tracking error:', error.message);

    return res.status(
      error.name === 'TimeoutError' ? 504 : 502
    ).json({
      success: false,
      message: error.message,
    });
  }
});

// Export router AND reusable tracking function
module.exports = router;
module.exports.trackSkykingShipment = trackSkykingShipment;
