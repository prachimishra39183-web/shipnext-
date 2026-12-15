import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Truck,
  Plane,
  Route,
  MapPin,
  Bell,
  RotateCcw,
  Bot,
  MapPinned,
  Calculator,
  Network,
  ClipboardList,
  WalletCards,
  LayoutDashboard,
  Headset,
  BrainCircuit,
} from 'lucide-react';

const productGroups = [
  {
    title: 'SHIPPING SERVICES',
    items: [
      { icon: Package, name: 'Domestic Shipping', desc: 'Reliable nationwide parcel delivery', path: '/products/domestic-shipping' },
      { icon: Truck, name: 'Cargo & Bulk Shipping', desc: 'Shipping solutions for large consignments', path: '/products/cargo-shipping' },
      { icon: Plane, name: 'Express Air Shipping', desc: 'Faster delivery through air networks', path: '/products/express-air' },
      { icon: Route, name: 'Surface Shipping', desc: 'Economical road-based shipping', path: '/products/surface-shipping' },
    ],
  },
  {
    title: 'TRACKING & DELIVERY',
    items: [
      { icon: MapPin, name: 'Shipment Tracking', desc: 'Track shipments with ShipNext', path: '/products/tracking' },
      { icon: Bell, name: 'Delivery Notifications', desc: 'Stay updated on shipment progress', path: '/products/notifications' },
      { icon: RotateCcw, name: 'Returns & RTO', desc: 'Manage return-to-origin shipments', path: '/products/returns-rto' },
      { icon: Bot, name: 'NDR Management', desc: 'Manage delivery exceptions efficiently', path: '/products/ndr-management' },
    ],
  },
];

const platformGroups = [
  {
    title: 'SHIPPING MANAGEMENT',
    items: [
      { icon: MapPinned, name: 'PIN Serviceability', desc: 'Check pickup and delivery coverage', path: '/platform/serviceability' },
      { icon: Calculator, name: 'Rate Calculator', desc: 'Explore shipping charges by mode', path: '/platform/rate-calculator' },
      { icon: Network, name: 'Multi-Courier Allocation', desc: 'Manage internal courier allocation', path: '/platform/courier-allocation' },
      { icon: ClipboardList, name: 'Shipment Management', desc: 'Manage bookings and shipments', path: '/platform/shipment-management' },
    ],
  },
  {
    title: 'BUSINESS OPERATIONS',
    items: [
      { icon: WalletCards, name: 'Wallet & Billing', desc: 'Manage wallet and transactions', path: '/platform/wallet-billing' },
      { icon: LayoutDashboard, name: 'Admin Dashboard', desc: 'Monitor shipping operations', path: '/platform/admin-dashboard' },
      { icon: Headset, name: 'Customer Support', desc: 'Manage customer queries and tickets', path: '/platform/customer-support' },
      { icon: BrainCircuit, name: 'AI Engine', desc: 'Explore AI-powered shipping solutions', path: '/platform/ai-engine' },
    ],
  },
];

function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState(null);

const closeMenu = () => {
  setActiveMenu(null);
  setMobileMenuOpen(false);
};

  const renderGroups = (groups) => (
    <div className="mega-menu-grid">
      {groups.map((group) => (
        <div className="mega-menu-column" key={group.title}>
          <h4>{group.title}</h4>

          {group.items.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                to={item.path}
                className="mega-menu-item"
                key={item.path}
                onClick={closeMenu}
              >
                <span className="mega-menu-icon">
                  <Icon size={21} strokeWidth={1.8} />
                </span>

                <span className="mega-menu-text">
                  <strong>{item.name}</strong>
                  <small>{item.desc}</small>
                </span>
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

 
return (
  <header className="navbar" onMouseLeave={closeMenu}>
    {/* LOGO */}
    <Link to="/" className="logo" onClick={closeMenu}>
      <img
        src="/logo.jpeg"
        alt="ShipNext Logo"
        className="logo-image"
      />
    </Link>

    {/* DESKTOP + MOBILE NAVIGATION */}
    <nav className={`main-navigation ${mobileMenuOpen ? 'mobile-open' : ''}`}>

      <button
        type="button"
        className={`nav-menu-trigger ${activeMenu === 'products' ? 'active' : ''}`}
        aria-expanded={activeMenu === 'products'}
        onClick={() =>
          setActiveMenu(activeMenu === 'products' ? null : 'products')
        }
        onMouseEnter={() => {
          if (window.innerWidth > 768) setActiveMenu('products');
        }}
      >
        Products <span className="nav-chevron"></span>
      </button>

      <button
        type="button"
        className={`nav-menu-trigger ${activeMenu === 'platform' ? 'active' : ''}`}
        aria-expanded={activeMenu === 'platform'}
        onClick={() =>
          setActiveMenu(activeMenu === 'platform' ? null : 'platform')
        }
        onMouseEnter={() => {
          if (window.innerWidth > 768) setActiveMenu('platform');
        }}
      >
        Platform <span className="nav-chevron"></span>
      </button>

      <Link to="/track" className="nav-simple-link" onClick={closeMenu}>
        Track Order
      </Link>

      <Link to="/enquiry" className="nav-simple-link" onClick={closeMenu}>
        Enquire Now
      </Link>

      <Link
        to="/#rate-calculator"
        className="nav-simple-link"
        onClick={closeMenu}
      >
        Rate Calculator
      </Link>

      {/* MOBILE LOGIN */}
      <Link to="/login" className="mobile-login-link" onClick={closeMenu}>
        Login
      </Link>
    </nav>

    {/* DESKTOP LOGIN */}
    <div className="nav-actions">
      <Link to="/login" className="login-link" onClick={closeMenu}>
        Login
      </Link>
    </div>

    {/* MOBILE HAMBURGER */}
    <button
      type="button"
      className="mobile-menu-toggle"
      aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'}
      aria-expanded={mobileMenuOpen}
      onClick={() => {
        setMobileMenuOpen((prev) => !prev);
        setActiveMenu(null);
      }}
    >
      {mobileMenuOpen ? '✕' : '☰'}
    </button>
  </header>
);

}

export default Navbar;

