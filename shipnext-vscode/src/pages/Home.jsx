import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import API_URL from '../config/api';
import Navbar from '../components/Navbar.jsx';
import Solutions from '../components/Solutions.jsx';
import FrictionlessDispatch from '../components/FrictionlessDispatch.jsx';
import AIEngineNDR from '../components/AIEngineNDR.jsx';

const networkMonths = [
  { month: "MAY", value: 38 },
  { month: "JUN", value: 46 },
  { month: "JUL", value: 52 },
  { month: "AUG", value: 61 },
  { month: "SEP", value: 74 },
  { month: "OCT", value: 92 }
];

function LiveNetworkSection() {
  const metrics = [
    {
      label: "On-time delivery",
      value: "99.4%",
      delta: "↑ from 88%"
    },
    {
      label: "RTO reduction",
      value: "38%",
      delta: "WhatsApp NDR"
    },
    {
      label: "Avg. transit time",
      value: "2.4",
      suffix: " days",
      delta: "Metro to metro"
    }
  ];

  return (
    <section className="live-network-section" id="telemetry">
      <div className="live-network-container">

        <div className="live-network-heading">
          <div className="network-eyebrow">
            // THE LIVE NETWORK
          </div>

          <h2>
            Every parcel is a lap.
            <br />
            <span>The dashboard keeps score.</span>
          </h2>
        </div>

        <div className="network-grid">

          {/* Main Analytics Dashboard */}
          <div className="network-dashboard">

            <div className="network-topbar">
              <div className="network-window-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>

              <span className="network-url">
                shipnext.telemetry/live-network
              </span>

              <span className="network-live">
                <span className="network-live-dot"></span>
                LIVE
              </span>
            </div>

            <div className="network-dashboard-content">

              <div className="network-chart-label">
                PARCELS MOVED · LAST 6 MONTHS
              </div>

              <div className="network-total-row">
                <div className="network-total">
                  1,248,600
                </div>

                <span className="network-growth">
                  ↑ 164%
                </span>
              </div>

              {/* Line Chart */}
              <div className="network-chart">
                <svg
                  viewBox="0 0 600 220"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="Parcel movement growth chart from May to October"
                >
                  <defs>
                    <linearGradient
                      id="networkAreaGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#FF3B1F"
                        stopOpacity="0.45"
                      />
                      <stop
                        offset="100%"
                        stopColor="#FF3B1F"
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>

                  {[55, 110, 165].map((position) => (
                    <line
                      key={position}
                      x1="0"
                      x2="600"
                      y1={position}
                      y2={position}
                      stroke="rgba(255,255,255,0.12)"
                      strokeDasharray="4 6"
                    />
                  ))}

                  <path
                    className="network-area"
                    d="M0,190 C60,184 90,170 140,160 C200,146 230,150 290,118 C350,86 390,96 450,62 C500,36 550,30 600,14 L600,220 L0,220 Z"
                    fill="url(#networkAreaGradient)"
                  />

                  <path
                    className="network-line"
                    d="M0,190 C60,184 90,170 140,160 C200,146 230,150 290,118 C350,86 390,96 450,62 C500,36 550,30 600,14"
                    fill="none"
                    stroke="#FF3B1F"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>

                <div className="network-scan"></div>
              </div>

              {/* Monthly Bars */}
              <div className="network-bars">
                {networkMonths.map((item, index) => (
                  <div className="network-bar-item" key={item.month}>
                    <div className="network-bar-track">
                      <div
                        className={`network-bar ${
                          index === 5 ? "network-bar-active" : ""
                        }`}
                        style={{ height: `${item.value}%` }}
                      ></div>
                    </div>

                    <span>{item.month}</span>
                  </div>
                ))}
              </div>

            </div>
          </div>

          {/* Performance Cards */}
          <div className="network-metrics">
            {metrics.map((metric) => (
              <div className="network-metric-card" key={metric.label}>

                <div className="network-metric-top">
                  <span>{metric.label}</span>
                  <span className="network-metric-icon">↗</span>
                </div>

                <div className="network-metric-value">
                  {metric.value}
                  {metric.suffix && (
                    <small>{metric.suffix}</small>
                  )}
                </div>

                <div className="network-metric-delta">
                  {metric.delta}
                </div>

              </div>
            ))}
          </div>

        </div>
      </div>
    </section>
  );
}

