
import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import '../pages/AdminDashboard.css';

function AdminLayout() {
  const [pricingView, setPricingView] = useState('B2C');

  return (
    <div className="sn-admin">
      <AdminSidebar />

      <main className="sn-admin-main">
        <Outlet
          context={{
            pricingView,
            setPricingView,
          }}
        />
      </main>
    </div>
  );
}

export default AdminLayout;
