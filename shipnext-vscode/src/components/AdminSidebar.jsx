

import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';


import {
  ChevronRight,
  Users,
  Package,
  Wallet,
  MessageSquare,
  Headset,
  Building2,
  Globe,
  LogOut,
  ArrowUpRight,
  ShieldCheck,
  MapPin,
  Settings,
  IndianRupee,
  FileBarChart,
   ReceiptText
} from 'lucide-react';

const navigation = [
  {
    title: '',
    items: [
      {
        label: 'Reports',
        icon: FileBarChart,
        children: [
          {
            label: 'Staff Report',
            path: '/admin/staff-management',
          },
          {
            label: 'Report Analytics',
            path: '/admin/reports',
          },
        ],
      },
      { label: 'Customers', path: '/admin/customers', icon: Users },
      { label: 'Shipments', path: '/admin/shipments', icon: Package },
      { label: 'Rate Master', path: '/admin/rate-master', icon: IndianRupee },
      { label: 'Child Accounts', path: '/admin/child-accounts', icon: Building2 },
      { label: 'Wallet Management', path: '/admin/wallet', icon: Wallet },
      { label: 'Billing & Invoices', path: '/admin/billing', icon: ReceiptText },
      {
        label: 'Razorpay Settlements',
        path: '/admin/razorpay-settlements',
        icon: IndianRupee,
      },
      { label: 'Enquiries', path: '/admin/enquiries', icon: MessageSquare },
      { label: 'Support Tickets', path: '/admin/support', icon: Headset },
      { label: 'PIN Code Blockage', path: '/admin/pincode-blockage', icon: MapPin },
      { label: 'COD Remittance', path: '/admin/cod-remittance', icon: IndianRupee },
      { label: 'Settings', path: '/admin/settings', icon: Settings },
    ],
  },
];

function AdminSidebar({ mobileMenuOpen = false, setMobileMenuOpen = () => {} }) {
  const [reportsOpen, setReportsOpen] = useState(false);
  const location = useLocation();

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    closeMobileMenu();
  }, [location.pathname]);

  return (
    <>
      {mobileMenuOpen && (
        <div
          className="sn-admin-sidebar-overlay"
          onClick={closeMobileMenu}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sn-admin-sidebar sn-admin-collapsible ${
          mobileMenuOpen ? 'mobile-open' : ''
        }`}
      >
        <button
          type="button"
          className="sn-admin-mobile-close"
          onClick={closeMobileMenu}
          aria-label="Close navigation menu"
        >
          ×
        </button>

        <div className="sn-admin-hover-arrow">
          <ChevronRight size={16} />
        </div>

        <div className="sn-admin-brand">
          <img src="/logo.jpeg" alt="ShipNext" />
          <div />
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

                if (item.children) {
                  const isReportsActive = item.children.some(
                    (child) => location.pathname === child.path
                  );

                  return (
                    <div className="sn-admin-dropdown" key={item.label}>
                      <button
                        type="button"
                        className={`sn-admin-nav-link sn-admin-dropdown-btn ${
                          reportsOpen || isReportsActive ? 'active' : ''
                        }`}
                        onClick={() => setReportsOpen((prev) => !prev)}
                        aria-expanded={reportsOpen}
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
                            <NavLink
                              key={child.path}
                              to={child.path}
                              onClick={closeMobileMenu}
                              className={({ isActive }) =>
                                `sn-admin-submenu-link ${
                                  isActive ? 'active' : ''
                                }`
                              }
                            >
                              {child.label}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={closeMobileMenu}
                    className={({ isActive }) =>
                      `sn-admin-nav-link ${isActive ? 'active' : ''}`
                    }
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sn-admin-sidebar-bottom">
          <Link to="/" className="sn-admin-bottom-link" onClick={closeMobileMenu}>
            <Globe size={17} />
            <span>View Website</span>
            <ArrowUpRight size={14} className="sn-admin-external-icon" />
          </Link>
             <button
  type="button"
  className="sn-admin-bottom-link sn-admin-logout"
  onClick={() => {
    localStorage.removeItem('shipnextToken');
    localStorage.removeItem('shipnextUser');
    localStorage.removeItem('shipnextDraftId');

    sessionStorage.clear();

    closeMobileMenu();
    window.location.replace('/login');
  }}
>
  <LogOut size={17} />
  <span>Logout</span>
</button>

          <p className="sn-admin-version">
            SHIPNEXT ADMIN • CONTROL CENTRE
          </p>
        </div>
      </aside>
    </>
  );
}


export default AdminSidebar;