function Home() {
    const navigate = useNavigate();
const location = useLocation();

useEffect(() => {
  if (location.hash === '#rate-calculator') {
    const timer = setTimeout(() => {
      document.getElementById('rate-calculator')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 100);

    return () => clearTimeout(timer);
  }
}, [location.pathname, location.hash]);
  // TRACK SHIPMENT
  const [trackingId, setTrackingId] = useState('');

  const handleTrackShipment = (e) => {
    e.preventDefault();

    const id = trackingId.trim();

    if (!id) return;

    navigate(`/track/${encodeURIComponent(id)}`);
  };

  // PIN CODE SERVICEABILITY
  const [pickupPincode, setPickupPincode] = useState('');
  const [deliveryPincode, setDeliveryPincode] = useState('');

  const [checkingServiceability, setCheckingServiceability] = useState(false);
  
  const [serviceabilityError, setServiceabilityError] = useState('');
  const [courierResults, setCourierResults] = useState([]);
  const [availableModes, setAvailableModes] = useState([]);
const [assignedMode, setAssignedMode] = useState('');

// HOMEPAGE SHIPPING RATE CALCULATOR
// HOMEPAGE SHIPPING RATE CALCULATOR
const [shipmentWeight, setShipmentWeight] = useState('0.5');
const [shipmentValue, setShipmentValue] = useState('500');
const [calculatingRate, setCalculatingRate] = useState(false);
const [rateResults, setRateResults] = useState([]);
const [rateError, setRateError] = useState('');
const [pickupLocation, setPickupLocation] = useState(null);
const [deliveryLocation, setDeliveryLocation] = useState(null);

const [hasCheckedServiceability, setHasCheckedServiceability] =
  useState(false);


const handleServiceabilityCheck = async (e) => {
  e.preventDefault();
setHasCheckedServiceability(false);
setPickupLocation(null);
setDeliveryLocation(null);
setRateResults([]);
setRateError('');
  setCheckingServiceability(true);
  setServiceabilityError('');
  setCourierResults([]);
  setAvailableModes([]);
  setAssignedMode('');

  try {
    const response = await fetch(
      `${API_URL}/api/serviceability/couriers/check`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pickupPincode: pickupPincode.trim(),
          deliveryPincode: deliveryPincode.trim(),
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message || 'Unable to check PIN-code serviceability.'
      );
    }

    setCourierResults(data.courierResults || []);
    setPickupLocation(data.pickupLocation || null);
setDeliveryLocation(data.deliveryLocation || null);

    // Check available shipping modes
    try {
      const modeResponse = await fetch(
        `${API_URL}/api/serviceability/check`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            pickupPincode: pickupPincode.trim(),
            deliveryPincode: deliveryPincode.trim(),
          }),
        }
      );

      const modeData = await modeResponse.json();

      console.log('RATE CALCULATOR MODES:', modeData);

      if (modeResponse.ok && modeData.success) {
        setAvailableModes(
          Array.isArray(modeData.availableModes)
            ? modeData.availableModes
            : []
        );

        setAssignedMode(modeData.assignedMode || '');
      } else {
        setAvailableModes([]);
        setAssignedMode('');
        
      }
    } catch (error) {
      console.error('Mode check failed:', error);
      setAvailableModes([]);
      setAssignedMode('');
      
    }
  } catch (error) {
    console.error('Serviceability check failed:', error);
    setServiceabilityError(
      error.message || 'Unable to check serviceability.'
    );
  } finally {
    setCheckingServiceability(false);
  }
  setHasCheckedServiceability(true);
};
const courierNames = {
  DELHIVERY: 'Delhivery',
  SKYKING: 'Skyking',
  SHADOWFAX: 'Shadowfax',
  EKART: 'Ekart',
};

