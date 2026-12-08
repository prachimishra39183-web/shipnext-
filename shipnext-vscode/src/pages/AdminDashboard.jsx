
import { useEffect, useState } from 'react';
import { Link,useNavigate } from 'react-router-dom';
import AdminNotificationBell from '../components/AdminNotificationBell';
import API_URL from '../config/api';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from 'recharts';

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
  { title: '', items: [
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
  label: 'COD Remittance',
  key: 'codRemittance',
  note: 'COD collection & payouts',
  index: '03',
  tone: 'orange',
  icon: IndianRupee,
  path: '/admin/cod-remittance',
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
// Data for graphical dashboard
const [allShipments, setAllShipments] = useState([]);
const [allCustomers, setAllCustomers] = useState([]);
const [pricingView, setPricingView] = useState('B2B');

const [walletOverview, setWalletOverview] = useState({
  totalWalletBalance: '0.00',
  totalCredits: '0.00',
  totalDebits: '0.00',
});
// B2B / B2C shipment separation
const b2bShipments = allShipments.filter((shipment) => {
  const courier = String(
    shipment.courierPartner || ''
  ).trim().toUpperCase();

  const accountType = String(
    shipment.ekartAccountType || ''
  ).trim().toUpperCase();

  // All non-Ekart shipments are B2B.
  // Ekart B2B shipments are also B2B.
  return courier !== 'EKART' || accountType === 'B2B';
});

const b2cShipments = allShipments.filter((shipment) => {
  const courier = String(
    shipment.courierPartner || ''
  ).trim().toUpperCase();

  const accountType = String(
    shipment.ekartAccountType || ''
  ).trim().toUpperCase();

  // Only explicitly classified Ekart B2C shipments.
  return courier === 'EKART' && accountType === 'B2C';
});

// Selected dashboard data
const activeShipments =
  pricingView === 'B2B' ? b2bShipments : b2cShipments;

const activeShipmentCount = activeShipments.length;

const activePendingShipments = activeShipments.filter(
  (shipment) => ['PENDING', 'CONFIRMED'].includes(
    String(shipment.status || '').toUpperCase()
  )
).length;

const activeInTransitShipments = activeShipments.filter(
  (shipment) =>
    ['PICKED_UP', 'IN_TRANSIT'].includes(
      String(shipment.status || '').toUpperCase()
    )
).length;

const activeDeliveredShipments = activeShipments.filter(
  (shipment) =>
    String(shipment.status || '').toUpperCase() === 'DELIVERED'
).length;
console.log('DASHBOARD FILTER CHECK:', {
  selectedTab: pricingView,
  totalShipments: allShipments.length,
  b2bShipments: b2bShipments.length,
  b2cShipments: b2cShipments.length,
  selectedShipments: activeShipments.length,
});

const b2cCustomerCount = new Set(
  b2cShipments
    .map((shipment) => shipment.customerId)
    .filter(Boolean)
).size;

const activeDashboardStats = {
  totalCustomers:
    pricingView === 'B2B'
      ? allCustomers.length
      : b2cCustomerCount,

  totalShipments: activeShipmentCount,

  codRemittance:
    pricingView === 'B2B'
      ? dashboardStats.codRemittance ?? '—'
      : '—',

  walletBalance:
    pricingView === 'B2B'
      ? `₹${walletOverview.totalWalletBalance}`
      : '—',
};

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
// Store actual records for dashboard graphs
setAllCustomers(customers);
setAllShipments(shipments);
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

// CUSTOMER SEARCH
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

// WALLET OVERVIEW
useEffect(() => {
  const fetchWalletOverview = async () => {
    try {
      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(`${API_URL}/api/admin/wallets`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Unable to load wallet overview'
        );
      }

      setWalletOverview({
        totalWalletBalance:
          data.stats?.totalWalletBalance || '0.00',
        totalCredits: data.stats?.totalCredits || '0.00',
        totalDebits: data.stats?.totalDebits || '0.00',
      });
    } catch (error) {
      console.error('Dashboard wallet overview error:', error);
    }
  };

  fetchWalletOverview();
}, []);
    

// Monthly shipment trend
const monthlyShipmentData = Array.from({ length: 12 }, (_, index) => {
  const monthDate = new Date(new Date().getFullYear(), index, 1);
const count = activeShipments.filter((shipment) => {
    if (!shipment.createdAt) return false;

    const date = new Date(shipment.createdAt);

    return (
      !Number.isNaN(date.getTime()) &&
      date.getFullYear() === monthDate.getFullYear() &&
      date.getMonth() === index
    );
  }).length;

  return {
    month: monthDate.toLocaleString('en-IN', { month: 'short' }),
    shipments: count,
  };
});

// Shipment status distribution
const shipmentStatusData = [
  'PENDING',
  'CONFIRMED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RTO',
].map((status) => ({
  name: status.replaceAll('_', ' '),
value: activeShipments.filter(
  (shipment) => shipment.status === status
).length,
})).filter((item) => item.value > 0);

// Monthly customer registrations
const monthlyCustomerData = Array.from({ length: 12 }, (_, index) => {
  const monthDate = new Date(new Date().getFullYear(), index, 1);

  const count = allCustomers.filter((customer) => {
    if (!customer.createdAt) return false;

    const date = new Date(customer.createdAt);

    return (
      !Number.isNaN(date.getTime()) &&
      date.getFullYear() === monthDate.getFullYear() &&
      date.getMonth() === index
    );
  }).length;

  return {
    month: monthDate.toLocaleString('en-IN', { month: 'short' }),
    customers: count,
  };
});

const trackingOverview = {
  total: activeShipments.length,

  awaitingPickup: activeShipments.filter((s) =>
    ['PENDING', 'CONFIRMED'].includes(s.status)
  ).length,

  inTransit: activeShipments.filter((s) =>
    ['PICKED_UP', 'IN_TRANSIT'].includes(s.status)
  ).length,

  outForDelivery: activeShipments.filter(
    (s) => s.status === 'OUT_FOR_DELIVERY'
  ).length,

  delivered: activeShipments.filter(
    (s) => s.status === 'DELIVERED'
  ).length,
};

const trackingStages = [
  {
    label: 'Awaiting Pickup',
    value: trackingOverview.awaitingPickup,
    icon: Clock3,
    color: '#ffb547',
  },
  {
    label: 'In Transit',
    value: trackingOverview.inTransit,
    icon: Package,
    color: '#48a8ff',
  },
  {
    label: 'Out for Delivery',
    value: trackingOverview.outForDelivery,
    icon: MapPin,
    color: '#b18aff',
  },
  {
    label: 'Delivered',
    value: trackingOverview.delivered,
    icon: ShieldCheck,
    color: '#36d6a0',
  },
];

  return (
    <div className="sn-admin">

      <aside className="sn-admin-sidebar sn-admin-collapsible">
  <div className="sn-admin-hover-arrow">
    <ChevronRight size={16} />
  </div>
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

  <div className="sn-admin-pricing-switch">


  <div className="sn-admin-pricing-options">
    <button
      type="button"
      className={pricingView === 'B2C' ? 'active' : ''}
      onClick={() => setPricingView('B2C')}
    >
      B2C
    </button>

    <button
      type="button"
      className={pricingView === 'B2B' ? 'active' : ''}
      onClick={() => setPricingView('B2B')}
    >
      B2B
    </button>
  </div>
</div>

  <div className="sn-admin-top-profile">
    <div className="sn-admin-top-avatar">
      <ShieldCheck size={19} />
    </div>
    <div className="sn-admin-top-user">
      <strong>{adminName}</strong>
     
    </div>
  </div>

  <AdminNotificationBell />

</div>
        </header>

        <div className="sn-admin-content">

         

<section className="sn-admin-welcome sn-tracking-command">
  {/* Command Centre Header */}
  <div className="sn-tracking-heading">
    <div className="sn-tracking-heading-copy">
      <div className="sn-admin-eyebrow">
        <span />
        SHIPNEXT LIVE OPERATIONS
      </div>
    </div>

  
  </div>

  {/* 3D Tracking Console */}
  <div className="sn-tracking-journey">
   
        
    
<div className="sn-tracking-journey">
  <div className="sn-tracking-journey-title">
    <div>
      <Activity size={19} />
      <strong>Shipment Tracking Network</strong>
    </div>

    <span className="sn-tracking-network-label">
      <i />
      OPERATIONAL OVERVIEW
    </span>
  </div>

  {/* Logistics tracking visualization */}
  <div className="sn-tracking-map-scene">
    <div className="sn-map-grid" />

    <div className="sn-map-route">
      <div className="sn-map-route-progress" />
    </div>

    {/* Origin */}
    <div className="sn-map-location sn-map-origin">
      <div className="sn-map-pin">
        <MapPin size={17} />
      </div>
      <strong>ORIGIN</strong>
      <small>Pickup Network</small>
    </div>

    {/* Destination */}
    <div className="sn-map-location sn-map-destination">
      <div className="sn-map-pin">
        <MapPin size={17} />
      </div>
      <strong>DESTINATION</strong>
      <small>Delivery Network</small>
    </div>

    {/* 3D-style delivery truck */}
    <div className="sn-map-truck" aria-hidden="true">
      <div className="sn-truck-shadow" />
      <div className="sn-truck-body">
        <div className="sn-truck-container">
          <span>SHIPNEXT</span>
          <small>DELIVERY NETWORK</small>
        </div>
        <div className="sn-truck-cabin">
          <div className="sn-truck-window" />
          <div className="sn-truck-headlight" />
        </div>
      </div>

      <div className="sn-truck-wheel wheel-one" />
      <div className="sn-truck-wheel wheel-two" />
      <div className="sn-truck-wheel wheel-three" />
    </div>

    {/* Route checkpoints */}
    <div className="sn-map-checkpoints">
      {trackingStages.map((stage, index) => {
        const Icon = stage.icon;

        return (
          <div className="sn-map-checkpoint" key={stage.label}>
            <div
              className="sn-map-checkpoint-dot"
              style={{ '--stage-color': stage.color }}
            />
            <span>{String(index + 1).padStart(2, '0')}</span>
          </div>
        );
      })}
    </div>

    <div className="sn-map-scene-caption">
      <Activity size={13} />
      SHIPMENT MOVEMENT VISUALIZATION
    </div>
  </div>

  {/* Real shipment status figures */}
  <div className="sn-tracking-status-rail">
    {trackingStages.map((stage) => {
      const Icon = stage.icon;

      const percentage = trackingOverview.total
        ? Math.min(
            100,
            (stage.value / trackingOverview.total) * 100
          )
        : 0;

      return (
        <div
          className="sn-tracking-status-item"
          key={stage.label}
          style={{ '--stage-color': stage.color }}
        >
          <div className="sn-tracking-status-icon">
            <Icon size={17} />
          </div>

          <div className="sn-tracking-status-data">
            <span>{stage.label}</span>

            <strong>
              {statsLoading
                ? '...'
                : stage.value.toLocaleString('en-IN')}
            </strong>

            <small>
              {statsLoading
                ? 'Loading'
                : `${percentage.toFixed(1)}% of shipments`}
            </small>
          </div>
        </div>
      );
    })}
  </div>
</div>

  </div>

  {/* Console Footer */}
 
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
        <div className="sn-stat-card-glow" />

        <div className="sn-admin-stat-top">
          <span className="sn-admin-stat-index">
            OVERVIEW / {stat.index}
          </span>

          <span className="sn-stat-live-dot" />
        </div>

        <div className="sn-stat-card-content">
          <p>{stat.label}</p>

          <h3>
            {statsLoading
  ? '...'
  : activeDashboardStats[stat.key] ?? '—'}
          </h3>
        </div>

        <div className="sn-stat-visual">
          <span style={{ height: '30%' }} />
          <span style={{ height: '48%' }} />
          <span style={{ height: '38%' }} />
          <span style={{ height: '65%' }} />
          <span style={{ height: '52%' }} />
          <span style={{ height: '78%' }} />
          <span style={{ height: '60%' }} />
          <span style={{ height: '95%' }} />
          <span style={{ height: '72%' }} />
          <span style={{ height: '100%' }} />
        </div>

        <div className="sn-admin-stat-footer">
          <span></span>
          <span className="sn-stat-view">VIEW DETAILS ↗</span>
        </div>

        <div className="sn-stat-card-bottom-line" />
      </article>
    );
  })}
