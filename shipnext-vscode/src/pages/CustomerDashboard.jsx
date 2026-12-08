import {
  LayoutDashboard,
  Package,
  WalletCards,
  Headset,
  UserRound,
  Settings,
  FileText,

  ArrowLeft,
  LogOut,
  CreditCard,
    Truck,
  CheckCircle2,
  ChartNoAxesCombined ,
Zap,
ChevronDown,
ChevronRight,
PlusCircle,
Calculator,
Ticket,
PackageSearch,
} from 'lucide-react';

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

import { useEffect, useState } from 'react';

import { Link, useLocation, useNavigate } from 'react-router-dom';
import CustomerNotificationBell from '../components/CustomerNotificationBell';

import API_URL from '../config/api';
function CustomerDashboard() {
   const loggedInUser = JSON.parse(
    sessionStorage.getItem('shipnextUser') || '{}'
  );

  const accountName =
    loggedInUser.name ||
    loggedInUser.fullName ||
    loggedInUser.email ||
    'My Account';

  const accountRole =
    loggedInUser.role === 'ADMIN' ? 'Admin' : 'Customer';
    const location = useLocation();

  const bookingAccess = location.state?.bookingAccess === true;
  const bookingShipment = location.state?.shipment || null;
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [notificationError, setNotificationError] = useState('');
const [recentTransactions, setRecentTransactions] = useState([]);
const [myShipments, setMyShipments] = useState([]);
const [walletBalance, setWalletBalance] = useState(0);
const [loadingDashboardData, setLoadingDashboardData] = useState(true);
const navigate = useNavigate();
const [paymentsOpen, setPaymentsOpen] = useState(false);
const [ndrCount, setNdrCount] = useState(0);
const [rtoCount, setRtoCount] = useState(0);
const [loadingExceptions, setLoadingExceptions] = useState(true);
const handleLogout = () => {
  sessionStorage.removeItem('shipnextToken');
  sessionStorage.removeItem('shipnextUser');

  navigate('/login', { replace: true });
};
  const fetchNotifications = async () => {
        if (bookingAccess) {
      setLoadingNotifications(false);
      return;
    }
    try {
      const token = sessionStorage.getItem('shipnextToken');

      if (!token) {
        setNotificationError('Please log in to view your notifications.');
        setLoadingNotifications(false);
        return;
      }

        const response = await fetch(
  `${API_URL}/api/notifications/me`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to load notifications.');
      }

      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
      setNotificationError('');
    } catch (error) {
      setNotificationError(error.message);
    } finally {
      setLoadingNotifications(false);
    }
  };
   // FETCH NDR AND RTO COUNTS
useEffect(() => {
  const fetchExceptionCounts = async () => {
    try {
      const token = sessionStorage.getItem('shipnextToken');
      if (!token) return;

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const [ndrResponse, rtoResponse] = await Promise.all([
        fetch(`${API_URL}/api/ndr/my`, { headers }),
        fetch(`${API_URL}/api/rto/my`, { headers }),
      ]);

      const ndrData = await ndrResponse.json();
      const rtoData = await rtoResponse.json();

      const getRecords = (data) => {
        if (Array.isArray(data)) return data;

        return (
          data.records ||
          data.ndrs ||
          data.rtoRecords ||
          data.data ||
          []
        );
      };

      if (ndrResponse.ok) {
        setNdrCount(getRecords(ndrData).length);
      }

      if (rtoResponse.ok) {
        setRtoCount(getRecords(rtoData).length);
      }
    } catch (error) {
      console.error('Exception count error:', error);
    } finally {
      setLoadingExceptions(false);
    }
  };

  fetchExceptionCounts();
}, []);


// REFRESH SHIPMENT AND WALLET DATA EVERY 60 SECONDS
useEffect(() => {
  const refreshDashboard = async () => {
    const token = sessionStorage.getItem('shipnextToken');
    if (!token) return;

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const [shipmentResponse, walletResponse] = await Promise.all([
        fetch(`${API_URL}/api/shipments/my`, { headers }),
        fetch(`${API_URL}/api/wallet/me`, { headers }),
      ]);

      if (!shipmentResponse.ok || !walletResponse.ok) return;

      const [shipmentData, walletData] = await Promise.all([
        shipmentResponse.json(),
        walletResponse.json(),
      ]);

      const shipmentList = Array.isArray(shipmentData.shipments)
        ? shipmentData.shipments
        : Array.isArray(shipmentData.data)
          ? shipmentData.data
          : Array.isArray(shipmentData)
            ? shipmentData
            : [];

      setMyShipments(shipmentList);

      setWalletBalance(
        Number(walletData.wallet?.balance ?? walletData.balance ?? 0)
      );

      setRecentTransactions(
        walletData.wallet?.transactions || []
      );
    } catch (error) {
      console.error('Dashboard refresh error:', error);
    }
  };

  const interval = setInterval(refreshDashboard, 60000);

  return () => clearInterval(interval);
}, []);
useEffect(() => {
  const fetchDashboardData = async () => {
    try {
      const token = sessionStorage.getItem('shipnextToken');

      if (!token) return;

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const startTime = performance.now();

const [shipmentResponse, walletResponse] = await Promise.all([
  (async () => {
    const start = performance.now();
    const response = await fetch(`${API_URL}/api/shipments/my`, { headers });
    console.log('Shipments API:', (performance.now() - start).toFixed(0), 'ms');
    return response;
  })(),

  (async () => {
    const start = performance.now();
    const response = await fetch(`${API_URL}/api/wallet/me`, { headers });
    console.log('Wallet API:', (performance.now() - start).toFixed(0), 'ms');
    return response;
  })(),
]);

console.log('Total dashboard API time:', (performance.now() - startTime).toFixed(0), 'ms');

      const shipmentData = await shipmentResponse.json();
      const walletData = await walletResponse.json();

      if (!shipmentResponse.ok) {
        throw new Error(
          shipmentData.message || 'Unable to load shipments.'
        );
      }

      if (!walletResponse.ok) {
        throw new Error(
          walletData.message || 'Unable to load wallet.'
        );
      }

      const shipmentList = Array.isArray(shipmentData.shipments)
        ? shipmentData.shipments
        : Array.isArray(shipmentData.data)
          ? shipmentData.data
          : Array.isArray(shipmentData)
            ? shipmentData
            : [];

      setMyShipments(shipmentList);

      setWalletBalance(
        Number(
          walletData.wallet?.balance ??
          walletData.balance ??
          0
        )
      );

      setRecentTransactions(
        walletData.wallet?.transactions || []
      );

      console.log('CUSTOMER DASHBOARD SHIPMENTS:', shipmentData);
      console.log('CUSTOMER DASHBOARD WALLET:', walletData);

    } catch (error) {
      console.error('Dashboard data error:', error);
    } finally {
      setLoadingDashboardData(false);
    }
  };

  fetchDashboardData();
}, []);

  const markAsRead = async (id) => {
    try {
      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
        `${API_URL}/api/notifications/${id}/read`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to update notification.');
      }

      setNotifications((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, isRead: true } : item
        )
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));
    } catch (error) {
      alert(error.message);
    }
  };

  const markAllAsRead = async () => {
    try {
      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
  `${API_URL}/api/notifications/read-all`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to update notifications.');
      }

      setNotifications((previous) =>
        previous.map((item) => ({ ...item, isRead: true }))
      );

      setUnreadCount(0);
    } catch (error) {
      alert(error.message);
    }
  };

  const getNotificationIcon = (type) => {
    switch (type?.toUpperCase()) {
      case 'BOOKING':
        return ;
      case 'PICKUP':
        return ;
      case 'TRANSIT':
        return ;
      case 'DELIVERED':
        return ;
      default:
        return ;
    }
  };
