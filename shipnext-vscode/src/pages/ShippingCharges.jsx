import './ShippingCharges.css';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import API_URL from '../config/api';
import DocketSlip from '../components/DocketSlip';

const MODE_LABELS = {
  AIR: 'Air',
  SURFACE: 'Surface',
};
const roundMoney = (amount) =>
  Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

function ShippingCharges() {
  const location = useLocation();
  const navigate = useNavigate();
  const { draftId: urlDraftId } = useParams();

  const [shipment, setShipment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

    const [availableModes, setAvailableModes] = useState([]);
  const [courierResults, setCourierResults] = useState([]);
  const [selectedCourier, setSelectedCourier] = useState('');
  const [courierCheckError, setCourierCheckError] = useState('');
  const [modeLoading, setModeLoading] = useState(false);
  const [modeError, setModeError] = useState('');
  const [selectedMode, setSelectedMode] = useState('');

  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  const [walletBalance, setWalletBalance] = useState(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState('');

  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingResult, setBookingResult] = useState(null);
  const isCod = shipment?.paymentMode === 'COD';
 
  // LOAD SAVED SHIPMENT
  useEffect(() => {
    const fetchDraft = async () => {
      const token = sessionStorage.getItem('shipnextToken');

      const draftId =
        urlDraftId ||
        location.state?.draftId ||
        sessionStorage.getItem('shipnextDraftId');

      if (!token) {
        navigate('/login');
        return;
      }

      if (!draftId) {
        setError('No saved shipment found. Please enter shipment details first.');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/api/shipments/drafts/${draftId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load shipment details.');
        }

        const draft = data.draft;
        console.log('FINAL PAYMENT PARCEL DATA:', {
  productValue: draft.productValue,
  riskType: draft.riskType,
  additionalShipments: draft.additionalShipments,
  additionalParcelCount: Array.isArray(draft.additionalShipments)
    ? draft.additionalShipments.length
    : 0,
});

console.log('SAVED SHIPMENT DRAFT:', {
  id: draft.id,
  shippingMode: draft.shippingMode,
  selectedCourier: draft.selectedCourier,
  weightGrams: draft.weightGrams,
  fullDraft: draft,
});

setShipment(draft);

if (draft.shippingMode && draft.selectedCourier) {
  try {
    setQuoteLoading(true);

    const quoteResponse = await fetch(
      `${API_URL}/api/shipments/drafts/${draftId}/prepare-rates`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
  mode: draft.shippingMode,
  courier: draft.selectedCourier,
  productValue: draft.productValue,
  riskType: draft.riskType,
  additionalShipments: draft.additionalShipments || [],
}),
      }
    );

    const quoteData = await quoteResponse.json();
    console.log('PREPARE RATES RESPONSE:', quoteData);

    if (!quoteResponse.ok || !quoteData.success) {
      throw new Error(
        quoteData.message || 'Unable to retrieve complete shipping charges.'
      );
    }

    const shippingCharge = Number(quoteData.shippingCharge);
    const totalPayable = Number(
      quoteData.totalPayable ?? quoteData.total
    );

    if (
      !Number.isFinite(shippingCharge) ||
      shippingCharge <= 0 ||
      !Number.isFinite(totalPayable)
    ) {
      throw new Error('Invalid shipping charge received.');
    }

    const ownerRiskCharge = Number(
  quoteData.ownerRiskCharge ??
  quoteData.courierRiskCharge ??
  0
);

setQuote({
  shippingCharge,
  totalPayable: roundMoney(totalPayable),
  gstAmount: Number(quoteData.gstAmount || 0),
  codFee: Number(quoteData.codFee || 0),
  ownerRiskCharge,
  shippingMode: draft.shippingMode,
  courier: draft.selectedCourier,
});

    setQuoteError('');
  } catch (quoteErr) {
    setQuote(null);
    setQuoteError(
      quoteErr.message || 'Unable to retrieve shipping charges.'
    );
  } finally {
    setQuoteLoading(false);
  }
} else {
  setQuote(null);
  setQuoteError(
    'Saved shipping mode or courier is missing. Please return to shipment booking.'
  );
}
sessionStorage.setItem('shipnextDraftId', draftId);
      } catch (err) {
        setError(err.message || 'Unable to load shipment details.');
      } finally {
        setLoading(false);
      }
    };

    fetchDraft();
  }, [urlDraftId, location.state, navigate]);

