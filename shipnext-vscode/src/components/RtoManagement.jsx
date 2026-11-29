
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package,
  RefreshCw,
  RotateCcw,
  CalendarDays,
  MapPin,
  CheckCircle2,
  Truck,
  Clock3,
  Search,
  ArrowLeft,
  ClipboardList,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import API_URL from '../config/api';
import './RtoManagement.css';

const formatDate = (date) => {
  if (!date) return 'Awaiting update';

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '—';

  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatStatus = (status) =>
  (status || 'INITIATED').replaceAll('_', ' ');

const getProgress = (status) => {
  const progress = {
    INITIATED: 25,
    IN_TRANSIT: 50,
    OUT_FOR_DELIVERY: 75,
    DELIVERED_TO_SELLER: 100,
    CANCELLED: 0,
  };

  return progress[status] ?? 0;
};

export default function RtoManagement() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(`${API_URL}/api/rto/my`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to load RTO records.');
      }

      setRecords(data.records || []);
    } catch (err) {
      setError(err.message || 'Unable to load RTO records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const activeCount = records.filter(
    (record) =>
      !['DELIVERED_TO_SELLER', 'CANCELLED'].includes(record.status)
  ).length;

  const returnedCount = records.filter(
    (record) => record.status === 'DELIVERED_TO_SELLER'
  ).length;

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const shipment = record.shipment || {};
      const tracking = shipment.trackingId || shipment.docketNumber || '';
      const returnAwb = record.returnAwb || '';

      const matchesSearch =
        !query ||
        tracking.toLowerCase().includes(query) ||
        returnAwb.toLowerCase().includes(query) ||
        (record.reason || '').toLowerCase().includes(query) ||
        formatStatus(record.status).toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'ALL' || record.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter]);

  if (loading) {
    return (
      <div className="sn-rto-page">
        <div className="sn-rto-loading">
          <RefreshCw className="sn-rto-spin" size={24} />
          <p>Loading your return shipments...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sn-rto-page">
      <div className="sn-rto-page-inner">
        <Link to="/dashboard" className="sn-rto-back">
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <section className="sn-rto-hero">
          <div className="sn-rto-hero-content">
            <div className="sn-rto-eyebrow">
              <span className="sn-rto-eyebrow-dot" />
              RETURN SHIPMENT CENTRE
            </div>

            <h1>RTO Management</h1>

            <p>
              Monitor shipments returning to your registered address.
              Follow return progress and view the latest shipment updates
              in one place.
            </p>

            <div className="sn-rto-hero-note">
              <ShieldCheck size={16} />
              Complete visibility of your return shipments with ShipNext.
            </div>
          </div>

          <div className="sn-rto-hero-art">
            <div className="sn-rto-hero-orbit">
              <div className="sn-rto-hero-icon">
                <RotateCcw size={42} />
              </div>
              <span className="sn-rto-orbit-dot dot-one" />
              <span className="sn-rto-orbit-dot dot-two" />
              <span className="sn-rto-orbit-dot dot-three" />
            </div>
          </div>
        </section>

        <section className="sn-rto-stats">
          <div className="sn-rto-stat-card">
            <div className="sn-rto-stat-top">
              <span>Total RTO Shipments</span>
              <div className="sn-rto-stat-icon blue">
                <ClipboardList size={20} />
              </div>
            </div>
            <strong>{records.length}</strong>
            <small>All return shipments</small>
          </div>

          <div className="sn-rto-stat-card">
            <div className="sn-rto-stat-top">
              <span>In Progress</span>
              <div className="sn-rto-stat-icon purple">
                <Truck size={20} />
              </div>
            </div>
            <strong>{activeCount}</strong>
            <small>Currently being returned</small>
          </div>

          <div className="sn-rto-stat-card">
            <div className="sn-rto-stat-top">
              <span>Returned to Seller</span>
              <div className="sn-rto-stat-icon green">
                <CheckCircle2 size={20} />
              </div>
            </div>
            <strong>{returnedCount}</strong>
            <small>Return delivery completed</small>
          </div>
        </section>

        {error ? (
          <div className="sn-rto-error">
            <AlertCircle size={20} />
            <span>{error}</span>
            <button onClick={loadRecords}>Try Again</button>
          </div>
        ) : (
          <section className="sn-rto-content">
            <div className="sn-rto-section-heading">
              <div>
                <h2>Your return shipments</h2>
                <p>Track return movement and check the latest shipment details.</p>
              </div>

              <button className="sn-rto-refresh" onClick={loadRecords}>
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>

            <div className="sn-rto-toolbar">
              <div className="sn-rto-search">
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search docket, return AWB or reason..."
                />
              </div>

              <select
                className="sn-rto-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter RTO status"
              >
                <option value="ALL">All return shipments</option>
                <option value="INITIATED">Initiated</option>
                <option value="IN_TRANSIT">In transit</option>
                <option value="OUT_FOR_DELIVERY">Out for delivery</option>
                <option value="DELIVERED_TO_SELLER">Returned to seller</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="sn-rto-empty">
                <div className="sn-rto-empty-icon">
                  <Package size={32} />
                </div>
                <h3>
                  {records.length
                    ? 'No matching return shipments'
                    : 'No return shipments'}
                </h3>
                <p>
                  {records.length
                    ? 'Try changing your search or status filter.'
                    : 'Shipments marked for return will appear here with their latest status and tracking information.'}
                </p>
                {records.length > 0 && (
                  <button
                    className="sn-rto-clear-filter"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('ALL');
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="sn-rto-list">
                {filteredRecords.map((record) => {
                  const shipment = record.shipment || {};
                  const progress = getProgress(record.status);
                  const tracking =
                    shipment.trackingId ||
                    shipment.docketNumber ||
                    'Not available';

                  return (
                    <article className="sn-rto-card" key={record.id}>
                      <div className="sn-rto-card-header">
                        <div className="sn-rto-shipment">
                          <div className="sn-rto-shipment-icon">
                            <RotateCcw size={21} />
                          </div>

                          <div>
                            <span>TRACKING / DOCKET NUMBER</span>
                            <strong>{tracking}</strong>
                          </div>
                        </div>

                        <span
                          className={`sn-rto-status status-${(
                            record.status || 'initiated'
                          ).toLowerCase()}`}
                        >
                          {formatStatus(record.status)}
                        </span>
                      </div>

                      <div className="sn-rto-reason">
                        <span>RETURN REASON</span>
                        <strong>{record.reason || 'Not specified'}</strong>
                      </div>

                      <div className="sn-rto-info-grid">
                        <div>
                          <CalendarDays size={16} />
                          <span>RTO initiated</span>
                          <strong>{formatDate(record.initiatedAt)}</strong>
                        </div>

                        <div>
                          <Clock3 size={16} />
                          <span>Last updated</span>
                          <strong>{formatDate(record.updatedAt)}</strong>
                        </div>

                        <div>
                          <MapPin size={16} />
                          <span>Return delivery</span>
                          <strong>{formatDate(record.deliveredAt)}</strong>
                        </div>

                        <div>
                          <Truck size={16} />
                          <span>Return tracking AWB</span>
                          <strong>{record.returnAwb || 'Awaiting update'}</strong>
                        </div>
                      </div>

                      {record.remarks && (
                        <div className="sn-rto-update">
                          <span>Latest shipment update</span>
                          <p>{record.remarks}</p>
                        </div>
                      )}

                      <div className="sn-rto-progress">
                        <div className="sn-rto-progress-heading">
                          <div>
                            <h3>Return journey</h3>
                            <p>Current progress of your return shipment</p>
                          </div>
                          <span>{progress}% complete</span>
                        </div>

                        <div className="sn-rto-progress-track">
                          <div
                            className="sn-rto-progress-fill"
                            style={{ width: `${progress}%` }}
                          />
                        </div>

                        <div className="sn-rto-progress-labels">
                          <span className={progress >= 25 ? 'completed' : ''}>Initiated</span>
                          <span className={progress >= 50 ? 'completed' : ''}>In transit</span>
                          <span className={progress >= 75 ? 'completed' : ''}>Out for delivery</span>
                          <span className={progress >= 100 ? 'completed' : ''}>Returned</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
