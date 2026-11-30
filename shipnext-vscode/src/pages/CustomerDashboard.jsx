import {
  LayoutDashboard,
  Package,
  WalletCards,
  Headset,
  UserRound,
  Settings,
  FileText,
  ChevronDown,
  ArrowLeft,
  LogOut,
  CreditCard
} from 'lucide-react';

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
  [
    'PICKED_UP',
    'IN_TRANSIT',
    'OUT_FOR_DELIVERY',
    'SHIPPED',
  ].includes(shipment.status?.toUpperCase())
).length;

const deliveredShipments = myShipments.filter(
  (shipment) => shipment.status?.toUpperCase() === 'DELIVERED'
).length;
  return (
    <div className="dashboard">
     <aside className="sn-customer-sidebar">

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

    <Link to="/shipments" className="sn-customer-nav-link">
      <Package size={19} />
      <span>My Shipments</span>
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

  <details className="customer-child-dropdown">
    <summary>
      <span> Child Accounts</span>
      <ChevronDown size={17} className="child-chevron" />
    </summary>

    <div className="customer-child-menu">
      <Link to="/child-accounts">
        <span>◈</span> Manage Child Accounts
      </Link>
        
      <Link to="/child-accounts">
        <span>＋</span> Add New Child Account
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

  <Link to="/shipments" className="stat-card stat-card-link">
    <span>Total Shipments</span>
    <strong>
      {loadingDashboardData ? '...' : totalShipments}
    </strong>
    <small>All your bookings</small>
    <span className="stat-card-action">View Shipments →</span>
  </Link>

  <Link to="/shipments" className="stat-card stat-card-link">
    <span>In Transit</span>
    <strong>
      {loadingDashboardData ? '...' : inTransitShipments}
    </strong>
    <small>Currently on the way</small>
    <span className="stat-card-action">Track Shipments →</span>
  </Link>

  <Link to="/shipments" className="stat-card stat-card-link">
    <span>Delivered</span>
    <strong>
      {loadingDashboardData ? '...' : deliveredShipments}
    </strong>
    <small>Successfully delivered</small>
    <span className="stat-card-action">View Delivered →</span>
  </Link>

  <Link to="/wallet" className="stat-card stat-card-link" id="wallet">
    <span>Wallet Balance</span>
    <strong>
      {loadingDashboardData
        ? '...'
        : `₹${walletBalance.toFixed(2)}`}
    </strong>
    <small>Available balance</small>
    <span className="stat-card-action">Recharge Wallet →</span>
  </Link>

</section>
{/* NDR & RTO MANAGEMENT CARDS */}
<section className="dashboard-stats sn-exception-stats">

  <Link to="/ndr-management" className="stat-card stat-card-link">
    <span>NDR Management</span>
    <strong>{loadingExceptions ? '...' : ndrCount}</strong>
    <small>Delivery exceptions requiring attention</small>
    <span className="stat-card-action">Manage NDR →</span>
  </Link>

  <Link to="/rto-management" className="stat-card stat-card-link">
    <span>RTO Management</span>
    <strong>{loadingExceptions ? '...' : rtoCount}</strong>
    <small>Return shipments and their status</small>
    <span className="stat-card-action">Manage RTO →</span>
  </Link>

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
