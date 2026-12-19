
import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import '../pages/AdminDashboard.css';

function AdminLayout() {
  const [pricingView, setPricingView] = useState('B2C');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    // Automatically signal Admin modules every 5 seconds.
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setRefreshKey((previous) => previous + 1);
      }
    }, 5000);

    // Refresh immediately when returning to the browser tab.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setRefreshKey((previous) => previous + 1);
      }
    };

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      clearInterval(interval);
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, []);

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
            refreshKey,
          }}
        />
      </main>
    </div>
  );
}

export default AdminLayout;
