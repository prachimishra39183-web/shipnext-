
import { useEffect, useState } from 'react';
import { Link,useNavigate } from 'react-router-dom';
import AdminNotificationBell from '../components/AdminNotificationBell';
import API_URL from '../config/api';
import {
  LayoutDashboard,
  Users,
  Package,
  ClipboardList,
  Wallet,
   ChevronRight,
  MessageSquare,
  Headset,
  Building2,
  Globe,
  LogOut,
  ArrowUpRight,
  Activity,
  ShieldCheck,
  Clock3,
  TrendingUp,
  MapPin,
  Settings,
  IndianRupee,
   FileBarChart,
   Calculator,
   ChartNoAxesCombined,
History
} from 'lucide-react';

import './AdminDashboard.css';

const navigation = [
  { title: 'OVERVIEW', items: [
    {
  label: "Reports",
  icon: FileBarChart,
  children: [
    {
      label: "Staff Report",
      path: "/admin/staff-management"
    },
    {
      label: " Report Analytics",
      path: "/admin/reports"
    }
  ]
},
  
    { label: 'Customers', path: '/admin/customers', icon: Users },
    { label: 'Shipments', path: '/admin/shipments', icon: Package },
     { label: 'Rate Master', path: '/admin/rate-master', icon: IndianRupee },
    { label: 'Child Accounts', path: '/admin/child-accounts', icon: Building2 },
        { label: 'Wallet Management', path: '/admin/wallet', icon: Wallet },
        {
  label: 'Razorpay Settlements',
  path: '/admin/razorpay-settlements',
  icon: IndianRupee
},
        { label: 'Enquiries', path: '/admin/enquiries', icon: MessageSquare },
       { label: 'Support Tickets', path: '/admin/support', icon: Headset },
     { label: 'PIN Code Blockage', path: '/admin/pincode-blockage', icon: MapPin },
    { label: 'COD Remittance', path: '/admin/cod-remittance', icon: IndianRupee },
  
      { label: 'Settings', path: '/admin/settings', icon: Settings },
   
  ]},
]
const statCards = [
  {
    label: 'Total Customers',
    key: 'totalCustomers',
    note: 'Registered customers',
    index: '01',
    tone: 'blue',
    icon: Users,
    path: '/admin/customers',
  },
  {
    label: 'Total Shipments',
    key: 'totalShipments',
    note: 'All shipments',
    index: '02',
    tone: 'purple',
    icon: Package,
    path: '/admin/shipments',
  },
  {
    label: 'Total Bookings',
    key: 'totalBookings',
    note: 'Shipment bookings',
    index: '03',
    tone: 'orange',
    icon: ClipboardList,
    path: '/admin/bookings',
  },
  {
    label: 'Wallet Balance',
    key: 'walletBalance',
    note: 'Customer wallet overview',
    index: '04',
    tone: 'green',
    icon: Wallet,
    path: '/admin/wallet',
  },
];
function AdminDashboard() {
  const [reportsOpen, setReportsOpen] = useState(false);
  const navigate = useNavigate();
    const loggedInUser = JSON.parse(
    sessionStorage.getItem('shipnextUser') || '{}'
  );

  const adminName =
    loggedInUser.name ||
    loggedInUser.fullName ||
    loggedInUser.email ||
    'Administrator';
  const [dashboardStats, setDashboardStats] = useState({
    totalCustomers: 0,
    totalShipments: 0,
    pendingShipments: 0,
    totalEnquiries: 0
  });

  const [statsLoading, setStatsLoading] = useState(true);
  const [customerSearch, setCustomerSearch] = useState('');
const [customerResults, setCustomerResults] = useState([]);
const [selectedCustomer, setSelectedCustomer] = useState(null);
const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
const [activeShipmentTab, setActiveShipmentTab] = useState('PICKUP');
const [customerSearchFocused, setCustomerSearchFocused] = useState(false);
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = sessionStorage.getItem('shipnextToken');
        const headers = { Authorization: `Bearer ${token}` };

        const [customersRes, shipmentsRes, enquiriesRes] =
          await Promise.all([
            fetch(`${API_URL}/api/admin/customers`, { headers }),
            fetch(`${API_URL}/api/admin/shipments`, { headers }),
            fetch(`${API_URL}/api/admin/enquiries`, { headers })
          ]);

        if (!customersRes.ok || !shipmentsRes.ok || !enquiriesRes.ok) {
          throw new Error('Failed to fetch dashboard statistics');
        }

        const [customersData, shipmentsData, enquiriesData] =
          await Promise.all([
            customersRes.json(),
            shipmentsRes.json(),
            enquiriesRes.json()
          ]);

        const customers = Array.isArray(customersData)
          ? customersData
          : customersData.customers || customersData.data || [];

        const shipments = Array.isArray(shipmentsData)
          ? shipmentsData
          : shipmentsData.shipments || shipmentsData.data || [];

        const enquiries = Array.isArray(enquiriesData)
          ? enquiriesData
          : enquiriesData.enquiries || enquiriesData.data || [];

        setDashboardStats({
          totalCustomers: customers.length,
          totalShipments: shipments.length,
          pendingShipments: shipments.filter(
            item => item.status === 'PENDING'
          ).length,
          totalEnquiries: enquiries.length
        });
      } catch (error) {
        console.error('Dashboard stats error:', error);
      } finally {
        setStatsLoading(false);
      }
    };

    fetchStats();
  }, []);

