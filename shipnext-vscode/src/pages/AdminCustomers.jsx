
import { useEffect, useMemo, useState } from 'react';
import {
  Link,
  useNavigate,
  useOutletContext
} from 'react-router-dom';
import { ArrowLeft, Users } from 'lucide-react';
import API_URL from '../config/api';
import './AdminCustomers.css';

function AdminCustomers() {
  const [updatingCustomerId, setUpdatingCustomerId] = useState(null);
  const navigate = useNavigate();
  const { pricingView } = useOutletContext();
const [allShipments, setAllShipments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [documentError, setDocumentError] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
const [rejectionReason, setRejectionReason] = useState('');
const [reviewError, setReviewError] = useState('');
const [customerSearch, setCustomerSearch] = useState('');
const [customerSearchFocused, setCustomerSearchFocused] = useState(false);
const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
const [customerResults, setCustomerResults] = useState([]);
const [selectedCustomer, setSelectedCustomer] = useState(null);

// CUSTOMER SEARCH — SAME AS ADMIN DASHBOARD
useEffect(() => {
  if (!customerSearchFocused) return;

  const searchCustomers = async () => {
    try {
      setCustomerSearchLoading(true);

      const token = sessionStorage.getItem('shipnextToken');
      const query = customerSearch.trim();

      const response = await fetch(
        `${API_URL}/api/shipments/admin/customer-suggestions?q=${encodeURIComponent(query)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Customer search failed');
      }

      setCustomerResults(data.results || []);
    } catch (error) {
      console.error('Customer search error:', error);
      setCustomerResults([]);
    } finally {
      setCustomerSearchLoading(false);
    }
  };

  const timer = setTimeout(searchCustomers, 250);

  return () => clearTimeout(timer);
}, [customerSearch, customerSearchFocused]);

 
useEffect(() => {
  const fetchCustomers = async () => {
    try {
      const token = sessionStorage.getItem('shipnextToken');
      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const [customersRes, shipmentsRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/customers`, { headers }),
        fetch(`${API_URL}/api/admin/shipments`, { headers }),
      ]);

      const [customersData, shipmentsData] = await Promise.all([
        customersRes.json(),
        shipmentsRes.json(),
      ]);

      if (!customersRes.ok || !shipmentsRes.ok) {
        throw new Error('Unable to load customer or shipment records.');
      }

      const customerRecords = Array.isArray(customersData)
        ? customersData
        : customersData.customers || customersData.data || [];

      const shipmentRecords = Array.isArray(shipmentsData)
        ? shipmentsData
        : shipmentsData.shipments || shipmentsData.data || [];

      setCustomers(customerRecords);
      setAllShipments(shipmentRecords);
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  fetchCustomers();
}, []);


  useEffect(() => {
    return () => {
      if (selectedDocument?.url) {
        URL.revokeObjectURL(selectedDocument.url);
      }
    };
  }, [selectedDocument?.url]);
const b2cCustomerIds = useMemo(() => {
  return new Set(
    allShipments
      .filter((shipment) => {
        const delhiveryType = String(
          shipment.delhiveryAccountType || ''
        ).trim().toUpperCase();

        const ekartType = String(
          shipment.ekartAccountType || ''
        ).trim().toUpperCase();

        const courier = String(
          shipment.courierPartner || ''
        ).trim().toUpperCase();

        return !(
          delhiveryType === 'B2B' ||
          ekartType === 'B2B' ||
          courier === 'SHIPPINGXPRESS'
        );
      })
      .map((shipment) => shipment.customerId)
      .filter(Boolean)
  );
}, [allShipments]);

const activeCustomers = useMemo(() => {
  if (pricingView !== 'B2C') return [];

  return customers.filter((customer) =>
    b2cCustomerIds.has(customer.id)
  );
}, [customers, b2cCustomerIds, pricingView]);

const filteredCustomers = useMemo(() => {
  const query = search.trim().toLowerCase();

  if (!query) return activeCustomers;

  return activeCustomers.filter((customer) =>
    (customer.name || '').toLowerCase().includes(query) ||
    (customer.email || '').toLowerCase().includes(query) ||
    (customer.phone || '').toLowerCase().includes(query)
  );
}, [activeCustomers, search]);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2
    }).format(Number(amount || 0));

  const viewKycDocument = async (customer, documentType) => {
    setDocumentLoading(true);
    setDocumentError('');

    try {
      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
        `${API_URL}/api/admin/customers/${customer.id}/documents/${documentType}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        let message = 'Unable to load document.';
        try {
          const data = await response.json();
          message = data.message || message;
        } catch {
          // Keep the fallback message if the response is not JSON.
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const documentUrl = URL.createObjectURL(blob);

      const document = customer.customerDocuments?.find(
  (doc) => doc.documentType === documentType
);

setSelectedDocument({
  url: documentUrl,
  name: customer.name,
  customerId: customer.id,
  type: documentType,
  status: document?.verificationStatus || 'PENDING',
});
setRejectionReason('');
setReviewError('');
    } catch (err) {
      setDocumentError(err.message || 'Unable to load document.');
    } finally {
      setDocumentLoading(false);
    }
  };

const handleKycReview = async (action) => {
  if (!selectedDocument || reviewLoading) return;

  if (action === 'REJECT' && !rejectionReason.trim()) {
    setReviewError('Please enter a rejection reason.');
    return;
  }

  if (
    action === 'APPROVE' &&
    !window.confirm('Are you sure you want to approve this KYC document?')
  ) {
    return;
  }

  try {
    setReviewLoading(true);
    setReviewError('');

    const token = sessionStorage.getItem('shipnextToken');

    const response = await fetch(
      `${API_URL}/api/admin/customers/${selectedDocument.customerId}/documents/${selectedDocument.type}/review`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          rejectionReason: action === 'REJECT'
            ? rejectionReason.trim()
            : null,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Unable to review KYC document.');
    }

    const updatedDocument = data.document;

    setCustomers((previous) =>
      previous.map((customer) =>
        customer.id === selectedDocument.customerId
          ? {
              ...customer,
              customerDocuments: customer.customerDocuments.map((doc) =>
                doc.documentType === selectedDocument.type
                  ? { ...doc, ...updatedDocument }
                  : doc
              ),
            }
          : customer
      )
    );

    setSelectedDocument((previous) => ({
      ...previous,
      status: updatedDocument.verificationStatus,
    }));

    setRejectionReason('');
    alert(data.message || 'KYC review completed successfully.');
  } catch (err) {
    setReviewError(err.message || 'Unable to review document.');
  } finally {
    setReviewLoading(false);
  }
};

const handleAccountControl = async (customer, selectedAction) => {
  if (!selectedAction) return;

  const [action, duration] = selectedAction.split(':');

  const actionLabels = {
    ACTIVATE: 'activate',
    DEACTIVATE: 'permanently deactivate',
    TEMPORARY_DEACTIVATE: 'temporarily deactivate'
  };

  const durationLabels = {
    24: '24 hours',
    168: '7 days',
    720: '30 days'
  };

  const confirmation = window.confirm(
    `Are you sure you want to ${actionLabels[action]} ${customer.name}?` +
    (duration ? ` Duration: ${durationLabels[duration]}.` : '')
  );

  if (!confirmation) return;

  try {
    setUpdatingCustomerId(customer.id);

    const token = sessionStorage.getItem('shipnextToken');

    const response = await fetch(
      `${API_URL}/api/admin/customers/${customer.id}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          action,
          ...(duration ? { durationHours: Number(duration) } : {})
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Unable to update account.');
    }

    setCustomers((previous) =>
      previous.map((item) =>
        item.id === customer.id
          ? { ...item, ...data.customer }
          : item
      )
    );

    alert(data.message || 'Customer account updated successfully.');
  } catch (err) {
    alert(err.message || 'Unable to update customer account.');
  } finally {
    setUpdatingCustomerId(null);
  }
};
  const closeDocumentViewer = () => {
    setSelectedDocument(null);
  };

  const documentTypes = [
    { type: 'AADHAAR', label: 'Aadhaar' },
    { type: 'PAN', label: 'PAN' },
    { type: 'CANCELLED_CHEQUE', label: 'Cancelled Cheque' }
  ];

