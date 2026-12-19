
const roundMoney = (amount) =>
  Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

function calculateCustomerCharges({
  shippingCharge,
  paymentMode,
  codAmount = 0,
  courier,
  courierRiskCharge = 0,
  rateMaster = null,
  riskType = 'OWNER_RISK',
  productValue = 0,
    riskParcels = [],
}) {
  const shipping = Number(shippingCharge);
  const mode = String(paymentMode || '').toUpperCase();
  const selectedCourier = String(courier || '').toUpperCase();
  const cod = Number(codAmount);
  const value = Number(productValue);
  const normalizedRiskType = String(riskType || 'OWNER_RISK').toUpperCase();

  if (!Number.isFinite(shipping) || shipping <= 0) {
    throw new Error('Invalid shipping charge.');
  }

  if (!['PREPAID', 'COD'].includes(mode)) {
    throw new Error('Please select a valid payment mode.');
  }

  if (selectedCourier === 'SKYKING' && mode === 'COD') {
    throw new Error(
      'Skyking shipments are available only with Prepaid payment.'
    );
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Invalid shipment value.');
  }

  // GST applies ONLY to shipping charges.
  const gstAmount = roundMoney(shipping * 0.18);

  // ================================================
  // COD FEE
  // ================================================

  let codFee = 0;

  if (mode === 'COD') {
    if (!Number.isFinite(cod) || cod <= 0) {
      throw new Error('Please enter a valid COD amount.');
    }

    if (rateMaster) {
      const matchingCodRule = (rateMaster.codRules || []).find(rule =>
        rule.enabled &&
        cod >= Number(rule.minOrderValue) &&
        (
          rule.maxOrderValue == null ||
          cod <= Number(rule.maxOrderValue)
        )
      );

      if (matchingCodRule) {
        codFee =
          String(matchingCodRule.type).toUpperCase() === 'FIXED'
            ? Number(matchingCodRule.value)
            : roundMoney(
                cod * Number(matchingCodRule.value) / 100
              );
      }
    } else {
      // Normal customer fallback only.
      codFee = cod <= 2000
        ? 35
        : roundMoney(cod * 0.015);
    }
  }

  codFee = roundMoney(codFee);

  // ================================================
  // COURIER RISK PROTECTION
  // ================================================
  // ================================================
  // COURIER RISK PROTECTION — ALL PARCELS
  // ================================================

  const parcelsForRisk = riskParcels.length
    ? riskParcels
    : [{ riskType, productValue }];

  let finalCourierRiskCharge = 0;

  const parcelRiskCharges = parcelsForRisk.map((parcel, index) => {
    const parcelRiskType = String(
      parcel.riskType || 'OWNER_RISK'
    ).toUpperCase();

    const parcelValue = Number(parcel.productValue || 0);

    let charge = 0;

    if (parcelRiskType === 'COURIER_RISK') {
      if (rateMaster) {
        const matchingRiskRule = (rateMaster.riskRules || []).find(rule =>
          rule.enabled &&
          ['COURIER', 'COURIER_RISK'].includes(
            String(rule.riskType).toUpperCase()
          ) &&
          parcelValue >= Number(rule.minOrderValue)
        );

        if (matchingRiskRule) {
          charge =
            String(matchingRiskRule.type).toUpperCase() === 'FIXED'
              ? Number(matchingRiskRule.value)
              : roundMoney(
                  parcelValue * Number(matchingRiskRule.value) / 100
                );
        }
      } else {
        charge = parcelValue > 500
          ? roundMoney(parcelValue * 0.02)
          : index === 0
            ? Number(courierRiskCharge || 0)
            : 0;
      }
    }

    charge = roundMoney(charge);
    finalCourierRiskCharge += charge;

    return {
      parcelNumber: index + 1,
      riskType: parcelRiskType,
      productValue: parcelValue,
      courierRiskCharge: charge,
    };
  });

  finalCourierRiskCharge = roundMoney(finalCourierRiskCharge);

  // ================================================
  // FINAL TOTAL
  // ================================================

 return {
  paymentMode: mode,
  shippingCharge: roundMoney(shipping),
  courierRiskCharge: finalCourierRiskCharge,
  parcelRiskCharges,
  gstRate: 18,
  gstAmount,
  codFee,
  codAmount: mode === 'COD' ? roundMoney(cod) : 0,
  totalPayable: roundMoney(
    shipping +
    gstAmount +
    codFee +
    finalCourierRiskCharge
  ),
};
}

module.exports = {
  calculateCustomerCharges,
  roundMoney,
};



