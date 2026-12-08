

require('dotenv').config();

const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function seedSkykingDockets() {
  const start = 966471701;
  const end = 966472200;

  let inserted = 0;

  try {
    for (let number = start; number <= end; number++) {
      const docketNumber = String(number);

      await prisma.skykingDocket.upsert({
        where: { docketNumber },
        update: {},
        create: {
          docketNumber,
          status: 'AVAILABLE',
        },
      });

      inserted++;
    }

    const total = await prisma.skykingDocket.count();

    console.log('Skyking docket seeding completed.');
    console.log('Numbers processed:', inserted);
    console.log('Total docket records:', total);
  } catch (error) {
    console.error('Skyking docket seeding failed:', error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

seedSkykingDockets();
