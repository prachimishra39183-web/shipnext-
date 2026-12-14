
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import API_URL from '../config/api';
import DocketSlip from '../components/DocketSlip';
import ShippingRateCalculator from '../components/ShippingRateCalculator';


function MyShipments() {
  const [shipments, setShipments] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState('CONFIRMED');
const [refunds, setRefunds] = useState([]);
const [refundLoading, setRefundLoading] = useState(true);
const [refundSubmitting, setRefundSubmitting] = useState(false);
const [refundError, setRefundError] = useState('');
const [refundSuccess, setRefundSuccess] = useState('');
const [labelShipment, setLabelShipment] = useState(null);
const [cancelShipment, setCancelShipment] = useState(null);
const [cancelReason, setCancelReason] = useState('');
const [cancelNote, setCancelNote] = useState('');
const [cancelSubmitting, setCancelSubmitting] = useState(false);
const [cancelError, setCancelError] = useState('');
const [cancelSuccess, setCancelSuccess] = useState('');
const [labelDocumentType, setLabelDocumentType] = useState('label');
const [refundForm, setRefundForm] = useState({
  shipmentId: '',
  amount: '',
  reason: '',
});
  useEffect(() => {
    const fetchShipments = async () => {
      try {
        const token = sessionStorage.getItem('shipnextToken');

        if (!token) {
          throw new Error('Please log in to view your shipments.');
        }

        const headers = {
          Authorization: `Bearer ${token}`,
        };
       const [shipmentsResponse, draftsResponse, refundsResponse] =
  await Promise.all([
    fetch(`${API_URL}/api/shipments/my`, { headers }),
    fetch(`${API_URL}/api/shipments/drafts/my`, { headers }),
    fetch(`${API_URL}/api/refunds/my`, { headers }),
  ]);

const shipmentsData = await shipmentsResponse.json();
const draftsData = await draftsResponse.json();
const refundsData = await refundsResponse.json();

if (refundsResponse.ok) {
  setRefunds(refundsData.refunds || []);
} else {
  setRefundError(
    refundsData.message || 'Unable to load refund requests.'
  );
}

setRefundLoading(false);
        if (!shipmentsResponse.ok) {
          throw new Error(
            shipmentsData.message || 'Unable to load confirmed shipments.'
          );
        }

        if (!draftsResponse.ok) {
          throw new Error(
            draftsData.message || 'Unable to load draft shipments.'
          );
        }

        setShipments(shipmentsData.shipments || []);
        setDrafts(draftsData.drafts || []);
      } catch (err) {
        setError(err.message || 'Unable to load your shipments.');
      } finally {
        setLoading(false);
        setRefundLoading(false);
      }
    };

    fetchShipments();
  }, []);

const handleRefundSubmit = async (event) => {
  event.preventDefault();

  setRefundError('');
  setRefundSuccess('');

  if (!refundForm.shipmentId) {
    setRefundError('Please select a shipment.');
    return;
  }

  if (!refundForm.amount || Number(refundForm.amount) <= 0) {
    setRefundError('Enter a valid refund amount.');
    return;
  }

  if (!refundForm.reason.trim()) {
    setRefundError('Please provide a refund reason.');
    return;
  }

  try {
    setRefundSubmitting(true);

    const token = sessionStorage.getItem('shipnextToken');

    const response = await fetch(`${API_URL}/api/refunds/request`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        shipmentId: refundForm.shipmentId,
        amount: Number(refundForm.amount),
        reason: refundForm.reason.trim(),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Unable to submit refund request.');
    }

    setRefundSuccess('Your refund request has been submitted successfully.');

    setRefundForm({
      shipmentId: '',
      amount: '',
      reason: '',
    });

    const refreshResponse = await fetch(`${API_URL}/api/refunds/my`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const refreshData = await refreshResponse.json();

    if (refreshResponse.ok) {
      setRefunds(refreshData.refunds || []);
    }
  } catch (err) {
    setRefundError(err.message || 'Unable to submit refund request.');
  } finally {
    setRefundSubmitting(false);
  }
};

const handleCancelShipment = async (event) => {
  event.preventDefault();

  if (!cancelShipment || !cancelReason) {
    setCancelError('Please select a cancellation reason.');
    return;
  }

  if (cancelReason === 'Other' && !cancelNote.trim()) {
    setCancelError('Please explain your cancellation reason.');
    return;
  }

  try {
    setCancelSubmitting(true);
    setCancelError('');
    setCancelSuccess('');

    const token = sessionStorage.getItem('shipnextToken');

    const response = await fetch(
      `${API_URL}/api/shipments/${cancelShipment.id}/cancel`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: cancelReason,
          note: cancelNote.trim(),
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Unable to cancel shipment.');
    }

    // Show the actual backend success message.
    setCancelSuccess(
      data.message || 'Shipment cancelled successfully.'
    );

    // Update the shipment immediately.
    setShipments((previous) =>
      previous.map((shipment) =>
        shipment.id === cancelShipment.id
          ? {
              ...shipment,
              ...(data.shipment || {}),
              status: 'CANCELLED',
              cancellationStatus: 'APPROVED',
              cancellationReason: cancelReason,
              cancellationNote: cancelNote.trim() || null,
            }
          : shipment
      )
    );

    setCancelShipment(null);
    setCancelReason('');
    setCancelNote('');

  } catch (error) {
    setCancelError(
      error.message || 'Unable to cancel shipment.'
    );
  } finally {
    setCancelSubmitting(false);
  }
};

  const formatDate = (date) => {
    if (!date) return 'Date unavailable';

    return new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatMoney = (amount) =>
    `₹${Number(amount || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatLabel = (value) =>
    String(value || 'Pending').replaceAll('_', ' ');

  const confirmedCount = shipments.length;
  const draftCount = drafts.length;

  const codShipments = shipments.filter(
    (shipment) => shipment.recipientPaymentMode === 'COD'
  );

  const filteredShipments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return shipments.filter((shipment) => {
      const matchesSearch = [
        shipment.trackingId,
        shipment.pickupPincode,
        shipment.deliveryPincode,
        shipment.status,
        shipment.recipientPaymentMode,
        shipment.codCollectionStatus,
        shipment.codRemittanceStatus,
      ].some((value) => String(value || '').toLowerCase().includes(query));

      const matchesFilter =
        activeFilter === 'ALL' ||
        String(shipment.status || '').toUpperCase() === activeFilter;

      return matchesSearch && matchesFilter;
    });
  }, [shipments, search, activeFilter]);

  const filteredDrafts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return drafts.filter((draft) =>
      [
        draft.pickupName,
        draft.deliveryName,
        draft.pickupPincode,
        draft.deliveryPincode,
      ].some((value) => String(value || '').toLowerCase().includes(query))
    );
  }, [drafts, search]);

  const getStatusClass = (status) => {
    const value = String(status || 'PENDING').toLowerCase();

    if (value.includes('deliver')) return 'delivered';
    if (value.includes('transit')) return 'transit';
    if (value.includes('cancel') || value.includes('rto')) return 'cancelled';
    if (value.includes('pending') || value.includes('book')) return 'pending';

    return 'general';
  };

  const getCodStatusClass = (status) => {
    const value = String(status || '').toUpperCase();

    if (value.includes('RECEIVED') || value.includes('COLLECTED') ||
        value === 'SETTLED') {
      return 'success';
    }

    if (value.includes('FAILED') || value.includes('REVERSED')) {
      return 'failed';
    }

    return 'pending';
  };

  return (
    <div className="sn-shipments-page">
      
      <header className="sn-shipments-header">
        <Link to="/dashboard" className="sn-back-link">
          Back to Dashboard
        </Link>
        <h1>Customer Shipments</h1>
      </header>

      <main className="sn-shipments-main">
        <section className="sn-page-intro">
          <div>
            <span className="sn-eyebrow">SHIPNEXT / YOUR ACCOUNT</span>
           
            
          </div>

        
        </section>
        <br></br>
          <br></br>
        {loading ? (
          <section className="sn-loading-panel">
            <div className="sn-loading-line" />
            <h3>Preparing your shipment overview</h3>
            <p>Please wait while we retrieve your account activity.</p>
          </section>
        ) : error ? (
          <section className="sn-error-panel">
            <span className="sn-eyebrow">ACCOUNT NOTICE</span>
            <h2>Unable to load your shipments</h2>
            <p>{error}</p>
            <Link to="/dashboard" className="sn-primary-button">
              Return to Dashboard
            </Link>
          </section>
        ) : (
          <>
            {/* QUICK ACTION CARDS */}
               
{/* STATISTICS + SHIPPING CALCULATOR */}

<div className="sn-shipments-command-layout">
  <section className="sn-shipment-actions-panel">
    <div className="sn-command-heading">
      <span className="sn-eyebrow">SHIPNEXT / QUICK ACTIONS</span>
      <h2>What would you like to do?</h2>
      <p>Manage your shipping activities from one place.</p>
    </div>

    <div className="sn-command-list">
      <Link to="/book-shipment" className="sn-command-card">
        <span className="sn-command-icon book-icon">＋</span>
        <span className="sn-command-copy">
          <strong>Book a Shipment</strong>
          <small>Create a new shipment and generate your booking</small>
        </span>
        <span className="sn-command-arrow">→</span>
      </Link>

      <Link to="/track" className="sn-command-card">
        <span className="sn-command-icon track-icon">⌖</span>
        <span className="sn-command-copy">
          <strong>Track a Shipment</strong>
          <small>Check the latest status of your shipment</small>
        </span>
        <span className="sn-command-arrow">→</span>
      </Link>

      <a href="#refund-management" className="sn-command-card">
        <span className="sn-command-icon refund-icon">↗</span>
        <span className="sn-command-copy">
          <strong>Refund Management</strong>
          <small>Request and monitor shipment refunds</small>
        </span>
        <span className="sn-command-arrow">→</span>
      </a>
    </div>

    <div className="sn-command-footer">
      <span className="sn-command-footer-dot" />
      Your ShipNext shipping workspace
    </div>
  </section>

  <section className="sn-calculator-side">
    <ShippingRateCalculator />
  </section>
</div>



            <section className="sn-shipment-workspace">
              <div className="sn-workspace-heading">
                <div>
                  <span className="sn-eyebrow">YOUR BOOKING ACTIVITY</span>
                  <h2>Shipment <span>Management</span></h2>
                  <p>Search and manage your shipment records.</p>
                </div>
              </div>

              <div className="sn-shipment-tools">
                <input
                  type="search"
                  placeholder="Search by tracking ID or PIN code..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search shipments"
                />

                <div className="sn-filter-group">
                 {['ALL', 'IN_TRANSIT', 'DELIVERED', 'PENDING', 'RTO'].map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      className={activeFilter === filter ? 'selected' : ''}
                      onClick={() => setActiveFilter(filter)}
                    >
                      {filter === 'ALL'
                        ? 'All'
                        : filter.replaceAll('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
               <div className="sn-shipment-tabs">
  <button
    type="button"
    className={activeTab === 'CONFIRMED' ? 'active' : ''}
    onClick={() => setActiveTab('CONFIRMED')}
  >
    <span className="sn-tab-icon">▣</span>
    <span>
      Confirmed Shipments
      <small>{confirmedCount} bookings</small>
    </span>
  </button>

  <button
    type="button"
    className={activeTab === 'DRAFTS' ? 'active' : ''}
    onClick={() => setActiveTab('DRAFTS')}
  >
    <span className="sn-tab-icon">◷</span>
    <span>
      Draft Shipments
      <small>{draftCount} saved drafts</small>
    </span>
  </button>
</div>        
                   {activeTab === 'DRAFTS' && (
              <section className="sn-shipment-section">
                <div className="sn-section-heading">
                  <div>
                    <span className="sn-section-kicker">01 / INCOMPLETE BOOKINGS</span>
                    <h3>Saved Drafts</h3>
                    <p>Continue a booking whenever you are ready.</p>
                  </div>
                  <span className="sn-count">{draftCount} DRAFTS</span>
                </div>

                {filteredDrafts.length === 0 ? (
                  <div className="sn-empty-state">
                    <span className="sn-empty-line" />
                    <h4>{search ? 'No matching drafts' : 'No saved drafts yet'}</h4>
                    <p>
                      {search
                        ? 'Try another name or PIN code.'
                        : 'Your unfinished shipment bookings will appear here.'}
                    </p>
                    {!search && (
                      <Link to="/book-shipment" className="sn-text-link">
                        Start a new booking
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="sn-table-wrapper">
  <table className="sn-shipment-table">
    <thead>
      <tr>
        <th>Sender</th>
        <th>Receiver</th>
        <th>Shipment Route</th>
        <th>Weight</th>
        <th>Payment</th>
        <th>COD Amount</th>
        <th>Saved Date</th>
        <th>Status</th>
      </tr>
    </thead>

    <tbody>
      {filteredDrafts.map((draft) => (
        <tr key={draft.id}>
          <td>
            <strong>{draft.pickupName || 'Not provided'}</strong>
            <small>Pickup: {draft.pickupPincode || '—'}</small>
          </td>

          <td>
            <strong>{draft.deliveryName || 'Not provided'}</strong>
            <small>Delivery: {draft.deliveryPincode || '—'}</small>
          </td>

          <td>
            <strong>{draft.pickupPincode || '—'}</strong>
            <span className="sn-table-route-arrow">→</span>
            <strong>{draft.deliveryPincode || '—'}</strong>
          </td>

          <td>
            {(
              Number(draft.weightGrams || 0) / 1000
            ).toFixed(2)} kg
          </td>

          <td>{draft.paymentMode || 'PREPAID'}</td>

          <td>
            {draft.paymentMode === 'COD'
              ? formatMoney(draft.codAmount)
              : '—'}
          </td>

          <td>{formatDate(draft.createdAt)}</td>

          <td>
            <span className="sn-table-status draft">DRAFT</span>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
</div>
                )}
             </section>
)}          
                   {activeTab === 'CONFIRMED' && (
                      <section className="sn-shipment-section">

                <div className="sn-section-heading">
                  <div>
                    <span className="sn-section-kicker">02 / ACTIVE RECORDS</span>
                    <h3>Confirmed Shipments</h3>
                    <p>Your booked shipments and their tracking information.</p>
                  </div>
                  <span className="sn-count">{confirmedCount} BOOKINGS</span>
                </div>

                {filteredShipments.length === 0 ? (
                  <div className="sn-empty-state">
                    <span className="sn-empty-line" />
                    <h4>
                      {search || activeFilter !== 'ALL'
                        ? 'No matching shipments'
                        : 'No confirmed shipments yet'}
                    </h4>
                    <p>
                      {search || activeFilter !== 'ALL'
                        ? 'Change your search or filter to see other records.'
                        : 'Once you confirm a booking, its details will appear here.'}
                    </p>
                    {!search && activeFilter === 'ALL' && (
                      <Link to="/book-shipment" className="sn-text-link">
                        Book your first shipment
                      </Link>
                    )}
                  </div>
                ) : (
                  
<div className="sn-table-wrapper">
  <table className="sn-shipment-table">
    <thead>
      <tr>
        <th>Shipment Details</th>
        <th>Shipping Route</th>
        <th>Payment Details</th>
        <th>COD Amount</th>
        <th>RTO Charge</th>
        <th>Shipment Status</th>
        <th>Actions</th>
      </tr>
    </thead>

    <tbody>
      {filteredShipments.map((shipment) => (
        <tr key={shipment.id}>
          <td>
            <strong>
              {shipment.trackingId || 'Reference unavailable'}
            </strong>
            <small>Booked: {formatDate(shipment.createdAt)}</small>
          </td>

          <td>
            <div className="sn-table-route">
              <strong>{shipment.pickupPincode || '—'}</strong>
              <span>→</span>
              <strong>{shipment.deliveryPincode || '—'}</strong>
            </div>
          </td>

          <td>
            <span className={`sn-table-payment ${
              shipment.recipientPaymentMode === 'COD' ? 'cod' : 'prepaid'
            }`}>
              {shipment.recipientPaymentMode || 'PREPAID'}
            </span>
            {shipment.codCollectedAt && (
              <small>Collected: {formatDate(shipment.codCollectedAt)}</small>
            )}
          </td>

          <td>
            {shipment.recipientPaymentMode === 'COD'
              ? formatMoney(shipment.codAmount)
              : '—'}
          </td>

          <td>
            {String(shipment.status || '').toUpperCase() === 'RTO'
              ? formatMoney(shipment.shippingCharge)
              : '—'}
          </td>

          <td>
            <span className={`sn-table-status ${getStatusClass(shipment.status)}`}>
              {formatLabel(shipment.status)}
            </span>
            {shipment.cancellationStatus === 'PENDING' && (
              <small>Cancellation under review</small>
            )}
          </td>

          <td>
            <div className="sn-table-actions">
              {['PENDING', 'CONFIRMED'].includes(
                String(shipment.status || '').toUpperCase()
              ) && !['PENDING', 'APPROVED'].includes(
                String(shipment.cancellationStatus || '').toUpperCase()
              ) && (
                <button
                  type="button"
                  className="sn-table-action cancel"
                  onClick={() => {
                    setCancelShipment(shipment);
                    setCancelReason('');
                    setCancelNote('');
                    setCancelError('');
                  }}
                >
                  Cancel
                </button>
              )}

              <button
                type="button"
                className="sn-table-action download"
                onClick={() => {
                  setLabelDocumentType('label');
                  setLabelShipment(shipment);
                }}
              >
                Shipping Label ↓
              </button>
            </div>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
</div>

                )}
                {labelShipment && (
        <div className="sn-document-modal-backdrop">
  <div className="sn-label-preview">
    <div className="sn-label-preview-heading">
      <div>
        <span className="sn-eyebrow">SHIPNEXT / YOUR DOCUMENT</span>

<h3>
  {labelDocumentType === 'docket'
    ? 'Download Shipping Docket'
    : 'Download Shipping Label'}
</h3>
        <p>Tracking ID: {labelShipment.trackingId}</p>
      </div>

      <button
        type="button"
        onClick={() => setLabelShipment(null)}
        className="sn-label-close"
      >
        Close ✕
      </button>
      
    </div>

    <DocketSlip
  shipment={labelShipment}
  documentType={labelDocumentType}
/>
  </div>
  </div>
)}
   </section>
)}
{cancelShipment && (
  <div className="sn-document-modal-backdrop">
    <div className="sn-cancel-modal">
      <div className="sn-cancel-modal-header">
        <div>
          <span className="sn-eyebrow">SHIPNEXT / CANCELLATION</span>
          <h3>Cancel Shipment</h3>
          <p>
            Tracking ID: <strong>{cancelShipment.trackingId}</strong>
          </p>
        </div>

        <button
          type="button"
          className="sn-label-close"
          onClick={() => setCancelShipment(null)}
          disabled={cancelSubmitting}
        >
          Close ✕
        </button>
      </div>

      <form onSubmit={handleCancelShipment}>
        <label htmlFor="cancel-reason">
          Select cancellation reason *
        </label>

        <select
          id="cancel-reason"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          required
        >
          <option value="">Choose a reason</option>
          <option value="Ordered by mistake">Ordered by mistake</option>
          <option value="Incorrect shipment details">
            Incorrect shipment details
          </option>
          <option value="Customer requested cancellation">
            Customer requested cancellation
          </option>
          <option value="Duplicate shipment booking">
            Duplicate shipment booking
          </option>
          <option value="Delivery address changed">
            Delivery address changed
          </option>
          <option value="Other">Other</option>
        </select>

        {cancelReason === 'Other' && (
          <>
            <label htmlFor="cancel-note">
              Explain your reason *
            </label>
            <textarea
              id="cancel-note"
              rows={4}
              value={cancelNote}
              onChange={(e) => setCancelNote(e.target.value)}
              placeholder="Please explain why you want to cancel..."
              required
            />
          </>
        )}

        {cancelError && (
          <div className="sn-refund-alert error">{cancelError}</div>
        )}

        <div className="sn-cancel-warning">
          Your cancellation request will be reviewed. Your shipment will not
          be marked cancelled until cancellation is confirmed.
        </div>

        <div className="sn-cancel-modal-actions">
          <button
            type="button"
            onClick={() => setCancelShipment(null)}
            disabled={cancelSubmitting}
          >
            Go Back
          </button>

          <button type="submit" disabled={cancelSubmitting}>
            {cancelSubmitting ? 'Submitting...' : 'Confirm Cancellation'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
           
<section className="sn-refund-management" id="refund-management">
  <div className="sn-refund-heading">
    <div>
      <span className="sn-eyebrow">SHIPNEXT / CUSTOMER FINANCE</span>
      <h2>Refund Management</h2>
      <p>Submit refund requests and follow their progress.</p>
    </div>
    <span className="sn-refund-heading-icon">↗</span>
  </div>

  {refundError && (
    <div className="sn-refund-alert error">{refundError}</div>
  )}

  {refundSuccess && (
    <div className="sn-refund-alert success">{refundSuccess}</div>
  )}

  <div className="sn-refund-grid">
    <form className="sn-refund-form" onSubmit={handleRefundSubmit}>
      <h3>Request a Refund</h3>
      <p>Provide the shipment and refund details below.</p>

      <label htmlFor="refund-shipment">Select Shipment *</label>
      <select
        id="refund-shipment"
        value={refundForm.shipmentId}
        onChange={(e) =>
          setRefundForm({ ...refundForm, shipmentId: e.target.value })
        }
        required
      >
        <option value="">Choose a confirmed shipment</option>
        {shipments.map((shipment) => (
          <option key={shipment.id} value={shipment.id}>
            {shipment.trackingId || shipment.id} — {shipment.pickupPincode} to {shipment.deliveryPincode}
          </option>
        ))}
      </select>

      <label htmlFor="refund-amount">Refund Amount (₹) *</label>
      <input
        id="refund-amount"
        type="number"
        min="0.01"
        step="0.01"
        placeholder="Enter refund amount"
        value={refundForm.amount}
        onChange={(e) =>
          setRefundForm({ ...refundForm, amount: e.target.value })
        }
        required
      />

      <label htmlFor="refund-reason">Reason for Refund *</label>
      <textarea
        id="refund-reason"
        rows={4}
        placeholder="Explain why you are requesting a refund..."
        value={refundForm.reason}
        onChange={(e) =>
          setRefundForm({ ...refundForm, reason: e.target.value })
        }
        required
      />

      <button
        type="submit"
        className="sn-refund-submit"
        disabled={refundSubmitting || shipments.length === 0}
      >
        {refundSubmitting ? 'Submitting...' : 'Submit Refund Request'}
        <span>→</span>
      </button>
    </form>

    <div className="sn-refund-history">
      <div className="sn-refund-history-heading">
        <div>
          <h3>Refund History</h3>
          <p>Your previously submitted requests</p>
        </div>
        <span>{refunds.length} Requests</span>
      </div>

      {refundLoading ? (
        <div className="sn-refund-empty">Loading refund history...</div>
      ) : refunds.length === 0 ? (
        <div className="sn-refund-empty">
          <span>₹</span>
          <strong>No refund requests yet</strong>
          <p>Your submitted refund requests will appear here.</p>
        </div>
      ) : (
        <div className="sn-refund-list">
          {refunds.map((refund) => (
            <article className="sn-refund-item" key={refund.id}>
              <div className="sn-refund-item-top">
                <strong>
                  {refund.shipment?.trackingId ||
                    refund.trackingId ||
                    refund.shipmentId ||
                    'Shipment reference'}
                </strong>
                <span className={`sn-refund-status ${String(refund.status || 'PENDING').toLowerCase().replaceAll('_', '-')}`}>
                  {formatLabel(refund.status)}
                </span>
              </div>

              <div className="sn-refund-item-details">
                <div>
                  <small>REQUESTED AMOUNT</small>
                  <strong>{formatMoney(refund.amount)}</strong>
                </div>
                <div>
                  <small>REQUEST DATE</small>
                  <strong>{formatDate(refund.createdAt)}</strong>
                </div>
              </div>

              <p className="sn-refund-reason">
                {refund.reason || 'No reason provided'}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  </div>
</section>

              {/* REFUND MANAGEMENT SECTION END */}

            </section>
          </>
        )}

        <footer className="sn-shipments-footer">
          <p>Moving your business forward.</p>
        </footer>
      </main>
    </div>
  );
}

export default MyShipments;
