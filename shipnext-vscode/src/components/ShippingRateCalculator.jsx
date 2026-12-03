
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import API_URL from '../config/api';

const modeNames = {
  EXPRESS_AIR: 'Express Air',
  NORMAL_AIR: 'Normal Air',
  EXPRESS_SURFACE: 'Express Surface',
  NORMAL_SURFACE: 'Normal Surface',
};

const courierNames = {
  DELHIVERY: 'Delhivery',
  SKYKING: 'Skyking',
  BLUEDART: 'Blue Dart',
  SHADOWFAX: 'Shadowfax',
};

const SURFACE_COURIERS = ['DELHIVERY', 'BLUEDART', 'SHADOWFAX'];

function ShippingRateCalculator() {
  const [paymentMode, setPaymentMode] = useState('PREPAID');
const [codAmount, setCodAmount] = useState('');


  const [pickupPincode, setPickupPincode] = useState('');
  const [deliveryPincode, setDeliveryPincode] = useState('');
  const [shipmentWeight, setShipmentWeight] = useState('0.5');

  const [availableModes, setAvailableModes] = useState([]);
  const [assignedMode, setAssignedMode] = useState('');
  const [rateMode, setRateMode] = useState('EXPRESS_AIR');

  const [courierResults, setCourierResults] = useState([]);
  const [selectedCourier, setSelectedCourier] = useState('SKYKING');

  const [pickupLocation, setPickupLocation] = useState(null);
  const [deliveryLocation, setDeliveryLocation] = useState(null);

  const [hasCheckedServiceability, setHasCheckedServiceability] =
    useState(false);

  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [calculatingRate, setCalculatingRate] = useState(false);

  const [serviceabilityError, setServiceabilityError] = useState('');
  const [rateError, setRateError] = useState('');
  const [rateResult, setRateResult] = useState(null);
  const [shipmentValue, setShipmentValue] = useState('500');
const [rateResults, setRateResults] = useState([]);
const [showPaymentMode, setShowPaymentMode] = useState(false);
  // Only serviceable surface couriers can be selected.
  // Air modes always use Skyking.
  const serviceableSurfaceCouriers = courierResults
    .filter(
      (item) =>
        item.serviceable &&
        SURFACE_COURIERS.includes(item.courier)
    )
    .map((item) => item.courier);

  const resetCalculatorResult = () => {
    setHasCheckedServiceability(false);
    setAvailableModes([]);
    setAssignedMode('');
    setCourierResults([]);
    setPickupLocation(null);
    setDeliveryLocation(null);
    setRateResult(null);
    setRateError('');
    setServiceabilityError('');
    setRateResults([]);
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
      // Backend remains responsible for enforcing mode eligibility.
      const modeResponse = await fetch(
        `${API_URL}/api/serviceability/check`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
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
        ? modeData.availableModes
        : [];

      setAvailableModes(modes);
      setAssignedMode(modeData.assignedMode || '');

      // STEP 3: Select recommended mode and courier.
      const defaultMode =
        modeData.assignedMode && modes.includes(modeData.assignedMode)
          ? modeData.assignedMode
          : modes[0];

      if (defaultMode) {
        setRateMode(defaultMode);

        if (defaultMode.includes('AIR')) {
          setSelectedCourier('SKYKING');
        } else {
          const firstAvailableSurfaceCourier =
            results.find(
              (item) =>
                item.serviceable &&
                SURFACE_COURIERS.includes(item.courier)
            )?.courier || '';

          setSelectedCourier(firstAvailableSurfaceCourier);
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

  // CALCULATE SHIPPING RATE
 // CALCULATE ALL SERVICEABLE COURIER RATES
const calculateRate = async (e) => {
  e.preventDefault();

  if (calculatingRate || checkingServiceability) return;

  setRateError('');
  setRateResults([]);
setShowPaymentMode(false);
  try {
    if (!hasCheckedServiceability) {
      throw new Error('Please check PIN serviceability first.');
    }

    const weight = Number(shipmentWeight);
    const value = Number(shipmentValue);
    if (paymentMode === 'COD' && (!codAmount || Number(codAmount) <= 0)) {
  throw new Error('Please enter a valid COD collection amount.');
}

if (
  paymentMode === 'COD' &&
  Number(codAmount) > Number(shipmentValue)
) {
  throw new Error('COD amount cannot exceed shipment value.');
}

    if (!Number.isFinite(weight) || weight < 0.5) {
      throw new Error('Minimum shipment weight is 0.5 kg.');
    }

    if (!Number.isFinite(value) || value <= 0) {
      throw new Error('Please enter a valid shipment value.');
    }

    setCalculatingRate(true);

    // Build all eligible courier + mode combinations.
    const quoteRequests = [];

    availableModes.forEach((mode) => {
      let eligibleCouriers = [];

      if (mode.includes('AIR')) {
        // Air shipments: Skyking only.
        eligibleCouriers = ['SKYKING'];
      } else {
        // Surface shipments: serviceable surface partners only.
        eligibleCouriers = serviceableSurfaceCouriers;
      }

      eligibleCouriers.forEach((courier) => {
        quoteRequests.push({ mode, courier });
      });
    });

    if (quoteRequests.length === 0) {
      throw new Error('No serviceable courier options are available.');
    }

    // Request all quotes together.
    const responses = await Promise.allSettled(
      quoteRequests.map(async ({ mode, courier }) => {
        const response = await fetch(
          `${API_URL}/api/serviceability/quote`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              pickupPincode: pickupPincode.trim(),
              deliveryPincode: deliveryPincode.trim(),
              weight,
              shipmentValue: value,
              mode,
              courier,
            }),
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || 'Quote unavailable');
        }

        if (
          data.total === undefined ||
          !Number.isFinite(Number(data.total))
        ) {
          throw new Error('Invalid rate received');
        }

        return {
          ...data,
          courier,
          mode,
          total: Number(data.total),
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
setShowPaymentMode(true);

if (successfulQuotes.length === 0) {
  throw new Error(
    `No courier rates available. ${failedQuotes.join(' | ')}`
  );
}

if (failedQuotes.length > 0) {
  setRateError(
    `Some courier rates could not be calculated: ${failedQuotes.join(' | ')}`
  );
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

  const getCourierName = (courier) =>
    courierNames[courier] || courier || 'Not available';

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
        <div className="sn-calc-error">
          {serviceabilityError}
        </div>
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
          onChange={() => setPaymentMode('PREPAID')}
        />
        <strong>Prepaid</strong>
      </label>

      <label className={paymentMode === 'COD' ? 'active' : ''}>
        <input
          type="radio"
          name="calculatorPaymentMode"
          value="COD"
          checked={paymentMode === 'COD'}
          onChange={() => setPaymentMode('COD')}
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
      onChange={(e) => setCodAmount(e.target.value)}
    />

    {Number(codAmount) > 0 && (
      <div className="sn-cod-mini-notice">
        <span>
          COD Charge: <strong>
            ₹{(Number(codAmount) <= 1500
              ? 30
              : Number((Number(codAmount) * 0.015).toFixed(2))
            ).toFixed(2)}
          </strong>
        </span>

        <span>
          You receive: <strong>
            ₹{(
              Number(codAmount) -
              (Number(codAmount) <= 1500
                ? 30
                : Number((Number(codAmount) * 0.015).toFixed(2)))
            ).toFixed(2)}
          </strong>
        </span>

        <small>₹30 up to ₹1,500 | 1.5% above ₹1,500</small>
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
     {/* PAYMENT METHOD - SHOW AFTER RATE CALCULATION */}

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
            <p>{rateResults.length} available shipping options</p>
          </div>

          <span className="sn-rate-count">
            {rateResults.length} RATES
          </span>
        </div>

        <div className="sn-rate-results-list">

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

                  {rate.estimatedDeliveryDays != null && (
                    <small>
                      EDD within {rate.estimatedDeliveryDays} days
                    </small>
                  )}

                  {rate.edd && <small>{rate.edd}</small>}
                </div>

              </div>

              <div className="sn-rate-option-price">
                <strong>{formatMoney(rate.total)}</strong>
                <span>Estimated charge</span>
              </div>

           <div className="sn-rate-option-action">
  <Link
    to="/book-shipment"
    state={{
      fromRateCalculator: true,
      pickupPincode,
      deliveryPincode,
      weight: shipmentWeight,
      shipmentValue,
      selectedCourier: rate.courier,
      selectedMode: rate.mode,
      estimatedRate: rate.total,
      paymentMode,
      codAmount: paymentMode === 'COD' ? Number(codAmount) : 0,
    }}
    className="sn-rate-book-btn"
  >
    Book Shipment →
  </Link>
</div>

            </div>
          ))}

        </div>

        <div className="sn-rate-results-footer">
          Rates are estimates and may change after shipment verification
          and applicable charges.
        </div>

      </div>
    )}

  </div>

</div>

    </div>
  );
}

export default ShippingRateCalculator;
