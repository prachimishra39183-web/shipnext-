require('dotenv').config();

const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  }),
});

async function main() {
  const result = await prisma.skykingDocket.groupBy({
    by: ['status'],
    _count: {
      _all: true,
    },
  });

  console.log('Skyking docket status:', result);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });