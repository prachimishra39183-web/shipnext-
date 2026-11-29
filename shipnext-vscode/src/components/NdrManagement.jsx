
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  RefreshCw,
  Package,
  CalendarDays,
  CheckCircle2,
  Send,
  Truck,
  Search,
  ArrowLeft,
  Clock3,
  ClipboardList,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import API_URL from '../config/api';
import './NdrManagement.css';

const formatDate = (date) => {
  if (!date) return 'Not scheduled';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '—';

  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatStatus = (status) =>
  (status || 'OPEN').replaceAll('_', ' ');

export default function NdrManagement() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [actions, setActions] = useState({});
  const [remarks, setRemarks] = useState({});
  const [submittingId, setSubmittingId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = sessionStorage.getItem('shipnextToken');
      const response = await fetch(`${API_URL}/api/ndr/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to load NDR records.');
      }

      setRecords(data.records || []);
    } catch (err) {
      setError(err.message || 'Unable to load NDR records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const submitAction = async (recordId) => {
    const actionRequired = actions[recordId];

    if (!actionRequired) {
      setMessage('Please select a delivery instruction.');
      return;
    }

    setSubmittingId(recordId);
    setMessage('');

    try {
      const token = sessionStorage.getItem('shipnextToken');
      const response = await fetch(
        `${API_URL}/api/ndr/${recordId}/action`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            actionRequired,
            remarks: remarks[recordId] || '',
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to submit instruction.');
      }

      setMessage('Your delivery instruction has been submitted successfully.');
      await loadRecords();
    } catch (err) {
      setMessage(err.message || 'Unable to submit instruction.');
    } finally {
      setSubmittingId('');
    }
  };

  const openCount = records.filter(
    (record) => !['RESOLVED', 'RTO_INITIATED'].includes(record.status)
  ).length;

  const resolvedCount = records.filter(
    (record) => record.status === 'RESOLVED'
  ).length;

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const shipment = record.shipment || {};
      const tracking = shipment.trackingId || shipment.docketNumber || '';
      const matchesSearch =
        !query ||
        tracking.toLowerCase().includes(query) ||
        (record.reason || '').toLowerCase().includes(query) ||
        formatStatus(record.status).toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'OPEN' &&
          !['RESOLVED', 'RTO_INITIATED'].includes(record.status)) ||
        record.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter]);

  if (loading) {
    return (
      <div className="sn-ndr-page">
        <div className="sn-ndr-loading">
          <RefreshCw className="sn-spin" size={24} />
          <p>Loading your NDR records...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sn-ndr-page">
      <div className="sn-ndr-page-inner">
        <Link to="/dashboard" className="sn-ndr-back">
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <section className="sn-ndr-hero">
          <div className="sn-ndr-hero-content">
            <div className="sn-ndr-eyebrow">
              <span className="sn-ndr-eyebrow-dot" />
              SHIPMENT EXCEPTION CENTRE
            </div>
            <h1>NDR Management</h1>
            <p>
              Track delivery exceptions, review failed delivery attempts,
              and share instructions to help complete your deliveries.
            </p>
            <div className="sn-ndr-hero-note">
              <ShieldCheck size={16} />
              Your shipment information is securely managed by ShipNext.
            </div>
          </div>
          <div className="sn-ndr-hero-art">
            <div className="sn-ndr-hero-orbit">
              <div className="sn-ndr-hero-icon">
                <Package size={42} />
              </div>
              <span className="sn-ndr-orbit-dot dot-one" />
              <span className="sn-ndr-orbit-dot dot-two" />
              <span className="sn-ndr-orbit-dot dot-three" />
            </div>
          </div>
        </section>

        <section className="sn-ndr-stats">
          <div className="sn-ndr-stat-card">
            <div className="sn-ndr-stat-top">
              <span>Total NDR Records</span>
              <div className="sn-ndr-stat-icon blue"><ClipboardList size={20} /></div>
            </div>
            <strong>{records.length}</strong>
            <small>All reported exceptions</small>
          </div>

          <div className="sn-ndr-stat-card">
            <div className="sn-ndr-stat-top">
              <span>Awaiting Action</span>
              <div className="sn-ndr-stat-icon orange"><Clock3 size={20} /></div>
            </div>
            <strong>{openCount}</strong>
            <small>Require your attention</small>
          </div>

          <div className="sn-ndr-stat-card">
            <div className="sn-ndr-stat-top">
              <span>Resolved</span>
              <div className="sn-ndr-stat-icon green"><CheckCircle2 size={20} /></div>
            </div>
            <strong>{resolvedCount}</strong>
            <small>Successfully closed records</small>
          </div>
        </section>

        {message && (
          <div className="sn-ndr-message" role="status">
            <CheckCircle2 size={17} />
            {message}
            <button onClick={() => setMessage('')} aria-label="Dismiss">×</button>
          </div>
        )}

        {error ? (
          <div className="sn-ndr-error">
            <AlertCircle size={21} />
            <span>{error}</span>
            <button onClick={loadRecords}>Try Again</button>
          </div>
        ) : (
          <section className="sn-ndr-content">
            <div className="sn-ndr-section-heading">
              <div>
                <h2>Your delivery exceptions</h2>
                <p>Review each shipment and choose the appropriate next step.</p>
              </div>
              <button className="sn-ndr-refresh" onClick={loadRecords}>
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>

            <div className="sn-ndr-toolbar">
              <div className="sn-ndr-search">
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search docket, reason or status..."
                />
              </div>
              <select
                className="sn-ndr-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter NDR status"
              >
                <option value="ALL">All records</option>
                <option value="OPEN">Awaiting action</option>
                <option value="ACTION_REQUIRED">Action required</option>
                <option value="REATTEMPT_SCHEDULED">Reattempt scheduled</option>
                <option value="RESOLVED">Resolved</option>
                <option value="RTO_INITIATED">RTO initiated</option>
              </select>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="sn-ndr-empty">
                <div className="sn-ndr-empty-icon">
                  <CheckCircle2 size={32} />
                </div>
                <h3>{records.length ? 'No matching records found' : 'All shipments are looking good!'}</h3>
                <p>
                  {records.length
                    ? 'Try changing your search or status filter.'
                    : 'No non-delivery reports are currently available for your account.'}
                </p>
                {records.length > 0 && (
                  <button
                    className="sn-ndr-clear-filter"
                    onClick={() => { setSearch(''); setStatusFilter('ALL'); }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="sn-ndr-list">
                {filteredRecords.map((record) => {
                  const shipment = record.shipment || {};
                  const isClosed = ['RESOLVED', 'RTO_INITIATED'].includes(record.status);
                  const tracking =
                    shipment.trackingId || shipment.docketNumber || 'Not available';

                  return (
                    <article className="sn-ndr-card" key={record.id}>
                      <div className="sn-ndr-card-header">
                        <div className="sn-ndr-shipment">
                          <div className="sn-ndr-shipment-icon">
                            <Truck size={21} />
                          </div>
                          <div>
                            <span>TRACKING / DOCKET NUMBER</span>
                            <strong>{tracking}</strong>
                          </div>
                        </div>
                        <span className={`sn-ndr-status status-${(record.status || 'open').toLowerCase()}`}>
                          {formatStatus(record.status)}
                        </span>
                      </div>

                      <div className="sn-ndr-reason">
                        <span>DELIVERY EXCEPTION REASON</span>
                        <strong>{record.reason || 'Not specified'}</strong>
                      </div>

                      <div className="sn-ndr-info-grid">
                        <div>
                          <CalendarDays size={16} />
                          <span>Reported on</span>
                          <strong>{formatDate(record.reportedAt)}</strong>
                        </div>
                        <div>
                          <Package size={16} />
                          <span>Attempt number</span>
                          <strong>{record.attemptNumber || 1}</strong>
                        </div>
                        <div>
                          <Clock3 size={16} />
                          <span>Next attempt</span>
                          <strong>{formatDate(record.nextAttemptDate)}</strong>
                        </div>
                      </div>

                      {record.actionRequired && (
                        <div className="sn-ndr-previous-action">
                          <span>Your submitted instruction</span>
                          <strong>{formatStatus(record.actionRequired)}</strong>
                          {record.remarks && <p>{record.remarks}</p>}
                        </div>
                      )}

                      {!isClosed && (
                        <div className="sn-ndr-action-area">
                          <div className="sn-ndr-action-heading">
                            <div>
                              <h3>Choose your delivery instruction</h3>
                              <p>Tell us how you would like to proceed with this shipment.</p>
                            </div>
                            <span className="sn-ndr-action-step">ACTION REQUIRED</span>
                          </div>

                          <div className="sn-ndr-form-grid">
                            <select
                              value={actions[record.id] || ''}
                              onChange={(e) =>
                                setActions((prev) => ({
                                  ...prev,
                                  [record.id]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Select delivery instruction</option>
                              <option value="RESCHEDULE_DELIVERY">Request another delivery attempt</option>
                              <option value="UPDATE_ADDRESS">Request address update</option>
                              <option value="CONTACT_CUSTOMER">Request customer contact</option>
                              <option value="OTHER">Other instruction</option>
                            </select>

                            <textarea
                              rows={2}
                              value={remarks[record.id] || ''}
                              onChange={(e) =>
                                setRemarks((prev) => ({
                                  ...prev,
                                  [record.id]: e.target.value,
                                }))
                              }
                              placeholder="Add additional delivery instructions (optional)..."
                            />
                          </div>

                          <div className="sn-ndr-action-footer">
                            <span>Our team will review your submitted instruction.</span>
                            <button
                              className="sn-ndr-submit"
                              onClick={() => submitAction(record.id)}
                              disabled={submittingId === record.id}
                            >
                              <Send size={16} />
                              {submittingId === record.id ? 'Submitting...' : 'Submit Instruction'}
                            </button>
                          </div>
                        </div>
                      )}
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