useEffect(() => {
  if (!customerSearchFocused) return;

  const searchCustomers = async () => {
    try {
      setCustomerSearchLoading(true);

      const token = sessionStorage.getItem('shipnextToken');
      const query = customerSearch.trim();

      const response = await fetch(
        `${API_URL}/api/shipments/admin/customer-suggestions?q=${encodeURIComponent(query)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Customer search failed');
      }

      setCustomerResults(data.results || []);
    } catch (error) {
      console.error('Customer search error:', error);
      setCustomerResults([]);
    } finally {
      setCustomerSearchLoading(false);
    }
  };

  const timer = setTimeout(searchCustomers, 250);

  return () => clearTimeout(timer);
}, [customerSearch, customerSearchFocused]);

  return (
    <div className="sn-admin">

      <aside className="sn-admin-sidebar">
        <div className="sn-admin-brand">
          <img src="/logo.jpeg" alt="ShipNext" />
          <div>
            
           
          </div>
        </div>

        <div className="sn-admin-profile">
         
          <div className="sn-admin-profile-info">
            <strong>Administrator</strong>
            <span><i /> System access</span>
          </div>
          <ShieldCheck size={18} />
        </div>

       <nav className="sn-admin-navigation">
  {navigation.map((group) => (
    <div className="sn-admin-nav-group" key={group.title}>
      <p className="sn-admin-nav-heading">{group.title}</p>

      {group.items.map((item) => {
        const Icon = item.icon;

        // Reports dropdown
        if (item.children) {
          return (
            <div className="sn-admin-dropdown" key={item.label}>
              <button
                type="button"
                className={`sn-admin-nav-link sn-admin-dropdown-btn ${
                  reportsOpen ? 'active' : ''
                }`}
                onClick={() => setReportsOpen(prev => !prev)}
              >
                <Icon size={18} strokeWidth={1.8} />

                <span>{item.label}</span>

                <ChevronRight
                  size={16}
                  className={`sn-admin-dropdown-arrow ${
                    reportsOpen ? 'rotated' : ''
                  }`}
                />
              </button>

              {reportsOpen && (
                <div className="sn-admin-submenu">
                  {item.children.map((child) => (
                    <Link
                      key={child.path}
                      to={child.path}
                      className="sn-admin-submenu-link"
                    >
                      {child.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        }

        // Normal navigation links
        return (
          <Link
            key={item.path}
            to={item.path}
            className="sn-admin-nav-link"
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  ))}
</nav>

        <div className="sn-admin-sidebar-bottom">
       

          <Link to="/" className="sn-admin-bottom-link">
            <Globe size={17} />
            View Website
            <ArrowUpRight size={14} />
          </Link>

          <Link to="/login" className="sn-admin-bottom-link sn-admin-logout">
            <LogOut size={17} />
            Logout
          </Link>

          <p className="sn-admin-version">SHIPNEXT ADMIN • CONTROL CENTRE</p>
        </div>
      </aside>

      <main className="sn-admin-main">

        <header className="sn-admin-topbar">
          <div className="sn-admin-breadcrumb">
            <span>SHIPNEXT</span>
            <b>/</b>
            <strong>Dashboard</strong>
          </div>
           <div className="sn-admin-top-actions">

  
<div className="sn-admin-global-search">
  <Users size={18} />

  <input
    type="text"
    placeholder="Search customer, phone, email, docket..."
    value={customerSearch}
    onFocus={() => setCustomerSearchFocused(true)}
    onBlur={() => {
      setTimeout(() => setCustomerSearchFocused(false), 150);
    }}
    onChange={(e) => {
      setCustomerSearch(e.target.value);
      setSelectedCustomer(null);
    }}
  />

  {customerSearchLoading && <span>...</span>}

  {customerSearchFocused && (
    <div className="sn-admin-global-search-results">
      {customerResults.length > 0 ? (
        customerResults.map((result) => (
          <button
            type="button"
            key={result.customer.id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              navigate(`/admin/customer-details/${result.customer.id}`, {
                state: { customerResult: result },
              });

              setSelectedCustomer(result.customer);
              setCustomerSearch(result.customer.name);
              setCustomerResults([]);
              setCustomerSearchFocused(false);
            }}
          >
            <strong>{result.customer.name}</strong>
            <span>{result.customer.email}</span>
            <small>
              {result.summary.totalShipments} Shipments
            </small>
          </button>
        ))
      ) : (
        !customerSearchLoading && (
          <div className="sn-admin-search-empty">
            No customers found
          </div>
        )
      )}
    </div>
  )}
</div>

  <div className="sn-admin-live">
    <i />
    ADMIN WORKSPACE
  </div>

  <div className="sn-admin-top-profile">
    <div className="sn-admin-top-avatar">
      <ShieldCheck size={19} />
    </div>
    <div className="sn-admin-top-user">
      <strong>{adminName}</strong>
      <span>Administrator</span>
    </div>
  </div>

  <AdminNotificationBell />

</div>
        </header>

        <div className="sn-admin-content">

          <section className="sn-admin-welcome">
            <div className="sn-admin-welcome-copy">
              <div className="sn-admin-eyebrow">
                <span /> SHIPNEXT MANAGEMENT SYSTEM
              </div>

              <h1>Command <span>Centre.</span></h1>

              <p>
                Your central workspace for managing customers,
                shipments and logistics operations across ShipNext.
              </p>

              <div className="sn-admin-welcome-meta">
                <span><Activity size={15} /> Operations overview</span>
                <span><ShieldCheck size={15} /> Secure administration</span>
              </div>
            </div>

            <div className="sn-admin-hero-visual" aria-hidden="true">
              <div className="sn-admin-hero-ring ring-one" />
              <div className="sn-admin-hero-ring ring-two" />
              <div className="sn-admin-hero-ring ring-three" />
              <div className="sn-admin-hero-core">
                <span>SN</span>
                <small>CONTROL</small>
              </div>
              <div className="sn-admin-orbit-dot dot-one" />
              <div className="sn-admin-orbit-dot dot-two" />
            </div>

            <div className="sn-admin-hero-index">01 / OVERVIEW</div>
          </section>
         
          <section className="sn-admin-section-heading">
            <div>
              <span className="sn-admin-section-kicker">LIVE OVERVIEW</span>
              <h2>Business Snapshot</h2>
              <p>Key metrics from your administration workspace.</p>
            </div>
            <div className="sn-admin-section-status">
              <span /> Dashboard
            </div>
          </section>

                     <section className="sn-admin-stats">
  {statCards.map((stat) => {
    const Icon = stat.icon;

    return (
      <article
        className={`sn-admin-stat-card ${stat.tone}`}
        key={stat.label}
        onClick={() => navigate(stat.path)}
        role="link"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            navigate(stat.path);
          }
        }}
      >
        <div className="sn-admin-stat-top">
          <div className="sn-admin-stat-icon">
            <Icon size={21} strokeWidth={1.8} />
          </div>
          <span className="sn-admin-stat-index">{stat.index}</span>
        </div>

        <p>{stat.label}</p>

        <h3>
          {statsLoading ? '...' : dashboardStats[stat.key]}
        </h3>

        <div className="sn-admin-stat-footer">
          <span>{stat.note}</span>
          <TrendingUp size={15} />
        </div>
      </article>
    );
  })}
</section>
          <section className="sn-admin-lower-grid">

            <div className="sn-admin-panel sn-admin-recent">
              <div className="sn-admin-panel-heading">
                <div>
                  <span className="sn-admin-section-kicker">SHIPMENT ACTIVITY</span>
                  <h2>Recent Shipments</h2>
                  <p>Latest shipment records across your platform.</p>
                </div>

                <Link to="/admin/shipments" className="sn-admin-view-all">
                  View all <ArrowUpRight size={15} />
                </Link>
              </div>

              <div className="sn-admin-empty">
                <div className="sn-admin-empty-graphic">
                  <div className="sn-admin-empty-square square-back" />
                  <div className="sn-admin-empty-square square-front">
                    <Package size={30} strokeWidth={1.5} />
                  </div>
                </div>
                <h3>Shipment activity will appear here</h3>
                
                <Link to="/admin/shipments">
                  Open shipment management <ArrowUpRight size={15} />
                </Link>
              </div>
            </div>

            <div className="sn-admin-panel sn-admin-quick-panel">
              <div className="sn-admin-panel-heading">
                <div>
                  <span className="sn-admin-section-kicker">WORKSPACE</span>
                  <h2>Quick Access</h2>
                  <p>Jump directly to an admin module.</p>
                </div>
              </div>

              <div className="sn-admin-quick-links">
                <Link to="/admin/customers">
                  <span className="quick-symbol">01</span>
                  <span className="quick-copy">
                    <strong>Customer Directory</strong>
                    <small>Manage registered accounts</small>
                  </span>
                  <ArrowUpRight size={17} />
                </Link>

                <Link to="/admin/bookings">
                  <span className="quick-symbol">02</span>
                  <span className="quick-copy">
                    <strong>Booking Operations</strong>
                    <small>Review shipment bookings</small>
                  </span>
                  <ArrowUpRight size={17} />
                </Link>
              
                <Link to="/admin/wallet">
                  <span className="quick-symbol">03</span>
                  <span className="quick-copy">
                    <strong>Wallet Control</strong>
                    <small>Manage recharge requests</small>
                  </span>
                  <ArrowUpRight size={17} />
                </Link>

                <Link to="/admin/support">
                  <span className="quick-symbol">04</span>
                  <span className="quick-copy">
                    <strong>Support Centre</strong>
                    <small>Handle customer tickets</small>
                  </span>
                  <ArrowUpRight size={17} />
                </Link>
              </div>
            </div>

          </section>

          <footer className="sn-admin-footer">
            <span>SHIPNEXT <b>ADMINISTRATION</b></span>
            <span>LOGISTICS MANAGEMENT PLATFORM</span>
          </footer>

        </div>
      </main>
    </div>
  );
}

export default AdminDashboard;