const totalShipments = myShipments.length;

const inTransitShipments = myShipments.filter((shipment) =>
  ['PICKED_UP', 'IN_TRANSIT', 'SHIPPED'].includes(
    shipment.status?.toUpperCase()
  )
).length;

const deliveredShipments = myShipments.filter(
  (shipment) => shipment.status?.toUpperCase() === 'DELIVERED'
).length;
const awaitingPickupShipments = myShipments.filter((shipment) =>
  ['PENDING', 'BOOKED', 'READY_FOR_PICKUP'].includes(
    shipment.status?.toUpperCase()
  )
).length;

const outForDeliveryShipments = myShipments.filter(
  (shipment) => shipment.status?.toUpperCase() === 'OUT_FOR_DELIVERY'
).length;

const shipmentStatusData = [
  { name: 'In Transit', value: inTransitShipments, color: '#3B82F6' },
  { name: 'Delivered', value: deliveredShipments, color: '#16A34A' },
  { name: 'Awaiting Pickup', value: awaitingPickupShipments, color: '#F59E0B' },
  { name: 'Out for Delivery', value: outForDeliveryShipments, color: '#8B5CF6' },
];

const monthlyShipmentData = Array.from({ length: 6 }, (_, index) => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - (5 - index));

  const count = myShipments.filter((shipment) => {
    const shipmentDate = new Date(
      shipment.createdAt || shipment.bookingDate || shipment.updatedAt
    );

    return (
      !Number.isNaN(shipmentDate.getTime()) &&
      shipmentDate.getMonth() === date.getMonth() &&
      shipmentDate.getFullYear() === date.getFullYear()
    );
  }).length;

  return {
    month: date.toLocaleString('en-IN', { month: 'short' }),
    shipments: count,
  };
});