const modeNames = {
  AIR: 'Air',
  SURFACE: 'Surface',
};

const formatMoney = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const getCourierName = (courier) =>
  courierNames[courier] || courier || 'Not available';

const SURFACE_COURIERS = ['DELHIVERY', 'SHADOWFAX'];

const serviceableSurfaceCouriers = courierResults
  .filter(
    (item) =>
      item.serviceable &&
      SURFACE_COURIERS.includes(item.courier)
  )
  .map((item) => item.courier);

const calculateRate = async (e) => {
  e.preventDefault();

  if (calculatingRate || checkingServiceability) return;

  setRateError('');
  setRateResults([]);

  try {
    if (!hasCheckedServiceability) {
      throw new Error('Please check PIN serviceability first.');
    }

    const weight = Number(shipmentWeight);
    const value = Number(shipmentValue);

    if (!Number.isFinite(weight) || weight < 0.5) {
      throw new Error('Minimum shipment weight is 0.5 kg.');
    }

    if (!Number.isFinite(value) || value <= 0) {
      throw new Error('Please enter a valid shipment value.');
    }

    const quoteRequests = [];

    availableModes.forEach((mode) => {
      const eligibleCouriers = mode.includes('AIR')
        ? ['SKYKING']
        : serviceableSurfaceCouriers;

      eligibleCouriers.forEach((courier) => {
        quoteRequests.push({ mode, courier });
      });
    });

    if (quoteRequests.length === 0) {
      throw new Error('No serviceable courier options are available.');
    }

    setCalculatingRate(true);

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

    const successfulQuotes = responses
      .filter((result) => result.status === 'fulfilled')
      .map((result) => result.value)
      .sort((a, b) => a.total - b.total);

    if (successfulQuotes.length === 0) {
      throw new Error(
        'Rates could not be calculated for the available courier partners.'
      );
    }

    setRateResults(successfulQuotes);
  } catch (error) {
    setRateError(
      error.message || 'Unable to calculate shipping charges.'
    );
  } finally {
    setCalculatingRate(false);
  }
};

  const movingServices1 = [
  "Air Cargo",
  "Surface Express",
  "COD Remittance",
  "WhatsApp NDR",
  
  "Smart Wallet",
  "PIN Serviceability"
];

