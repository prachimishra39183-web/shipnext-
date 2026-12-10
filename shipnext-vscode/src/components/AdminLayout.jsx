
import { Outlet } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import '../pages/AdminDashboard.css';
function AdminLayout() {
  return (
    <div className="sn-admin">
      <AdminSidebar />

      <main className="sn-admin-main">
        <Outlet />
      </main>
    </div>
  );
}

export default AdminLayout;
