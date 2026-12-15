
import { useEffect, useMemo, useState } from 'react';
import { Link , useNavigate} from 'react-router-dom';
import { ArrowLeft, Users } from 'lucide-react';
import API_URL from '../config/api';
import './AdminEnquiries.css';

function AdminEnquiries() {
     const navigate = useNavigate();
  const [enquiries, setEnquiries] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    new: 0,
    inProgress: 0,
    resolved: 0,
  });
  const [search, setSearch] = useState('');
  const [activeStat, setActiveStat] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  const fetchEnquiries = async () => {
    try {
      setLoading(true);
      setError('');

      const token = sessionStorage.getItem('shipnextToken');

      if (!token) {
        throw new Error('Please log in with your admin account.');
      }

      const response = await fetch(`${API_URL}/api/enquiries`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to load enquiries.');
      }

      setEnquiries(data.enquiries || []);
      setStats(data.stats || {
        total: 0,
        new: 0,
        inProgress: 0,
        resolved: 0,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnquiries();
  }, []);

  const filteredEnquiries = useMemo(() => {
  const query = search.trim().toLowerCase();

  return enquiries.filter((enquiry) => {
    const matchesSearch =
      !query ||
      [
        enquiry.name,
        enquiry.email,
        enquiry.phone,
        enquiry.message,
      ].some((value) =>
        String(value || '').toLowerCase().includes(query)
      );

    const matchesStatus =
      activeStat === 'ALL' ||
      (activeStat === 'NEW' && !enquiry.isResolved) ||
      (activeStat === 'RESOLVED' && enquiry.isResolved);

    return matchesSearch && matchesStatus;
  });
}, [enquiries, search, activeStat]);

  const updateStatus = async (id, isResolved) => {
    try {
      setUpdatingId(id);
      setError('');

      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
        `${API_URL}/api/enquiries/${id}/resolve`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isResolved }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to update enquiry.');
      }

      await fetchEnquiries();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId('');
    }
  };

  const formatDate = (date) =>
    new Date(date).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return (
    <div className="admin-layout sn-enquiries-page">
     
      <main className="admin-main sn-enquiries-main">
        <header className="sn-enquiries-header">

  <button
    className="sn-enquiries-back"
    type="button"
    onClick={() => navigate('/admin')}
  >
    ← Back to Dashboard
  </button>

  <div className="sn-enquiries-title">
    <span className="sn-enquiries-eyebrow">
      CUSTOMER RELATIONSHIP CENTER
    </span>

    <h1>Customer <span>Enquiries</span></h1>

    <p>Manage visitor enquiries and keep every conversation moving.</p>
  </div>

  <button
    className="sn-enquiries-refresh"
    type="button"
    onClick={fetchEnquiries}
    disabled={loading}
  >
    {loading ? 'Refreshing...' : '↻ Refresh Enquiries'}
  </button>

</header>

        {error && (
          <div className="sn-enquiries-error">{error}</div>
        )}


        <section className="sn-enquiries-stats">
  <article
    className={`sn-enquiries-stat stat-total ${activeStat === 'ALL' ? 'active' : ''}`}
    role="button"
    tabIndex={0}
    onClick={() => setActiveStat('ALL')}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveStat('ALL');
      }
    }}
  >
    <div className="sn-enquiries-stat-top">
      <span>Total Enquiries</span>
      <b className="stat-icon">Σ</b>
    </div>
    <h2>{stats.total}</h2>
    <small>All submitted enquiries</small>
  </article>

  <article
    className={`sn-enquiries-stat ${activeStat === 'NEW' ? 'active' : ''}`}
    role="button"
    tabIndex={0}
    onClick={() => setActiveStat('NEW')}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveStat('NEW');
      }
    }}
  >
    <div className="sn-enquiries-stat-top">
      <span>New Enquiries</span>
      <b className="stat-icon stat-orange">✦</b>
    </div>
    <h2>{stats.new}</h2>
    <small>Awaiting resolution</small>
  </article>

  <article className="sn-enquiries-stat stat-disabled" aria-disabled="true">
    <div className="sn-enquiries-stat-top">
      <span>In Progress</span>
      <b className="stat-icon stat-blue">◷</b>
    </div>
    <h2>{stats.inProgress}</h2>
    <small>Currently being handled</small>
  </article>

  <article
    className={`sn-enquiries-stat ${activeStat === 'RESOLVED' ? 'active' : ''}`}
    role="button"
    tabIndex={0}
    onClick={() => setActiveStat('RESOLVED')}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveStat('RESOLVED');
      }
    }}
  >
    <div className="sn-enquiries-stat-top">
      <span>Resolved</span>
      <b className="stat-icon stat-green">✓</b>
    </div>
    <h2>{stats.resolved}</h2>
    <small>Successfully completed</small>
  </article>
