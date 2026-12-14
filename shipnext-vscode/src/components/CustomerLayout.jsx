
import { useState } from 'react';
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
  Truck,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';

function CustomerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
const [businessType, setBusinessType] = useState('B2C');
  const [paymentsOpen, setPaymentsOpen] = useState(
    ['/wallet', '/settlement', '/billing', '/invoices'].includes(
      location.pathname
    )
  );

  const handleLogout = () => {
    sessionStorage.removeItem('shipnextToken');
    sessionStorage.removeItem('shipnextUser');

    navigate('/login', { replace: true });
  };

  const navClass = ({ isActive }) =>
    `sn-customer-nav-link${isActive ? ' active' : ''}`;

  return (
    <div className="dashboard">

      {/* CUSTOMER SIDEBAR */}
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
        <div className="sn-customer-business-selector">
  <span>BUSINESS TYPE</span>

  <div className="sn-customer-business-toggle">
    <button
      type="button"
      className={businessType === 'B2C' ? 'active' : ''}
      onClick={() => setBusinessType('B2C')}
    >
      B2C
    </button>

    <button
      type="button"
      className={businessType === 'B2B' ? 'active' : ''}
      onClick={() => setBusinessType('B2B')}
    >
      B2B
    </button>
  </div>
</div>

        <nav className="sn-customer-sidebar-nav">

          <NavLink
            to="/dashboard"
            end
            className={navClass}
            title="Dashboard"
          >
            <LayoutDashboard size={19} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/analytics"
            className={navClass}
            title="Analytics"
          >
            <ChartNoAxesCombined size={19} />
            <span>Analytics</span>
          </NavLink>

          <NavLink
            to="/shipment-management"
            className={navClass}
            title="Shipments"
          >
            <Truck size={19} />
            <span>Shipments</span>
          </NavLink>

          <NavLink
            to="/shipments"
            className={navClass}
            title="Ship Parcel"
          >
            <Package size={19} />
            <span>Ship Parcel</span>
          </NavLink>

          {/* PAYMENTS */}
          <div className="sn-customer-menu-group">

            <button
              type="button"
              className="sn-customer-menu-toggle"
              onClick={() => setPaymentsOpen(!paymentsOpen)}
              title="Payments"
            >
              <span className="sn-customer-menu-title">
                <WalletCards size={19} />
                <span>Payments</span>
              </span>

              <ChevronDown
                size={17}
                className={paymentsOpen ? 'rotated' : ''}
              />
            </button>

            {paymentsOpen && (
              <div className="sn-customer-submenu">

                <NavLink to="/settlement">
                  Settlement
                </NavLink>

                <NavLink to="/wallet">
                  Wallet
                </NavLink>

                <NavLink to="/billing">
                  <FileText size={17} />
                  Billing
                </NavLink>

              </div>
            )}

          </div>

          <NavLink
            to="/cod-remittance"
            className={navClass}
            title="COD Remittance"
          >
            <WalletCards size={19} />
            <span>COD Remittance</span>
          </NavLink>

          <NavLink
            to="/support"
            className={navClass}
            title="Support Tickets"
          >
            <Headset size={19} />
            <span>Support Tickets</span>
          </NavLink>

          <NavLink
            to="/profile"
            className={navClass}
            title="My Profile"
          >
            <UserRound size={19} />
            <span>My Profile</span>
          </NavLink>

          <NavLink
            to="/settings"
            className={navClass}
            title="Settings"
          >
            <Settings size={19} />
            <span>Settings</span>
          </NavLink>

        </nav>

        <div className="sn-customer-sidebar-bottom">
          <Link to="/" title="Back to Website">
            <ArrowLeft size={17} />
            Back to Website
          </Link>
        </div>

        <button
          className="sn-customer-logout-btn"
          onClick={handleLogout}
          title="Logout"
        >
          <LogOut size={18} />
          Logout
        </button>

      </aside>

      {/* EVERY CUSTOMER MODULE RENDERS HERE */}
      <Outlet context={{ businessType, setBusinessType }} />

    </div>
  );
}

export default CustomerLayout;