const movingServices2 = [
  "Same-Day Pickup",
  "AWB Labels",
  "Zero RTO Leakage",
  "OTP Delivery",
  "Live GPS Scans",
  "19,300+ PINs",
  "GST Invoicing"
];

  return (
    <div className="app">
      <Navbar />

      <main>
        <section className="hero">
          
          <div className="hero-content">
            <div className="eyebrow">
              <span className="status-dot"></span>
              
D2C & B2B Logistics // 19,300+ PIN Codes · AI Carrier Core · Smart NDR.
            </div>

            <h1>Shipping Made Smarter.<br /><span>Delivering Made Simpler.</span></h1>

            <p>
              One connected logistics platform to manage dispatches, track parcels in real time, and streamline merchant operations with automated wallet debits.
            </p>

           <div className="hero-actions">
  <a href="#track" className="secondary-button">
    Track Your Parcel
  </a>

  <div className="hero-air-highlight">
    <span className="air-highlight-icon">✈</span>
    <div className="air-highlight-content">
      <span className="air-highlight-top">AIR SERVICE</span>
      <strong>Up to 100 KG</strong>
      <span className="air-highlight-bottom">Next-Day Delivery</span>
    </div>
  </div>
</div>

            <div className="hero-trust">
              <div>✓ Easy online booking</div>
              <div>✓ Transparent pricing</div>
              <div>✓ Real-time tracking</div>
            </div>
          </div>

          

              
        </section>
             


<section
  className={`sn-premium-tools ${
    rateResults.length > 0 ? 'sn-premium-has-results' : 'sn-premium-no-results'
  }`}
  id="track"
>
  <div className="sn-premium-tools-container">

    {/* TRACK SHIPMENT */}
    <div className="sn-premium-track-card">
      <div className="sn-premium-track-top">
        <div className="sn-premium-icon sn-premium-track-icon">↗</div>
        <span className="sn-premium-tag">SHIPMENT UPDATES</span>
      </div>

      <div className="sn-premium-track-content">
        <span className="sn-premium-overline">STAY INFORMED</span>
        <h2>Every shipment.<br />Every update.</h2>
        <p>Track your parcel and stay connected with its delivery journey.</p>

        <form onSubmit={handleTrackShipment} className="sn-premium-track-form">
          <input
            type="text"
            placeholder="Enter your tracking ID"
            value={trackingId}
            onChange={(e) => setTrackingId(e.target.value)}
            required
          />
          <button type="submit">
            Track shipment <span>→</span>
          </button>
        </form>
      </div>

      <div className="sn-premium-track-decoration">
        <span>SHIPNEXT</span>
        <div className="sn-premium-track-line"></div>
      </div>
    </div>

    {/* SHIPPING CALCULATOR */}
    <div className="sn-premium-calculator-card">
      <div className="sn-premium-calculator-header">
        <div>
          <span className="sn-premium-overline">SMART SHIPPING TOOLS</span>
          <h2>Shipping Calculator</h2>
          <p>Know your delivery options and estimated shipping charges.</p>
        </div>

        <div className="sn-premium-icon sn-premium-rupee-icon">₹</div>
      </div>

      <div className="sn-premium-divider"></div>

      {/* PIN CODE CHECK */}
      <form onSubmit={handleServiceabilityCheck} className="sn-premium-pin-form">
        <div className="sn-premium-section-heading">
          <span className="sn-premium-step">01</span>
          <div>
            <h3>Delivery route</h3>
            <p>Enter your pickup and destination PIN codes.</p>
          </div>
        </div>

        <div className="sn-premium-pin-grid">
          <div className="sn-premium-field">
            <label htmlFor="home-calc-pickup">Pickup PIN code</label>
            <div className="sn-premium-input-wrap">
              <span>⌖</span>
              <input
                id="home-calc-pickup"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter pickup PIN"
                value={pickupPincode}
                onChange={(e) => {
                  setPickupPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setHasCheckedServiceability(false);
                  setCourierResults([]);
                  setAvailableModes([]);
                  setAssignedMode('');
                  setRateResults([]);
                  setRateError('');
                  setServiceabilityError('');
                }}
                required
              />
            </div>
          </div>

          <div className="sn-premium-field">
            <label htmlFor="home-calc-delivery">Delivery PIN code</label>
            <div className="sn-premium-input-wrap">
              <span>◎</span>
              <input
                id="home-calc-delivery"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter delivery PIN"
                value={deliveryPincode}
                onChange={(e) => {
                  setDeliveryPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setHasCheckedServiceability(false);
                  setCourierResults([]);
                  setAvailableModes([]);
                  setAssignedMode('');
                  setRateResults([]);
                  setRateError('');
                  setServiceabilityError('');
                }}
                required
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="sn-premium-primary-btn"
          disabled={checkingServiceability || calculatingRate}
        >
          {checkingServiceability ? 'Checking PIN codes...' : 'Check delivery availability'}
          <span>→</span>
        </button>
      </form>

      {serviceabilityError && (
        <div className="sn-premium-error">{serviceabilityError}</div>
      )}

      {hasCheckedServiceability && (
        <div className="sn-premium-followup">

          <div className="sn-premium-location-grid">
            <div className="sn-premium-location">
              <span className="sn-premium-location-label">PICKUP FROM</span>
              <strong>
                {pickupLocation
                  ? `${pickupLocation.district || 'District unavailable'}, ${pickupLocation.stateCode || 'State unavailable'}`
                  : 'Location unavailable'}
              </strong>
              <small>PIN {pickupPincode}</small>
            </div>

            <div className="sn-premium-location">
              <span className="sn-premium-location-label">DELIVER TO</span>
              <strong>
                {deliveryLocation
                  ? `${deliveryLocation.district || 'District unavailable'}, ${deliveryLocation.stateCode || 'State unavailable'}`
                  : 'Location unavailable'}
              </strong>
              <small>PIN {deliveryPincode}</small>
            </div>
          </div>

          <div className="sn-premium-success">
            <span className="sn-premium-success-dot"></span>
            PIN serviceability check completed
          </div>

          {availableModes.length > 0 ? (
            <form onSubmit={calculateRate} className="sn-premium-rate-form">

              <div className="sn-premium-section-heading">
                <span className="sn-premium-step">02</span>
                <div>
                  <h3>Package information</h3>
                  <p>Enter your shipment details to calculate the estimate.</p>
                </div>
              </div>

              <div className="sn-premium-pin-grid">
                <div className="sn-premium-field">
                  <label htmlFor="home-calc-weight">Package weight (kg)</label>
                  <div className="sn-premium-input-wrap">
                    <span>⚖</span>
                    <input
                      id="home-calc-weight"
                      type="number"
                      min="0.5"
                      step="0.01"
                      placeholder="e.g. 1"
                      value={shipmentWeight}
                      onChange={(e) => {
                        setShipmentWeight(e.target.value);
                        setRateResults([]);
                        setRateError('');
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="sn-premium-field">
                  <label htmlFor="home-calc-value">Shipment value (₹)</label>
                  <div className="sn-premium-input-wrap">
                    <span>₹</span>
                    <input
                      id="home-calc-value"
                      type="number"
                      min="1"
                      placeholder="e.g. 1000"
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
              </div>

              {rateError && (
                <div className="sn-premium-error">{rateError}</div>
              )}

              <button
                type="submit"
                className="sn-premium-primary-btn"
                disabled={
                  calculatingRate ||
                  checkingServiceability ||
                  Number(shipmentWeight) < 0.5 ||
                  Number(shipmentValue) <= 0
                }
              >
                {calculatingRate ? 'Calculating your rates...' : 'Calculate shipping charges'}
                <span>→</span>
              </button>
            </form>
          ) : (
            <div className="sn-premium-unavailable">
              <strong>No shipping service available</strong>
              <p>We currently do not have a shipping option for this PIN code combination.</p>
            </div>
          )}
        </div>
      )}
    </div>

    {/* RATE COMPARISON */}
    {rateResults.length > 0 && (
      <div className="sn-premium-results-card">
        <div className="sn-premium-results-header">
          <div>
            <span className="sn-premium-overline">YOUR SHIPPING ESTIMATE</span>
            <h2>Available delivery options</h2>
            <p>Compare the available rates for your shipment.</p>
          </div>
          <span className="sn-premium-rate-count">{rateResults.length} OPTIONS</span>
        </div>

        <div className="sn-premium-results-list">
          {rateResults.map((rate, index) => (
            <div
              className="sn-premium-rate-option"
              key={`${rate.courier}-${rate.mode}`}
            >
              <div className="sn-premium-rate-top">
                <div className="sn-premium-courier-icon">
                  {getCourierName(rate.courier).charAt(0)}
                </div>

                <span className="sn-premium-rate-index">
                  OPTION {String(index + 1).padStart(2, '0')}
                </span>
              </div>

              <div className="sn-premium-courier-details">
                <strong>{getCourierName(rate.courier)}</strong>
                <span>{modeNames[rate.mode] || rate.mode}</span>

                {rate.estimatedDeliveryDays != null && (
                  <small>Estimated delivery within {rate.estimatedDeliveryDays} days</small>
                )}

                {rate.edd && <small>{rate.edd}</small>}
              </div>

              <div className="sn-premium-rate-price">
                <span>ESTIMATED CHARGE</span>
                <strong>{formatMoney(rate.total)}</strong>
              </div>
            </div>
          ))}
        </div>

        <div className="sn-premium-results-footer">
          <span>ⓘ</span>
          Rates are estimates and subject to shipment verification.
        </div>
      </div>
    )}

  </div>
</section>



<br></br>
<br></br>
<br></br>
<br></br>
<br></br>
<br></br>
<div className="restricted-items-section">
  <div className="restricted-header">
    <span className="restricted-eyebrow">SHIPMENT SAFETY GUIDELINES</span>
    <h3>⚠️ Restricted & Dangerous Goods</h3>
    
  </div>

  <div className="dangerous-goods-grid">

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 01</span>
      <div className="goods-icon">💥</div>
      <h4>Explosives</h4>
      <p>Arms and ammunition, fireworks, explosive charges and rockets.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 02</span>
      <div className="goods-icon">🧯</div>
      <h4>Gases</h4>
      <p>Compressed gases, spray cans, fire extinguishers and LPG cylinders.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 03</span>
      <div className="goods-icon">⛽</div>
      <h4>Flammable Liquids</h4>
      <p>Nail paints, perfumes, petrol, diesel, kerosene, turpentine and lighter fluid.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 04</span>
      <div className="goods-icon">🔥</div>
      <h4>Flammable Solids</h4>
      <p>Matches, wet explosives and mothballs.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 05</span>
      <div className="goods-icon">🧪</div>
      <h4>Oxidizing Substances</h4>
      <p>Oxidizing substances such as domestic bleach.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 06</span>
      <div className="goods-icon">☣️</div>
      <h4>Toxic & Infectious</h4>
      <p>Insecticides, cyanide solutions, diagnostic samples and suspected pathogens.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 07</span>
      <div className="goods-icon">☢️</div>
      <h4>Radioactive Materials</h4>
      <p>Radioactive materials such as uranium and plutonium.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 08</span>
      <div className="goods-icon">⚗️</div>
      <h4>Corrosives</h4>
      <p>Caustic soda, acids, drain cleaning products and wet car batteries.</p>
      <span className="goods-status">Restricted / Prohibited</span>
    </div>

    <div className="dangerous-goods-card">
      <span className="goods-class">CLASS 09</span>
      <div className="goods-icon">🔋</div>
      <h4>Miscellaneous</h4>
      <p>Dry ice, inflatable camping equipment, lithium-ion batteries (not more than 20 Wh) and hot air balloons.</p>
      <span className="goods-status">Special Restrictions</span>
    </div>

  </div>

  <div className="restricted-items-warning">
    <div className="warning-symbol">!</div>
    <div>
      <h4>Important Shipping Notice</h4>
      <p>
        Do not book shipments containing prohibited or restricted
        goods without prior authorization. Additional packaging,
        documentation, carrier and applicable transport regulations
        may apply. Always confirm acceptance before dispatch.
      </p>
    </div>
  </div>
</div>




{/* PREMIUM ABOUT SHIPNEXT SECTION */}
<section className="shipnext-about">

  <div className="about-top">
    <span className="about-eyebrow">THE SHIPNEXT ECOSYSTEM</span>

    <h2>
      Moving India Forward.
      <span> Connecting Every Possibility.</span>
    </h2>

    <p className="about-intro">
      SHIPNEXT is a Pan-India, end-to-end logistics and courier
       platform serving both B2B and B2C customers.
      We connect businesses, individuals, courier companies,
      transporters, franchisees and last-mile delivery partners
      through one integrated logistics ecosystem.
    </p>
  </div>

  <div className="about-vision-grid">

    <div className="about-feature-card vision-card">
      <span className="about-card-number">01 / OUR VISION</span>
      <div className="about-card-icon">◎</div>
      <h3>Our Vision</h3>
      <p>
        To become India's most trusted, innovative and preferred
        end-to-end logistics platform, transforming the way
        businesses and individuals move goods through a seamlessly
        connected logistics ecosystem.
      </p>
      <p>
        We envision a future where every business, irrespective
        of its size or location, has access to reliable, affordable
        and technology-enabled logistics solutions across India.
      </p>
    </div>

    <div className="about-feature-card mission-card">
      <span className="about-card-number">02 / OUR MISSION</span>
      <div className="about-card-icon">↗</div>
      <h3>Our Mission</h3>
      <p>
        To simplify logistics and empower businesses and individuals
        with seamless, technology-driven shipping and delivery
        solutions through an integrated network of courier partners,
        transporters and last-mile delivery providers.
      </p>

      <div className="mission-points">
        <span>✓ Reliable and cost-effective shipping</span>
        <span>✓ Multiple logistics providers on one platform</span>
        <span>✓ Seamless B2B and B2C deliveries</span>
        <span>✓ Simplified booking, tracking and management</span>
        <span>✓ Stronger last-mile delivery networks</span>
        <span>✓ Opportunities for logistics partners</span>
      </div>
    </div>

  </div>

  <div className="values-heading">
    <span className="about-eyebrow">WHAT DEFINES US</span>
    <h2>Our Core <span>Values.</span></h2>
    <p>
      The principles that drive every shipment, every partnership
      and every innovation.
    </p>
  </div>

  <div className="about-values-grid">

    {[
      {
        icon: '◈',
        title: 'Trust & Transparency',
        text: 'We build long-term relationships through honesty, transparent operations and clear communication.'
      },
      {
        icon: '⚡',
        title: 'Speed & Efficiency',
        text: 'We continuously improve delivery processes to make shipping faster and more efficient.'
      },
      {
        icon: '♡',
        title: 'Customer Commitment',
        text: 'We put customer satisfaction at the heart of every shipment and every interaction.'
      },
      {
        icon: '✧',
        title: 'Innovation & Technology',
        text: 'We leverage technology to simplify logistics, improve visibility and deliver smarter solutions.'
      },
      {
        icon: '⇄',
        title: 'Collaboration & Partnership',
        text: 'We grow together with courier companies, transporters, franchisees and delivery partners.'
      },
      {
        icon: '✓',
        title: 'Reliability & Accountability',
        text: 'We take ownership of our commitments and strive for consistent service quality.'
      },
      {
        icon: '↗',
        title: 'Growth & Opportunity',
        text: 'We create opportunities for businesses and logistics partners to expand their reach.'
      },
      {
        icon: '🌱',
        title: 'Sustainable Development',
        text: 'We encourage efficient resource utilization and responsible logistics practices.'
      }
    ].map((value, index) => (
      <div className="about-value-card" key={value.title}>
        <div className="value-card-top">
          <span className="value-icon">{value.icon}</span>
          <span className="value-index">
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>
        <h3>{value.title}</h3>
        <p>{value.text}</p>
      </div>
    ))}

  </div>

  <div className="about-bottom-banner">
    <div>
      <span>ONE NETWORK. MULTIPLE POSSIBILITIES.</span>
      <h2>India's Logistics. <span>Connected.</span></h2>
    </div>
    <a href="/register" className="about-join-button">
      Join SHIPNEXT <span>↗</span>
    </a>
  </div>

</section>


           <br></br>
           <br></br>
           <br></br>
            <br></br>
           <br></br>
           <br></br>
<section className="everything-section">
  <div className="everything-heading">
    // EVERYTHING WE MOVE
  </div>

  <div className="moving-row">
    <div className="moving-track">
      {[...movingServices1, ...movingServices1].map((item, index) => (
        <span className="moving-item" key={index}>
          <span className={index % 2 === 0 ? "filled-text" : "outline-text"}>
            {item}
          </span>
          <span className="moving-slash">/</span>
        </span>
      ))}
    </div>
  </div>

  <div className="moving-row">
    <div className="moving-track reverse-track">
      {[...movingServices2, ...movingServices2].map((item, index) => (
        <span className="moving-item" key={index}>
          <span className={index % 2 === 1 ? "filled-text" : "outline-text"}>
            {item}
          </span>
          <span className="moving-slash">/</span>
        </span>
      ))}
    </div>
  </div>
</section>
<br></br>
<br></br>

<LiveNetworkSection />
<Solutions />

<AIEngineNDR />
      <section className="services section" id="services">
  <div className="services-glow services-glow-one"></div>
  <div className="services-glow services-glow-two"></div>

  <div className="section-heading services-heading">
    <span className="services-eyebrow">
      <i></i> WHAT WE OFFER
    </span>

    <h2>
      Logistics that moves
      <span> your business forward.</span>
    </h2>

    
  </div>

  <div className="service-grid">

    <article className="service-card service-card-orange">
      <div className="service-card-top">
        <span className="service-number">01 / 03</span>
        <span className="service-arrow">↗</span>
      </div>

      <div className="service-icon"></div>

      <h3>Parcel Delivery</h3>

      <p>
        From a single parcel to bulk business shipments,
        get your packages moving with reliable delivery solutions.
      </p>

      <div className="service-tags">
        <span>Domestic</span>
        <span>Express</span>
      </div>

      <div className="service-card-line"></div>
    </article>

    <article className="service-card service-card-blue">
      <div className="service-card-top">
        <span className="service-number">02 / 03</span>
        <span className="service-arrow">↗</span>
      </div>

      <div className="service-icon"></div>

      <h3>Smart Booking</h3>

      <p>
        Book shipments, calculate charges and generate
        shipping labels through one simple platform.
      </p>

      <div className="service-tags">
        <span>Instant Quotes</span>
        <span>Easy Dispatch</span>
      </div>

      <div className="service-card-line"></div>
    </article>

    <article className="service-card service-card-purple">
      <div className="service-card-top">
        <span className="service-number">03 / 03</span>
        <span className="service-arrow">↗</span>
      </div>

      <div className="service-icon"></div>

      <h3>Live Shipment Tracking</h3>

      <p>
        Keep every delivery in sight with shipment updates
        and transparent tracking throughout its journey.
      </p>

      <div className="service-tags">
        <span>Live Updates</span>
        <span>Full Visibility</span>
      </div>

      <div className="service-card-line"></div>
    </article>

  </div>
</section>

        
        
      </main>

      
<footer className="footer">
  <div className="footer-main">

    <div className="footer-brand">
      <a href="/" className="logo">
        <img
          src="/logo.jpeg"
          alt="ShipNext Logo"
          className="logo-image"
        />
      </a>

      <h3>Your Shipping. Our Priority.</h3>
      <p>
        One connected logistics platform to simplify shipping,
        streamline dispatches and grow your business.
      </p>

      <div className="footer-socials">
        <a href="https://www.instagram.com/" target="_blank" rel="noreferrer">Instagram</a>
        <a href="https://www.linkedin.com/" target="_blank" rel="noreferrer">LinkedIn</a>
        <a href="https://www.facebook.com/" target="_blank" rel="noreferrer">Facebook</a>
      </div>
    </div>

    <div className="footer-column">
      <h4>Explore</h4>
      <a href="/">Home</a>
      <a href="/#solutions">Our Solutions</a>
      
      <a href="/#ai-engine">AI & NDR Engine</a>
      <a href="/#services">Services</a>
    </div>

    <div className="footer-column">
      <h4>Shipping</h4>
      <a href="/book-shipment">Book a Shipment</a>
      <a href="/track">Track Shipment</a>
      <a href="/shipping-charges">Shipping Rates</a>
      
      <a href="/register">Create Account</a>
    </div>

    <div className="footer-column">
      <h4>Account</h4>
      <a href="/login">Login</a>
      <a href="/register">Register</a>
      <a href="/wallet">My Wallet</a>
      <a href="/shipments">My Shipments</a>
      <a href="/profile">My Profile</a>
    </div>

    <div className="footer-column">
      <h4>Get Started</h4>
      <p>Ready to simplify your shipping operations?</p>
      
      <a href="/#contact">Contact Us</a>
    </div>

  </div>

  <div className="footer-bottom">
    <span>© {new Date().getFullYear()} ShipNext. All rights reserved.</span>

    <div className="footer-bottom-links">
      <a href="/privacy-policy">Privacy Policy</a>
      <a href="/terms">Terms & Conditions</a>
      <a href="/#contact">Support</a>
    </div>

    <span className="footer-tagline">Built to move your business forward.</span>
  </div>
</footer>

    </div>
  );
}
export default Home;