</section>
        <section className="sn-enquiries-section">
          <div className="sn-enquiries-section-heading">
            <div>
              <span className="sn-enquiries-eyebrow">INBOX MANAGEMENT</span>
              <h2>Enquiry Directory</h2>
              <p>Review customer messages and update their resolution status.</p>
            </div>
            <span className="sn-enquiries-count">
              {filteredEnquiries.length} RESULTS
            </span>
          </div>

          <div className="sn-enquiries-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search name, email, phone or message..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          {loading ? (
            <div className="sn-enquiries-empty">
              Loading customer enquiries...
            </div>
          ) : filteredEnquiries.length === 0 ? (
            <div className="sn-enquiries-empty">
              <h3>{search ? 'No matching enquiries' : 'No enquiries received'}</h3>
              <p>
                {search
                  ? 'Try another search term.'
                  : 'Website visitor enquiries will appear here.'}
              </p>
            </div>
          ) : (
            <div className="sn-enquiries-list">
              {filteredEnquiries.map((enquiry) => (
                <article className="sn-enquiry-card" key={enquiry.id}>
                  <div className="sn-enquiry-card-top">
                    <div className="sn-enquiry-person">
                      <div className="sn-enquiry-avatar">
                        {(enquiry.name || 'C').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3>{enquiry.name}</h3>
                        <span>Submitted {formatDate(enquiry.createdAt)}</span>
                      </div>
                    </div>

                    <span className={`sn-enquiry-status ${enquiry.isResolved ? 'resolved' : 'new'}`}>
                      <i />
                      {enquiry.isResolved ? 'Resolved' : 'New Enquiry'}
                    </span>
                  </div>

                  <div className="sn-enquiry-contact-grid">
                    <div className="sn-enquiry-contact-box">
                      <span>PHONE NUMBER</span>
                      <strong>{enquiry.phone || 'Not provided'}</strong>
                    </div>
                    <div className="sn-enquiry-contact-box">
                      <span>EMAIL ADDRESS</span>
                      <strong>{enquiry.email || 'Not provided'}</strong>
                    </div>
                  </div>

                  <div className="sn-enquiry-message">
                    <span>CUSTOMER MESSAGE</span>
                    <p>{enquiry.message}</p>
                  </div>

                  <div className="sn-enquiry-card-footer">
                    <span>
                      {enquiry.isResolved
                        ? 'This enquiry has been marked as resolved.'
                        : 'This enquiry is awaiting resolution.'}
                    </span>

                    <button
                      type="button"
                      className={enquiry.isResolved ? 'reopen' : 'resolve'}
                      disabled={updatingId === enquiry.id}
                      onClick={() =>
                        updateStatus(enquiry.id, !enquiry.isResolved)
                      }
                    >
                      {updatingId === enquiry.id
                        ? 'Updating...'
                        : enquiry.isResolved
                          ? 'Reopen Enquiry'
                          : 'Mark as Resolved'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="sn-enquiries-footer">
          <span>SHIPNEXT CUSTOMER OPERATIONS</span>
          <span>ENQUIRY MANAGEMENT CONSOLE</span>
        </footer>
      </main>
    </div>
  );
}

export default AdminEnquiries;
