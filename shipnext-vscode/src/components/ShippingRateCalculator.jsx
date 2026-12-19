import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import API_URL from '../config/api';
const modeNames = {
   AIR: 'AIR',
  SURFACE: 'SURFACE'
  
};
const courierNames = {
  DELHIVERY: 'Delhivery',
  SKYKING: 'Skyking',
  SHADOWFAX: 'Shadowfax',
  EKART: 'Ekart',
};

const SURFACE_COURIERS = [
  'DELHIVERY',
  'SHADOWFAX',
  'EKART',
  'SKYKING',
];

const roundMoney = (amount) =>
  Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

function calculateAssignedCodFee(codAmount, codRules) {
  const cod = Number(codAmount);

  if (!Number.isFinite(cod) || cod <= 0) return 0;

  const matchingRule = codRules.find(
    (rule) =>
      rule.enabled &&
      cod >= Number(rule.minOrderValue) &&
      (
        rule.maxOrderValue == null ||
        cod <= Number(rule.maxOrderValue)
      )
  );

  // Same fallback logic as the working BookShipment.jsx.
  if (matchingRule) {
    return roundMoney(
      matchingRule.type === 'FIXED'
        ? Number(matchingRule.value)
        : (cod * Number(matchingRule.value)) / 100
    );
  }

  return cod <= 2000
    ? 35
    : roundMoney(cod * 0.015);
}

function calculateAssignedRiskCharge({
  riskType,
  shipmentValue,
  riskRules,
  rateMaster,
}) {
  const value = Number(shipmentValue);

  const selectedRiskType =
    riskType === 'COURIER_RISK'
      ? 'COURIER'
      : 'OWNER';

  const matchingRule = riskRules.find(
    (rule) =>
      rule.enabled !== false &&
      rule.riskType === selectedRiskType &&
      value >= Number(rule.minOrderValue ?? 0)
  );

  if (matchingRule) {
    return roundMoney(
      matchingRule.type === 'FIXED'
        ? Number(matchingRule.value || 0)
        : (value * Number(matchingRule.value || 0)) / 100
    );
  }

  // If a Rate Master is assigned, do not apply old risk pricing.
  if (rateMaster) return 0;

  // Old fallback only when there is no assigned Rate Master.
  return riskType === 'COURIER_RISK' && value > 500
    ? roundMoney(value * 0.02)
    : 0;
}

function calculateCustomerCharges({
  shippingCharge,
  paymentMode,
  codAmount = 0,
  courier,
  riskCharge = 0,
}) {
  const shipping = Number(shippingCharge);
  const mode = String(paymentMode || '').toUpperCase();
  const selectedCourier = String(courier || '').toUpperCase();
  const cod = Number(codAmount);
  const risk = roundMoney(Number(riskCharge || 0));

  if (!Number.isFinite(shipping) || shipping <= 0) {
    throw new Error('Invalid shipping charge.');
  }

  if (!Number.isFinite(risk) || risk < 0) {
    throw new Error('Invalid risk protection charge.');
  }

  if (!['PREPAID', 'COD'].includes(mode)) {
    throw new Error('Please select a valid payment mode.');
  }

  if (selectedCourier === 'SKYKING' && mode === 'COD') {
    throw new Error(
      'Skyking shipments are available only with Prepaid payment.'
    );
  }

  // GST applies ONLY to shipping charges.
  const gstAmount = roundMoney(shipping * 0.18);

  if (mode === 'PREPAID') {
    return {
      paymentMode: 'PREPAID',
      shippingCharge: roundMoney(shipping),
      gstRate: 18,
      gstAmount,
      codFee: 0,
      codAmount: 0,
      ownerRiskCharge: risk,
      totalPayable: roundMoney(
        shipping + gstAmount + risk
      ),
    };
  }

  if (!Number.isFinite(cod) || cod <= 0) {
    throw new Error('Please enter a valid COD amount.');
  }

  const codFee = cod <= 2000
    ? 35
    : roundMoney(cod * 0.015);

  const roundedCodFee = roundMoney(codFee);

  return {
    paymentMode: 'COD',
    shippingCharge: roundMoney(shipping),
    gstRate: 18,
    gstAmount,
    codFee: roundedCodFee,
    codAmount: roundMoney(cod),
    ownerRiskCharge: risk,
    totalPayable: roundMoney(
      shipping + gstAmount + roundedCodFee + risk
    ),
  };
}



