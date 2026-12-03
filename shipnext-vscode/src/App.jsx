
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';

// UNIVERSAL LOADER
import ShipNextLoader from './components/ShipNextLoader.jsx';

// PROTECTED ROUTE COMPONENTS
import CustomerProfileGuard from './components/CustomerProfileGuard.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AdminLayout from './components/AdminLayout.jsx';
import ShipNextChatbot from './components/ShipNextChatbot';

// PUBLIC PAGES
const Home = lazy(() => import('./pages/Home.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const Enquiry = lazy(() => import('./pages/Enquiry.jsx'));
const TrackShipment = lazy(() => import('./pages/TrackShipment.jsx'));
const ProductPage = lazy(() => import('./pages/ProductPage.jsx'));
const PlatformPage = lazy(() => import('./pages/PlatformPage.jsx'));

// CUSTOMER PAGES
const CustomerDashboard = lazy(() => import('./pages/CustomerDashboard.jsx'));
const BookShipment = lazy(() => import('./pages/BookShipment.jsx'));
const BulkBooking = lazy(() => import('./pages/BulkBooking.jsx'));
const ShippingCharges = lazy(() => import('./pages/ShippingCharges.jsx'));
const Wallet = lazy(() => import('./pages/Wallet.jsx'));
const MyShipments = lazy(() => import('./pages/MyShipments.jsx'));
const MyProfile = lazy(() => import('./pages/MyProfile.jsx'));
const Support = lazy(() => import('./pages/Support.jsx'));
const Settlement = lazy(() => import('./pages/Settlement'));
const CustomerChildAccounts = lazy(() => import('./pages/CustomerChildAccounts.jsx'));
const CustomerCodRemittance = lazy(() => import('./pages/CustomerCodRemittance.jsx'));
const CustomerSettings = lazy(() => import('./pages/CustomerSettings.jsx'));
const CustomerInvoices = lazy(() => import('./pages/CustomerInvoices.jsx'));
const CustomerRefunds = lazy(() => import('./pages/CustomerRefunds.jsx'));
const NdrManagement = lazy(() => import('./components/NdrManagement'));
const RtoManagement = lazy(() => import('./components/RtoManagement'));

// ADMIN PAGES
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const AdminCustomers = lazy(() => import('./pages/AdminCustomers.jsx'));
const AdminShipments = lazy(() => import('./pages/AdminShipments.jsx'));
const AdminBookings = lazy(() => import('./pages/AdminBookings.jsx'));
const AdminWallet = lazy(() => import('./pages/AdminWallet.jsx'));
const AdminRazorpaySettlements = lazy(() => import('./pages/AdminRazorpaySettlements.jsx'));
const AdminEnquiries = lazy(() => import('./pages/AdminEnquiries.jsx'));
const AdminSupport = lazy(() => import('./pages/AdminSupport.jsx'));
const AdminServiceability = lazy(() => import('./pages/AdminServiceability.jsx'));
const AdminReports = lazy(() => import('./pages/AdminReports'));
const AdminChildAccounts = lazy(() => import('./pages/AdminChildAccounts.jsx'));
const AdminPincodeBlockage = lazy(() => import('./pages/AdminPincodeBlockage.jsx'));
const AdminCodRemittance = lazy(() => import('./pages/AdminCodRemittance.jsx'));
const AdminPincodeRates = lazy(() => import('./pages/AdminPincodeRates.jsx'));
const AdminRateApprovals = lazy(() => import('./pages/AdminRateApprovals.jsx'));
const AdminCustomerAnalytics = lazy(() => import('./pages/AdminCustomerAnalytics.jsx'));
const AdminCustomerHistory = lazy(() => import('./pages/AdminCustomerHistory'));
const AdminRefunds = lazy(() => import('./pages/AdminRefunds.jsx'));
const AdminCustomerDetails = lazy(() => import('./pages/AdminCustomerDetails'));
const AdminSettings = lazy(() => import('./pages/AdminSettings.jsx'));
const AdminRateMaster = lazy(() => import('./pages/AdminRateMaster.jsx'));
const AdminStaffManagement = lazy(() => import('./pages/AdminStaffManagement'));

function App() {
  return (
    <BrowserRouter>
      <div className="website-background">

        <img
          className="website-bg-video"
          src="/bg.png"
          alt=""
        />

        <div className="website-bg-overlay"></div>

        <div className="website-content">

          <Suspense fallback={<ShipNextLoader />}>
            <Routes>

              {/* PUBLIC PAGES */}
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/enquiry" element={<Enquiry />} />
              <Route path="/track" element={<TrackShipment />} />
              <Route path="/track/:trackingId" element={<TrackShipment />} />
              <Route path="/products/:slug" element={<ProductPage />} />
              <Route path="/platform/:slug" element={<PlatformPage />} />

              {/* CUSTOMER PROTECTED PAGES */}
              <Route element={<ProtectedRoute allowedRole="CUSTOMER" />}>

                {/* Profile accessible before completion */}
                <Route path="/profile" element={<MyProfile />} />

                {/* Other customer pages require completed profile */}
                <Route element={<CustomerProfileGuard />}>

                  <Route path="/dashboard" element={<CustomerDashboard />} />
                  <Route path="/book-shipment" element={<BookShipment />} />
                  <Route path="/bulk-booking" element={<BulkBooking />} />
                  <Route path="/shipping-charges" element={<ShippingCharges />} />
                  <Route path="/shipping-charges/:draftId" element={<ShippingCharges />} />
                  <Route path="/wallet" element={<Wallet />} />
                  <Route path="/settlement" element={<Settlement />} />
                  <Route path="/shipments" element={<MyShipments />} />
                  <Route path="/support" element={<Support />} />
                  <Route path="/billing" element={<CustomerInvoices />} />
                  <Route path="/refunds" element={<CustomerRefunds />} />
                  <Route path="/child-accounts" element={<CustomerChildAccounts />} />
                  <Route path="/ndr-management" element={<NdrManagement />} />
                  <Route path="/rto-management" element={<RtoManagement />} />
                  <Route path="/cod-remittance" element={<CustomerCodRemittance />} />
                  <Route path="/settings" element={<CustomerSettings />} />
                  <Route path="/invoices" element={<CustomerInvoices />} />

                </Route>
              </Route>

              {/* ADMIN PROTECTED PAGES */}
              <Route element={<ProtectedRoute allowedRole="ADMIN" />}>

                <Route element={<AdminLayout />}>

                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/admin/settings" element={<AdminSettings />} />
                  <Route
                    path="/admin/customer-details/:customerId"
                    element={<AdminCustomerDetails />}
                  />
                  <Route
                    path="/admin/staff-management"
                    element={<AdminStaffManagement />}
                  />
                  <Route
                    path="/admin/rate-master"
                    element={<AdminRateMaster />}
                  />
                  <Route path="/admin/customers" element={<AdminCustomers />} />
                  <Route path="/admin/shipments" element={<AdminShipments />} />
                  <Route path="/admin/bookings" element={<AdminBookings />} />
                  <Route
                    path="/admin/rate-approvals"
                    element={<AdminRateApprovals />}
                  />
                  <Route path="/admin/wallet" element={<AdminWallet />} />
                  <Route
  path="/admin/razorpay-settlements"
  element={<AdminRazorpaySettlements />}
/>
                  <Route path="/admin/enquiries" element={<AdminEnquiries />} />
                  <Route path="/admin/support" element={<AdminSupport />} />
                  <Route path="/admin/serviceability" element={<AdminServiceability />} />
                  <Route path="/admin/reports" element={<AdminReports />} />
                  <Route path="/admin/child-accounts" element={<AdminChildAccounts />} />
                  <Route
                    path="/admin/pincode-blockage"
                    element={<AdminPincodeBlockage />}
                  />

                </Route>

                <Route
                  path="/admin/cod-remittance"
                  element={<AdminCodRemittance />}
                />
                <Route
                  path="/admin/customer-analytics"
                  element={<AdminCustomerAnalytics />}
                />
                <Route
                  path="/admin/customer-history"
                  element={<AdminCustomerHistory />}
                />
                <Route
                  path="/admin/pincode-rates"
                  element={<AdminPincodeRates />}
                />
                <Route path="/admin/refunds" element={<AdminRefunds />} />

              </Route>

            </Routes>
          </Suspense>

          <ShipNextChatbot />

        </div>
      </div>
    </BrowserRouter>
  );
}

export default App;
