
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  IndianRupee,
  CheckCircle2,
  Clock3,
  Wallet,
  ReceiptText
} from 'lucide-react';
import API_URL from '../config/api';
import './AdminRazorpaySettlements.css';

function AdminRazorpaySettlements() {
  const navigate = useNavigate();

  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
const [activeCard, setActiveCard] = useState('ALL');
  const token = sessionStorage.getItem('shipnextToken');

  const fetchSettlements = useCallback(async (isRefresh = false) => {
    try {
      isRefresh ? setRefreshing(true) : setLoading(true);
      setError('');

      const response = await fetch(
        `${API_URL}/api/admin/razorpay-settlements`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Unable to fetch settlements.');
      }

      setSettlements(data.settlements || []);
    } catch (err) {
      setError(err.message || 'Unable to load settlement records.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    fetchSettlements();
  }, [fetchSettlements]);

  const stats = useMemo(() => {
    const processed = settlements.filter(
      item => item.status === 'processed'
    );

    const pending = settlements.filter(
      item => ['created', 'pending'].includes(
        String(item.status).toLowerCase()
      )
    );

    const toRupees = items =>
      items.reduce((sum, item) => sum + Number(item.amount || 0), 0) / 100;

    return {
      settled: toRupees(processed),
      pending: toRupees(pending),
      total: settlements.length,
      settledCount: processed.length
    };
  }, [settlements]);

  const filteredSettlements = useMemo(() => {
  return settlements.filter((item) => {
    const itemStatus = String(item.status || '').toLowerCase();

    switch (activeCard) {
      case 'SETTLED':
        return itemStatus === 'processed';

      case 'PENDING':
        return ['created', 'pending'].includes(itemStatus);

      case 'PROCESSED':
        return itemStatus === 'processed';

      case 'ALL':
      default:
        return true;
    }
  });
}, [settlements, activeCard]);

  const formatAmount = amount =>
    `₹${(Number(amount || 0) / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;

  const formatDate = timestamp => {
    if (!timestamp) return '—';

    return new Date(timestamp * 1000).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="admin-layout sn-rzp-page">

      <header className="sn-rzp-header">
        <button
          className="sn-rzp-back"
          onClick={() => navigate('/admin')}
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </button>

        <div className="sn-rzp-heading">
          <span className="sn-rzp-eyebrow">
            FINANCIAL CONTROL CENTER
          </span>
          <h1>Razorpay <span>Settlements</span></h1>
          <p>
            Monitor merchant settlements and payments transferred
            to your registered bank account.
          </p>
        </div>

        <button
          className="sn-rzp-refresh"
          onClick={() => fetchSettlements(true)}
          disabled={refreshing}
        >
          <RefreshCw size={16} className={refreshing ? 'spinning' : ''} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </header>

      {error && (
        <div className="sn-rzp-error">{error}</div>
      )}

    <section className="sn-rzp-stats">

  <article
    className={`sn-rzp-stat primary ${activeCard === 'SETTLED' ? 'active' : ''}`}
    onClick={() => setActiveCard('SETTLED')}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveCard('SETTLED');
      }
    }}
  >
    <span className="sn-rzp-stat-icon">
      <IndianRupee size={21} />
    </span>
    <p>Total Settled</p>
    <h2>{formatAmount(stats.settled * 100)}</h2>
    <small>Successfully processed settlements</small>
  </article>

  <article
    className={`sn-rzp-stat ${activeCard === 'PENDING' ? 'active' : ''}`}
    onClick={() => setActiveCard('PENDING')}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveCard('PENDING');
      }
    }}
  >
    <span className="sn-rzp-stat-icon">
      <Clock3 size={21} />
    </span>
    <p>Pending Settlements</p>
    <h2>{formatAmount(stats.pending * 100)}</h2>
    <small>Awaiting processing</small>
  </article>

  <article
    className={`sn-rzp-stat ${activeCard === 'PROCESSED' ? 'active' : ''}`}
    onClick={() => setActiveCard('PROCESSED')}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveCard('PROCESSED');
      }
    }}
  >
    <span className="sn-rzp-stat-icon">
      <CheckCircle2 size={21} />
    </span>
    <p>Processed Settlements</p>
    <h2>{stats.settledCount}</h2>
    <small>Successfully completed records</small>
  </article>

  <article
    className={`sn-rzp-stat ${activeCard === 'ALL' ? 'active' : ''}`}
    onClick={() => setActiveCard('ALL')}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveCard('ALL');
      }
    }}
  >
    <span className="sn-rzp-stat-icon">
      <ReceiptText size={21} />
    </span>
    <p>Total Records</p>
    <h2>{stats.total}</h2>
    <small>Records returned by Razorpay</small>
  </article>

</section>
      <section className="sn-rzp-info">
        <div className="sn-rzp-info-icon">
          <Wallet size={21} />
        </div>
        <div>
          <h3>Merchant Balance</h3>
          <p>
            Available merchant balance is not yet connected.
            It will be displayed separately once its official
            Razorpay data source is verified.
          </p>
        </div>
      </section>

      <section className="sn-rzp-section">

        <div className="sn-rzp-section-heading">
          <div>
            <span className="sn-rzp-eyebrow">
              RAZORPAY PAYMENT GATEWAY
            </span>
            <h2>Settlement History</h2>
            <p>
              Settlement records retrieved directly from Razorpay.
            </p>
          </div>

          <span className="sn-rzp-count">
            {settlements.length} RECORDS
          </span>
        </div>

        {loading ? (
          <div className="sn-rzp-empty">
            Loading settlement records...
          </div>
        ) : error ? (
          <div className="sn-rzp-empty">
            Unable to load settlements.
          </div>
        ) : settlements.length === 0 ? (
          <div className="sn-rzp-empty">
            No settlement records found.
          </div>
        ) : (
          <div className="sn-rzp-table-wrap">
            <table className="sn-rzp-table">
              <thead>
                <tr>
                  <th>Settlement ID</th>
                  <th>Amount</th>
                  <th>Fees</th>
                  <th>Tax</th>
                  <th>Status</th>
                  <th>UTR</th>
                  <th>Created At</th>
                  <th>Settled At</th>
                </tr>
              </thead>

              <tbody>
                {settlements.map(item => (
                  <tr key={item.id}>
                    <td className="sn-rzp-id">{item.id}</td>
                    <td className="sn-rzp-amount">
                      {formatAmount(item.amount)}
                    </td>
                    <td>{formatAmount(item.fees)}</td>
                    <td>{formatAmount(item.tax)}</td>
                    <td>
                      <span className={`sn-rzp-status ${String(item.status).toLowerCase()}`}>
                        {item.status}
                      </span>
                    </td>
                    <td>{item.utr || '—'}</td>
                    <td>{formatDate(item.created_at)}</td>
                    <td>{formatDate(item.settled_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer className="sn-rzp-footer">
        <span>SHIPNEXT FINANCIAL OPERATIONS</span>
        <span>RAZORPAY SETTLEMENT MONITOR</span>
      </footer>

    </div>
  );
}

export default AdminRazorpaySettlements;
