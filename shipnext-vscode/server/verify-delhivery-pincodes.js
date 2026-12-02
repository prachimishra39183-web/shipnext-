
const prisma = require('./prisma');

async function main() {
  const records =
    await prisma.courierPincodeServiceability.findMany({
      where: {
        courier: 'DELHIVERY',
        pincode: {
          in: ['560001', '600001'],
        },
      },
      select: {
        courier: true,
        pincode: true,
        stateCode: true,
        district: true,
        prepaid: true,
        reversePickup: true,
        repl: true,
        cod: true,
        cash: true,
      },
    });

  console.table(records);
  console.log('Records found:', records.length);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
