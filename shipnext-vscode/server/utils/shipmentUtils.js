
const crypto = require('crypto');

const TIME_ZONE = 'Asia/Kolkata';
const CUTOFF_HOUR = 16;

function getProcessingDate(now = new Date()) {
  const indiaTime = new Date(
    now.toLocaleString('en-US', { timeZone: TIME_ZONE })
  );

  if (indiaTime.getHours() >= CUTOFF_HOUR) {
    indiaTime.setDate(indiaTime.getDate() + 1);
  }

  const year = indiaTime.getFullYear();
  const month = indiaTime.getMonth();
  const day = indiaTime.getDate();

  return new Date(Date.UTC(year, month, day));
}

function generateDocketNumber({
  shippingMode,
  recipientPaymentMode,
  shipmentType,
  isMultiple = false,
  now = new Date(),
}) {
  const paymentMode =
    String(recipientPaymentMode || 'PREPAID').toUpperCase();

  let prefix;

  // Multiple shipments
  if (isMultiple) {
    prefix = paymentMode === 'COD' ? 'SNMC' : 'SNMP';
  }

  // Express Air Documents
  else if (
    shippingMode === 'EXPRESS_AIR' &&
    shipmentType === 'DOCUMENT'
  ) {
    prefix = 'SNEA';
  }

  // Individual shipment prefixes
  else {
    const prefixMap = {
      EXPRESS_AIR: {
        PREPAID: 'SNEAP',
        COD: 'SNEAC',
      },
      NORMAL_AIR: {
        PREPAID: 'SNESP',
        COD: 'SNESC',
      },
      EXPRESS_SURFACE: {
        PREPAID: 'SNGEP',
        COD: 'SNGEC',
      },
      NORMAL_SURFACE: {
        PREPAID: 'SNGSP',
        COD: 'SNGSC',
      },
    };

    prefix = prefixMap[shippingMode]?.[paymentMode];
  }

  if (!prefix) {
    throw new Error(
      `Invalid docket configuration: ${shippingMode}, ${paymentMode}`
    );
  }

  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now).replace(/-/g, '');

  const uniqueCode = crypto.randomBytes(4).toString('hex').toUpperCase();

  return `${prefix}-${date}-${uniqueCode}`;
}
