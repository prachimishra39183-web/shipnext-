
const roundMoney = (amount) =>
  Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

function calculateCustomerCharges({
  shippingCharge,
  paymentMode,
  codAmount = 0,
  courier,
}) {
  const shipping = Number(shippingCharge);
  const mode = String(paymentMode || '').toUpperCase();
  const selectedCourier = String(courier || '').toUpperCase();
  const cod = Number(codAmount);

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

  if (mode === 'PREPAID') {
    const gstAmount = roundMoney(shipping * 0.18);

    return {
      paymentMode: 'PREPAID',
      shippingCharge: roundMoney(shipping),
      gstRate: 18,
      gstAmount,
      codFee: 0,
      codAmount: 0,
      totalPayable: roundMoney(shipping + gstAmount),
    };
  }

  if (!Number.isFinite(cod) || cod <= 0) {
    throw new Error('Please enter a valid COD amount.');
  }

  const codFee = cod <= 2000
    ? 35
    : roundMoney(cod * 0.015);

  const roundedCodFee = roundMoney(codFee);
  const taxableAmount = shipping + roundedCodFee;
  const gstAmount = roundMoney(taxableAmount * 0.18);

  return {
    paymentMode: 'COD',
    shippingCharge: roundMoney(shipping),
    gstRate: 18,
    gstAmount,
    codFee: roundedCodFee,
    codAmount: roundMoney(cod),
    totalPayable: roundMoney(
      shipping + roundedCodFee + gstAmount
    ),
  };
}

module.exports = {
  calculateCustomerCharges,
};


module.exports = {
  calculateCustomerCharges,
};