const walletActivityData = Array.from({ length: 6 }, (_, index) => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - (5 - index));

  const transactions = recentTransactions.filter((transaction) => {
    const transactionDate = new Date(transaction.createdAt);

    return (
      !Number.isNaN(transactionDate.getTime()) &&
      transactionDate.getMonth() === date.getMonth() &&
      transactionDate.getFullYear() === date.getFullYear()
    );
  });

  return {
    month: date.toLocaleString('en-IN', { month: 'short' }),
    credit: transactions
      .filter((item) => item.type?.toUpperCase() === 'CREDIT')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0),
    debit: transactions
      .filter((item) => item.type?.toUpperCase() === 'DEBIT')
      .reduce((sum, item) => sum + Number(item.amount || 0), 0),
  };
});
  return (
    <div className="dashboard">
     <aside className="sn-customer-sidebar sn-collapsible-sidebar">
     <div className="sn-sidebar-hover-arrow">
  <ChevronRight size={16} />
</div>
  <div className="sn-customer-sidebar-brand">
    <img
      src="/logo.jpeg"
      alt="ShipNext Logo"
      className="sn-customer-sidebar-logo"
    />
  </div>

  <p className="sn-customer-sidebar-label">MAIN MENU</p>

  <nav className="sn-customer-sidebar-nav">

    <a href="#overview" className="sn-customer-nav-link active">
      <LayoutDashboard size={19} />
      <span>Dashboard</span>
    </a>
    <Link to="/analytics" className="sn-customer-nav-link">
  <ChartNoAxesCombined size={19} />
  <span>Analytics</span>
</Link>
           
           <Link to="/shipment-management" className="sn-customer-nav-link">
  <Truck size={19} />
  <span>Shipments</span>
</Link>
    <Link to="/shipments" className="sn-customer-nav-link">
      <Package size={19} />
      <span>Ship Parcel</span>
    </Link>


    <div className="sn-customer-menu-group">

      <button
        type="button"
        className="sn-customer-menu-toggle"
        onClick={() => setPaymentsOpen(!paymentsOpen)}
      >
        <span className="sn-customer-menu-title">
          <WalletCards size={19} />
          Payments
        </span>

        <ChevronDown
          size={17}
          className={paymentsOpen ? 'rotated' : ''}
        />
      </button>

      {paymentsOpen && (
        <div className="sn-customer-submenu">
          <Link to="/settlement">
            Settlement
          </Link>

          <Link to="/wallet">
            Wallet
          </Link>

          <Link to="/billing">
            <FileText size={17} />
            Billing
          </Link>
        </div>
      )}

    </div>

    <Link to="/cod-remittance" className="sn-customer-nav-link">
      <WalletCards size={19} />
      <span>COD Remittance</span>
    </Link>

    <Link to="/support" className="sn-customer-nav-link">
      <Headset size={19} />
      <span>Support Tickets</span>
    </Link>

    <Link to="/profile" className="sn-customer-nav-link">
      <UserRound size={19} />
      <span>My Profile</span>
    </Link>

    <Link to="/settings" className="sn-customer-nav-link">
      <Settings size={19} />
      <span>Settings</span>
    </Link>

  </nav>

  <div className="sn-customer-sidebar-bottom">
    <Link to="/">
      <ArrowLeft size={17} />
      Back to Website
    </Link>
  </div>

  <button
    className="sn-customer-logout-btn"
    onClick={handleLogout}
  >
    <LogOut size={18} />
    Logout
  </button>

</aside>
      <main className="dashboard-main" id="overview">
        
<header className="dashboard-header">
  <div>
    <h1>Customer Dashboard</h1>
    <p>
      {bookingAccess
        ? 'Welcome! Here are your booking details.'
        : "Welcome back! Here's your shipping overview."}
    </p>
  </div>

  <div className="dashboard-header-actions">


    <CustomerNotificationBell />

    <Link to="/wallet" className="wallet-recharge-top-btn">
      <CreditCard size={17} />
      <span>Wallet Recharge</span>
    </Link>

    <details className="sn-quick-actions-dropdown">
  <summary>
    
    <span>Quick Actions</span>
    <ChevronDown size={15} className="sn-quick-actions-chevron" />
  </summary>

  <div className="sn-quick-actions-menu">
    <h3>Quick Actions</h3>
    <p>Manage your shipments and support from here.</p>

    <Link to="/book-shipment">
      <PlusCircle size={18} />
      <span>Add an Order</span>
      <ChevronRight size={16} />
    </Link>

    

    <Link to="/support">
      <Ticket size={18} />
      <span>Create a Ticket</span>
      <ChevronRight size={16} />
    </Link>

    <Link to="/shipments">
      <PackageSearch size={18} />
      <span>Track Shipments</span>
      <ChevronRight size={16} />
    </Link>
  </div>
</details>

    <div className="dashboard-user">
      <div className="user-avatar">
        <UserRound size={21} strokeWidth={2} />
      </div>
      <div className="dashboard-user-info">
        <strong>{accountName}</strong>
        <small>ShipNext {accountRole}</small>
      </div>
    </div>

  </div>
</header>


<section className="dashboard-stats">

  {/* TOTAL SHIPMENTS */}
  <Link to="/shipments" className="stat-card stat-card-link stat-graph-blue">
    <div className="stat-card-top">
      <span>Total Shipments</span>
      <div className="stat-icon">
        <Package size={21} />
      </div>
    </div>

    <strong>
      {loadingDashboardData ? '...' : totalShipments}
    </strong>
    <small>All your bookings</small>

    <div className="stat-mini-graph">
      <span style={{ height: '35%' }} />
      <span style={{ height: '55%' }} />
      <span style={{ height: '42%' }} />
      <span style={{ height: '75%' }} />
      <span style={{ height: '60%' }} />
      <span style={{ height: '90%' }} />
      <span style={{ height: '100%' }} />
    </div>

    <span className="stat-card-action">View Shipments →</span>
  </Link>


  {/* IN TRANSIT */}
  <Link to="/track" className="stat-card stat-card-link stat-graph-purple">
    <div className="stat-card-top">
      <span>Track</span>
      <div className="stat-icon">
        <Truck size={21} />
      </div>
    </div>

    <strong>
      {loadingDashboardData ? '...' : inTransitShipments}
    </strong>
    <small>Currently on the way</small>

    <div className="stat-mini-graph">
      <span style={{ height: '60%' }} />
      <span style={{ height: '40%' }} />
      <span style={{ height: '75%' }} />
      <span style={{ height: '55%' }} />
      <span style={{ height: '85%' }} />
      <span style={{ height: '70%' }} />
      <span style={{ height: '100%' }} />
    </div>

    <span className="stat-card-action">Track Shipments →</span>
  </Link>


  {/* DELIVERED */}
  <Link to="/support" className="stat-card stat-card-link stat-graph-green">
    <div className="stat-card-top">
      <span>Ticket</span>
      <div className="stat-icon">
        <CheckCircle2 size={21} />
      </div>
    </div>

    <strong>
      {loadingDashboardData ? '...' : deliveredShipments}
    </strong>
    <small>Support Ticket</small>

    <div className="stat-mini-graph">
      <span style={{ height: '35%' }} />
      <span style={{ height: '50%' }} />
      <span style={{ height: '65%' }} />
      <span style={{ height: '45%' }} />
      <span style={{ height: '80%' }} />
      <span style={{ height: '75%' }} />
      <span style={{ height: '100%' }} />
    </div>

    <span className="stat-card-action">View Delivered →</span>
  </Link>


  {/* WALLET */}
  <Link to="/wallet" className="stat-card stat-card-link stat-graph-orange" id="wallet">
    <div className="stat-card-top">
      <span>Wallet Balance</span>
      <div className="stat-icon">
        <WalletCards size={21} />
      </div>
    </div>

    <strong>
      {loadingDashboardData
        ? '...'
        : `₹${walletBalance.toFixed(2)}`}
    </strong>
    <small>Available balance</small>

    <div className="stat-mini-graph">
      <span style={{ height: '45%' }} />
      <span style={{ height: '65%' }} />
      <span style={{ height: '50%' }} />
      <span style={{ height: '80%' }} />
      <span style={{ height: '65%' }} />
      <span style={{ height: '90%' }} />
      <span style={{ height: '100%' }} />
    </div>

    <span className="stat-card-action">Recharge Wallet →</span>
  </Link>

</section>
{/* NDR & RTO MANAGEMENT PANEL */}
<section className="sn-exception-panel">

  <div className="sn-exception-header">
    <div>
      <span className="sn-exception-eyebrow">SHIPMENT SUPPORT</span>
      <h3>Delivery Exceptions</h3>
    
    </div>

    <span className="sn-exception-live">
      <span />
      LIVE OVERVIEW
    </span>
  </div>

  <div className="sn-exception-items">

    {/* NDR */}
    <div className="sn-exception-item sn-ndr-item">
      <div className="sn-exception-indicator">
        <span className="sn-exception-indicator-dot" />
      </div>

      <div className="sn-exception-info">
        <h4>NDR Management</h4>
        <p>Delivery exceptions requiring attention</p>
      </div>

      <div className="sn-exception-count">
        {loadingExceptions ? '...' : ndrCount}
      </div>

      <Link to="/ndr-management" className="sn-exception-action">
        Manage NDR <span>↗</span>
      </Link>
    </div>

    {/* RTO */}
    <div className="sn-exception-item sn-rto-item">
      <div className="sn-exception-indicator">
        <span className="sn-exception-indicator-dot" />
      </div>

      <div className="sn-exception-info">
        <h4>RTO Management</h4>
        <p>Return shipments and their status</p>
      </div>

      <div className="sn-exception-count">
        {loadingExceptions ? '...' : rtoCount}
      </div>

      <Link to="/rto-management" className="sn-exception-action">
        Manage RTO <span>↗</span>
      </Link>
    </div>

  </div>

</section>

{/* CUSTOMER ANALYTICS */}
<section className="sn-customer-analytics">

  <div className="sn-analytics-heading">
    <div>
      <span className="sn-analytics-eyebrow">YOUR PERFORMANCE</span>
      <h2>Shipping & Wallet Analytics</h2>
      <p>Understand your shipment activity and wallet usage.</p>
    </div>

    <span className="sn-live-indicator">
      <span></span> Live dashboard
    </span>
  </div>

  <div className="sn-analytics-grid">

    {/* MONTHLY SHIPMENT ACTIVITY */}
    <div className="sn-analytics-card sn-analytics-wide">
      <div className="sn-chart-heading">
        <div>
          <h3>Shipment Activity</h3>
          <p>Your shipments over the last six months</p>
        </div>
        <span className="sn-chart-icon blue">↗</span>
      </div>

      <div className="sn-chart-container">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={monthlyShipmentData}>
            <defs>
              <linearGradient id="shipmentGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8EDF5" />
            <XAxis dataKey="month" axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
            <Tooltip />
            <Area
              type="monotone"
              dataKey="shipments"
              stroke="#3B82F6"
              strokeWidth={3}
              fill="url(#shipmentGradient)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>

    {/* SHIPMENT STATUS */}
    <div className="sn-analytics-card">
      <div className="sn-chart-heading">
        <div>
          <h3>Shipment Status</h3>
          <p>Current shipment distribution</p>
        </div>
        <span className="sn-chart-icon purple">◉</span>
      </div>

      <div className="sn-chart-container sn-pie-container">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={shipmentStatusData.filter((item) => item.value > 0)}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={85}
              paddingAngle={4}
            >
              {shipmentStatusData
                .filter((item) => item.value > 0)
                .map((item) => (
                  <Cell key={item.name} fill={item.color} />
                ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>

        <div className="sn-pie-center">
          <strong>{totalShipments}</strong>
          <span>Shipments</span>
        </div>
      </div>

      <div className="sn-chart-legend">
        {shipmentStatusData.map((item) => (
          <div key={item.name}>
            <span>
              <i style={{ background: item.color }}></i>
              {item.name}
            </span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
    </div>

    {/* WALLET ACTIVITY */}
    <div className="sn-analytics-card sn-analytics-full">
      <div className="sn-chart-heading">
        <div>
          <h3>Wallet Activity</h3>
          <p>Monthly credits and debits from your transactions</p>
        </div>
        <span className="sn-chart-icon orange">₹</span>
      </div>

      <div className="sn-chart-container">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={walletActivityData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8EDF5" />
            <XAxis dataKey="month" axisLine={false} tickLine={false} />
            <YAxis axisLine={false} tickLine={false} />
            <Tooltip formatter={(value) => `₹${Number(value).toFixed(2)}`} />
            <Bar dataKey="credit" name="Credits" fill="#16A34A" radius={[5, 5, 0, 0]} />
            <Bar dataKey="debit" name="Debits" fill="#F59E0B" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>

  </div>
</section>

     
        <section className="dashboard-panel" id="transactions">
  <div className="panel-heading">
    <div>
      <h2>Recent Transactions</h2>
      <p>Your latest wallet activity.</p>
    </div>
    <a href="/wallet">View All →</a>
  </div>

  {recentTransactions.length > 0 ? (
    <div className="recent-transactions-list">
      {recentTransactions.slice(0, 5).map((transaction) => (
        <div className="recent-transaction-item" key={transaction.id}>
          <div>
            <strong>{transaction.description || 'Wallet Transaction'}</strong>
            <small>
              {new Date(transaction.createdAt).toLocaleString()}
            </small>
          </div>

          <strong className={
            transaction.type === 'CREDIT' ? 'transaction-credit' : 'transaction-debit'
          }>
            {transaction.type === 'CREDIT' ? '+' : '-'}
            ₹{Number(transaction.amount).toFixed(2)}
          </strong>
        </div>
      ))}
    </div>
  ) : (
    <div className="empty-state compact">
      <p>No transactions available yet.</p>
    </div>
  )}
</section>

        <footer className="dashboard-footer">
          © {new Date().getFullYear()} ShipNext. All rights reserved.
        </footer>
      </main>
    </div>
  );
}

export default CustomerDashboard;
