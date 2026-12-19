
import { useEffect, useMemo, useState } from 'react';
import {
  ReceiptText,
  RefreshCw,
  Search,
  FileText,
  IndianRupee,
  Wallet,
  Truck,
  AlertCircle,
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import './AdminBilling.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function AdminBilling() {
  const { pricingView, refreshKey } = useOutletContext();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [activeCard, setActiveCard] = useState('ALL');

  const loadInvoices = async () => {
    try {
      setLoading(true);
      setError('');

      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
  `${API_URL}/api/admin/billing?businessType=${encodeURIComponent(pricingView)}`,
  {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to load billing records.');
      }

      setInvoices(data.invoices || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
useEffect(() => {
  loadInvoices();
}, [pricingView]);
 const filteredInvoices = useMemo(() => {
  return invoices.filter((invoice) => {
    const term = search.toLowerCase();

    const matchesSearch =
      !term ||
      invoice.invoiceNumber?.toLowerCase().includes(term) ||
      invoice.docketNumber?.toLowerCase().includes(term) ||
      invoice.customer?.name?.toLowerCase().includes(term) ||
      invoice.refrensInvoiceNumber?.toLowerCase().includes(term);

    const matchesStatus =
      status === 'ALL' || invoice.paymentStatus === status;

    const matchesCard =
      activeCard === 'ALL' ||
      (activeCard === 'PENDING' && invoice.paymentStatus === 'PENDING') ||
      (activeCard === 'FAILED' && invoice.refrensStatus === 'FAILED');

    return matchesSearch && matchesStatus && matchesCard;
  });
}, [invoices, search, status, activeCard]);
  const formatCurrency = (value) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(Number(value || 0));

  const totalBilled = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.totalAmount || 0),
    0
  );

  const pendingPayments = invoices
    .filter((invoice) => invoice.paymentStatus === 'PENDING')
    .reduce((sum, invoice) => sum + Number(invoice.totalAmount || 0), 0);

  const failedSyncs = invoices.filter(
    (invoice) => invoice.refrensStatus === 'FAILED'
  ).length;

  return (
    <div className="admin-billing-page">
      <div className="admin-billing-header">
        <div>
          <span className="admin-billing-eyebrow">FINANCE CONTROL</span>
          <h1>Billing & Invoices</h1>
          <p>Monitor ShipNext invoices, Refrens synchronization and payment status.</p>
        </div>

        <button
          className="admin-billing-refresh"
          onClick={loadInvoices}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

     <div className="admin-billing-stats">
  <div
    className={`billing-stat-card ${activeCard === 'ALL' ? 'active' : ''}`}
    onClick={() => setActiveCard('ALL')}
    role="button"
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setActiveCard('ALL');
      }
    }}
  >
    <span>Total Invoices</span>
    <strong>{invoices.length}</strong>
    <ReceiptText />
  </div>

  <div
    className={`billing-stat-card ${activeCard === 'BILLED' ? 'active' : ''}`}
    onClick={() => setActiveCard('BILLED')}
    role="button"
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setActiveCard('BILLED');
      }
    }}
  >
    <span>Total Billed</span>
    <strong>{formatCurrency(totalBilled)}</strong>
    <IndianRupee />
  </div>

  <div
    className={`billing-stat-card ${activeCard === 'PENDING' ? 'active' : ''}`}
    onClick={() => setActiveCard('PENDING')}
    role="button"
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setActiveCard('PENDING');
      }
    }}
  >
    <span>Pending Payments</span>
    <strong>{formatCurrency(pendingPayments)}</strong>
    <Wallet />
  </div>

  <div
    className={`billing-stat-card ${activeCard === 'FAILED' ? 'active' : ''}`}
    onClick={() => setActiveCard('FAILED')}
    role="button"
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setActiveCard('FAILED');
      }
    }}
  >
    <span>Failed Refrens Syncs</span>
    <strong>{failedSyncs}</strong>
    <AlertCircle />
  </div>
</div>

      <div className="admin-billing-toolbar">
        <div className="billing-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search invoice, docket, customer or Refrens number..."
          />
        </div>

        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="ALL">All Payment Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PENDING">Pending</option>
        </select>
      </div>

      {error && <div className="billing-error">{error}</div>}

      <div className="admin-billing-table-wrap">
        <table className="admin-billing-table">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Customer</th>
              <th>Docket</th>
              <th>Date</th>
              <th>Amount</th>
              <th>Payment</th>
              <th>Refrens</th>
              <th>Invoice PDF</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8">Loading billing records...</td>
              </tr>
            ) : filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan="8">No billing records found.</td>
              </tr>
            ) : (
              filteredInvoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>
                    <strong>{invoice.invoiceNumber}</strong>
                    <small>{invoice.refrensInvoiceNumber || 'Not synced'}</small>
                  </td>

                  <td>{invoice.customer?.name || '—'}</td>
                  <td>{invoice.docketNumber || '—'}</td>

                  <td>
                    {invoice.invoiceDate
                      ? new Date(invoice.invoiceDate).toLocaleDateString('en-IN')
                      : '—'}
                  </td>

                  <td>{formatCurrency(invoice.totalAmount)}</td>

                  <td>
                    <span className={`billing-status ${invoice.paymentStatus?.toLowerCase()}`}>
                      {invoice.paymentStatus || 'UNKNOWN'}
                    </span>
                  </td>

                  <td>
                    <span className={`billing-status ${invoice.refrensStatus?.toLowerCase()}`}>
                      {invoice.refrensStatus || 'NOT_SYNCED'}
                    </span>
                  </td>

                  <td>
                    {invoice.refrensPdfUrl ? (
                      <a href={invoice.refrensPdfUrl} target="_blank" rel="noreferrer">
                        <FileText size={16} /> View
                      </a>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AdminBilling;
