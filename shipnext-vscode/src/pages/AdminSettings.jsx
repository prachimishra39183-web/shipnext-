
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Receipt,
  Wallet,
  Truck,
  ShieldCheck,
  ChevronRight,
  Settings as SettingsIcon,
  ArrowLeft,
  Package,
  Users,
  Headphones,
  FileBarChart,
  ClipboardList,
  BadgeCheck,
  MapPin,
} from 'lucide-react';

import './AdminSettings.css';

const settingSections = [
  {
    title: 'FINANCE MANAGEMENT',
    description: 'Manage wallet operations and COD settlements.',
    items: [
      {
        title: 'Wallet Management',
        description: 'View wallet balances and customer transactions.',
        icon: Wallet,
        path: '/admin/wallet',
      },
      {
        title: 'COD Remittance',
        description: 'Track COD collections, remittances and settlements.',
        icon: Receipt,
        path: '/admin/cod-remittance',
      },
    ],
  },
  {
    title: 'COURIER & SERVICEABILITY',
    description: 'Manage courier serviceability and PIN code restrictions.',
    items: [
      {
        title: 'Pincode Blockage',
        description: 'Block or unblock PIN codes for individual couriers.',
        icon: MapPin,
        path: '/admin/pincode-blockage',
      },
      {
        title: 'Pincode Serviceability',
        description: 'View courier serviceability across pickup and delivery PINs.',
        icon: ShieldCheck,
        path: '/admin/serviceability',
      },
    ],
  },
  {
    title: 'SHIPMENT MANAGEMENT',
    description: 'Manage bookings and shipment operations.',
    items: [
      {
        title: 'Shipments',
        description: 'View and manage shipment records.',
        icon: Package,
        path: '/admin/shipments',
      },
      {
        title: 'Bookings',
        description: 'Review and manage shipment bookings.',
        icon: ClipboardList,
        path: '/admin/bookings',
      },
      {
        title: 'Rate Approvals',
        description: 'Review and manage customer rate approvals.',
        icon: BadgeCheck,
        path: '/admin/rate-approvals',
      },
    ],
  },
  {
    title: 'CUSTOMER & BUSINESS MANAGEMENT',
    description: 'Manage customer accounts and customer-related operations.',
    items: [
      {
        title: 'Customer Management',
        description: 'View and manage registered customers.',
        icon: Users,
        path: '/admin/customers',
      },
      {
        title: 'Support Management',
        description: 'Manage customer support tickets and queries.',
        icon: Headphones,
        path: '/admin/support',
      },
    ],
  },
  {
    title: 'REPORTS & ANALYTICS',
    description: 'Monitor business performance and operational activity.',
    items: [
      {
        title: 'Reports & Analytics',
        description: 'View business reports and operational analytics.',
        icon: FileBarChart,
        path: '/admin/reports',
      },
    ],
  },
];

export default function AdminSettings() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const filteredSections = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    return settingSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) =>
          `${item.title} ${item.description} ${section.title}`
            .toLowerCase()
            .includes(keyword)
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [search]);

  return (
    <div className="sn-admin-settings-page">
      <header className="sn-settings-header">
        <Link to="/admin" className="sn-settings-back">
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <div className="sn-settings-header-content">
          <span>SHIPNEXT ADMINISTRATION</span>
          <h1>Settings</h1>
          
        </div>

        <div className="sn-settings-header-icon">
          <SettingsIcon size={27} />
        </div>
      </header>

      <div className="sn-settings-search-wrapper">
        <Search size={19} />

        <input
          type="text"
          placeholder="Search settings and management modules..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {search && (
          <button
            onClick={() => setSearch('')}
            type="button"
          >
            Clear
          </button>
        )}
      </div>

      <main className="sn-settings-content">
        {filteredSections.length === 0 ? (
          <div className="sn-settings-no-results">
            <Search size={35} />
            <h3>No settings found</h3>
            <p>Try searching with a different keyword.</p>
          </div>
        ) : (
          filteredSections.map((section) => (
            <section
              className="sn-settings-section"
              key={section.title}
            >
              <div className="sn-settings-section-heading">
                <h2>{section.title}</h2>
                <p>{section.description}</p>
              </div>

              <div className="sn-settings-grid">
                {section.items.map((item) => {
                  const Icon = item.icon;

                  return (
                    <button
                      type="button"
                      className="sn-settings-item"
                      key={item.title}
                      onClick={() => navigate(item.path)}
                    >
                      <div className="sn-settings-item-icon">
                        <Icon size={21} />
                      </div>

                      <div className="sn-settings-item-content">
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>

                      <ChevronRight
                        className="sn-settings-chevron"
                        size={19}
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>
    </div>
  );
}
