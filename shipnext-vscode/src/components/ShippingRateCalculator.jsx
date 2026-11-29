
import { useState } from 'react';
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
  const calculateRate = async (e) => {
    e.preventDefault();

    if (calculatingRate || checkingServiceability) return;

    setRateError('');
    setRateResult(null);

    try {
      if (!hasCheckedServiceability) {
        throw new Error('Please check PIN serviceability first.');
      }

      if (!availableModes.includes(rateMode)) {
        throw new Error(
          'This shipping mode is not available for these PIN codes.'
        );
      }

      if (
        !Number.isFinite(Number(shipmentWeight)) ||
        Number(shipmentWeight) < 0.5
      ) {
        throw new Error('Minimum shipment weight is 0.5 kg.');
      }

      // Air modes must always use Skyking.
      if (rateMode.includes('AIR')) {
        setSelectedCourier('SKYKING');
      } else if (
        !serviceableSurfaceCouriers.includes(selectedCourier)
      ) {
        throw new Error('Please select an available surface courier.');
      }

      setCalculatingRate(true);

      const courier = rateMode.includes('AIR')
        ? 'SKYKING'
        : selectedCourier;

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
            weight: Number(shipmentWeight),
            mode: rateMode,
            courier,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Unable to calculate shipping charges.'
        );
      }

      if (data.total === undefined || !Number.isFinite(Number(data.total))) {
        throw new Error('Invalid shipping-rate response received.');
      }

      setRateResult(data);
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

          {/* COURIER AVAILABILITY */}
          <div className="sn-calc-couriers">
            <h3>Courier Availability</h3>

            <div className="sn-calc-courier-grid">
              {courierResults.map((item) => (
                <div
                  className="sn-calc-courier-item"
                  key={item.courier}
                >
                  <strong>{getCourierName(item.courier)}</strong>
                  <span
                    className={
                      item.serviceable ? 'available' : 'unavailable'
                    }
                  >
                    {item.serviceable
                      ? '✓ Available'
                      : '✕ Unavailable'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* AVAILABLE MODES */}
          <div className="sn-calc-modes">
            <h3>Available Shipping Modes</h3>

            {availableModes.length > 0 ? (
              <div className="sn-booking-mode-grid">
                {availableModes.map((mode) => (
                  <div
                    className="sn-booking-mode-card"
                    key={mode}
                  >
                    <span>{modeNames[mode] || mode}</span>
                    {assignedMode === mode && (
                      <small>Recommended</small>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p>No shipping modes are available for these PIN codes.</p>
            )}
          </div>
        </>
      )}

      {/* RATE CALCULATION */}
      {hasCheckedServiceability && availableModes.length > 0 && (
        <form onSubmit={calculateRate} className="sn-rate-form">
          <h3>Calculate Shipping Charges</h3>

          <div className="sn-calc-field">
            <label htmlFor="calc-weight">
              Shipment Weight (kg)
            </label>
            <input
              id="calc-weight"
              type="number"
              min="0.5"
              step="0.01"
              value={shipmentWeight}
              onChange={(e) => {
                setShipmentWeight(e.target.value);
                setRateResult(null);
                setRateError('');
              }}
              required
            />
            <small>Minimum shipment weight: 0.5 kg</small>
          </div>

          <div className="sn-calc-field">
            <label htmlFor="calc-mode">Shipping Mode</label>
            <select
              id="calc-mode"
              value={rateMode}
              onChange={(e) => {
                const nextMode = e.target.value;

                setRateMode(nextMode);
                setRateResult(null);
                setRateError('');

                setSelectedCourier(
                  nextMode.includes('AIR')
                    ? 'SKYKING'
                    : serviceableSurfaceCouriers[0] || ''
                );
              }}
              required
            >
              {availableModes.map((mode) => (
                <option key={mode} value={mode}>
                  {modeNames[mode] || mode}
                  {mode === assignedMode ? ' · Recommended' : ''}
                </option>
              ))}
            </select>
          </div>

          {rateMode.includes('AIR') ? (
            <div className="sn-calc-field">
              <label>Courier Partner</label>
              <input value="Skyking" disabled />
              <small>
                Skyking is the designated courier for Air shipments.
              </small>
            </div>
          ) : (
            <div className="sn-calc-field">
              <label htmlFor="calc-courier">
                Surface Courier Partner
              </label>

              {serviceableSurfaceCouriers.length > 0 ? (
                <select
                  id="calc-courier"
                  value={selectedCourier}
                  onChange={(e) => {
                    setSelectedCourier(e.target.value);
                    setRateResult(null);
                    setRateError('');
                  }}
                  required
                >
                  {serviceableSurfaceCouriers.map((courier) => (
                    <option key={courier} value={courier}>
                      {getCourierName(courier)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value="No surface courier available"
                  disabled
                />
              )}
            </div>
          )}

          <button
            type="submit"
            className="sn-calculate-btn"
            disabled={
              calculatingRate ||
              checkingServiceability ||
              !shipmentWeight ||
              Number(shipmentWeight) < 0.5 ||
              (
                !rateMode.includes('AIR') &&
                !serviceableSurfaceCouriers.includes(selectedCourier)
              )
            }
          >
            {calculatingRate
              ? 'Calculating Charges...'
              : 'Calculate Shipping Charges'}
            {!calculatingRate && <span>→</span>}
          </button>
        </form>
      )}

      {rateError && (
        <div className="sn-calc-error">
          {rateError}
        </div>
      )}

      {/* RATE RESULT */}
      {rateResult && (
        <div className="sn-rate-result">
          <div className="sn-rate-result-heading">
            <span>YOUR ESTIMATED SHIPPING CHARGE</span>
            <strong>{formatMoney(rateResult.total)}</strong>
          </div>

          <div className="sn-rate-result-details">
            <p>
              Shipping Mode
              <strong>
                {modeNames[rateResult.mode || rateMode] || rateMode}
              </strong>
            </p>

            <p>
              Courier Partner
              <strong>
                {getCourierName(
                  rateMode.includes('AIR') ? 'SKYKING' : selectedCourier
                )}
              </strong>
            </p>

            <p>
              Chargeable Weight
              <strong>
                {rateResult.weight ?? shipmentWeight} kg
              </strong>
            </p>

            {rateResult.base !== undefined && (
              <p>
                First 500g
                <strong>{formatMoney(rateResult.base)}</strong>
              </p>
            )}

            {rateResult.additionalCharge !== undefined && (
              <p>
                Additional Weight Charges
                <strong>
                  {formatMoney(rateResult.additionalCharge)}
                </strong>
              </p>
            )}
          </div>

          <small>
            Estimated tariff. Final charges may vary after shipment
            verification and applicable fees.
          </small>
        </div>
      )}
    </div>
  );
}

export default ShippingRateCalculator;