const totalActive = activeCustomers.filter(
  (customer) => customer.isActive
).length;

const totalInactive = activeCustomers.length - totalActive;

  return (
    <div className="admin-layout sn-customers-page">
     
      

      <main className="admin-main sn-customers-main">
        <header className="sn-customers-heading">

  <div className="sn-customers-heading-top">
    <button
      type="button"
      className="sn-back-dashboard"
      onClick={() => navigate('/admin')}
    >
      <ArrowLeft size={16} />
      <span>Dashboard</span>
    </button>

    <div className="sn-customer-heading-tag">
      <span className="sn-heading-live-dot"></span>
      CUSTOMER DATABASE
    </div>
  </div>

  <div className="sn-customers-title">
    

    <div>
      
      <h1>Customer Management</h1>

   
    </div>
  </div>

  <div className="sn-customers-heading-bottom">
    <span></span>
    <span className="sn-heading-separator">/</span>
    <strong></strong>
  </div>

</header>
        <div className="sn-customers-content">
          <section className="sn-customer-overview">
            <div className="sn-customer-overview-copy">
              <span className="sn-eyebrow">CUSTOMER OVERVIEW</span>
              <h2>Registered customers</h2>
              <p>Monitor customer accounts, contact details and verification records.</p>
            </div>

            <div className="sn-customer-metrics">
              <div className="sn-customer-metric">
                <span>Total customers</span>
                <strong>{customers.length}</strong>
              </div>
              <div className="sn-customer-metric">
                <span>Active accounts</span>
                <strong>{totalActive}</strong>
              </div>
              <div className="sn-customer-metric">
                <span>Inactive accounts</span>
                <strong>{customers.length - totalActive}</strong>
              </div>
            </div>
          </section>

          <section className="sn-customer-table-panel">
            <div className="sn-customer-table-heading">
              <div>
                <span className="sn-eyebrow">ACCOUNT DIRECTORY</span>
                <h2>All Customers</h2>
                <p>
                  Showing {filteredCustomers.length} of {activeCustomers.length} customer accounts
                </p>
              </div>

              
<div className="sn-admin-global-search">
  <Users size={18} />

  <input
    type="text"
    placeholder="Search customer, phone, email, docket..."
    value={customerSearch}
    onFocus={() => setCustomerSearchFocused(true)}
    onBlur={() => {
      setTimeout(() => setCustomerSearchFocused(false), 150);
    }}
    onChange={(e) => {
      setCustomerSearch(e.target.value);
      setSelectedCustomer(null);
    }}
  />

  {customerSearchLoading && <span>...</span>}

  {customerSearchFocused && (
    <div className="sn-admin-global-search-results">
      {customerResults.length > 0 ? (
        customerResults.map((result) => (
          <button
            type="button"
            key={result.customer.id}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              navigate(
                `/admin/customer-details/${result.customer.id}`,
                {
                  state: { customerResult: result },
                }
              );

              setSelectedCustomer(result.customer);
              setCustomerSearch(result.customer.name);
              setCustomerResults([]);
              setCustomerSearchFocused(false);
            }}
          >
            <strong>{result.customer.name}</strong>
            <span>{result.customer.email}</span>
            <small>
              {result.summary.totalShipments} Shipments
            </small>
          </button>
        ))
      ) : (
        !customerSearchLoading && (
          <div className="sn-admin-search-empty">
            No customers found
          </div>
        )
      )}
    </div>
  )}