</section>
{/* GRAPHICAL ANALYTICS */}
<section className="sn-dashboard-analytics">

  {/* Monthly Shipments */}
  <div className="sn-analytics-card">
    <div className="sn-analytics-heading">
      <div>
        <h3>Shipment Overview</h3>
        <p>Monthly shipment activity</p>
      </div>
      <span className="sn-chart-label">THIS YEAR</span>
    </div>

    <div className="sn-chart-container">
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={monthlyShipmentData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#263247" />
          <XAxis dataKey="month" stroke="#94A3B8" />
          <YAxis allowDecimals={false} stroke="#94A3B8" />
          <Tooltip />
          <Bar
            dataKey="shipments"
            name="Shipments"
            fill="#FF4B2B"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </div>

  {/* Shipment Status */}
  <div className="sn-analytics-card">
    <div className="sn-analytics-heading">
      <div>
        <h3>Shipment Status</h3>
        <p>Current shipment distribution</p>
      </div>
    </div>

    <div className="sn-chart-container">
      {shipmentStatusData.length > 0 ? (
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie
              data={shipmentStatusData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={95}
              innerRadius={55}
              paddingAngle={3}
            >
              {shipmentStatusData.map((entry, index) => {
                const colors = [
                  '#FF4B2B',
                  '#F59E0B',
                  '#3B82F6',
                  '#8B5CF6',
                  '#06B6D4',
                  '#22C55E',
                  '#EF4444',
                  '#64748B',
                ];

                return (
                  <Cell
                    key={entry.name}
                    fill={colors[index % colors.length]}
                  />
                );
              })}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      ) : (
        <div className="sn-chart-empty">
          No shipment status data available
        </div>
      )}
    </div>
  </div>

  {/* Customer Growth */}
  <div className="sn-analytics-card">
    <div className="sn-analytics-heading">
      <div>
        <h3>Customer Growth</h3>
        <p>Monthly customer registrations</p>
      </div>
      <span className="sn-chart-label">THIS YEAR</span>
    </div>

    <div className="sn-chart-container">
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={monthlyCustomerData}>
          <defs>
            <linearGradient
              id="customerGrowthGradient"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="5%"
                stopColor="#FF4B2B"
                stopOpacity={0.35}
              />
              <stop
                offset="95%"
                stopColor="#FF4B2B"
                stopOpacity={0}
              />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="3 3" stroke="#263247" />
          <XAxis dataKey="month" stroke="#94A3B8" />
          <YAxis allowDecimals={false} stroke="#94A3B8" />
          <Tooltip />

          <Area
            type="monotone"
            dataKey="customers"
            name="Customers"
            stroke="#FF4B2B"
            strokeWidth={3}
            fill="url(#customerGrowthGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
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
