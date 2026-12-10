
const REFRENS_API_URL = 'https://api.refrens.com';

async function getRefrensAccessToken() {
  const appId = process.env.REFRENS_APP_ID;
  const appSecret = process.env.REFRENS_APP_SECRET;

  if (!appId || !appSecret) {
    throw new Error('Refrens App ID or App Secret is missing in backend environment variables.');
  }

  const response = await fetch(`${REFRENS_API_URL}/authentication`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      strategy: 'app-secret',
      appId,
      appSecret
    })
  });

  const data = await response.json();

  if (!response.ok || !data.accessToken) {
    throw new Error(
      data.message || `Refrens authentication failed (HTTP ${response.status}).`
    );
  }

  return {
    accessToken: data.accessToken,
    appName: data.name || null
  };
}


async function createRefrensInvoice({ invoiceId, payload }) {
  const urlKey = process.env.REFRENS_URL_KEY;

  if (!urlKey) {
    throw new Error('REFRENS_URL_KEY is missing.');
  }

  const { accessToken } = await getRefrensAccessToken();

  const response = await fetch(
    `${REFRENS_API_URL}/businesses/${encodeURIComponent(urlKey)}/invoices`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'Idempotency-Key': `shipnext-${invoiceId}`,
      },
      body: JSON.stringify(payload),
    }
  );

  const data = await response.json();

  if (!response.ok || !data._id) {
    throw new Error(
      data.message || `Refrens invoice creation failed (HTTP ${response.status}).`
    );
  }

  return {
    refrensInvoiceId: data._id,
    refrensInvoiceNumber: data.invoiceNumber || null,
    refrensPdfUrl: data.share?.pdf || null,
    refrensViewUrl: data.share?.link || null,
    status: data.status || 'UNPAID',
  };
}

async function getRefrensInvoices() {
  const urlKey = process.env.REFRENS_URL_KEY;

  if (!urlKey) {
    throw new Error('REFRENS_URL_KEY is missing.');
  }

  const { accessToken } = await getRefrensAccessToken();

  const response = await fetch(
    `${REFRENS_API_URL}/businesses/${encodeURIComponent(urlKey)}/invoices?$limit=1`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || `Refrens invoice-list test failed (HTTP ${response.status}).`
    );
  }

  return {
    total: data.total ?? 0,
    invoices: Array.isArray(data.data) ? data.data : [],
  };
}

module.exports = {
  getRefrensAccessToken,
  createRefrensInvoice,
  getRefrensInvoices,
};