</div>

            </div>

            {loading && (
              <div className="sn-customer-state">
                <div className="sn-customer-loader" />
                <h3>Loading customer records</h3>
                <p>Please wait while the customer database is retrieved.</p>
              </div>
            )}

            {!loading && error && (
              <div className="sn-customer-state sn-customer-error">
                <h3>Unable to load customers</h3>
                <p>{error}</p>
              </div>
            )}

            {!loading && !error && filteredCustomers.length === 0 && (
              <div className="sn-customer-state">
                <div className="sn-customer-empty-mark">01</div>
                <h3>
                  {activeCustomers.length === 0
                    ? 'No customers registered yet'
                    : 'No matching customers found'}
                </h3>
                <p>
                  {activeCustomers.length === 0
                    ? 'New registered customers will appear here.'
                    : 'Try another name, email address or mobile number.'}
                </p>
              </div>
            )}

            {!loading && !error && filteredCustomers.length > 0 && (
              <div className="sn-customer-table-scroll">
                <table className="sn-customer-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Contact Details</th>
                      <th>Wallet Balance</th>
                     <th>Account Status</th>
<th>Account Controls</th>
<th>Joined Date</th>
                    
                      <th>KYC Documents</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredCustomers.map((customer) => (
                      <tr key={customer.id}>
                       <td>
  <div className="sn-customer-identity">
    

    <div className="sn-customer-avatar">
      {(customer.name || 'C').trim().charAt(0).toUpperCase()}
    </div>

    <div>
      <strong>{customer.name || 'Unnamed customer'}</strong>
      <span>Customer account</span>
    </div>
  </div>
</td>
                        <td>
                          <div className="sn-customer-contact">
                            <strong>{customer.email || 'No email'}</strong>
                            <span>{customer.phone || 'No mobile number'}</span>
                          </div>
                        </td>

                        <td>
                          <strong className="sn-customer-balance">
                            {formatCurrency(customer.wallet?.balance)}
                          </strong>
                        </td>

                      <td>
  <span
    className={`sn-account-status ${
      customer.isActive ? 'is-active' : 'is-inactive'
    }`}
  >
    <span />
    {customer.isActive
      ? 'Active'
      : customer.deactivatedUntil
        ? 'Temporarily Deactivated'
        : 'Inactive'}
  </span>
</td>
<td>
  <select
    className="sn-customer-control-select"
    value=""
    disabled={updatingCustomerId === customer.id}
    onChange={(event) =>
      handleAccountControl(customer, event.target.value)
    }
  >
    <option value="" disabled>
      {updatingCustomerId === customer.id
        ? 'Updating...'
        : 'Manage Account'}
    </option>

    {customer.isActive ? (
      <>
        <option value="DEACTIVATE">Deactivate</option>
        <option value="TEMPORARY_DEACTIVATE:24">
          Deactivate for 24 Hours
        </option>
        <option value="TEMPORARY_DEACTIVATE:168">
          Deactivate for 7 Days
        </option>
        <option value="TEMPORARY_DEACTIVATE:720">
          Deactivate for 30 Days
        </option>
      </>
    ) : (
      <option value="ACTIVATE">Activate Account</option>
    )}
  </select>
</td>

                        <td>
                          <span className="sn-customer-date">
                            {customer.createdAt
                              ? new Date(customer.createdAt).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric'
                                })
                              : '—'}
                          </span>
                        </td>

                       
<td>
  <div className="sn-kyc-list">
    {documentTypes.map(({ type, label }) => {
      const document = customer.customerDocuments?.find(
        (doc) => doc.documentType === type
      );

      const uploaded = Boolean(document);

      const status = document?.verificationStatus || 'MISSING';

      return (
        <div className="sn-kyc-document-item" key={type}>
          <button
            type="button"
            className={`sn-kyc-button ${
              !uploaded
                ? 'is-missing'
                : `is-${status.toLowerCase()}`
            }`}
            disabled={!uploaded || documentLoading}
            onClick={() => viewKycDocument(customer, type)}
          >
            <span className="sn-kyc-indicator" />
            {label}
            <span className="sn-kyc-action">
              {uploaded ? 'View' : 'Missing'}
            </span>
          </button>

          {uploaded && (
            <span className={`sn-kyc-status status-${status.toLowerCase()}`}>
              {status}
            </span>
          )}
        </div>
      );
    })}
  </div>
</td>

                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {documentLoading && (
            <div className="sn-document-loading">
              <div className="sn-customer-loader" />
              Loading secure customer document...
            </div>
          )}

          {documentError && (
            <div className="sn-document-error">
              <span>{documentError}</span>
              <button type="button" onClick={() => setDocumentError('')}>
                Dismiss
              </button>
            </div>
          )}
        </div>
      </main>

      {selectedDocument && (
        <div
          className="sn-document-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDocumentViewer();
          }}
        >
          <section
            className="sn-document-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Customer KYC document"
          >
            <header className="sn-document-modal-header">
              <div>
                <span className="sn-eyebrow">SECURE DOCUMENT VIEWER</span>
                <h2>{selectedDocument.name}</h2>
                <p>{selectedDocument.type.replaceAll('_', ' ')}</p>
              </div>

              <button
                type="button"
                className="sn-document-close"
                onClick={closeDocumentViewer}
                aria-label="Close document viewer"
              >
                ×
              </button>
            </header>

            <iframe
              src={selectedDocument.url}
              title="Customer KYC Document"
              className="sn-document-frame"
            />

<div className="sn-kyc-review-panel">
  <div className="sn-kyc-review-current">
    <span>VERIFICATION STATUS</span>
    <strong className={`status-${selectedDocument.status.toLowerCase()}`}>
      {selectedDocument.status}
    </strong>
  </div>

  {selectedDocument.status !== 'APPROVED' && (
    <div className="sn-kyc-review-actions">
      <button
        type="button"
        className="sn-kyc-approve-btn"
        disabled={reviewLoading}
        onClick={() => handleKycReview('APPROVE')}
      >
        {reviewLoading ? 'Processing...' : '✓ Approve Document'}
      </button>

      <div className="sn-kyc-reject-area">
        <textarea
          value={rejectionReason}
          onChange={(event) => {
            setRejectionReason(event.target.value);
            setReviewError('');
          }}
          placeholder="Enter rejection reason (required)"
          rows={2}
          disabled={reviewLoading}
        />

        <button
          type="button"
          className="sn-kyc-reject-btn"
          disabled={reviewLoading}
          onClick={() => handleKycReview('REJECT')}
        >
          {reviewLoading ? 'Processing...' : '✕ Reject Document'}
        </button>
      </div>
    </div>
  )}

  {selectedDocument.status === 'APPROVED' && (
    <p className="sn-kyc-review-success">
      This document has been approved.
    </p>
  )}

  {reviewError && (
    <p className="sn-kyc-review-error">{reviewError}</p>
  )}
</div>

          </section>
        </div>
      )}
    </div>
  );
}

export default AdminCustomers;
