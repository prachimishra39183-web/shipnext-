
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  CalendarDays,
  Package,
  Truck,
  CheckCircle2,
  RotateCcw,
  XCircle,
  AlertTriangle,
  Clock3,
  Download,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  Filter,
  Tag,
  MapPin,
  ClipboardList,
  CircleCheck,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';

import './Shipments.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const PAGE_SIZE = 10;

const statusGroups = [
  { key: 'ALL', label: 'All', icon: Package },
  { key: 'CANCELLED', label: 'Cancelled', icon: XCircle },
  { key: 'READY_FOR_PICKUP', label: 'Ready For Pickup', icon: Clock3 },
  { key: 'IN_TRANSIT', label: 'In Transit', icon: Truck },
  { key: 'DELIVERED', label: 'Delivered', icon: CheckCircle2 },
  { key: 'RTO', label: 'RTO', icon: RotateCcw },
];

const normalizeStatus = (status = '') => {
  const value = String(status).toUpperCase().replace(/[\s-]+/g, '_');
if (
  ['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP', 'MANIFESTED', 'BOOKED'].includes(value)
) {
  return 'READY_FOR_PICKUP';
}

  if (
    ['IN_TRANSIT', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(value)
  ) {
    return 'IN_TRANSIT';
  }

  if (value === 'DELIVERED') return 'DELIVERED';

  if (
    ['RTO', 'RTO_INITIATED', 'RTO_IN_TRANSIT', 'RETURN_TO_ORIGIN'].includes(value)
  ) {
    return 'RTO';
  }

  if (['CANCELLED', 'CANCELED'].includes(value)) return 'CANCELLED';

  return value || 'PENDING';
};


const normalizeNdr = (status = '') => {
  const value = String(status).toUpperCase().replace(/[\s-]+/g, '_');

  if (value === 'ACTION_REQUIRED' || value === 'OPEN') {
    return 'ACTION_REQUIRED';
  }

  if (value === 'REATTEMPT_SCHEDULED') {
    return 'ACTION_REQUESTED';
  }

  return '';
};

const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getLatestNdr = (shipment) => {
  const records = shipment.ndrRecords || [];

  if (!records.length) return null;

  const sorted = [...records].sort(
    (a, b) => new Date(b.reportedAt) - new Date(a.reportedAt)
  );

  return (
    sorted.find((record) =>
      ['OPEN', 'ACTION_REQUIRED', 'REATTEMPT_SCHEDULED', 'RTO_INITIATED']
        .includes(record.status)
    ) || sorted[0]
  );
};

const formatDateTime = (value) => {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getToken = () => sessionStorage.getItem('shipnextToken');
const getUser = () => {
  const user = sessionStorage.getItem('shipnextUser');
  return user ? JSON.parse(user) : null;
};

const getDirection = (shipment) => {
  const direction = String(shipment.direction || 'FORWARD').toUpperCase();

  return direction === 'REVERSE' || shipment.isReverse === true
    ? 'REVERSE'
    : 'FORWARD';
};

const getStatusLabel = (status) => {
  return normalizeStatus(status).replaceAll('_', ' ');
};

function ShipmentLiveTracker({ trackingId }) {
  const [shipment, setShipment] = useState(null);
  const [courierTracking, setCourierTracking] = useState(null);
  const [trackingError, setTrackingError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!trackingId) {
      setLoading(false);
      setTrackingError('Tracking ID is not available for this shipment.');
      return;
    }

    let cancelled = false;

    const fetchTracking = async () => {
      setLoading(true);
      setTrackingError('');

      try {
        const response = await fetch(
          `${API_URL}/api/shipments/track/${encodeURIComponent(trackingId)}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to retrieve tracking.');
        }

        if (!cancelled) {
          setShipment(data.shipment);
          setCourierTracking(data.courierTracking || null);
          setTrackingError(data.courierTrackingError || '');
        }
      } catch (error) {
        if (!cancelled) {
          setTrackingError(error.message || 'Unable to load tracking.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchTracking();

    return () => {
      cancelled = true;
    };
  }, [trackingId]);

  const formatDate = (date) => {
    if (!date) return 'Not available';

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return 'Not available';

    return parsed.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const partner = shipment?.courierPartner?.toUpperCase();

  const events =
    partner === 'DELHIVERY'
      ? (courierTracking?.ShipmentData?.[0]?.Shipment?.Scans || []).map(
          (item) => {
            const scan = item.ScanDetail || {};

            return {
              status: scan.Instructions || scan.Scan || 'Shipment update',
              created: scan.ScanDateTime || scan.StatusDateTime,
              remarks: scan.Instructions || scan.Scan || '',
              location: scan.ScannedLocation || '',
            };
          }
        )
      : partner === 'EKART'
      ? (
          Array.isArray(courierTracking?.track)
            ? courierTracking.track
            : courierTracking?.track
            ? [courierTracking.track]
            : []
        ).map((item) => ({
          status: item.status || 'Shipment update',
          created: item.ctime,
          remarks: item.desc || item.status || '',
          location: item.location || '',
        }))
      : courierTracking?.tracking_details || [];

  const sortedEvents = [...events].sort(
    (a, b) => new Date(b.created) - new Date(a.created)
  );

  if (loading) {
    return (
      <div className="sn-modal-tracking-loading">
        <div className="sn-tracking-spinner" />
        <strong>Loading live tracking...</strong>
        <span>Retrieving the latest courier updates</span>
      </div>
    );
  }

  return (
    <div className="sn-modal-tracking-content">
      <div className="sn-modal-tracking-title">
        <div>
          <span className="sn-section-eyebrow">COURIER MOVEMENT</span>
          <h3>Live Tracking History</h3>
          <p>Latest updates from the delivery network</p>
        </div>

        {partner && (
          <span className="sn-modal-courier-badge">{partner}</span>
        )}
      </div>

      {shipment && (
        <div className="sn-modal-current-status">
          <span>CURRENT SHIPMENT STATUS</span>
          <strong>
            {(shipment.status || 'STATUS UNAVAILABLE')
              .replaceAll('_', ' ')
              .toUpperCase()}
          </strong>
        </div>
      )}

      {trackingError && (
        <div className="sn-modal-tracking-warning">
          {trackingError}
        </div>
      )}

      {sortedEvents.length > 0 ? (
        <div className="sn-modal-timeline">
          {sortedEvents.map((event, index) => (
            <div
              className="sn-modal-timeline-event"
              key={`${event.created}-${index}`}
            >
              <div className="sn-modal-timeline-marker">
                <span />
              </div>

              <div className="sn-modal-timeline-info">
                <strong>{event.status || 'Shipment update'}</strong>

                <time>{formatDate(event.created)}</time>

                <p>
                  {event.remarks || 'Shipment status updated.'}
                </p>

                {event.location && (
                  <span className="sn-modal-timeline-location">
                    <strong>Location:</strong> {event.location}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="sn-modal-no-events">
          <span>Tracking history</span>
          <strong>No courier updates available yet.</strong>
          <p>
            Tracking events will appear here when the courier network
            provides new movement updates.
          </p>
        </div>
      )}
    </div>
  );
}


function Shipments() {
  const [shipments, setShipments] = useState([]);
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('FORWARD');
  const [activeStatus, setActiveStatus] = useState('ALL');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const fetchShipments = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = getToken();

      if (!token) {
        throw new Error('Please log in again to view your shipments.');
      }

      const response = await fetch(`${API_URL}/api/shipments/my`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || 'Unable to load shipments.');
      }

      const records = Array.isArray(result)
        ? result
        : result.shipments || result.data || [];

      if (!Array.isArray(records)) {
        throw new Error('Invalid shipment data received from the server.');
      }

      setShipments(records);
    } catch (err) {
      setError(err.message || 'Something went wrong while loading shipments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments]);

  // Forward and reverse shipment records
  const directionShipments = useMemo(() => {
    return shipments.filter(
      (shipment) => getDirection(shipment) === activeTab
    );
  }, [shipments, activeTab]);

  // Summary counts
 
  // Summary counts
  const counts = useMemo(() => {
    const summary = {
      ALL: directionShipments.length,
      CANCELLED: 0,
      READY_FOR_PICKUP: 0,
      IN_TRANSIT: 0,
      DELIVERED: 0,
      RTO: 0,
      ACTION_REQUIRED: 0,
      ACTION_REQUESTED: 0,
    };

    directionShipments.forEach((shipment) => {
      // Count shipment statuses
      const status = normalizeStatus(shipment.status);

      if (Object.prototype.hasOwnProperty.call(summary, status)) {
        summary[status]++;
      }

      // Count actual NDR records
      const ndrRecords = shipment.ndrRecords || [];

      ndrRecords.forEach((record) => {
        const ndr = normalizeNdr(record.status);

        if (ndr === 'ACTION_REQUIRED') {
          summary.ACTION_REQUIRED++;
        }

        if (ndr === 'ACTION_REQUESTED') {
          summary.ACTION_REQUESTED++;
        }
      });
    });

    return summary;
  }, [directionShipments]);

  // Search, date and category filters
  const filteredShipments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return directionShipments.filter((shipment) => {
      const status = normalizeStatus(shipment.status);
     const ndrRecords = shipment.ndrRecords || [];

const hasActionRequired = ndrRecords.some(
  (record) => normalizeNdr(record.status) === 'ACTION_REQUIRED'
);

const hasActionRequested = ndrRecords.some(
  (record) => normalizeNdr(record.status) === 'ACTION_REQUESTED'
);

      if (
        activeStatus !== 'ALL' &&
        activeStatus !== 'ACTION_REQUIRED' &&
        activeStatus !== 'ACTION_REQUESTED' &&
        status !== activeStatus
      ) {
        return false;
      }

      if (activeStatus === 'ACTION_REQUIRED' && !hasActionRequired) {
  return false;
}

if (activeStatus === 'ACTION_REQUESTED' && !hasActionRequested) {
  return false;
}

      const searchable = [
        shipment.id,
        shipment.trackingId,
        shipment.orderId,
        shipment.referenceNumber,
        shipment.courierAwb,
        shipment.awbNumber,
        shipment.courierPartner,
        shipment.deliveryName,
        shipment.deliveryPhone,
        shipment.deliveryPincode,
        shipment.pickupName,
        shipment.pickupPhone,
        shipment.pickupPincode,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (query && !searchable.includes(query)) {
        return false;
      }

      const dateValue = shipment.createdAt || shipment.updatedAt;
      const created = dateValue ? new Date(dateValue) : null;

      if (startDate) {
        const start = new Date(`${startDate}T00:00:00`);
        if (!created || created < start) return false;
      }

      if (endDate) {
        const end = new Date(`${endDate}T23:59:59.999`);
        if (!created || created > end) return false;
      }

      return true;
    });
  }, [
    directionShipments,
    search,
    activeStatus,
    startDate,
    endDate,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredShipments.length / PAGE_SIZE)
  );

  const visibleShipments = filteredShipments.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  useEffect(() => {
    setPage(1);
  }, [search, activeTab, activeStatus, startDate, endDate]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const clearFilters = () => {
    setSearch('');
    setStartDate('');
    setEndDate('');
    setActiveStatus('ALL');
  };

  const openShipment = (shipment) => {
  setSelectedShipment(shipment);
};




// DOWNLOAD OFFICIAL COURIER LABEL
const downloadLabel = async (shipment) => {
  try {
    const token = getToken();

    if (!token) {
      throw new Error('Please log in again.');
    }

    if (!shipment?.id) {
      throw new Error('Shipment ID is missing.');
    }

    const response = await fetch(
      `${API_URL}/api/shipments/label/${shipment.id}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(
        result.message || 'Unable to download shipping label.'
      );
    }

    const blob = await response.blob();

    if (!blob.size) {
      throw new Error('The courier returned an empty label.');
    }

    const fileUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = fileUrl;
    link.download = `ShipNext-${shipment.trackingId || shipment.id}-label.pdf`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => {
      window.URL.revokeObjectURL(fileUrl);
    }, 1000);

  } catch (error) {
    console.error('LABEL DOWNLOAD ERROR:', error);
    window.alert(error.message || 'Unable to download shipping label.');
  }
};

const getShipmentTags = (shipment) => {
  const tags = [];

  if (shipment.labelUrl) {
    tags.push({ label: 'Label Generated', type: 'success' });
  }

  if (normalizeNdr(shipment.ndrStatus) === 'ACTION_REQUIRED') {
    tags.push({ label: 'Action Required', type: 'danger' });
  }

  if (shipment.addressIssue) {
    tags.push({ label: 'Address Issue', type: 'warning' });
  }

  if (shipment.delayed) {
    tags.push({ label: 'Delayed', type: 'warning' });
  }

  if (shipment.paymentMode === 'COD') {
    tags.push({ label: 'COD', type: 'info' });
  }

  return tags;
};

const selectShipmentCategory = (category) => {
  setActiveStatus(
    category === activeStatus && category !== 'ALL'
      ? 'ALL'
      : category
  );

  setTimeout(() => {
    document.getElementById('sn-shipment-table-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }, 100);
};

  return (
    <main className="sn-shipments-page">

     <header className="sn-shipments-heading">
  {/* LEFT: BACK TO DASHBOARD */}
  <div className="sn-heading-left">
    <button
      type="button"
      className="sn-back-dashboard"
      onClick={() => {
        window.location.href = '/dashboard';
      }}
    >
      <ChevronLeft size={18} />
      <span>Back to Dashboard</span>
    </button>
  </div>

  {/* CENTER: PAGE TITLE */}
  <div className="sn-heading-content">
    <div className="sn-breadcrumb">
      <span>SHIPNEXT</span>
      <span className="sn-breadcrumb-divider">/</span>
      <span>CUSTOMER PORTAL</span>
    </div>

    <h1>Shipments</h1>

    <p>
      Track, monitor and manage all your shipments from one place.
    </p>
  </div>

  {/* RIGHT: REFRESH */}
  <div className="sn-heading-right">
    <button
      className="sn-refresh-btn"
      onClick={fetchShipments}
      disabled={loading}
    >
      <RefreshCw
        size={16}
        className={loading ? 'sn-spin' : ''}
      />
      Refresh Data
    </button>
  </div>
</header>

      {/* FORWARD / REVERSE TABS */}
      <section className="sn-direction-panel">
        <div className="sn-direction-tabs">
          <button
            className={activeTab === 'FORWARD' ? 'active' : ''}
            onClick={() => {
              setActiveTab('FORWARD');
              setActiveStatus('ALL');
            }}
          >
            <ArrowUpRight size={17} />
            Forward Shipments
            <span>
              {shipments.filter(s => getDirection(s) === 'FORWARD').length}
            </span>
          </button>

          <button
            className={activeTab === 'REVERSE' ? 'active' : ''}
            onClick={() => {
              setActiveTab('REVERSE');
              setActiveStatus('ALL');
            }}
          >
            <ArrowDownLeft size={17} />
            Reverse Shipments
            <span>
              {shipments.filter(s => getDirection(s) === 'REVERSE').length}
            </span>
          </button>
        </div>
      </section>

      {/* FILTER TOOLBAR */}
      <section className="sn-shipment-toolbar">
        <div className="sn-toolbar-title">
          <div className="sn-toolbar-icon">
            <Filter size={17} />
          </div>
          <div>
            <strong>Find Shipments</strong>
            <span>Search and filter your shipment records</span>
          </div>
        </div>

        <div className="sn-shipment-filters">
          <label className="sn-date-field">
            <CalendarDays size={16} />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
            />
          </label>

          <span className="sn-date-separator">TO</span>

          <label className="sn-date-field">
            <CalendarDays size={16} />
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
            />
          </label>

          <label className="sn-shipment-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Shipment ID, Order ID, AWB, Phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
      </section>

     
{/* PREMIUM SHIPMENT COMMAND CENTER */}
<section className="sn-command-center">

  <div className="sn-command-header">
    <div>
      <span className="sn-section-eyebrow">SHIPMENT CONTROL CENTER</span>
      <h2>Shipment Command Center</h2>
      <p>Monitor shipment movement, delivery progress and exceptions.</p>
    </div>

    <div className="sn-command-total">
      <div className="sn-command-total-icon">
        <Package size={20} />
      </div>
      <div>
        <strong>{directionShipments.length}</strong>
        <span>Total Shipments</span>
      </div>
    </div>
  </div>

  {/* MAIN STATUS TILES */}
  <div className="sn-command-grid">

    <button
      type="button"
      className={`sn-command-tile all ${
        activeStatus === 'ALL' ? 'active' : ''
      }`}
      onClick={() => selectShipmentCategory('ALL')}
    >
      <div className="sn-command-tile-top">
        <div className="sn-command-icon">
          <Package size={21} />
        </div>
        <span className="sn-command-index">01</span>
      </div>
      <div className="sn-command-tile-bottom">
        <strong>{counts.ALL}</strong>
        <span>All Shipments</span>
        <small>Complete shipment overview</small>
      </div>
      <div className="sn-command-tile-indicator">
        {activeStatus === 'ALL' ? 'CURRENTLY VIEWING' : 'VIEW SHIPMENTS'}
        <ArrowRight size={15} />
      </div>
    </button>

    <button
      type="button"
      className={`sn-command-tile ready ${
        activeStatus === 'READY_FOR_PICKUP' ? 'active' : ''
      }`}
     onClick={() => selectShipmentCategory('READY_FOR_PICKUP')}
    >
      <div className="sn-command-tile-top">
        <div className="sn-command-icon">
          <Clock3 size={21} />
        </div>
        <span className="sn-command-index">02</span>
      </div>
      <div className="sn-command-tile-bottom">
        <strong>{counts.READY_FOR_PICKUP}</strong>
        <span>Ready for Pickup</span>
        <small>Awaiting pickup or dispatch</small>
      </div>
      <div className="sn-command-tile-indicator">
        {activeStatus === 'READY_FOR_PICKUP' ? 'CURRENTLY VIEWING' : 'VIEW SHIPMENTS'}
        <ArrowRight size={15} />
      </div>
    </button>

    <button
      type="button"
      className={`sn-command-tile transit ${
        activeStatus === 'IN_TRANSIT' ? 'active' : ''
      }`}
      onClick={() => selectShipmentCategory('IN_TRANSIT')}
    >
      <div className="sn-command-tile-top">
        <div className="sn-command-icon">
          <Truck size={21} />
        </div>
        <span className="sn-command-index">03</span>
      </div>
      <div className="sn-command-tile-bottom">
        <strong>{counts.IN_TRANSIT}</strong>
        <span>In Transit</span>
        <small>Moving through delivery network</small>
      </div>
      <div className="sn-command-tile-indicator">
        {activeStatus === 'IN_TRANSIT' ? 'CURRENTLY VIEWING' : 'VIEW SHIPMENTS'}
        <ArrowRight size={15} />
      </div>
    </button>

    <button
      type="button"
      className={`sn-command-tile delivered ${
        activeStatus === 'DELIVERED' ? 'active' : ''
      }`}
      onClick={() => selectShipmentCategory('DELIVERED')}
    >
      <div className="sn-command-tile-top">
        <div className="sn-command-icon">
          <CheckCircle2 size={21} />
        </div>
        <span className="sn-command-index">04</span>
      </div>
      <div className="sn-command-tile-bottom">
        <strong>{counts.DELIVERED}</strong>
        <span>Delivered</span>
        <small>Successfully delivered shipments</small>
      </div>
      <div className="sn-command-tile-indicator">
        {activeStatus === 'DELIVERED' ? 'CURRENTLY VIEWING' : 'VIEW SHIPMENTS'}
        <ArrowRight size={15} />
      </div>
    </button>

    <button
      type="button"
      className={`sn-command-tile cancelled ${
        activeStatus === 'CANCELLED' ? 'active' : ''
      }`}
      onClick={() => selectShipmentCategory('CANCELLED')}
    >
      <div className="sn-command-tile-top">
        <div className="sn-command-icon">
          <XCircle size={21} />
        </div>
        <span className="sn-command-index">05</span>
      </div>
      <div className="sn-command-tile-bottom">
        <strong>{counts.CANCELLED}</strong>
        <span>Cancelled</span>
        <small>Cancelled shipment records</small>
      </div>
      <div className="sn-command-tile-indicator">
        {activeStatus === 'CANCELLED' ? 'CURRENTLY VIEWING' : 'VIEW SHIPMENTS'}
        <ArrowRight size={15} />
      </div>
    </button>

    <button
      type="button"
      className={`sn-command-tile rto ${
        activeStatus === 'RTO' ? 'active' : ''
      }`}
      onClick={() => selectShipmentCategory('RTO')}
    >
      <div className="sn-command-tile-top">
        <div className="sn-command-icon">
          <RotateCcw size={21} />
        </div>
        <span className="sn-command-index">06</span>
      </div>
      <div className="sn-command-tile-bottom">
        <strong>{counts.RTO}</strong>
        <span>Return to Origin</span>
        <small>Shipments returning to sender</small>
      </div>
      <div className="sn-command-tile-indicator">
        {activeStatus === 'RTO' ? 'CURRENTLY VIEWING' : 'VIEW SHIPMENTS'}
        <ArrowRight size={15} />
      </div>
    </button>

  </div>

  {/* NDR EXCEPTION STRIP */}
  <div className="sn-ndr-command">

    <div className="sn-ndr-command-heading">
      <div className="sn-ndr-command-icon">
        <AlertTriangle size={22} />
      </div>
      <div>
        <strong>NDR & Delivery Exceptions</strong>
        <span>Review shipments that need delivery-related attention.</span>
      </div>
    </div>

    <div className="sn-ndr-command-actions">

      <button
        type="button"
        className={`sn-ndr-action required ${
          activeStatus === 'ACTION_REQUIRED' ? 'active' : ''
        }`}
        onClick={() => selectShipmentCategory('ACTION_REQUIRED')}
      >
        <span className="sn-ndr-action-count">
          {counts.ACTION_REQUIRED}
        </span>
        <span className="sn-ndr-action-copy">
          <strong>Action Required</strong>
          <small>Customer action needed</small>
        </span>
        <ArrowRight size={17} />
      </button>

      <button
        type="button"
        className={`sn-ndr-action requested ${
          activeStatus === 'ACTION_REQUESTED' ? 'active' : ''
        }`}
        onClick={() => selectShipmentCategory('ACTION_REQUESTED')}
      >
        <span className="sn-ndr-action-count">
          {counts.ACTION_REQUESTED}
        </span>
        <span className="sn-ndr-action-copy">
          <strong>Action Requested</strong>
          <small>Reattempt has been requested</small>
        </span>
        <ArrowRight size={17} />
      </button>

    </div>
  </div>

</section>

      {/* SHIPMENT TABLE */}
      <section
  className="sn-shipment-table-section"
  id="sn-shipment-table-section"
>

        <div className="sn-table-heading">
          <div>
            <span className="sn-section-eyebrow">SHIPMENT RECORDS</span>
            <h2>
              {activeStatus === 'ALL'
                ? 'All Shipments'
                : activeStatus.replaceAll('_', ' ')}
            </h2>
            <p>
              Showing {filteredShipments.length} matching shipment records
            </p>
          </div>

          <button
            className="sn-clear-filters"
            onClick={clearFilters}
          >
            <Filter size={15} />
            Clear Filters
          </button>
        </div>

        {error && (
          <div className="sn-shipment-error">
            <AlertTriangle size={18} />
            <span>{error}</span>
            <button onClick={fetchShipments}>Try Again</button>
          </div>
        )}

        <div className="sn-table-scroll">
          <table className="sn-shipments-table">
            <thead>
              <tr>
                <th>Last Updated</th>
                <th>Order Details</th>
                <th>Shipment Details</th>
                <th>Drop Details</th>
                <th>Pickup Details</th>
                <th>Shipment Status</th>
                <th>NDR Details</th>
                <th>EDD</th>
                <th>Tags</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="10" className="sn-table-message">
                    <RefreshCw className="sn-spin" size={25} />
                    <strong>Loading your shipments...</strong>
                    <span>Please wait while we fetch your records.</span>
                  </td>
                </tr>
              ) : visibleShipments.length === 0 ? (
                <tr>
                  <td colSpan="10" className="sn-table-message">
                    <Package size={34} />
                    <strong>No shipments found</strong>
                    <span>
                      Try changing your filters or check back after booking.
                    </span>
                    <button onClick={clearFilters}>Clear all filters</button>
                  </td>
                </tr>
              ) : (
               visibleShipments.map((shipment) => {
  const status = normalizeStatus(shipment.status);
  const latestNdr = getLatestNdr(shipment);

  const awb =
    shipment.courierAwb ||
    shipment.awbNumber ||
    shipment.trackingId;

  const updated = shipment.updatedAt || shipment.createdAt;

  const tags = getShipmentTags(shipment);

  return (
    <tr key={shipment.id}>

                      {/* LAST UPDATED */}
                      <td>
                        <div className="sn-date-cell">
                          <strong>{formatDate(updated)}</strong>
                          <small>
                            {formatDateTime(updated).split(', ')[1] || ''}
                          </small>
                        </div>
                      </td>

                      {/* ORDER DETAILS */}
                      <td>
                        <div className="sn-order-cell">
                          <strong>
                            {shipment.orderId || shipment.trackingId || '—'}
                          </strong>
                          <small>
                            {shipment.referenceNumber || 'Order reference'}
                          </small>
                        </div>
                      </td>

                      {/* SHIPMENT DETAILS */}
                      <td>
                        <div className="sn-shipment-detail-cell">
                          <strong>
                            {shipment.trackingId || shipment.id}
                          </strong>
                          <small>
                            {shipment.courierPartner || 'ShipNext Network'}
                          </small>
                          <small>
                            AWB: {awb || 'Pending'}
                          </small>
                          <small>
                            {shipment.serviceType || shipment.shippingMode || 'SURFACE'}
                          </small>
                        </div>
                      </td>

                      {/* DROP DETAILS */}
                    <td>
  <div className="sn-address-cell">
    <strong>{shipment.deliveryName || '—'}</strong>
    <small>{shipment.deliveryPhone || '—'}</small>
    <small>{shipment.deliveryAddress || 'Address unavailable'}</small>
    <small>PIN: {shipment.deliveryPincode || '—'}</small>
  </div>
</td>

                      {/* PICKUP DETAILS */}
                      <td>
  <div className="sn-address-cell">
    <strong>{shipment.pickupName || '—'}</strong>
    <small>{shipment.pickupPhone || '—'}</small>
    <small>{shipment.pickupAddress || 'Address unavailable'}</small>
    <small>PIN: {shipment.pickupPincode || '—'}</small>
  </div>
</td>
                      {/* SHIPMENT STATUS */}
                      <td>
                        <span className={`sn-status-pill ${status.toLowerCase()}`}>
                          <span className="sn-status-dot" />
                          {getStatusLabel(status)}
                        </span>

                        <small className="sn-attempt-text">
                          Delivery attempts: {shipment.deliveryAttempts ?? '—'}
                        </small>
                        <small className="sn-attempt-text">
                          RTO attempts: {shipment.rtoAttempts ?? '—'}
                        </small>
                      </td>

                      {/* NDR DETAILS */}
                     <td>
  {latestNdr ? (
    <div className="sn-ndr-detail-cell">
      <strong>
        Attempt #{latestNdr.attemptNumber}
      </strong>

      <span className="sn-ndr-status required">
        {latestNdr.status?.replaceAll('_', ' ')}
      </span>

      <small>
        Reason: {latestNdr.reason || '—'}
      </small>

      {latestNdr.actionRequired && (
        <small>
          Action: {latestNdr.actionRequired}
        </small>
      )}

      {latestNdr.remarks && (
        <small>
          Remarks: {latestNdr.remarks}
        </small>
      )}

      <small>
        Reported: {formatDateTime(latestNdr.reportedAt)}
      </small>

      {latestNdr.nextAttemptDate && (
        <small>
          Next attempt: {formatDate(latestNdr.nextAttemptDate)}
        </small>
      )}
    </div>
  ) : (
    <span className="sn-ndr-clear">
      <CircleCheck size={14} />
      No NDR
    </span>
  )}
</td>
{/* EDD */}
<td>
  <div className="sn-date-cell">
    <strong>
      {formatDate(
        shipment.edd || shipment.expectedDeliveryDate
      )}
    </strong>
  </div>
</td>

{/* TAGS */}
<td>
  <div className="sn-tag-list">
    {tags.length > 0 ? (
      tags.map((tag, index) => (
        <span
          key={`${tag.label}-${index}`}
          className={`sn-tag ${tag.type}`}
        >
          {tag.label}
        </span>
      ))
    ) : (
      <span>—</span>
    )}
  </div>
</td>

                      {/* ACTIONS */}
                      <td>
                        <div className="sn-row-actions">
                         <button
  type="button"
  title="View shipment"
  onClick={() => openShipment(shipment)}
>
  <Eye size={16} />
</button>

                          <button
                            type="button"
                            title="Download label"
                            onClick={() => downloadLabel(shipment)}
                          >
                            <Download size={16} />
                          </button>
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <footer className="sn-table-pagination">
          <span>
            Showing{' '}
            {filteredShipments.length
              ? (page - 1) * PAGE_SIZE + 1
              : 0}
            {' '}–{' '}
            {Math.min(page * PAGE_SIZE, filteredShipments.length)}
            {' '}of {filteredShipments.length} shipments
          </span>

          <div className="sn-pagination-controls">
            <button
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>

            <span>
              Page <strong>{page}</strong> of {totalPages}
            </span>

            <button
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </footer>

      </section>
{selectedShipment && (
  <div className="sn-modal-overlay">
    <div className="sn-shipment-modal">
      <div className="sn-modal-header">
        <div>
          <span className="sn-section-eyebrow">SHIPMENT DETAILS</span>
          <h2>{selectedShipment.trackingId || selectedShipment.id}</h2>
        </div>

        <button
          type="button"
          onClick={() => setSelectedShipment(null)}
        >
          ✕
        </button>
      </div>

     
<div className="sn-shipment-modal-grid">

  {/* LEFT: SHIPMENT INFORMATION */}
  <div className="sn-modal-body">

    <div className="sn-modal-info-section">
      <h3>Shipment Information</h3>

      <p>
        <strong>Status:</strong>
        {getStatusLabel(selectedShipment.status)}
      </p>

      <p>
        <strong>AWB:</strong>
        {selectedShipment.courierAwb || 'Pending'}
      </p>

      <p>
        <strong>Courier:</strong>
        {selectedShipment.courierPartner || 'ShipNext Network'}
      </p>

      <p>
        <strong>Weight:</strong>
        {selectedShipment.weightGrams
          ? `${selectedShipment.weightGrams} g`
          : '—'}
      </p>

      <p>
        <strong>Shipping Charge:</strong>
        {selectedShipment.shippingCharge ?? '—'}
      </p>

      <p>
        <strong>Payment Mode:</strong>
        {selectedShipment.paymentMode || '—'}
      </p>
    </div>

    <div className="sn-modal-info-section">
      <h3>Pickup Details</h3>

      <p><strong>Name:</strong> {selectedShipment.pickupName || '—'}</p>
      <p><strong>Phone:</strong> {selectedShipment.pickupPhone || '—'}</p>
      <p><strong>Address:</strong> {selectedShipment.pickupAddress || '—'}</p>
      <p><strong>PIN:</strong> {selectedShipment.pickupPincode || '—'}</p>
    </div>

    <div className="sn-modal-info-section">
      <h3>Delivery Details</h3>

      <p><strong>Name:</strong> {selectedShipment.deliveryName || '—'}</p>
      <p><strong>Phone:</strong> {selectedShipment.deliveryPhone || '—'}</p>
      <p><strong>Address:</strong> {selectedShipment.deliveryAddress || '—'}</p>
      <p><strong>PIN:</strong> {selectedShipment.deliveryPincode || '—'}</p>
    </div>

  </div>

  {/* RIGHT: LIVE TRACKING */}
  <div className="sn-modal-tracking-panel">
    <ShipmentLiveTracker
      trackingId={selectedShipment.trackingId}
    />
  </div>

</div>

    </div>
  </div>
)}
    </main>
  );
}

export default Shipments;
