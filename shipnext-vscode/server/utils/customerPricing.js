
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

  let finalCourierRiskCharge = 0;

  if (normalizedRiskType === 'COURIER_RISK') {
    if (rateMaster) {
      const matchingRiskRule = (rateMaster.riskRules || []).find(rule =>
        rule.enabled &&
        ['COURIER', 'COURIER_RISK'].includes(
          String(rule.riskType).toUpperCase()
        ) &&
        value >= Number(rule.minOrderValue)
      );

      if (matchingRiskRule) {
        finalCourierRiskCharge =
          String(matchingRiskRule.type).toUpperCase() === 'FIXED'
            ? Number(matchingRiskRule.value)
            : roundMoney(
                value * Number(matchingRiskRule.value) / 100
              );
      }
    } else {
      // Normal customer fallback only.
      finalCourierRiskCharge = value > 500
        ? roundMoney(value * 0.02)
        : Number(courierRiskCharge || 0);
    }
  }

  finalCourierRiskCharge = roundMoney(finalCourierRiskCharge);

  // ================================================
  // FINAL TOTAL
  // ================================================

  return {
    paymentMode: mode,
    shippingCharge: roundMoney(shipping),
    courierRiskCharge: finalCourierRiskCharge,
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



