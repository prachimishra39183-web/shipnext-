
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import '../pages/AdminDashboard.css';

function AdminLayout() {
  const [pricingView, setPricingView] = useState('B2C');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className={`sn-admin ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
      <AdminSidebar
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />
<main
  className="sn-admin-main"
  onClick={() => {
    if (mobileMenuOpen) setMobileMenuOpen(false);
  }}
>
        <Outlet
          context={{
            pricingView,
            setPricingView,
            setMobileMenuOpen,
          }}
        />
      </main>
    </div>
  );
}

export default AdminLayout;
