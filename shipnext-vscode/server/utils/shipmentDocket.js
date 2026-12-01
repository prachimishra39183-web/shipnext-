
const crypto = require('crypto');

const TIME_ZONE = 'Asia/Kolkata';
const CUTOFF_HOUR = 16;

function getProcessingDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  const processingDate = new Date(
    Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day)
    )
  );

  if (Number(values.hour) >= CUTOFF_HOUR) {
    processingDate.setUTCDate(
      processingDate.getUTCDate() + 1
    );
  }

  return processingDate;
}

function generateDocketNumber({
  shippingMode,
  recipientPaymentMode,
  shipmentType,
  isMultiple = false,
  now = new Date(),
}) {
  const paymentMode = String(
    recipientPaymentMode || 'PREPAID'
  ).toUpperCase();

  if (!['PREPAID', 'COD'].includes(paymentMode)) {
    throw new Error(`Invalid payment mode: ${paymentMode}`);
  }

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

  // Use existing ShipNext 4 PM IST processing-date rule
  const processingDate = getProcessingDate(now);

  const date = processingDate
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, '');

  const uniqueCode = crypto
    .randomBytes(4)
    .toString('hex')
    .toUpperCase();

  return `${prefix}-${date}-${uniqueCode}`;
}

module.exports = {
  getProcessingDate,
  generateDocketNumber,
};
