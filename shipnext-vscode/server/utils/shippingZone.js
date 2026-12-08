
const prisma = require('../prisma');

async function getPincodeZone(pincode) {
  const pin = String(pincode || '').trim();

  if (!/^\d{6}$/.test(pin)) {
    throw new Error(`Invalid pincode: ${pin}`);
  }

  const record = await prisma.pincodeZone.findUnique({
    where: { pincode: pin },
    select: {
      pincode: true,
      zone: true,
      district: true,
      state: true,
    },
  });

  if (!record) {
    throw new Error(`Pricing zone not found for pincode ${pin}.`);
  }

  const zone = String(record.zone).trim().toUpperCase();

  if (!['A', 'B', 'C', 'D', 'E'].includes(zone)) {
    throw new Error(`Invalid pricing zone ${zone} for pincode ${pin}.`);
  }

  return {
    pincode: record.pincode,
    zone,
    district: record.district,
    state: record.state,
  };
}

async function getPickupAndDeliveryZones(
  pickupPincode,
  deliveryPincode
) {
  const [pickup, delivery] = await Promise.all([
    getPincodeZone(pickupPincode),
    getPincodeZone(deliveryPincode),
  ]);

  return {
    pickup,
    delivery,
    pickupZone: pickup.zone,
    deliveryZone: delivery.zone,
  };
}

module.exports = {
  getPincodeZone,
  getPickupAndDeliveryZones,
};
