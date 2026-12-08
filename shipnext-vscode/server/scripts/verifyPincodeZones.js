const prisma = require('../prisma');

async function main() {
  const total = await prisma.pincodeZone.count();

  console.log('Total pincode zones:', total);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });