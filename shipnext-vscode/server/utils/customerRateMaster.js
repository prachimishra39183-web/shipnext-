
async function calculateAssignedCustomerRate({
  db,
  customerId,
  weightGrams,
  deliveryZone,
}) {
  const assignment = await db.customerRateAssignment.findUnique({
    where: { customerId },
    include: {
      rateMaster: {
        include: {
          slabs: {
            include: { zoneRates: true },
            orderBy: { startsAfterWeightGrams: 'asc' },
          },
          charges: true,
        },
      },
    },
  });

  // No special assignment: caller must use normal courier pricing.
  if (!assignment) {
    return null;
  }

  const rateMaster = assignment.rateMaster;
  const now = new Date();

  if (
    !rateMaster ||
    !rateMaster.isActive ||
    new Date(rateMaster.effectiveFrom) > now ||
    (rateMaster.effectiveTo &&
      new Date(rateMaster.effectiveTo) < now)
  ) {
    throw new Error(
      'Your assigned Rate Master is inactive or expired. Please contact ShipNext Admin.'
    );
  }

  const weight = Number(weightGrams);

  if (!Number.isFinite(weight) || weight <= 0) {
    throw new Error('Invalid shipment weight for Rate Master calculation.');
  }

  const applicableSlab = rateMaster.slabs.find(
    (slab) =>
      weight > Number(slab.startsAfterWeightGrams) &&
      weight <= Number(slab.endsAtWeightGrams)
  );

  if (!applicableSlab) {
    throw new Error(
      'No applicable weight slab found in your assigned Rate Master.'
    );
  }

  const applicableZoneRate = applicableSlab.zoneRates.find(
    (item) => item.zone === deliveryZone
  );

  if (!applicableZoneRate) {
    throw new Error(
      'No rate is configured for this delivery zone in your assigned Rate Master.'
    );
  }

  let shippingCharge = 0;

  if (rateMaster.slabCalculationMethod === 'CUMULATIVE') {
    const slabsToCharge = rateMaster.slabs.filter(
      (slab) =>
        Number(slab.endsAtWeightGrams) <=
        Number(applicableSlab.endsAtWeightGrams)
    );

    for (const slab of slabsToCharge) {
      const zoneRate = slab.zoneRates.find(
        (item) => item.zone === deliveryZone
      );

      if (!zoneRate) {
        throw new Error(
          'A required cumulative slab rate is missing for this delivery zone.'
        );
      }

      shippingCharge += Number(zoneRate.rate);
    }
  } else {
    shippingCharge = Number(applicableZoneRate.rate);
  }

  if (!Number.isFinite(shippingCharge) || shippingCharge <= 0) {
    throw new Error('Invalid shipping charge in your assigned Rate Master.');
  }

  return {
    shippingCharge,
    pricingBasis: 'RATE_MASTER',
  };
}

module.exports = {
  calculateAssignedCustomerRate,
};
