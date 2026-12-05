require("dotenv").config();

const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("@prisma/client");

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL
});

const db = new PrismaClient({ adapter });

async function test() {
  try {
    const result = await db.$queryRawUnsafe("SELECT NOW()");
    console.log("DATABASE CONNECTED:", result);
  } catch (error) {
    console.error("DATABASE ERROR:", error.message);
  } finally {
    await db.$disconnect();
  }
}

test();
