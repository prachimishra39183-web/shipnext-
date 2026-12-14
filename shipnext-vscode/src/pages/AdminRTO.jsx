
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  Search,
  RotateCcw,
  IndianRupee,
  Package,
  CheckCircle2,
  Clock3,
  Download,
} from 'lucide-react';

import API_URL from '../config/api';
import './AdminRTO.css';

const money = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

export default function AdminRTO() {
  const [shipments, setShipments] = useState([]);
  const [summary, setSummary] = useState({
    totalRTO: 0,
    totalCharges: '0.00',
    successfulSettlements: 0,
    pendingSettlements: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');

  const fetchRTOShipments = async () => {
    try {
      setLoading(true);
      setError('');

      const token = sessionStorage.getItem('shipnextToken');

      if (!token) {
        throw new Error('Authentication required. Please log in again.');
      }

      const response = await fetch(
        `${API_URL}/api/admin/rto-management`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Unable to load RTO management records.'
        );
      }

      setShipments(
        Array.isArray(data.shipments) ? data.shipments : []
      );

      setSummary(
        data.summary || {
          totalRTO: 0,
          totalCharges: '0.00',
          successfulSettlements: 0,
          pendingSettlements: 0,
        }
      );
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRTOShipments();
  }, []);

  const filteredShipments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return shipments.filter((shipment) => {
      const isSettled =
        shipment.rtoDebitStatus === 'DEDUCTED' &&
        shipment.companyCreditStatus === 'CREDITED';

      const matchesFilter =
        filter === 'ALL' ||
        (filter === 'SETTLED' && isSettled) ||
        (filter === 'PENDING' && !isSettled);

      const searchable = [
        shipment.trackingId,
        shipment.docketNumber,
        shipment.id,
        shipment.customer?.name,
        shipment.customer?.email,
        shipment.customer?.phone,
        shipment.pickupPincode,
        shipment.deliveryPincode,
      ];

      const matchesSearch =
        !query ||
        searchable.some((value) =>
          String(value || '').toLowerCase().includes(query)
        );

      return matchesFilter && matchesSearch;
    });
  }, [shipments, search, filter]);

  const exportCSV = () => {
    const headers = [
      'Tracking ID',
      'Docket Number',
      'Customer',
      'Customer Email',
      'Pickup PIN',
      'Delivery PIN',
      'RTO Charge',
      'Customer Debit',
      'Company Credit',
      'RTO Updated Date',
    ];

    const rows = filteredShipments.map((shipment) => [
      shipment.trackingId || '',
      shipment.docketNumber || '',
      shipment.customer?.name || '',
      shipment.customer?.email || '',
      shipment.pickupPincode || '',
      shipment.deliveryPincode || '',
      shipment.rtoCharge || '0',
      shipment.rtoDebitStatus || '',
      shipment.companyCreditStatus || '',
      shipment.updatedAt || '',
    ]);

    const escapeCSV = (value) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;

    const csv = [
      headers.map(escapeCSV).join(','),
      ...rows.map((row) => row.map(escapeCSV).join(',')),
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `ShipNext-RTO-Report-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    link.click();
    URL.revokeObjectURL(url);
  };

  const settlementBadge = (status, successLabel, pendingLabel) => {
    const successful = status === successLabel;

    return (
      <span
        className={`sn-rto-settlement ${
          successful ? 'is-success' : 'is-pending'
        }`}
      >
        {successful ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
        {successful ? 'Completed' : pendingLabel}
      </span>
    );
  };

  return (
    <div className="sn-rto-page">
      <div className="sn-rto-header">
        <div>
          <Link to="/admin" className="sn-rto-back">
            <ArrowLeft size={17} />
            Back to Dashboard
          </Link>

          <span className="sn-rto-eyebrow">ADMIN CONTROL</span>

          <h1>RTO Management</h1>

          <p>
            Monitor returned shipments, customer wallet deductions
            and ShipNext settlement credits.
          </p>
        </div>

        <button
          className="sn-rto-refresh"
          onClick={fetchRTOShipments}
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? 'sn-rto-spinning' : ''}
          />
          Refresh Records
        </button>
      </div>

      {error && (
        <div className="sn-rto-error">
          {error}
        </div>
      )}

      <div className="sn-rto-stats">
        <div className="sn-rto-stat-card">
          <div className="sn-rto-stat-icon">
            <RotateCcw size={21} />
          </div>
          <span>Total RTO Shipments</span>
          <h2>{summary.totalRTO}</h2>
          <small>All shipments marked as RTO</small>
        </div>

        <div className="sn-rto-stat-card">
          <div className="sn-rto-stat-icon">
            <IndianRupee size={21} />
          </div>
          <span>Total RTO Charges</span>
          <h2>{money(summary.totalCharges)}</h2>
          <small>Total recorded RTO charges</small>
        </div>

        <div className="sn-rto-stat-card">
          <div className="sn-rto-stat-icon success">
            <CheckCircle2 size={21} />
          </div>
          <span>Successful Settlements</span>
          <h2>{summary.successfulSettlements}</h2>
          <small>Customer debit and company credit completed</small>
        </div>

        <div className="sn-rto-stat-card">
          <div className="sn-rto-stat-icon pending">
            <Clock3 size={21} />
          </div>
          <span>Pending Settlements</span>
          <h2>{summary.pendingSettlements}</h2>
          <small>Settlement records requiring attention</small>
        </div>
      </div>

      <div className="sn-rto-table-panel">
        <div className="sn-rto-table-heading">
          <div>
            <h2>RTO Shipment Records</h2>
            <p>
              Review RTO charges and both sides of the wallet settlement.
            </p>
          </div>

          <button
            className="sn-rto-export"
            onClick={exportCSV}
            disabled={filteredShipments.length === 0}
          >
            <Download size={15} />
            Export CSV
          </button>
        </div>

        <div className="sn-rto-toolbar">
          <div className="sn-rto-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search tracking ID, customer, docket or PIN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="sn-rto-filters">
            {[
              { value: 'ALL', label: 'All Records' },
              { value: 'SETTLED', label: 'Settled' },
              { value: 'PENDING', label: 'Pending' },
            ].map((item) => (
              <button
                key={item.value}
                className={filter === item.value ? 'active' : ''}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sn-rto-record-count">
          <Package size={15} />
          Showing {filteredShipments.length} of {shipments.length} records
        </div>

        {loading ? (
          <div className="sn-rto-empty">
            <RefreshCw size={24} className="sn-rto-spinning" />
            <strong>Loading RTO records</strong>
            <span>Please wait while we retrieve shipment data.</span>
          </div>
        ) : filteredShipments.length === 0 ? (
          <div className="sn-rto-empty">
            <RotateCcw size={27} />
            <strong>
              {shipments.length === 0
                ? 'No RTO shipments found'
                : 'No matching records'}
            </strong>
            <span>
              {shipments.length === 0
                ? 'Shipments marked as RTO will appear here.'
                : 'Try changing your search or settlement filter.'}
            </span>
          </div>
        ) : (
          <div className="sn-rto-table-scroll">
            <table className="sn-rto-table">
              <thead>
                <tr>
                  <th>Shipment / Customer</th>
                  <th>Route</th>
                  <th>RTO Charge</th>
                  <th>Customer Wallet</th>
                  <th>ShipNext Wallet</th>
                  <th>RTO Date</th>
                  <th>Settlement</th>
                </tr>
              </thead>

              <tbody>
                {filteredShipments.map((shipment) => {
                  const settled =
                    shipment.rtoDebitStatus === 'DEDUCTED' &&
                    shipment.companyCreditStatus === 'CREDITED';

                  return (
                    <tr key={shipment.id}>
                      <td>
                        <strong>
                          {shipment.trackingId || 'Tracking unavailable'}
                        </strong>
                        <small>
                          {shipment.docketNumber || 'No docket number'}
                        </small>
                        <small>
                          {shipment.customer?.name || 'Customer'}
                        </small>
                        <small>
                          {shipment.customer?.email || ''}
                        </small>
                      </td>

                      <td>
                        <div className="sn-rto-route">
                          <span>
                            <small>Pickup</small>
                            <strong>{shipment.pickupPincode || '—'}</strong>
                          </span>
                          <span>
                            <small>Delivery</small>
                            <strong>{shipment.deliveryPincode || '—'}</strong>
                          </span>
                        </div>
                      </td>

                      <td>
                        <strong className="sn-rto-charge">
                          {money(shipment.rtoCharge)}
                        </strong>
                      </td>

                      <td>
                        {settlementBadge(
                          shipment.rtoDebitStatus,
                          'DEDUCTED',
                          'Not deducted'
                        )}
                        {shipment.rtoDebitDate && (
                          <small className="sn-rto-date-note">
                            {formatDate(shipment.rtoDebitDate)}
                          </small>
                        )}
                      </td>

                      <td>
                        {settlementBadge(
                          shipment.companyCreditStatus,
                          'CREDITED',
                          'Not credited'
                        )}
                        {shipment.companyCreditDate && (
                          <small className="sn-rto-date-note">
                            {formatDate(shipment.companyCreditDate)}
                          </small>
                        )}
                      </td>

                      <td>{formatDate(shipment.updatedAt)}</td>

                      <td>
                        <span
                          className={`sn-rto-status ${
                            settled ? 'settled' : 'pending'
                          }`}
                        >
                          {settled ? 'Settled' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="sn-rto-note">
        <strong>RTO settlement information</strong>
        <p>
          RTO charges are based on the shipment shipping charge.
          The customer wallet debit and ShipNext company wallet credit
          are processed by the shipment status workflow. This page is
          for monitoring and reporting; it does not initiate another
          wallet transaction.
        </p>
      </div>
    </div>
  );
}
