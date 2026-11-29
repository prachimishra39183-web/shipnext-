
import { useEffect, useState } from 'react';
import API_URL from '../config/api';
import './AdminRateMaster.css';

const couriers = ['DELHIVERY', 'SKYKING', 'BLUE_DART', 'SHADOWFAX'];
const modes = ['EXPRESS_AIR', 'NORMAL_AIR', 'EXPRESS_SURFACE', 'NORMAL_SURFACE'];
const zones = ['A', 'B', 'C1', 'C2', 'D1', 'D2', 'E', 'F'];

const emptyForm = () => ({
  name: '',
  customerId: '',
  courierPartner: 'DELHIVERY',
  shippingMode: 'EXPRESS_SURFACE',
  zone: 'A',
  baseWeightGrams: 500,
  baseCharge: '',
  isActive: true,
  slabs: [{ startsAfter: 500, endsAt: 1000, slabWeight: 500, charge: '' }]
});

export default function AdminRateMaster() {
  const [type, setType] = useState('DEFAULT');
  const [form, setForm] = useState(emptyForm);
  const [rates, setRates] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const token = sessionStorage.getItem('shipnextToken');

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [rateRes, customerRes] = await Promise.all([
        fetch(`${API_URL}/api/admin/rate-master`, { headers }),
        fetch(`${API_URL}/api/admin/customers`, { headers })
      ]);

      const rateData = await rateRes.json();
      const customerData = await customerRes.json();

      if (!rateRes.ok) throw new Error(rateData.message || 'Unable to load rates.');
      if (!customerRes.ok) throw new Error(customerData.message || 'Unable to load customers.');

      setRates(rateData.rates || []);
      setCustomers(customerData.customers || []);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const update = (key, value) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const updateSlab = (index, key, value) => {
    setForm(prev => ({
      ...prev,
      slabs: prev.slabs.map((slab, i) =>
        i === index ? { ...slab, [key]: value } : slab
      )
    }));
  };

  const addSlab = () => {
    const last = form.slabs[form.slabs.length - 1];
    setForm(prev => ({
      ...prev,
      slabs: [...prev.slabs, {
        startsAfter: Number(last.endsAt),
        endsAt: Number(last.endsAt) + 500,
        slabWeight: 500,
        charge: ''
      }]
    }));
  };

  const resetForm = () => {
    setForm(emptyForm());
    setEditingId(null);
  };

  const saveRate = async () => {
    if (!form.name.trim() || form.baseCharge === '') {
      setMessage('Enter a rate name and base charge.');
      return;
    }

    if (type === 'CUSTOMER' && !form.customerId) {
      setMessage('Please select a customer.');
      return;
    }

    if (form.slabs.some(s =>
      s.charge === '' ||
      Number(s.charge) < 0 ||
      Number(s.endsAt) <= Number(s.startsAfter) ||
      Number(s.slabWeight) <= 0
    )) {
      setMessage('Please check all weight slab values.');
      return;
    }

    const payload = {
      ...form,
      customerId: type === 'CUSTOMER' ? form.customerId : null,
      baseWeightGrams: Number(form.baseWeightGrams),
      baseCharge: Number(form.baseCharge),
      slabs: form.slabs.map(s => ({
        startsAfterWeightGrams: Number(s.startsAfter),
        endsAtWeightGrams: Number(s.endsAt),
        slabWeightGrams: Number(s.slabWeight),
        chargePerSlab: Number(s.charge)
      }))
    };

    setSaving(true);
    setMessage('');

    try {
      const response = await fetch(
        editingId
          ? `${API_URL}/api/admin/rate-master/${editingId}`
          : `${API_URL}/api/admin/rate-master`,
        {
          method: editingId ? 'PUT' : 'POST',
          headers,
          body: JSON.stringify(payload)
        }
      );

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to save rate.');

      setMessage(data.message || 'Rate saved successfully.');
      resetForm();
      await loadData();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  const editRate = rate => {
    setType(rate.customerId ? 'CUSTOMER' : 'DEFAULT');
    setForm({
      name: rate.name,
      customerId: rate.customerId || '',
      courierPartner: rate.courierPartner,
      shippingMode: rate.shippingMode,
      zone: rate.zone,
      baseWeightGrams: rate.baseWeightGrams,
      baseCharge: String(rate.baseCharge),
      isActive: rate.isActive,
      slabs: rate.slabs.map(s => ({
        startsAfter: s.startsAfterWeightGrams,
        endsAt: s.endsAtWeightGrams,
        slabWeight: s.slabWeightGrams,
        charge: String(s.chargePerSlab)
      }))
    });
    setEditingId(rate.id);
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleStatus = async rate => {
    try {
      const response = await fetch(
        `${API_URL}/api/admin/rate-master/${rate.id}/status`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ isActive: !rate.isActive })
        }
      );

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Status update failed.');

      setMessage(data.message);
      await loadData();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const visibleRates = rates.filter(rate =>
    type === 'CUSTOMER' ? Boolean(rate.customerId) : !rate.customerId
  );

  return (
    <div className="rate-master-page">
      <header className="rate-master-header">
  <button
    className="rate-master-back"
    onClick={() => window.location.href = '/admin'}
  >
    ← Back to Dashboard
  </button>

  <div className="rate-master-header-content">
    <span>PRICING MANAGEMENT</span>
    <h1>Rate Master</h1>
    <p>Configure courier-wise default and special customer rates.</p>
  </div>
</header>
      <div className="rate-master-tabs">
        <button
          className={type === 'DEFAULT' ? 'active' : ''}
          onClick={() => { setType('DEFAULT'); resetForm(); }}
        >
          Default Rates
        </button>
        <button
          className={type === 'CUSTOMER' ? 'active' : ''}
          onClick={() => { setType('CUSTOMER'); resetForm(); }}
        >
          Customer Special Rates
        </button>
      </div>

      <section className="rate-master-card">
        <h2>
          {editingId ? 'Edit Rate Configuration' :
            type === 'DEFAULT' ? 'Create Default Rate' : 'Create Customer Rate'}
        </h2>

        <div className="rate-master-form">
          <label>Rate Name
            <input value={form.name}
              onChange={e => update('name', e.target.value)}
              placeholder="e.g. Standard Surface Rate" />
          </label>

          {type === 'CUSTOMER' && (
            <label>Select Customer
              <select value={form.customerId}
                onChange={e => update('customerId', e.target.value)}>
                <option value="">Select a customer</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.email}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label>Courier Partner
            <select value={form.courierPartner}
              onChange={e => update('courierPartner', e.target.value)}>
              {couriers.map(c => (
                <option key={c} value={c}>{c.replace('_', ' ')}</option>
              ))}
            </select>
          </label>

          <label>Shipping Mode
            <select value={form.shippingMode}
              onChange={e => update('shippingMode', e.target.value)}>
              {modes.map(m => <option key={m}>{m}</option>)}
            </select>
          </label>

          <label>Zone
            <select value={form.zone}
              onChange={e => update('zone', e.target.value)}>
              {zones.map(z => <option key={z}>{z}</option>)}
            </select>
          </label>

          <label>Base Weight (grams)
            <input type="number" min="500"
              value={form.baseWeightGrams}
              onChange={e => update('baseWeightGrams', e.target.value)} />
          </label>

          <label>Base Charge (₹)
            <input type="number" min="0" step="0.01"
              value={form.baseCharge}
              onChange={e => update('baseCharge', e.target.value)}
              placeholder="Enter base charge" />
          </label>
        </div>

        <div className="rate-master-slab-heading">
          <h3>Additional Weight Slabs</h3>
          <button type="button" onClick={addSlab}>+ Add Slab</button>
        </div>

        {form.slabs.map((slab, i) => (
          <div className="rate-master-slab" key={i}>
            <label>From (g)
              <input type="number" value={slab.startsAfter}
                onChange={e => updateSlab(i, 'startsAfter', e.target.value)} />
            </label>
            <label>To (g)
              <input type="number" value={slab.endsAt}
                onChange={e => updateSlab(i, 'endsAt', e.target.value)} />
            </label>
            <label>Slab Weight (g)
              <input type="number" value={slab.slabWeight}
                onChange={e => updateSlab(i, 'slabWeight', e.target.value)} />
            </label>
            <label>Charge (₹)
              <input type="number" min="0" step="0.01"
                value={slab.charge}
                onChange={e => updateSlab(i, 'charge', e.target.value)} />
            </label>
            <button type="button" className="rate-remove"
              onClick={() => update('slabs', form.slabs.filter((_, j) => j !== i))}
              disabled={form.slabs.length === 1}>×</button>
          </div>
        ))}

        <label className="rate-master-active">
          <input type="checkbox" checked={form.isActive}
            onChange={e => update('isActive', e.target.checked)} />
          Active Rate Card
        </label>

        <button className="rate-save-btn" onClick={saveRate} disabled={saving}>
          {saving ? 'Saving...' : editingId ? 'Update Rate Configuration' : 'Save Rate Configuration'}
        </button>

        {editingId && (
          <button type="button" onClick={resetForm}>Cancel Edit</button>
        )}

        {message && <p role="status">{message}</p>}
      </section>

      <section className="rate-master-card">
        <h2>{type === 'DEFAULT' ? 'Saved Default Rates' : 'Customer Special Rates'}</h2>

        {loading ? <p>Loading rate cards...</p> :
          visibleRates.length === 0 ? <p>No rate cards found.</p> :
          visibleRates.map(rate => (
            <div className="rate-master-saved" key={rate.id}>
              <div>
                <strong>{rate.name}</strong>
                <p>
                  {rate.customer?.name || 'Default'} | {rate.courierPartner} |
                  {' '}{rate.shippingMode} | Zone {rate.zone}
                </p>
                <p>
                  Base: ₹{Number(rate.baseCharge).toFixed(2)} for
                  {' '}{rate.baseWeightGrams}g
                </p>
                <p>{rate.isActive ? 'Active' : 'Inactive'}</p>
              </div>
              <div>
                <button type="button" onClick={() => editRate(rate)}>Edit</button>
                <button type="button" onClick={() => toggleStatus(rate)}>
                  {rate.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))
        }
      </section>
    </div>
  );
}