function ShippingRateCalculator() {
  const [paymentMode, setPaymentMode] = useState('PREPAID');
  const [codAmount, setCodAmount] = useState('');

  const [pickupPincode, setPickupPincode] = useState('');
  const [deliveryPincode, setDeliveryPincode] = useState('');

  const [shipmentWeight, setShipmentWeight] = useState('0.5');
  const [packageLength, setPackageLength] = useState('20');
  const [packageWidth, setPackageWidth] = useState('15');
  const [packageHeight, setPackageHeight] = useState('10');
  const [shipmentValue, setShipmentValue] = useState('500');
const [riskType, setRiskType] = useState('OWNER_RISK');
const [assignedRateMaster, setAssignedRateMaster] = useState(null);
const [assignedCodRules, setAssignedCodRules] = useState([]);
const [assignedRiskRules, setAssignedRiskRules] = useState([]);
const [assignmentLoading, setAssignmentLoading] = useState(false);
useEffect(() => {
  const fetchAssignedRateMaster = async () => {
    const token =
      sessionStorage.getItem('shipnextToken') ||
      localStorage.getItem('shipnextToken');

    if (!token) return;

    setAssignmentLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/rate-master/my-assignment`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (response.status === 404) {
        setAssignedRateMaster(null);
        setAssignedCodRules([]);
        setAssignedRiskRules([]);
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to load assigned rates.');
      }

      const rateMaster = data.assignment?.rateMaster || null;

      setAssignedRateMaster(rateMaster);
      setAssignedCodRules(rateMaster?.codRules || []);
      setAssignedRiskRules(rateMaster?.riskRules || []);
    } catch (error) {
      console.error('RATE MASTER ASSIGNMENT ERROR:', error);
    } finally {
      setAssignmentLoading(false);
    }
  };

  fetchAssignedRateMaster();
}, []);
  const [availableModes, setAvailableModes] = useState([]);
  const [assignedMode, setAssignedMode] = useState('');

  const [courierResults, setCourierResults] = useState([]);
  const [pickupLocation, setPickupLocation] = useState(null);
  const [deliveryLocation, setDeliveryLocation] = useState(null);

  const [hasCheckedServiceability, setHasCheckedServiceability] =
    useState(false);

  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [calculatingRate, setCalculatingRate] = useState(false);

  const [serviceabilityError, setServiceabilityError] = useState('');
  const [rateError, setRateError] = useState('');

  const [rateResults, setRateResults] = useState([]);

  // Only normal serviceable surface couriers are sent for rate calculation.
  // Ekart is handled separately because it needs complete parcel details.
  const serviceableSurfaceCouriers = courierResults
    .filter(
      (item) =>
        item.serviceable &&
        item.courier !== 'EKART' &&
        SURFACE_COURIERS.includes(item.courier)
    )
    .map((item) => item.courier);

  // Ekart is displayed when both PINs are individually available.
  const ekartAvailable = courierResults.some(
    (item) =>
      item.courier === 'EKART' &&
      item.pickup?.available === true &&
      item.delivery?.available === true
  );

  const resetCalculatorResult = () => {
    setHasCheckedServiceability(false);
    setAvailableModes([]);
    setAssignedMode('');
    setCourierResults([]);
    setPickupLocation(null);
    setDeliveryLocation(null);
    setRateResults([]);
    setRateError('');
    setServiceabilityError('');
  };

  const handlePincodeChange = (setter) => (e) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setter(value);
    resetCalculatorResult();
  };

  // CHECK PIN SERVICEABILITY
  const handleServiceabilityCheck = async (e) => {
    e.preventDefault();

    if (checkingServiceability || calculatingRate) return;

    const pickup = pickupPincode.trim();
    const token = sessionStorage.getItem('shipnextToken');

if (!token) {
  setServiceabilityError('Please log in to calculate customer-specific shipping rates.');
  return;
}
    const delivery = deliveryPincode.trim();

    if (!/^\d{6}$/.test(pickup) || !/^\d{6}$/.test(delivery)) {
      setServiceabilityError('Please enter valid six-digit PIN codes.');
      return;
    }

    setCheckingServiceability(true);
    resetCalculatorResult();

    try {
      // STEP 1: Check courier serviceability.
      const response = await fetch(
        `${API_URL}/api/serviceability/couriers/check`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            pickupPincode: pickup,
            deliveryPincode: delivery,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to check PIN-code serviceability.'
        );
      }

      const results = Array.isArray(data.courierResults)
        ? data.courierResults
        : [];

      setCourierResults(results);
      setPickupLocation(data.pickupLocation || null);
      setDeliveryLocation(data.deliveryLocation || null);

      // STEP 2: Check available shipping modes.
      const modeResponse = await fetch(
        `${API_URL}/api/serviceability/check`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            pickupPincode: pickup,
            deliveryPincode: delivery,
          }),
        }
      );

      const modeData = await modeResponse.json();

      if (modeData.blocked) {
        throw new Error(
          modeData.message ||
            'Service is unavailable for these PIN codes.'
        );
      }

      if (!modeResponse.ok || !modeData.success) {
        throw new Error(
          modeData.message || 'Unable to check available shipping modes.'
        );
      }

     const modes = Array.isArray(modeData.availableModes)
  ? [...new Set(
      modeData.availableModes.filter((mode) =>
        ['AIR', 'SURFACE'].includes(mode)
      )
    )]
  : [];
      setAvailableModes(modes);
      setAssignedMode(modeData.assignedMode || '');

      // STEP 3: Select recommended mode and courier.
      const defaultMode =
        modeData.assignedMode && modes.includes(modeData.assignedMode)
          ? modeData.assignedMode
          : modes[0];

      if (defaultMode) {
        if (defaultMode.includes('AIR')) {
          // Air shipments use Skyking only.
          // The Ekart card has its own surface-mode selection.
        } else {
          const firstAvailableSurfaceCourier =
            results.find(
              (item) =>
                item.serviceable &&
                item.courier !== 'EKART' &&
                SURFACE_COURIERS.includes(item.courier)
            )?.courier || '';

          // Retain the result for the existing surface courier flow.
          void firstAvailableSurfaceCourier;
        }
      }

      setHasCheckedServiceability(true);
    } catch (error) {
      setServiceabilityError(
        error.message || 'Unable to check serviceability.'
      );

      setCourierResults([]);
      setAvailableModes([]);
      setPickupLocation(null);
      setDeliveryLocation(null);
      setAssignedMode('');
      setHasCheckedServiceability(false);
    } finally {
      setCheckingServiceability(false);
    }
  };

  // CALCULATE ALL SERVICEABLE COURIER RATES
const calculateRate = async (e) => {
  e.preventDefault();

  if (calculatingRate || checkingServiceability) return;

  const token =
    sessionStorage.getItem('shipnextToken') ||
    localStorage.getItem('shipnextToken');

  if (!token) {
    setRateError('Please log in to calculate shipping rates.');
    return;
  }

    setRateError('');
    setRateResults([]);

    try {
      if (!hasCheckedServiceability) {
        throw new Error('Please check PIN serviceability first.');
      }

      const weight = Number(shipmentWeight);
      const value = Number(shipmentValue);

      if (paymentMode === 'COD' && (!codAmount || Number(codAmount) <= 0)) {
        throw new Error('Please enter a valid COD collection amount.');
      }

     

      if (!Number.isFinite(weight) || weight < 0.5) {
        throw new Error('Minimum shipment weight is 0.5 kg.');
      }

      if (!Number.isFinite(value) || value <= 0) {
        throw new Error('Please enter a valid shipment value.');
      }

      if (
        !Number(packageLength) ||
        !Number(packageWidth) ||
        !Number(packageHeight) ||
        Number(packageLength) <= 0 ||
        Number(packageWidth) <= 0 ||
        Number(packageHeight) <= 0
      ) {
        throw new Error('Please enter valid package dimensions.');
      }

     setCalculatingRate(true);

// Build eligible courier + mode combinations.
const quoteRequests = [];

availableModes.forEach((mode) => {
  let eligibleCouriers = [];

  if (mode.includes('AIR')) {
    // Skyking supports Prepaid only.
    eligibleCouriers =
      paymentMode === 'PREPAID' ? ['SKYKING'] : [];
  } else {
    // Surface shipments: serviceable partners only.
    // Exclude Skyking for COD.
    eligibleCouriers = serviceableSurfaceCouriers.filter(
      (courier) =>
        !(courier === 'SKYKING' && paymentMode === 'COD')
    );
  }

  eligibleCouriers.forEach((courier) => {
    quoteRequests.push({ mode, courier });
  });
});

if (quoteRequests.length === 0) {
  throw new Error('No serviceable courier options are available for this payment mode.');
}

     
      // Request all normal courier quotes together.
      const responses = await Promise.allSettled(
        quoteRequests.map(async ({ mode, courier }) => {
          const response = await fetch(
            `${API_URL}/api/serviceability/quote`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                pickupPincode: pickupPincode.trim(),
                deliveryPincode: deliveryPincode.trim(),
                weight,
                shipmentValue: value,
                mode,
                courier,
                length: packageLength,
                width: packageWidth,
                height: packageHeight,
                paymentMode,
                riskType,
                codAmount: paymentMode === 'COD' ? Number(codAmount) : 0,
              }),
            }
          );

          const data = await response.json();
          
           console.log('COURIER QUOTE RESPONSE:', data);
          if (!response.ok || !data.success) {
            throw new Error(data.message || 'Quote unavailable');
          }

          if (
            data.total === undefined ||
            !Number.isFinite(Number(data.total))
          ) {
            throw new Error('Invalid rate received');
          }

          const shippingCharge = Number(
  data.shippingCharge ?? data.base ?? 0
);

const gstAmount = roundMoney(shippingCharge * 0.18);

const estimatedCodCharge =
  paymentMode === 'COD'
    ? calculateAssignedCodFee(
        Number(codAmount),
        assignedCodRules
      )
    : 0;

const ownerRiskCharge = calculateAssignedRiskCharge({
  riskType,
  shipmentValue: value,
  riskRules: assignedRiskRules,
  rateMaster: assignedRateMaster,
});

const finalTotal = roundMoney(
  shippingCharge +
  gstAmount +
  estimatedCodCharge +
  ownerRiskCharge
);

return {
  ...data,
  courier,
  mode,
  shippingCharge,
  gstAmount,
  codFee: estimatedCodCharge,
  courierRiskCharge: ownerRiskCharge,
  total: finalTotal,
  totalPayable: finalTotal,
};
        })
      );

      // Keep only successful quotes.
      const successfulQuotes = responses
        .filter((result) => result.status === 'fulfilled')
        .map((result) => result.value)
        .sort((a, b) => a.total - b.total);

      const failedQuotes = responses
        .filter((result) => result.status === 'rejected')
        .map((result) => result.reason?.message || 'Unknown quote error');

      setRateResults(successfulQuotes);

      if (successfulQuotes.length === 0) {
        throw new Error(
          `No courier rates available. ${failedQuotes.join(' | ')}`
        );
      }

      if (failedQuotes.length > 0 && successfulQuotes.length === 0) {
  setRateError('Unable to calculate courier rates. Please try again.');
}
    } catch (error) {
      setRateError(
        error.message || 'Unable to calculate shipping charges.'
      );
    } finally {
      setCalculatingRate(false);
    }
  };

  const formatMoney = (amount) =>
    `₹${Number(amount || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
   const courierRiskCharge = calculateAssignedRiskCharge({
  riskType,
  shipmentValue,
  riskRules: assignedRiskRules,
  rateMaster: assignedRateMaster,
});

  const getCourierName = (courier) =>
    courierNames[courier] || courier || 'Not available';

  const displayedOptionCount =
    rateResults.length + (hasCheckedServiceability && ekartAvailable ? 1 : 0);

  return (
    <div className="sn-calculator-card">
      <div className="sn-calculator-heading">
        <div>
          <span className="sn-eyebrow">SMART SHIPPING ESTIMATE</span>
          <h2>Shipping Calculator</h2>
          <p>
            Check PIN serviceability and calculate your shipping charges.
          </p>
        </div>

        <div className="sn-calculator-icon">₹</div>
      </div>

      {/* PIN CODE CHECK */}
      <form onSubmit={handleServiceabilityCheck}>
        <div className="sn-calc-pin-grid">
          <div className="sn-calc-field">
            <label htmlFor="calc-pickup">Pickup PIN Code</label>
            <input
              id="calc-pickup"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter pickup PIN"
              value={pickupPincode}
              onChange={handlePincodeChange(setPickupPincode)}
              required
            />
          </div>

          <div className="sn-calc-field">
            <label htmlFor="calc-delivery">Delivery PIN Code</label>
            <input
              id="calc-delivery"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Enter delivery PIN"
              value={deliveryPincode}
              onChange={handlePincodeChange(setDeliveryPincode)}
              required
            />
          </div>
        </div>

        <button
          type="submit"
          className="sn-check-pin-btn"
          disabled={checkingServiceability || calculatingRate}
        >
          {checkingServiceability
            ? 'Checking PIN codes...'
            : 'Check PIN Serviceability'}
          {!checkingServiceability && <span>→</span>}
        </button>
      </form>

      {serviceabilityError && (
        <div className="sn-calc-error">{serviceabilityError}</div>
      )}

      {/* LOCATION DETAILS */}
      {hasCheckedServiceability && (
        <>
          <div className="sn-calc-location-grid">
            <div className="sn-calc-location">
              <strong>Pickup Location</strong>
              <p>
                {pickupLocation
                  ? `${pickupLocation.district || 'District unavailable'}, ${
                      pickupLocation.stateCode || 'State unavailable'
                    }`
                  : 'Location details unavailable'}
              </p>
              <small>PIN: {pickupPincode}</small>
            </div>

            <div className="sn-calc-location">
              <strong>Delivery Location</strong>
              <p>
                {deliveryLocation
                  ? `${deliveryLocation.district || 'District unavailable'}, ${
                      deliveryLocation.stateCode || 'State unavailable'
                    }`
                  : 'Location details unavailable'}
              </p>
              <small>PIN: {deliveryPincode}</small>
            </div>
          </div>

          <div className="sn-serviceability-success">
            <span className="sn-success-dot"></span>
            PIN serviceability checked successfully
          </div>
        </>
      )}

      {/* TWO COLUMN RATE WORKSPACE */}
      <div className="sn-rate-workspace">

        {/* LEFT CARD: SHIPMENT DETAILS */}
        <div className="sn-rate-input-column">
          {hasCheckedServiceability && availableModes.length > 0 && (
            <form onSubmit={calculateRate} className="sn-rate-form">
              <div className="sn-rate-form-heading">
                <span className="sn-eyebrow">SHIPMENT DETAILS</span>
                <h3>Calculate Your Shipping Rates</h3>
                <p>Compare available courier rates for your shipment.</p>
              </div>

              {/* WEIGHT AND SHIPMENT VALUE */}
              <div className="sn-calc-pin-grid">
                <div className="sn-calc-field">
                  <label htmlFor="calc-weight">Package Weight (kg)</label>
                  <input
                    id="calc-weight"
                    type="number"
                    min="0.5"
                    step="0.01"
                    value={shipmentWeight}
                    onChange={(e) => {
                      setShipmentWeight(e.target.value);
                      setRateResults([]);
                      setRateError('');
                    }}
                    required
                  />
                  <small>Minimum chargeable weight is 0.5 kg</small>
                </div>

                <div className="sn-calc-field">
                  <label htmlFor="calc-value">Shipment Value (₹)</label>
                  <input
                    id="calc-value"
                    type="number"
                    min="1"
                    value={shipmentValue}
                    onChange={(e) => {
                      setShipmentValue(e.target.value);
                      setRateResults([]);
                      setRateError('');
                    }}
                    required
                  />
                </div>
                           </div>

              {/* PACKAGE DIMENSIONS - REQUIRED ABOVE 20 KG */}
              {Number(shipmentWeight) > 20 && (
                <div className="sn-package-dimensions">
                  <div className="sn-package-dimensions-heading">
                    <strong>Package Dimensions</strong>
                   
                  </div>

                  <div className="sn-calc-pin-grid">
                    <div className="sn-calc-field">
                      <label htmlFor="calc-length">Length (cm)</label>
                      <input
                        id="calc-length"
                        type="number"
                        min="1"
                        value={packageLength}
                        onChange={(e) => {
                          setPackageLength(e.target.value);
                          setRateResults([]);
                          setRateError('');
                        }}
                        required
                      />
                    </div>

                    <div className="sn-calc-field">
                      <label htmlFor="calc-width">Width (cm)</label>
                      <input
                        id="calc-width"
                        type="number"
                        min="1"
                        value={packageWidth}
                        onChange={(e) => {
                          setPackageWidth(e.target.value);
                          setRateResults([]);
                          setRateError('');
                        }}
                        required
                      />
                    </div>

                    <div className="sn-calc-field">
                      <label htmlFor="calc-height">Height (cm)</label>
                      <input
                        id="calc-height"
                        type="number"
                        min="1"
                        value={packageHeight}
                        onChange={(e) => {
                          setPackageHeight(e.target.value);
                          setRateResults([]);
                          setRateError('');
                        }}
                        required
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* COMPACT SHIPMENT RISK */}


                    {/* COMPACT SHIPMENT RISK DROPDOWN */}
<div className="sn-risk-compact">
  <label htmlFor="calc-risk-type" className="sn-risk-label">
    Risk Protection
  </label>

  <select
    id="calc-risk-type"
    value={riskType}
    onChange={(e) => {
      setRiskType(e.target.value);
      setRateResults([]);
      setRateError('');
    }}
  >
    <option value="OWNER_RISK">Owner Risk</option>
    <option value="COURIER_RISK">Carrier Risk</option>
  </select>

  {riskType === 'COURIER_RISK' && (
  <small className="sn-risk-charge">
    {assignmentLoading
      ? 'Loading assigned risk rules...'
      : `Courier Risk Charge: ${formatMoney(courierRiskCharge)}`}
  </small>
)}
</div>
              {/* PAYMENT METHOD */}
              <div className="sn-calc-payment">
                <span className="sn-calc-payment-label">Payment Mode</span>

                <div className="sn-calc-payment-options">
                  <label className={paymentMode === 'PREPAID' ? 'active' : ''}>
                    <input
                      type="radio"
                      name="calculatorPaymentMode"
                      value="PREPAID"
                      checked={paymentMode === 'PREPAID'}
                      onChange={() => {
                        setPaymentMode('PREPAID');
                        setRateResults([]);
                      }}
                    />
                    <strong>Prepaid</strong>
                  </label>

                  <label className={paymentMode === 'COD' ? 'active' : ''}>
                    <input
                      type="radio"
                      name="calculatorPaymentMode"
                      value="COD"
                      checked={paymentMode === 'COD'}
                      onChange={() => {
                        setPaymentMode('COD');
                        setRateResults([]);
                      }}
                    />
                    <strong>COD</strong>
                  </label>
                </div>

                {paymentMode === 'COD' && (
                  <>
                   <input
  className="sn-calc-cod-input"
  type="number"
  min="0.01"
  step="0.01"
  placeholder="COD collection amount (₹)"
  value={codAmount}
  onChange={(e) => {
    setCodAmount(e.target.value);
    setRateResults([]);
    setRateError('');
  }}
/>
{Number(codAmount) > 0 && (
  <div className="sn-cod-mini-notice">
    <span>
      COD Charge:{' '}
      <strong>
       {formatMoney(
  calculateAssignedCodFee(
    Number(codAmount),
    assignedCodRules
  )
)}
      </strong>
    </span>
  </div>
)}
                  </>
                )}
              </div>

              {rateError && (
                <div className="sn-calc-error">{rateError}</div>
              )}

              <button
                type="submit"
                className="sn-calculate-btn"
                disabled={
                  calculatingRate ||
                  checkingServiceability ||
                  Number(shipmentWeight) < 0.5 ||
                  Number(shipmentValue) <= 0
                }
              >
                {calculatingRate
                  ? 'Comparing Courier Rates...'
                  : 'Calculate Rates'}

                {!calculatingRate && <span>→</span>}
              </button>
            </form>
          )}
        </div>

        {/* RIGHT CARD: SHIPNEXT RATE COMPARISON */}
        <div className="sn-rate-comparison-column">
          {rateResults.length > 0 && (
            <div className="sn-rate-results-section">

              <div className="sn-rate-results-heading">
                <div>
                  <span className="sn-eyebrow">
                    SHIPNEXT RATE COMPARISON
                  </span>
                  <h3>Serviceable Courier Partners</h3>
                  <p>
                    {displayedOptionCount} available shipping options
                  </p>
                </div>

                <span className="sn-rate-count">
                  {displayedOptionCount} OPTIONS
                </span>
              </div>

              <div className="sn-rate-results-list">

                {/* NORMAL COURIER RATE CARDS */}
                {rateResults.map((rate) => (
                  <div
                    className="sn-rate-option"
                    key={`${rate.courier}-${rate.mode}`}
                  >
                    <div className="sn-rate-option-left">
                      <div className="sn-rate-courier-icon">
                        {getCourierName(rate.courier).charAt(0)}
                      </div>

                      <div className="sn-rate-courier-details">
                        <strong>
                          {getCourierName(rate.courier)} {modeNames[rate.mode]}
                        </strong>

                        <span className="sn-rate-mode-label">
                          {modeNames[rate.mode]}
                        </span>
                        {rate.pricingBasis === 'RATE_MASTER' && rate.rateMasterName && (
  <small>
    Rate Plan: {rate.rateMasterName}
  </small>
)}

                        {rate.estimatedDeliveryDays != null && (
                          <small>
                            EDD within {rate.estimatedDeliveryDays} days
                          </small>
                        )}

                        {rate.edd && <small>{rate.edd}</small>}
                      </div>
                    </div>

                     <div className="sn-rate-option-price">
  <span>
    Shipping Charge: {formatMoney(rate.shippingCharge ?? rate.base)}
  </span>

  <span>
    GST (18%): {formatMoney(rate.gstAmount)}
  </span>

  {paymentMode === 'COD' && (
    <span>
      COD Charge: {formatMoney(rate.codFee)}
    </span>
  )}

 {Number(rate.courierRiskCharge || 0) > 0 && (
  <span className="sn-courier-risk-line">
    {riskType === 'COURIER_RISK'
      ? 'Courier Risk Charge:'
      : 'Owner Risk Charge:'}
    {' '}
    {formatMoney(rate.courierRiskCharge)}
  </span>
)}

 <strong>
  Total: {formatMoney(rate.totalPayable ?? rate.total)}
</strong>
</div>

                    <div className="sn-rate-option-action">
                      <Link
                        to="/book-shipment"
                        state={{
                          fromRateCalculator: true,
                          pickupPincode,
                          deliveryPincode,
                          weight: shipmentWeight,
length: packageLength,
width: packageWidth,
height: packageHeight,
shipmentValue,
                          selectedCourier: rate.courier,
                          selectedMode: rate.mode,
                          estimatedRate: Number(rate.totalPayable ?? rate.total),
baseEstimatedRate: Number(rate.totalPayable ?? rate.total),
riskType,
ownerRiskCharge: Number(rate.courierRiskCharge || 0),
paymentMode,
                          codAmount:
                            paymentMode === 'COD' ? Number(codAmount) : 0,
                        }}
                        className="sn-rate-book-btn"
                      >
                        Book Shipment →
                      </Link>
                    </div>
                  </div>
                ))}

                {/* EKART — NO ESTIMATED PRICE */}
                {hasCheckedServiceability && ekartAvailable && rateResults.length > 0 && (
                  <div className="sn-rate-option">
                    <div className="sn-rate-option-left">
                      <div className="sn-rate-courier-icon">E</div>

                      <div className="sn-rate-courier-details">
                        <strong>Ekart Surface</strong>

                        <span className="sn-rate-mode-label">
                          Route Verification Pending
                        </span>

                        <small>
                          Final charges calculated after parcel details
                        </small>
                      </div>
                    </div>

                    <div className="sn-rate-option-price">
                      <strong>Verification Required</strong>
                      <span>No estimate calculated</span>
                    </div>

                    <div className="sn-rate-option-action">
                      <Link
                        to="/book-shipment"
                        state={{
                          fromRateCalculator: false,
                          pickupPincode,
                          deliveryPincode,
                         weight: shipmentWeight,
length: packageLength,
width: packageWidth,
height: packageHeight,
shipmentValue,
                          riskType,
ownerRiskCharge: courierRiskCharge,
                          selectedCourier: 'EKART',
                         selectedMode: 'SURFACE',
                          paymentMode,
                          codAmount:
                            paymentMode === 'COD' ? Number(codAmount) : 0,
                        }}
                        className="sn-rate-book-btn"
                      >
                        Book Shipment →
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <div className="sn-rate-results-footer">
                Rates are estimates and may change after shipment verification
                and applicable charges. Ekart charges are calculated after
                parcel details and route verification.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ShippingRateCalculator;
