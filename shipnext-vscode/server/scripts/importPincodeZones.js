
const path = require('path');
const XLSX = require('xlsx');
const prisma = require('../prisma');

const FILE_PATH = path.join(
  __dirname,
  '../data/MASTER PINCODE FOR SHIPNEXT.xlsx'
);

async function main() {
  console.log('Reading master pincode workbook...');

  const workbook = XLSX.readFile(FILE_PATH);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  const rows = XLSX.utils.sheet_to_json(sheet, {
    defval: '',
  });

  const zonesByPincode = new Map();

  for (const row of rows) {
    const pincode = String(row.pincode || '').trim();
    const rawZone = String(row.ZONE || '').trim().toUpperCase();

    const zone = rawZone.replace(/^ZONE\s*/, '');

    if (!/^\d{6}$/.test(pincode)) continue;
    if (!['A', 'B', 'C', 'D', 'E'].includes(zone)) continue;

    // Keep the first occurrence of each pincode.
    if (zonesByPincode.has(pincode)) continue;

    zonesByPincode.set(pincode, {
      pincode,
      zone,
      district: String(row.district || '').trim() || null,
      state: String(row.statename || '').trim() || null,
    });
  }

  console.log(`Unique pincodes prepared: ${zonesByPincode.size}`);

const records = Array.from(zonesByPincode.values());

const BATCH_SIZE = 500;
let inserted = 0;

for (let i = 0; i < records.length; i += BATCH_SIZE) {
  const batch = records.slice(i, i + BATCH_SIZE);

  const result = await prisma.pincodeZone.createMany({
    data: batch,
    skipDuplicates: true,
  });

  inserted += result.count;

  console.log(
    `Processed ${Math.min(i + BATCH_SIZE, records.length)} / ${records.length}`
  );
}


  const skipped = records.length - inserted;

  console.log('Pincode zone import completed.');
  console.log(`Inserted: ${inserted}`);
  console.log(`Already existing (skipped): ${skipped}`);
  console.log(`Total processed: ${records.length}`);
}

main()
  .catch((error) => {
    console.error('Pincode zone import failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