const getCourierForMode = (mode) => {
  // Air shipments: Skyking only
  if (mode === 'AIR') {
    const skyking = courierResults.find(
      (item) =>
        String(item.courier || '').toUpperCase() === 'SKYKING'
    );

    return skyking?.availableModes?.includes(mode)
      ? 'SKYKING'
      : '';
  }

  // Surface shipments: Skyking is never allowed
  const selected = courierResults.find(
    (item) =>
      String(item.courier || '').toUpperCase() ===
        String(selectedCourier || '').toUpperCase() &&
      String(item.courier || '').toUpperCase() !== 'SKYKING' &&
      item.availableModes?.includes(mode)
  );

  return selected
    ? String(selected.courier).toUpperCase()
    : '';
};


  // LOAD CUSTOMER WALLET BALANCE
  useEffect(() => {
    if (!shipment) return;

if (shipment.paymentMode === 'COD') {
  setWalletBalance(null);
  setWalletError('');
  setWalletLoading(false);
  return;
}

    const fetchWallet = async () => {
      const token = sessionStorage.getItem('shipnextToken');

      setWalletLoading(true);
      setWalletError('');

      try {
        const response = await fetch(`${API_URL}/api/wallet/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load wallet balance.');
        }

        const balance = Number(
          data.wallet?.balance ??
          data.balance ??
          data.walletBalance ??
          0
        );

        if (!Number.isFinite(balance)) {
          throw new Error('Invalid wallet balance received.');
        }

        setWalletBalance(balance);
      } catch (err) {
        setWalletError(err.message || 'Unable to load wallet balance.');
      } finally {
        setWalletLoading(false);
      }
    };

    fetchWallet();
  }, [shipment]);

const calculateCharge = async () => {
  const courierForMode = getCourierForMode(selectedMode);

  if (!selectedMode || !courierForMode || !shipment) {
    setQuoteError('Please select a valid shipping mode and courier.');
    return;
  }

  setQuoteLoading(true);
  setQuoteError('');
  setQuote(null);
  setBookingError('');

  try {
    const response = await fetch(
      `${API_URL}/api/shipments/drafts/${shipment.id}/prepare-rates`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionStorage.getItem('shipnextToken')}`,
        },
        body: JSON.stringify({
  mode: selectedMode,
  courier: courierForMode,
  productValue: shipment.productValue,
  riskType: shipment.riskType,
  additionalShipments: shipment.additionalShipments || [],
}),
      }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Unable to calculate shipping charge.');
    }

    const shippingCharge = Number(data.shippingCharge);

    if (!Number.isFinite(shippingCharge) || shippingCharge <= 0) {
      throw new Error('Invalid shipping charge received from server.');
    }

   setQuote({
  shippingCharge: Number(data.shippingCharge ?? 0),

  totalPayable: Number(
    data.totalPayable ?? data.total ?? 0
  ),

  gstAmount: Number(
    data.gstAmount ?? data.totalTax ?? 0
  ),

  codFee: Number(
    data.codFee ?? data.codCharge ?? 0
  ),

  ownerRiskCharge: Number(
    data.ownerRiskCharge ??
    data.courierRiskCharge ??
    0
  ),

  shippingMode: data.shippingMode ?? selectedMode,
  courier: data.selectedCourier ?? courierForMode,
});

    setShipment((prev) => ({
      ...prev,
      shippingMode: selectedMode,
      selectedCourier: courierForMode,
      quotedShippingCharge: shippingCharge,
      rateApprovalStatus: 'NOT_REQUIRED',
    }));

  } catch (err) {
    setQuoteError(err.message || 'Unable to calculate shipping charge.');
  } finally {
    setQuoteLoading(false);
  }
};
const confirmBooking = async () => {
  const token = sessionStorage.getItem('shipnextToken');

  if (!token) {
    navigate('/login');
    return;
  }

  const selectedMode = shipment?.shippingMode;
  const courierForMode = shipment?.selectedCourier;

  if (!shipment || !selectedMode || !courierForMode) {
    setBookingError('Saved shipping mode or courier information is missing.');
    return;
  }

  if (!quote || quote.shippingCharge <= 0) {
    setBookingError('Saved shipping charge is missing. Please return to the booking page.');
    return;
  }

  if (!isCod) {
    if (walletBalance === null || walletLoading) {
      setBookingError('Please wait until your wallet balance is available.');
      return;
    }

    if (walletBalance < Number(quote.totalPayable ?? quote.shippingCharge)) {
      setBookingError('Insufficient wallet balance. Please recharge your wallet.');
      return;
    }
  }

  setBookingLoading(true);
  setBookingError('');

  try {
    const response = await fetch(`${API_URL}/api/shipments/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        draftId: shipment.id,
        mode: selectedMode,
        courier: courierForMode,
      }),
    });

    const data = await response.json();
    console.log('CONFIRM BOOKING RESPONSE:', {
  status: response.status,
  data,
});

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Unable to confirm shipment.');
    }

    setBookingResult(data);

    if (
      data.payment?.walletBalance !== null &&
      data.payment?.walletBalance !== undefined
    ) {
      setWalletBalance(Number(data.payment.walletBalance));
    }

    sessionStorage.removeItem('shipnextDraftId');

  } catch (err) {
    setBookingError(err.message || 'Shipment booking failed.');
  } finally {
    setBookingLoading(false);
  }
};
  if (loading) {
    return (
      <div className="booking-page">
        <main className="charges-container">
          <div className="booking-heading">
            <h1>Loading Shipment Details...</h1>
            <p>Please wait while we retrieve your saved shipment.</p>
          </div>
        </main>
      </div>
    );
  }

  if (error || !shipment) {
    return (
      <div className="booking-page">
        <main className="charges-container">
          <div className="booking-heading">
            <h1>Shipment Details</h1>
            <p>{error || 'Shipment details could not be loaded.'}</p>
            <Link to="/book-shipment" className="booking-submit">
              Enter Shipment Details
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const weightKg = (Number(shipment.weightGrams) / 1000).toFixed(2);
  const totalWeight =
  Number(shipment.weightGrams || 0) / 1000 +
  (Array.isArray(shipment.additionalShipments)
    ? shipment.additionalShipments.reduce(
        (total, parcel) => total + Number(parcel.weight || 0),
        0
      )
    : 0);
const eligibleCouriers = courierResults.filter(
  (courier) =>
    courier.serviceable === true &&
    Array.isArray(courier.availableModes) &&
    courier.availableModes.includes(selectedMode)
);
  // SUCCESSFUL BOOKING SCREEN
  if (bookingResult) {
    const bookedShipment = bookingResult.shipment;

    return (
      <div className="booking-page">
        <header className="booking-header">
      
        </header>

        <main className="charges-container">
          <div className="charges-card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '55px', color: '#15803d' }}>✓</div>

            <h1>Shipment Booked Successfully!</h1>

            <p>
  {bookingResult.payment.paymentMode === 'COD'
    ? 'Your COD shipment has been booked successfully.'
    : 'Your wallet payment was successful.'}
</p>

            <div style={{
              padding: '20px',
              marginTop: '24px',
              background: '#f8fafc',
              borderRadius: '12px',
              textAlign: 'left',
            }}>
             {/* SHIPPING LABEL */}


{/* SEPARATE DOCKET SLIP */}
<div className="shipping-docket-wrapper">
  <DocketSlip
    shipment={bookedShipment}
    documentType="docket"
  />
</div>
              <div className="charge-row">
                <span>ShipNext Tracking ID</span>
                <strong>{bookedShipment.trackingId}</strong>
              </div>

              <div className="charge-row">
                <span>Docket Number</span>
                <strong>{bookedShipment.docketNumber}</strong>
              </div>

              <div className="charge-row">
                <span>Shipment Status</span>
                <strong>{bookedShipment.status}</strong>
              </div>

              <div className="charge-row">
                <span>Shipping Mode</span>
                <strong>{MODE_LABELS[bookedShipment.shippingMode]}</strong>
              </div>

              <div className="charge-row">
  <span>
    {bookingResult.payment.paymentMode === 'COD'
      ? 'Wallet Deduction'
      : 'Amount Paid'}
  </span>
  <strong>
    ₹{Number(bookingResult.payment.amount).toFixed(2)}
  </strong>
</div>

              {bookingResult.payment.walletBalance !== null &&
  bookingResult.payment.walletBalance !== undefined && (
    <div className="charge-row">
      <span>Remaining Wallet Balance</span>
      <strong>
        ₹{Number(bookingResult.payment.walletBalance).toFixed(2)}
      </strong>
    </div>
  )}
            </div>

            <Link
              to="/shipments"
              className="booking-submit"
              style={{
                display: 'block',
                textDecoration: 'none',
                textAlign: 'center',
                marginTop: '24px',
              }}
            >
              View My Shipments
            </Link>

            <Link
              to={`/track/${bookedShipment.trackingId}`}
              className="charges-edit"
              style={{ display: 'block', marginTop: '16px' }}
            >
              Track Shipment
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="booking-page">
      <header className="booking-header">
        

        <Link to="/book-shipment" className="booking-back">
          ← Back to Shipment Details
        </Link>
      </header>

      <main className="charges-container">
        <div className="booking-heading">
          <span>SHIPNEXT BOOKING</span>
          <h1>Shipping Charges</h1>
          <p>Review your saved shipment details and complete your payment.</p>
        </div>

        <div className="charges-card">
          <h2>Pickup Details</h2>

          <div className="charge-row">
            <span>Sender Name</span>
            <strong>{shipment.pickupName}</strong>
          </div>

          <div className="charge-row">
            <span>Sender Mobile</span>
            <strong>{shipment.pickupPhone}</strong>
          </div>

          <div className="charge-row">
            <span>Pickup Address</span>
            <strong>{shipment.pickupAddress}</strong>
          </div>

          <div className="charge-row">
            <span>Pickup Pincode</span>
            <strong>{shipment.pickupPincode}</strong>
          </div>

          <h2>Delivery Details</h2>

          <div className="charge-row">
            <span>Receiver Name</span>
            <strong>{shipment.deliveryName}</strong>
          </div>

          <div className="charge-row">
            <span>Receiver Mobile</span>
            <strong>{shipment.deliveryPhone}</strong>
          </div>

          <div className="charge-row">
            <span>Delivery Address</span>
            <strong>{shipment.deliveryAddress}</strong>
          </div>

          <div className="charge-row">
            <span>Delivery Pincode</span>
            <strong>{shipment.deliveryPincode}</strong>
          </div>

          <div className="parcel-details-section">
  <div className="parcel-details-header">
    <h2>Parcel Details</h2>
    <span>
      {1 + (Array.isArray(shipment.additionalShipments)
        ? shipment.additionalShipments.length
        : 0)} Parcels
    </span>
  </div>

  <div className="parcel-details-grid">
    {[
      {
        itemName: shipment.itemName || 'Primary Parcel',
        shipmentType: shipment.shipmentType,
        weight: Number(shipment.weightGrams || 0) / 1000,
        productValue: Number(shipment.productValue || 0),
        riskType: shipment.riskType || 'OWNER_RISK',
      },
      ...(Array.isArray(shipment.additionalShipments)
        ? shipment.additionalShipments
        : []
      ).map((parcel, index) => ({
        itemName: parcel.itemName || `Additional Parcel ${index + 1}`,
        shipmentType: parcel.shipmentType,
        weight: Number(parcel.weight || 0),
        productValue: Number(parcel.productValue || 0),
        riskType: parcel.riskType || 'OWNER_RISK',
      })),
    ].map((parcel, index) => (
      <div className="parcel-compact-card" key={index}>
        <div className="parcel-card-heading">
          <strong>
            {index === 0 ? 'Primary Parcel' : `Additional ${index}`}
          </strong>
          <span>{parcel.weight.toFixed(2)} kg</span>
        </div>

        <div className="parcel-card-info">
          <span>{parcel.itemName}</span>
          <span>{parcel.shipmentType}</span>
          <strong>₹{parcel.productValue.toFixed(2)}</strong>
        </div>

        <div className="parcel-card-risk">
          {parcel.riskType === 'COURIER_RISK'
  ? 'Carrier Risk'
  : 'Owner Risk'}
        </div>
      </div>
    ))}
  </div>
</div>
          <div style={{ marginTop: '30px' }}>
           
            

            {quoteError && (
              <div style={{
                padding: '14px',
                background: '#fef2f2',
                color: '#b91c1c',
                borderRadius: '8px',
                marginTop: '16px',
              }}>
                {quoteError}
              </div>
            )}

           
          </div>

 
            {/* SHIPPING CHARGE AND DIRECT PAYMENT */}
<div style={{
  marginTop: '24px',
  padding: '20px',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  background: '#f8fafc',
}}>
  <h2>Shipping Charge & Payment</h2>

  {!quote ? (
    <p style={{ color: '#b91c1c' }}>
  {quoteError || 'Saved shipping charge is unavailable.'}
  <br />
  <Link to="/book-shipment" className="charges-edit">
    Return to shipment booking
  </Link>
</p>
  ) : (
    <>
      <div className="charge-row">
        <span>Shipping Mode</span>
        <strong>{MODE_LABELS[quote.shippingMode]}</strong>
      </div>

      <div className="charge-row">
        <span>Selected Courier</span>
        <strong>{quote.courier}</strong>
      </div>

      <div className="charge-row">
  <span>Base Shipping Charge</span>
  <strong>₹{quote.shippingCharge.toFixed(2)}</strong>
</div>

{quote.gstAmount > 0 && (
  <div className="charge-row">
    <span>GST</span>
    <strong>₹{quote.gstAmount.toFixed(2)}</strong>
  </div>
)}

{quote.codFee > 0 && (
  <div className="charge-row">
    <span>COD Charge</span>
    <strong>₹{quote.codFee.toFixed(2)}</strong>
  </div>
)}

{quote.ownerRiskCharge > 0 && (
  <div className="charge-row">
<span>Carrier Risk Charge</span>
    <strong>₹{quote.ownerRiskCharge.toFixed(2)}</strong>
  </div>
)}

<div className="charge-row">
  <span>Final Payable Amount</span>
  <strong style={{ color: '#ff3b1f', fontSize: '24px' }}>
    ₹{Number(quote.totalPayable ?? quote.shippingCharge).toFixed(2)}
  </strong>
</div>

      {!isCod ? (
        <>
          <h3 style={{ marginTop: '22px' }}>Pay Using ShipNext Wallet</h3>

          {walletLoading ? (
            <p>Loading wallet balance...</p>
          ) : walletError ? (
            <p style={{ color: '#b91c1c' }}>{walletError}</p>
          ) : (
            <>
              <div className="charge-row">
                <span>Available Wallet Balance</span>
                <strong>
                  {walletBalance === null
                    ? 'Unavailable'
                    : `₹${walletBalance.toFixed(2)}`}
                </strong>
              </div>

              <Link
                to="/wallet"
                className="charges-edit"
                style={{ display: 'inline-block', marginTop: '12px' }}
              >
                Recharge Wallet
              </Link>

              <button
                type="button"
                className="booking-submit"
                onClick={confirmBooking}
               disabled={
  bookingLoading ||
  walletLoading ||
  walletBalance === null ||
  walletBalance < Number(quote.totalPayable ?? quote.shippingCharge)
}
                style={{ width: '100%', marginTop: '18px' }}
              >
                {bookingLoading ? 'Processing Payment...' : 'Confirm & Pay'}
              </button>

              {walletBalance !== null &&
  walletBalance < Number(quote.totalPayable ?? quote.shippingCharge) && (
    <p style={{ color: '#b91c1c', marginTop: '12px' }}>
      Insufficient wallet balance. Please recharge to continue.
    </p>
  )}
            </>
          )}
        </>
      ) : (
        <>
          <h3 style={{ marginTop: '22px' }}>Cash on Delivery (COD)</h3>

          <p style={{ color: '#166534' }}>
            Your customer will pay the COD amount to the courier.
            No shipping charge or COD amount will be deducted from your
            ShipNext wallet.
          </p>

          <div className="charge-row">
            <span>Wallet Deduction</span>
            <strong>₹0.00</strong>
          </div>

          <button
            type="button"
            className="booking-submit"
            onClick={confirmBooking}
            disabled={bookingLoading}
            style={{ width: '100%', marginTop: '18px' }}
          >
            {bookingLoading ? 'Booking Shipment...' : 'Confirm COD Booking'}
          </button>
        </>
      )}
    </>
  )}
</div>
          {bookingError && (
            <div style={{
              padding: '14px',
              background: '#fef2f2',
              color: '#b91c1c',
              borderRadius: '8px',
              marginTop: '16px',
            }}>
              {bookingError}
            </div>
          )}

          <div className="charges-note">
            Your shipment remains a draft until booking and wallet payment
            are successfully completed.
          </div>

          <Link to="/book-shipment" className="charges-edit">
            Edit Shipment Details
          </Link>
        </div>
      </main>
    </div>
  );
}

export default ShippingCharges;
