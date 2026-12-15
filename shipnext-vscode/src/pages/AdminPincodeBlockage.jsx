
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ShieldBan,
  RefreshCw,
  Search,
  Upload,
  Trash2,
  MapPin,
  Building2,
  Layers,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

import API_URL from '../config/api';
import './AdminPincodeBlockage.css';

const COURIERS = [
  { value: 'ALL', label: 'All Courier Partners' },
  { value: 'DELHIVERY', label: 'Delhivery' },
  { value: 'SKYKING', label: 'Skyking' },
  { value: 'SHADOWFAX', label: 'Shadowfax' },
];

const getCourierLabel = (value) => {
  const normalized = String(value || 'ALL').toUpperCase();

  return (
    COURIERS.find((item) => item.value === normalized)?.label ||
    normalized
  );
};

export default function AdminPincodeBlockage() {

  const [pincode, setPincode] = useState('');
  const [reason, setReason] = useState('');
  const [courierPartner, setCourierPartner] = useState('ALL');

  const [bulkPincodes, setBulkPincodes] = useState('');
  const [bulkCourier, setBulkCourier] = useState('ALL');
  const [bulkReason, setBulkReason] = useState('');

  const [blockedPincodes, setBlockedPincodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
const [csvFile, setCsvFile] = useState(null);
const [csvPincodes, setCsvPincodes] = useState([]);
const [csvSaving, setCsvSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filterCourier, setFilterCourier] = useState('ALL');
  const [activeStat, setActiveStat] = useState('ALL');

  const token = sessionStorage.getItem('shipnextToken');

  const fetchBlockedPincodes = async () => {
    try {
      setLoading(true);

      const response = await fetch(
        `${API_URL}/api/admin/pincode-blockage`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to load blocked PIN codes.'
        );
      }

      setBlockedPincodes(data.blockedPincodes || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBlockedPincodes();
  }, []);

  const uniquePincodes = useMemo(
    () => new Set(blockedPincodes.map((item) => item.pincode)).size,
    [blockedPincodes]
  );
  const uniqueCourierPartners = useMemo(() => {
  return new Set(
    blockedPincodes
      .map((item) => String(item.courierPartner || 'ALL').toUpperCase())
      .filter((partner) => partner !== 'ALL')
  ).size;
}, [blockedPincodes]);

const filteredPincodes = useMemo(() => {
  return blockedPincodes.filter((item) => {
    const courier = String(
      item.courierPartner || 'ALL'
    ).toUpperCase();

    const matchesCourier =
      filterCourier === 'ALL' || courier === filterCourier;

    const matchesSearch =
      String(item.pincode).includes(search.trim()) ||
      String(item.reason || '')
        .toLowerCase()
        .includes(search.trim().toLowerCase());

    const matchesStat =
      activeStat === 'ALL' ||
      activeStat === 'UNIQUE' ||
      activeStat === 'RECORDS' ||
      (activeStat === 'COURIERS' && courier !== 'ALL');

    return matchesCourier && matchesSearch && matchesStat;
  });
}, [blockedPincodes, filterCourier, search, activeStat]);

  const handleBlock = async (e) => {
    e.preventDefault();

    setMessage('');
    setError('');

    if (!/^\d{6}$/.test(pincode.trim())) {
      setError('Enter a valid six-digit PIN code.');
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        `${API_URL}/api/admin/pincode-blockage/block`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            pincode: pincode.trim(),
            reason: reason.trim(),
            courierPartner,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to block PIN code.'
        );
      }

      setMessage(data.message);
      setPincode('');
      setReason('');

      await fetchBlockedPincodes();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
const handleCsvUpload = (e) => {
  const file = e.target.files?.[0];

  setError('');
  setMessage('');
  setCsvFile(null);
  setCsvPincodes([]);

  if (!file) return;

  if (!file.name.toLowerCase().endsWith('.csv')) {
    setError('Please upload a valid CSV file.');
    e.target.value = '';
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    setError('CSV file must be smaller than 5 MB.');
    e.target.value = '';
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const lines = String(reader.result || '')
        .split(/\r?\n/)
        .filter((line) => line.trim());

      if (lines.length < 2) {
        throw new Error('CSV must contain a header and at least one PIN.');
      }

      const headers = lines[0]
        .split(',')
        .map((value) => value.trim().toLowerCase());

      const pinIndex = headers.indexOf('pincode');
      const reasonIndex = headers.indexOf('reason');

      if (pinIndex === -1) {
        throw new Error('CSV must contain a pincode column.');
      }

      const records = lines.slice(1).map((line, index) => {
        const columns = line.split(',');

        return {
          pincode: (columns[pinIndex] || '').trim().replace(/^"|"$/g, ''),
          reason: reasonIndex >= 0
            ? (columns[reasonIndex] || '').trim().replace(/^"|"$/g, '')
            : '',
          row: index + 2,
        };
      });

      const invalid = records.filter(
        (item) => !/^\d{6}$/.test(item.pincode)
      );

      if (invalid.length) {
        throw new Error(
          `Invalid PIN codes in CSV rows: ${invalid.map((item) => item.row).join(', ')}`
        );
      }

      const uniqueRecords = [
        ...new Map(records.map((item) => [item.pincode, item])).values(),
      ];

      setCsvFile(file);
      setCsvPincodes(uniqueRecords);
    } catch (err) {
      setError(err.message);
      e.target.value = '';
    }
  };

  reader.onerror = () => {
    setError('Unable to read CSV file.');
  };

  reader.readAsText(file);
};
const handleCsvBlock = async () => {
  if (!csvPincodes.length) return;

  setCsvSaving(true);
  setError('');
  setMessage('');

  try {
    const response = await fetch(
      `${API_URL}/api/admin/pincode-blockage/bulk-block`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pincodes: csvPincodes.map((item) => item.pincode),
          courierPartner: bulkCourier,
          reason: bulkReason.trim(),
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'CSV PIN blocking failed.');
    }

    setMessage(
      `${data.newlyBlocked} PIN codes newly blocked. ${data.alreadyBlocked} already blocked.`
    );

    setCsvFile(null);
    setCsvPincodes([]);

    await fetchBlockedPincodes();
  } catch (err) {
    setError(err.message);
  } finally {
    setCsvSaving(false);
  }
};
  const handleBulkBlock = async (e) => {
    e.preventDefault();

    setMessage('');
    setError('');

    const pins = [
      ...new Set(
        bulkPincodes
          .split(/[\s,;]+/)
          .map((pin) => pin.trim())
          .filter(Boolean)
      ),
    ];

    if (pins.length === 0) {
      setError('Enter at least one PIN code.');
      return;
    }

    const invalidPins = pins.filter(
      (pin) => !/^\d{6}$/.test(pin)
    );

    if (invalidPins.length > 0) {
      setError(
        `Invalid PIN codes: ${invalidPins.join(', ')}. Each PIN must contain six digits.`
      );
      return;
    }

    try {
      setBulkSaving(true);

      const response = await fetch(
        `${API_URL}/api/admin/pincode-blockage/bulk-block`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            pincodes: pins,
            courierPartner: bulkCourier,
            reason: bulkReason.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to bulk block PIN codes.'
        );
      }

      setMessage(
        `${data.newlyBlocked} PIN code(s) newly blocked. ${data.alreadyBlocked} already blocked.`
      );

      setBulkPincodes('');
      setBulkReason('');

      await fetchBlockedPincodes();
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkSaving(false);
    }
  };

  const handleUnblock = async (item) => {
    const courier = String(
      item.courierPartner || 'ALL'
    ).toUpperCase();

    const confirmed = window.confirm(
      `Unblock PIN ${item.pincode} for ${getCourierLabel(courier)}?`
    );

    if (!confirmed) return;

    setMessage('');
    setError('');

    try {
      const response = await fetch(
        `${API_URL}/api/admin/pincode-blockage/${item.pincode}/${courier}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to unblock PIN code.'
        );
      }

      setMessage(data.message);
      await fetchBlockedPincodes();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="sn-pincode-page">

      {/* HEADER */}
      <header className="sn-pincode-header">
        <Link to="/admin" className="sn-back-dashboard">
          <ArrowLeft size={18} />
          Back to Dashboard
        </Link>

        <div className="sn-pincode-header-title">
          <span className="sn-pincode-eyebrow">
            ADMIN CONTROL CENTRE
          </span>
          <h1>PIN Code Blockage</h1>
          <p>
            Control courier service availability across restricted locations.
          </p>
        </div>

        <div className="sn-pincode-count">
          <span>Total Blockage Records</span>
          <strong>{blockedPincodes.length}</strong>
          <small>{uniquePincodes} unique PIN codes</small>
        </div>
      </header>

      {/* ALERTS */}
      {message && (
        <div className="sn-pincode-alert success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {error && (
        <div className="sn-pincode-alert error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

    {/* SUMMARY */}
<section className="sn-pincode-stats">

  <div
    className={`sn-pincode-stat ${activeStat === 'UNIQUE' ? 'active' : ''}`}
    onClick={() => {
      setActiveStat(activeStat === 'UNIQUE' ? 'ALL' : 'UNIQUE');
      setSearch('');
      setFilterCourier('ALL');
    }}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveStat(activeStat === 'UNIQUE' ? 'ALL' : 'UNIQUE');
        setSearch('');
        setFilterCourier('ALL');
      }
    }}
  >
    <span className="sn-pincode-stat-icon">
      <MapPin size={20} />
    </span>
    <div>
      <small>Unique PIN Codes</small>
      <strong>{uniquePincodes}</strong>
      <small>Click to view records</small>
    </div>
  </div>

  <div
    className={`sn-pincode-stat ${activeStat === 'RECORDS' ? 'active' : ''}`}
    onClick={() => {
      setActiveStat(activeStat === 'RECORDS' ? 'ALL' : 'RECORDS');
      setSearch('');
      setFilterCourier('ALL');
    }}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveStat(activeStat === 'RECORDS' ? 'ALL' : 'RECORDS');
        setSearch('');
        setFilterCourier('ALL');
      }
    }}
  >
    <span className="sn-pincode-stat-icon gold">
      <ShieldBan size={20} />
    </span>
    <div>
      <small>Blockage Records</small>
      <strong>{blockedPincodes.length}</strong>
      <small>Click to view records</small>
    </div>
  </div>

  <div
    className={`sn-pincode-stat ${activeStat === 'COURIERS' ? 'active' : ''}`}
    onClick={() => {
      setActiveStat(activeStat === 'COURIERS' ? 'ALL' : 'COURIERS');
      setSearch('');
      setFilterCourier('ALL');
    }}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActiveStat(activeStat === 'COURIERS' ? 'ALL' : 'COURIERS');
        setSearch('');
        setFilterCourier('ALL');
      }
    }}
  >
    <span className="sn-pincode-stat-icon purple">
      <Building2 size={20} />
    </span>
    <div>
      <small>Courier Partners</small>
      <strong>{uniqueCourierPartners}</strong>
      <small>Click to view partners</small>
    </div>
  </div>

</section>

      {/* SINGLE PIN BLOCK */}
      <section className="sn-pincode-card">
        <div className="sn-pincode-card-heading">
          <div className="sn-pincode-section-icon">
            <ShieldBan size={21} />
          </div>
          <div>
            <h2>Block Individual PIN Code</h2>
            <p>
              Select the courier partner whose service should be restricted.
            </p>
          </div>
        </div>

        <form onSubmit={handleBlock}>
          <div className="sn-pincode-form-grid">

            <div className="sn-pincode-field">
              <label>PIN Code *</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit PIN"
                value={pincode}
                onChange={(e) =>
                  setPincode(
                    e.target.value.replace(/\D/g, '').slice(0, 6)
                  )
                }
                required
              />
            </div>

            <div className="sn-pincode-field">
              <label>Courier Partner *</label>
              <select
                value={courierPartner}
                onChange={(e) =>
                  setCourierPartner(e.target.value)
                }
              >
                {COURIERS.map((courier) => (
                  <option
                    key={courier.value}
                    value={courier.value}
                  >
                    {courier.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sn-pincode-field sn-pincode-reason-field">
              <label>Reason for Blockage</label>
              <input
                type="text"
                placeholder="Enter reason (optional)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

          </div>

          <div className="sn-pincode-form-footer">
            <span>
              Selecting All Courier Partners blocks this PIN for every courier.
            </span>

            <button
              type="submit"
              className="sn-pincode-block-btn"
              disabled={
                saving ||
                !/^\d{6}$/.test(pincode)
              }
            >
              <ShieldBan size={16} />
              {saving ? 'Blocking...' : 'Block PIN Code'}
            </button>
          </div>
        </form>
      </section>

      {/* BULK BLOCK */}
      <section className="sn-pincode-card sn-pincode-bulk-card">
        <div className="sn-pincode-card-heading">
          <div className="sn-pincode-section-icon gold">
            <Layers size={21} />
          </div>
          <div>
            <h2>Bulk PIN Code Blocking</h2>
            <p>
              Block multiple PIN codes together for a selected courier partner.
            </p>
          </div>
        </div>

        <form onSubmit={handleBulkBlock}>
          <div className="sn-pincode-form-grid">

            <div className="sn-pincode-field sn-pincode-bulk-input">
              <label>Enter Multiple PIN Codes *</label>
              <textarea
                rows={5}
                placeholder={'Enter one PIN code per line:\n110001\n400001\n560001'}
                value={bulkPincodes}
                onChange={(e) => setBulkPincodes(e.target.value)}
              />
              <small>
                Separate PIN codes using new lines, commas or spaces.
                Duplicate PINs are automatically removed.
              </small>
            </div>

            <div className="sn-pincode-bulk-side">
              <div className="sn-pincode-field">
                <label>Courier Partner *</label>
                <select
                  value={bulkCourier}
                  onChange={(e) =>
                    setBulkCourier(e.target.value)
                  }
                >
                  {COURIERS.map((courier) => (
                    <option
                      key={courier.value}
                      value={courier.value}
                    >
                      {courier.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sn-pincode-field">
                <label>Reason for Blockage</label>
                <input
                  type="text"
                  placeholder="Enter reason (optional)"
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="sn-pincode-bulk-btn"
                disabled={bulkSaving || !bulkPincodes.trim()}
              >
                <Upload size={17} />
                {bulkSaving ? 'Processing...' : 'Block Multiple PINs'}
              </button>
            </div>

          </div>
        </form>
      </section>
              <section className="sn-pincode-card sn-pincode-csv-card">
  <div className="sn-pincode-card-heading">
    <div className="sn-pincode-section-icon">
      <Upload size={21} />
    </div>

    <div>
      <h2>Bulk Upload via CSV</h2>
      <p>
        Upload a CSV file containing multiple PIN codes to block them in one go.
      </p>
    </div>
  </div>

  <div className="sn-pincode-csv-upload">
    <label htmlFor="pincode-csv-file" className="sn-pincode-csv-dropzone">
      <Upload size={28} />
      <strong>
        {csvFile ? csvFile.name : 'Choose a CSV file'}
      </strong>
      <span>CSV format only · Maximum file size 5 MB</span>
      <input
        id="pincode-csv-file"
        type="file"
        accept=".csv,text/csv"
        onChange={handleCsvUpload}
      />
    </label>
  </div>

  <div className="sn-pincode-csv-format">
    <strong>Required CSV format</strong>
    <p>Your file must contain a <code>pincode</code> column.</p>
    <pre>{`pincode,reason
110001,Service temporarily unavailable
400001,Operational restriction
560001,Remote delivery location`}</pre>
  </div>

  {csvPincodes.length > 0 && (
    <div className="sn-pincode-csv-preview">
      <div>
        <strong>{csvPincodes.length} valid PIN codes found</strong>
        <p>These PIN codes will use the courier and reason selected in the Bulk PIN Code Blocking section above.</p>
      </div>

      <div className="sn-pincode-csv-preview-list">
        {csvPincodes.slice(0, 8).map((item, index) => (
          <span key={`${item.pincode}-${index}`}>
            {item.pincode}
          </span>
        ))}
        {csvPincodes.length > 8 && (
          <span>+{csvPincodes.length - 8} more</span>
        )}
      </div>

      <button
        type="button"
        className="sn-pincode-secondary-btn"
        onClick={() => {
          setCsvFile(null);
          setCsvPincodes([]);
        }}
      >
        Remove CSV
      </button>
    </div>
  )}

  <button
    type="button"
    className="sn-pincode-primary-btn"
    onClick={handleCsvBlock}
    disabled={!csvPincodes.length || csvSaving}
  >
    <Upload size={17} />
    {csvSaving ? 'Uploading PIN Codes...' : 'Block PIN Codes from CSV'}
  </button>
</section>
      {/* BLOCKED PIN DIRECTORY */}
      <section className="sn-pincode-card sn-pincode-directory">

        <div className="sn-pincode-card-heading sn-pincode-directory-heading">
          <div>
            <h2>Blocked PIN Code Directory</h2>
            <p>
              View and manage all PIN restrictions configured by administration.
            </p>
          </div>

          <button
            className="sn-pincode-refresh"
            onClick={fetchBlockedPincodes}
            type="button"
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? 'sn-pincode-spinning' : ''}
            />
            Refresh
          </button>
        </div>

        {/* FILTERS */}
        <div className="sn-pincode-toolbar">

          <div className="sn-pincode-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search PIN code or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="sn-pincode-filter"
            value={filterCourier}
            onChange={(e) => setFilterCourier(e.target.value)}
          >
            <option value="ALL">All Blockage Records</option>
            <option value="DELHIVERY">Delhivery</option>
            <option value="SKYKING">Skyking</option>
            
            <option value="SHADOWFAX">Shadowfax</option>
          </select>
        </div>

        {loading ? (
          <div className="sn-pincode-empty">
            Loading blocked PIN codes...
          </div>
        ) : filteredPincodes.length === 0 ? (
          <div className="sn-pincode-empty">
            <MapPin size={30} />
            <strong>No matching blockage records</strong>
            <span>Try changing your search or courier filter.</span>
          </div>
        ) : (
          <div className="sn-pincode-table-wrapper">
            <table className="sn-pincode-table">
              <thead>
                <tr>
                  <th>PIN CODE</th>
                  <th>COURIER PARTNER</th>
                  <th>REASON</th>
                  <th>BLOCKED ON</th>
                  <th>ACTION</th>
                </tr>
              </thead>

              <tbody>
                {filteredPincodes.map((item) => (
                  <tr key={item.id}>
                    <td className="sn-pincode-number">
                      {item.pincode}
                    </td>

                    <td>
                      <span
                        className={`sn-pincode-courier ${
                          String(item.courierPartner || 'ALL').toUpperCase() === 'ALL'
                            ? 'all'
                            : ''
                        }`}
                      >
                        {getCourierLabel(item.courierPartner)}
                      </span>
                    </td>

                    <td>
                      {item.reason || 'Not specified'}
                    </td>

                    <td>
                      {new Date(item.createdAt).toLocaleDateString('en-IN')}
                    </td>

                    <td>
                      <button
                        className="sn-pincode-unblock-btn"
                        type="button"
                        onClick={() => handleUnblock(item)}
                      >
                        <Trash2 size={14} />
                        Unblock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="sn-pincode-table-footer">
          Showing {filteredPincodes.length} of {blockedPincodes.length} blockage records
        </div>
      </section>
    </div>
  );
}
