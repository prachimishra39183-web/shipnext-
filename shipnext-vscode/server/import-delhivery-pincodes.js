
const fs = require('fs');
const path = require('path');
const prisma = require('./prisma');

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '"') {
      if (insideQuotes && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      row.push(field.trim());
      field = '';
    } else if ((char === '\n' || char === '\r') && !insideQuotes) {
      if (char === '\r' && text[i + 1] === '\n') i++;

      row.push(field.trim());

      if (row.some(value => value !== '')) {
        rows.push(row);
      }

      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  row.push(field.trim());

  if (row.some(value => value !== '')) {
    rows.push(row);
  }

  return rows;
}

function isYes(value) {
  return String(value).trim().toUpperCase() === 'Y';
}

async function main() {
  const filePath = path.join(
    __dirname,
    'data',
    'delhivery-pincodes.csv'
  );

  if (!fs.existsSync(filePath)) {
    throw new Error(`CSV file not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf8')
    .replace(/^\uFEFF/, '');

  const rows = parseCSV(content);

  if (rows.length < 2) {
    throw new Error('CSV is empty or has no data rows.');
  }

  const headers = rows[0].map(header =>
    header.trim().toLowerCase()
  );

  const requiredHeaders = [
    'pincode',
    'state code',
    'district',
    'prepaid',
    'reverse pickup',
    'repl',
    'cod',
    'cash',
  ];

  for (const header of requiredHeaders) {
    if (!headers.includes(header)) {
      throw new Error(`Missing CSV column: ${header}`);
    }
  }

  const column = name => headers.indexOf(name);

  const records = rows.slice(1).map(row => ({
    pincode: String(row[column('pincode')] || '').trim(),
    stateCode: String(row[column('state code')] || '').trim(),
    district: String(row[column('district')] || '').trim(),

    prepaid: isYes(row[column('prepaid')]),
    reversePickup: isYes(row[column('reverse pickup')]),
    repl: isYes(row[column('repl')]),
    cod: isYes(row[column('cod')]),
    cash: isYes(row[column('cash')]),
  })).filter(record =>
    /^\d{6}$/.test(record.pincode)
  );

  // Remove duplicate pincodes.
  const uniqueRecords = [
    ...new Map(
      records.map(record => [record.pincode, record])
    ).values(),
  ];

  if (uniqueRecords.length === 0) {
    throw new Error('No valid six-digit pincodes found.');
  }

  console.log(
    `Found ${uniqueRecords.length} unique Delhivery pincodes.`
  );

  const batchSize = 500;

  for (let i = 0; i < uniqueRecords.length; i += batchSize) {
    const batch = uniqueRecords.slice(i, i + batchSize);

    // Insert new Delhivery records.
    await prisma.courierPincodeServiceability.createMany({
      data: batch.map(record => ({
        courier: 'DELHIVERY',
        ...record,
      })),
      skipDuplicates: true,
    });

    // Update existing Delhivery records.
    // Group identical values to reduce database queries.
    const groups = new Map();

    for (const record of batch) {
      const values = {
        stateCode: record.stateCode || null,
        district: record.district || null,
        prepaid: record.prepaid,
        reversePickup: record.reversePickup,
        repl: record.repl,
        cod: record.cod,
        cash: record.cash,
      };

      const key = JSON.stringify(values);

      if (!groups.has(key)) {
        groups.set(key, {
          values,
          pincodes: [],
        });
      }

      groups.get(key).pincodes.push(record.pincode);
    }

    for (const group of groups.values()) {
      await prisma.courierPincodeServiceability.updateMany({
        where: {
          courier: 'DELHIVERY',
          pincode: {
            in: group.pincodes,
          },
        },
        data: group.values,
      });
    }

    console.log(
      `Processed ${Math.min(i + batchSize, uniqueRecords.length)}/${uniqueRecords.length}`
    );
  }

  const total = await prisma.courierPincodeServiceability.count({
    where: {
      courier: 'DELHIVERY',
    },
  });

  console.log('Delhivery pincode import completed.');
  console.log(`Total Delhivery records in database: ${total}`);
}

main()
  .catch(error => {
    console.error('Delhivery import failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
