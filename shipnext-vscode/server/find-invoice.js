
require('dotenv').config();

const prisma = require('./prisma');

async function main() {
  const invoice = await prisma.shipmentInvoice.findFirst({
    where: {
      docketNumber: 'SNGSC-20261204-35356530',
    },
    select: {
  id: true,
  invoiceNumber: true,
  docketNumber: true,
  totalAmount: true,
  refrensStatus: true,
  refrensInvoiceId: true,
  refrensInvoiceNumber: true,
  refrensPdfUrl: true,
},
  });

  console.log('SHIPNEXT INVOICE:', invoice);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
