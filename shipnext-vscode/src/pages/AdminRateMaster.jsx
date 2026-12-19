
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowLeft, LayoutDashboard, CreditCard, Users, Upload,
  History, Plus, Search, Copy, Pencil, Power, Trash2,
  Download, FileSpreadsheet, X, Check, AlertCircle,
  ChevronDown, IndianRupee, Package, Activity, Clock,
  Filter, Eye, Save, RefreshCw
} from 'lucide-react';
import * as XLSX from 'xlsx';
import API_URL from '../config/api';

import './AdminRateMaster.css';

const ZONES = ['A', 'B', 'C', 'D', 'E'];
const COURIER_OPTIONS = [
  { value: 'DELHIVERY', label: 'Delhivery' },
  { value: 'SKYKING', label: 'Skyking' },
  { value: 'SHADOWFAX', label: 'Shadowfax' },
  { value: 'EKART', label: 'Ekart' },
];

const DEFAULT_SLABS = [
  { id: crypto.randomUUID(), label: '0–500 g', from: 0, to: 500 },
  { id: crypto.randomUUID(), label: '500 g–1 kg', from: 501, to: 1000 },
  { id: crypto.randomUUID(), label: '1–2 kg', from: 1001, to: 2000 },
  { id: crypto.randomUUID(), label: '2–5 kg', from: 2001, to: 5000 },
];

const EMPTY_CHARGES = [
  { name: 'Fuel', type: 'PERCENTAGE', value: 0, enabled: false },
  { name: 'Handling', type: 'FIXED', value: 0, enabled: false },
  { name: 'RTO', type: 'FIXED', value: 0, enabled: false },
  { name: 'Remote Area', type: 'FIXED', value: 0, enabled: false },
  { name: 'GST', type: 'PERCENTAGE', value: 18, enabled: true },
];

const createEmptyCard = () => ({
  id: null,
  name: '',
  description: '',
  slabCalculationMethod: 'MATCHING',
  slabs: DEFAULT_SLABS.map(s => ({ ...s, id: crypto.randomUUID() })),
  rates: Object.fromEntries(
    ZONES.map(zone => [
      zone,
      DEFAULT_SLABS.map(() => '')
    ])
  ),
  charges: EMPTY_CHARGES.map(c => ({ ...c })),

codRules: [
  {
    id: crypto.randomUUID(),
    minOrderValue: 0,
    maxOrderValue: 1500,
    type: 'FIXED',
    value: 30,
    enabled: true,
  },
  {
    id: crypto.randomUUID(),
    minOrderValue: 1501,
    maxOrderValue: null,
    type: 'PERCENTAGE',
    value: 1.5,
    enabled: true,
  },
],
riskRules: [
  {
    id: crypto.randomUUID(),
    riskType: 'OWNER',
    type: 'FIXED',
    value: 0,
    minOrderValue: 0,
    enabled: true,
  },
  {
    id: crypto.randomUUID(),
    riskType: 'COURIER',
    type: 'PERCENTAGE',
    value: 2,
    minOrderValue: 500,
    enabled: true,
  },
],
isActive: true,
});

const money = value =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function AdminRateMaster() {
  const { pricingView, refreshKey } = useOutletContext();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [activeTab, setActiveTab] = useState('overview');
  const [cards, setCards] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [selectedCouriers, setSelectedCouriers] = useState([]);
  const [history, setHistory] = useState([]);
const [historyLoading, setHistoryLoading] = useState(false);
const [historyError, setHistoryError] = useState('');
  const [form, setForm] = useState(createEmptyCard());
  const [selectedZone, setSelectedZone] = useState('A');
  const [editing, setEditing] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [selectedCard, setSelectedCard] = useState('');
  const [csvRows, setCsvRows] = useState([]);
  const [csvErrors, setCsvErrors] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
const notify = (text, type = 'success') => {
  setMessage(text);
  setMessageType(type);
};
  const [importMode, setImportMode] = useState('CREATE');
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
const activeCards = cards.filter(card => card.isActive);
const assignedCount = assignments.length;
const filteredCards = cards.filter(card => {
  const matchesSearch = (card.name || '')
    .toLowerCase()
    .includes(search.toLowerCase());

  const matchesStatus =
    filterStatus === 'ALL' ||
    (filterStatus === 'ACTIVE' && card.isActive) ||
    (filterStatus === 'INACTIVE' && !card.isActive);

  return matchesSearch && matchesStatus;
});

useEffect(() => {
  loadCustomers();
  loadRateCards();
  loadHistory();
}, [pricingView]);


useEffect(() => {
  const fetchHistory = async () => {
    setHistoryLoading(true);
    setHistoryError('');

    try {
     const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
        `${API_URL}/api/admin/rate-master/history`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to load rate history.');
      }

      setHistory(data.history || []);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  fetchHistory();
}, []);

  async function loadCustomers() {
    setLoadingCustomers(true);
    try {
      const token = sessionStorage.getItem('shipnextToken');
      const response = await fetch(
  `${API_URL}/api/admin/customers?businessType=${encodeURIComponent(pricingView)}`,
  {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to load customers.');
      }

      const list = Array.isArray(result)
        ? result
        : result.customers || result.data || [];

      setCustomers(list);
    } catch (error) {
      console.error('Customer loading error:', error);

      notify('Unable to load customers. Check the admin customers API.', 'error');
    } finally {
      setLoadingCustomers(false);
    }
  }

async function loadRateCards() {
  try {
    const token = sessionStorage.getItem('shipnextToken');

    const headers = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    // Fetch Rate Master cards and customer assignments separately
    const [cardsResponse, assignmentsResponse] = await Promise.all([
      fetch(`${API_URL}/api/admin/rate-master`, { headers }),
      fetch(`${API_URL}/api/admin/rate-master/assignments`, { headers }),
    ]);

    const [cardsResult, assignmentsResult] = await Promise.all([
      cardsResponse.json(),
      assignmentsResponse.json(),
    ]);

    if (!cardsResponse.ok) {
      throw new Error(cardsResult.message || 'Unable to load rate cards.');
    }

    if (!assignmentsResponse.ok) {
      throw new Error(
        assignmentsResult.message || 'Unable to load customer assignments.'
      );
    }

    const list = Array.isArray(cardsResult)
      ? cardsResult
      : cardsResult.rates || cardsResult.cards || cardsResult.data || [];

    const assignmentList = assignmentsResult.assignments || [];

    setCards(list);
    setAssignments(assignmentList);

  } catch (error) {
    console.error('Rate Master loading error:', error);
    notify(error.message || 'Unable to load Rate Master cards.', 'error');
  }
}

async function loadHistory() {
  setHistoryLoading(true);
  setHistoryError('');

  try {
    const token = sessionStorage.getItem('shipnextToken');

    const response = await fetch(
      `${API_URL}/api/admin/rate-master/history`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Unable to load rate history.');
    }

    setHistory(result.history || []);
  } catch (error) {
    console.error('Rate history loading error:', error);
    setHistoryError(error.message || 'Unable to load rate history.');
  } finally {
    setHistoryLoading(false);
  }
}
function renderHistory() {
  if (historyLoading) {
    return <EmptyState text="Loading assignment history..." />;
  }

  if (historyError) {
    return <EmptyState text={historyError} />;
  }

  if (!history.length) {
    return <EmptyState text="No rate cards assigned yet." />;
  }

  return (
    <div className="rm-history-list">
      {history.map(item => (
        <div className="rm-history-row" key={item.id}>
          <span className="rm-history-icon">
            <History size={16} />
          </span>

          <div className="rm-history-main">
            <strong>
              {item.rateMaster?.name || 'Rate card unavailable'}
            </strong>

            <p>
              Assigned to: {item.customer?.companyName ||
                item.customer?.name ||
                'Customer unavailable'}
            </p>

            <div className="rm-history-meta">
              <span>
                {item.customer?.email || 'Email unavailable'}
              </span>

              <small>
                Assigned on:{' '}
                {item.assignedAt
                  ? new Date(item.assignedAt).toLocaleString('en-IN')
                  : 'Date unavailable'}
              </small>

              <small>
                Couriers: {item.courierPartners?.join(', ') || '—'}
              </small>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
function updateCodRule(index, field, value) {
  setForm(previous => ({
    ...previous,
    codRules: (previous.codRules || []).map((rule, i) =>
      i === index ? { ...rule, [field]: value } : rule
    ),
  }));
}

function addCodRule() {
  setForm(previous => ({
    ...previous,
    codRules: [
      ...(previous.codRules || []),
      {
        id: crypto.randomUUID(),
        minOrderValue: '',
        maxOrderValue: '',
        type: 'FIXED',
        value: 0,
        enabled: true,
      },
    ],
  }));
}

function removeCodRule(index) {
  setForm(previous => ({
    ...previous,
    codRules: (previous.codRules || []).filter((_, i) => i !== index),
  }));
}
  function updateCharge(index, field, value) {
    setForm(previous => ({
      ...previous,
      charges: previous.charges.map((charge, i) =>
        i === index ? { ...charge, [field]: value } : charge
      ),
    }));
  }
function updateRiskRule(index, field, value) {
  setForm(previous => ({
    ...previous,
    riskRules: (previous.riskRules || []).map((rule, i) =>
      i === index ? { ...rule, [field]: value } : rule
    ),
  }));
}

function addRiskRule() {
  setForm(previous => ({
    ...previous,
    riskRules: [
      ...(previous.riskRules || []),
      {
        id: crypto.randomUUID(),
        riskType: 'COURIER',
        type: 'PERCENTAGE',
        value: 2,
        minOrderValue: 500,
        enabled: true,
      },
    ],
  }));
}

function removeRiskRule(index) {
  setForm(previous => ({
    ...previous,
    riskRules: (previous.riskRules || []).filter((_, i) => i !== index),
  }));
}
function updateForm(field, value) {
  setForm(previous => ({
    ...previous,
    [field]: value,
  }));
}

function updateRate(zone, index, value) {
  setForm(previous => ({
    ...previous,
    rates: {
      ...previous.rates,
      [zone]: previous.rates[zone].map((rate, i) =>
        i === index ? value : rate
      ),
    },
  }));
}

function addSlab() {
  setForm(previous => {
    const lastSlab = previous.slabs[previous.slabs.length - 1];
    const from = lastSlab ? Number(lastSlab.to) + 1 : 0;
    const to = from + 499;

    return {
      ...previous,
      slabs: [
        ...previous.slabs,
        {
          id: crypto.randomUUID(),
          label: `${from}–${to} g`,
          from,
          to,
        },
      ],
      rates: Object.fromEntries(
        ZONES.map(zone => [
          zone,
          [...(previous.rates[zone] || []), ''],
        ])
      ),
    };
  });
}

function updateSlab(index, field, value) {
  setForm(previous => ({
    ...previous,
    slabs: previous.slabs.map((slab, i) => {
      if (i !== index) return slab;

      const updated = {
        ...slab,
        [field]: value,
      };

      updated.label = `${updated.from}–${updated.to} g`;

      return updated;
    }),
  }));
}

function removeSlab(index) {
  setForm(previous => {
    if (previous.slabs.length <= 1) {
      notify('At least one weight slab is required.', 'error');
      return previous;
    }

    return {
      ...previous,
      slabs: previous.slabs.filter((_, i) => i !== index),
      rates: Object.fromEntries(
        ZONES.map(zone => [
          zone,
          (previous.rates[zone] || []).filter((_, i) => i !== index),
        ])
      ),
    };
  });
}

function addHistory() {
  return loadHistory();
}


  function openNewCard() {
    setForm(createEmptyCard());
    setEditing(false);
    setShowEditor(true);
  }

 function openEditCard(card) {
  setSelectedZone('A');

  setForm({
    ...card,
    slabCalculationMethod: card.slabCalculationMethod || 'MATCHING',

    slabs: card.slabs.map(s => ({ ...s })),

    rates: Object.fromEntries(
      ZONES.map(zone => [
        zone,
        (card.rates[zone] || []).map(rate =>
          rate === '' || rate == null || Number(rate) === 0
            ? ''
            : String(rate)
        ),
      ])
    ),

    charges: (() => {
  const uniqueCharges = new Map();

  (card.charges || []).forEach(charge => {
    const key = String(charge.name || '').trim().toLowerCase();

    if (key) {
      uniqueCharges.set(key, { ...charge });
    }
  });

  return Array.from(uniqueCharges.values());
})(),
    riskRules: (card.riskRules || []).map(rule => ({
  ...rule,
  id: rule.id || crypto.randomUUID(),
  minOrderValue: String(rule.minOrderValue ?? 0),
  value: String(rule.value ?? 0),
})),
  });

  setEditing(true);
  setShowEditor(true);
}

  function duplicateCard(card) {
    const copy = {
      ...card,
      id: null,
      name: `${card.name} (Copy)`,
      isActive: false,
      slabs: card.slabs.map(s => ({
        ...s,
        id: crypto.randomUUID(),
      })),
      rates: Object.fromEntries(
        ZONES.map(zone => [zone, [...card.rates[zone]]])
      ),
      charges: (() => {
  const uniqueCharges = new Map();

  (card.charges || []).forEach(charge => {
    const key = String(charge.name || '').trim().toLowerCase();

    if (key) {
      uniqueCharges.set(key, { ...charge });
    }
  });

  return Array.from(uniqueCharges.values());
})(),
      codRules: (card.codRules || []).map(rule => ({
  ...rule,
  id: crypto.randomUUID(),
  minOrderValue: String(rule.minOrderValue ?? 0),
  maxOrderValue: rule.maxOrderValue == null ? '' : String(rule.maxOrderValue),
  value: String(rule.value ?? 0),
})),
riskRules: (card.riskRules || []).map(rule => ({
  ...rule,
  id: crypto.randomUUID(),
  minOrderValue: String(rule.minOrderValue ?? 0),
  value: String(rule.value ?? 0),
})),
    };
      setSelectedZone('A');
    setForm(copy);
    setEditing(false);
    setShowEditor(true);
    notify('Card duplicated. Review and save the new card.');
  }


async function saveCard(event) {
  event.preventDefault();

  if (!form.name?.trim()) {
    notify('Please enter a rate card name.', 'error');
    return;
  }

  // Validate weight slabs
  for (const slab of form.slabs || []) {
    if (
      slab.from === '' ||
      slab.to === '' ||
      !Number.isFinite(Number(slab.from)) ||
      !Number.isFinite(Number(slab.to)) ||
      Number(slab.from) < 0 ||
      Number(slab.to) <= Number(slab.from)
    ) {
      notify('Please check all weight slab ranges.', 'error');
      return;
    }
  }

  // Validate zone rates
  for (const zone of ZONES) {
    if (
      (form.rates[zone] || []).some(rate =>
        rate !== '' &&
        rate !== null &&
        rate !== undefined &&
        (!Number.isFinite(Number(rate)) || Number(rate) < 0)
      )
    ) {
      notify(`Invalid rate entered for zone ${zone}.`, 'error');
      return;
    }
  }

  // At least one rate must exist
  const hasAnyRate = ZONES.some(zone =>
    (form.rates[zone] || []).some(rate =>
      rate !== '' && rate !== null && rate !== undefined
    )
  );

  if (!hasAnyRate) {
    notify('Enter at least one rate in the rate card.', 'error');
    return;
  }

  // Check overlapping slabs
const overlapping = [...form.slabs]
  .sort((a, b) => Number(a.from) - Number(b.from))
  .some((slab, index, list) =>
    index > 0 &&
    Number(slab.from) < Number(list[index - 1].to)
  );

  if (overlapping) {
    notify('Weight slabs must not overlap.', 'error');
    return;
  }

  // Validate additional charges
  for (const charge of form.charges || []) {
    if (
      !['COD', 'Fuel', 'Handling', 'RTO', 'Remote Area', 'GST'].includes(charge.name) ||
      !['FIXED', 'PERCENTAGE'].includes(charge.type) ||
      !Number.isFinite(Number(charge.value)) ||
      Number(charge.value) < 0 ||
      typeof charge.enabled !== 'boolean'
    ) {
      notify('Please check your additional charges.', 'error');
      return;
    }
  }

  // Validate custom COD rules
  for (const rule of form.codRules || []) {
    if (
      !['FIXED', 'PERCENTAGE'].includes(rule.type) ||
      !Number.isFinite(Number(rule.minOrderValue)) ||
      Number(rule.minOrderValue) < 0 ||
      !Number.isFinite(Number(rule.value)) ||
      Number(rule.value) < 0 ||
      (
        rule.maxOrderValue !== '' &&
        rule.maxOrderValue !== null &&
        (
          !Number.isFinite(Number(rule.maxOrderValue)) ||
          Number(rule.maxOrderValue) <= Number(rule.minOrderValue)
        )
      )
    ) {
      notify('Please check your custom COD pricing rules.', 'error');
      return;
    }
  }
// Validate Risk Protection rules
for (const rule of form.riskRules || []) {
  if (
    !['OWNER', 'COURIER'].includes(rule.riskType) ||
    !['FIXED', 'PERCENTAGE'].includes(rule.type) ||
    !Number.isFinite(Number(rule.minOrderValue)) ||
    Number(rule.minOrderValue) < 0 ||
    !Number.isFinite(Number(rule.value)) ||
    Number(rule.value) < 0 ||
    typeof rule.enabled !== 'boolean'
  ) {
    notify('Please check your Risk Protection rules.', 'error');
    return;
  }
}
  try {
    const token = sessionStorage.getItem('shipnextToken');

    const payload = {
      ...form,

      name: form.name.trim(),

      slabs: form.slabs.map(slab => ({
        label: slab.label,
        from: Number(slab.from),
        to: Number(slab.to),
      })),

      rates: Object.fromEntries(
        ZONES.map(zone => [
          zone,
          (form.rates[zone] || []).map(rate =>
            rate === '' || rate === null || rate === undefined
              ? ''
              : Number(rate)
          ),
        ])
      ),

      charges: (form.charges || []).map(charge => ({
        ...charge,
        value: Number(charge.value),
      })),

      codRules: (form.codRules || []).map(rule => ({
        ...rule,
        minOrderValue: Number(rule.minOrderValue),
        maxOrderValue:
          rule.maxOrderValue === '' || rule.maxOrderValue == null
            ? null
            : Number(rule.maxOrderValue),
        value: Number(rule.value),
        enabled: rule.enabled !== false,
      })),

      riskRules: (form.riskRules || []).map(rule => ({
  ...rule,
  riskType: rule.riskType,
  type: rule.type,
  minOrderValue: Number(rule.minOrderValue),
  value: Number(rule.value),
  enabled: rule.enabled !== false,
})),
    };

    const isEditing = Boolean(form.id);

    const url = isEditing
      ? `${API_URL}/api/admin/rate-master/${form.id}`
      : `${API_URL}/api/admin/rate-master`;

    const response = await fetch(url, {
      method: isEditing ? 'PUT' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Unable to save rate card.');
    }

    await loadRateCards();

    addHistory(
      isEditing ? 'Updated rate card' : 'Created rate card',
      form.name.trim()
    );

    setShowEditor(false);

    notify(
      isEditing
        ? 'Rate card updated successfully.'
        : 'Rate card created successfully.'
    );

  } catch (error) {
    console.error('Rate card save error:', error);
    notify(error.message || 'Unable to save rate card.', 'error');
  }
}

 
async function toggleCard(card) {
  try {
    const token = sessionStorage.getItem('shipnextToken')

    const response = await fetch(
      `${API_URL}/api/admin/rate-master/${card.id}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          isActive: !card.isActive,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Unable to update rate card status.');
    }

    await loadRateCards();

    addHistory(
      card.isActive ? 'Deactivated rate card' : 'Activated rate card',
      card.name
    );

    notify(
      card.isActive
        ? 'Rate card deactivated successfully.'
        : 'Rate card activated successfully.'
    );

  } catch (error) {
    console.error('Rate card status error:', error);
    notify(error.message || 'Unable to update rate card status.', 'error');
  }
}

  async function deleteCard(card) {
  const confirmed = window.confirm(
    `Are you sure you want to permanently delete "${card.name}"?`
  );

  if (!confirmed) return;

  try {
    const token = sessionStorage.getItem('shipnextToken')

    const response = await fetch(
      `${API_URL}/api/admin/rate-master/${card.id}`,
      {
        method: 'DELETE',
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Unable to delete rate card.');
    }

    await loadRateCards();

    addHistory('Deleted rate card', card.name);
    notify('Rate card deleted successfully.');

  } catch (error) {
    console.error('Rate card deletion error:', error);
    notify(error.message || 'Unable to delete rate card.', 'error');
  }
}
async function assignCard(event) {
  event.preventDefault();

  if (!selectedCustomer || !selectedCard) {
    notify('Select both a customer and a rate card.', 'error');
    return;
  }

  if (selectedCouriers.length === 0) {
    notify('Select at least one courier company.', 'error');
    return;
  }

  const card = cards.find(item => item.id === selectedCard);

  if (!card) {
    notify('Selected rate card was not found.', 'error');
    return;
  }

  if (!card.isActive) {
    notify('Activate the rate card before assigning it.', 'error');
    return;
  }

  try {
    const token = sessionStorage.getItem('shipnextToken');

    const response = await fetch(
      `${API_URL}/api/admin/rate-master/assignments`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          customerId: selectedCustomer,
          rateMasterId: selectedCard,
          courierPartners: selectedCouriers,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Unable to assign rate card.');
    }

    await loadRateCards();

    addHistory('Assigned rate card', card.name);

    setSelectedCustomer('');
    setSelectedCard('');
    setSelectedCouriers([]);

    notify('Rate card and courier companies assigned successfully.');

  } catch (error) {
    console.error('Rate card assignment error:', error);
    notify(error.message || 'Unable to assign rate card.', 'error');
  }
}

async function removeAssignment(assignment) {
  const confirmed = window.confirm(
    `Remove the rate card assignment for ${assignment.customerName || assignment.email}?`
  );

  if (!confirmed) return;

  try {
    const token = sessionStorage.getItem('shipnextToken')
    const response = await fetch(
      `${API_URL}/api/admin/rate-master/assignments/${assignment.customerId}`,
      {
        method: 'DELETE',
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Unable to remove assignment.');
    }

    await loadRateCards();

    addHistory('Removed customer assignment', assignment.cardName);
    notify('Customer assignment removed successfully.');

  } catch (error) {
    console.error('Assignment removal error:', error);
    notify(error.message || 'Unable to remove assignment.', 'error');
  }
}

function downloadTemplate() {
  const headers = [
    'rate_card_name',
    'description',
    'weight_from_grams',
    'weight_to_grams',
    'zone_a',
    'zone_b',
    'zone_c',
    'zone_d',
    'zone_e'
  ];

  const examples = [
    ['Premium Plan', 'Premium customer rates', 0, 500, 35, 40, 45, 50, ''],
    ['Premium Plan', 'Premium customer rates', 500, 1000, 50, 55, 60, 65, 70],
    ['Premium Plan', 'Premium customer rates', 1000, 2000, 75, 80, 85, 90, 95]
  ];

  const csv = [
    headers,
    ...examples
  ].map(row => row.join(',')).join('\n');

  const blob = new Blob([csv], {
    type: 'text/csv;charset=utf-8;'
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = 'shipnext-rate-master-template.csv';
  link.click();

  URL.revokeObjectURL(url);
}

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);

  if (lines.length < 2) {
    throw new Error('CSV must contain a header and at least one data row.');
  }

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());

  const required = [
    'rate_card_name',
    'weight_from_grams',
    'weight_to_grams',
    'zone_a',
    'zone_b',
    'zone_c',
    'zone_d',
    'zone_e'
  ];

  const missing = required.filter(h => !headers.includes(h));

  if (missing.length) {
    throw new Error(`Missing CSV columns: ${missing.join(', ')}`);
  }

  const getValue = (values, column) => {
    const index = headers.indexOf(column);
    return index === -1 ? '' : (values[index] || '').trim();
  };

  return lines.slice(1)
    .filter(line => line.trim())
    .map((line, index) => {
      const values = line.split(',');

      const rates = {};

      for (const zone of ZONES) {
        const value = getValue(values, `zone_${zone.toLowerCase()}`);

        rates[zone] = value === '' ? null : Number(value);
      }

      const fromValue = getValue(values, 'weight_from_grams');
      const toValue = getValue(values, 'weight_to_grams');

      return {
        rowNumber: index + 2,
        rate_card_name: getValue(values, 'rate_card_name'),
        description: getValue(values, 'description'),
        weight_from_grams: fromValue === '' ? NaN : Number(fromValue),
        weight_to_grams: toValue === '' ? NaN : Number(toValue),
        rates
      };
    });
}
async function handleCSV(event) {
  const file = event.target.files?.[0];

  if (!file) return;

  setCsvFileName(file.name);
  setCsvRows([]);
  setCsvErrors([]);

  try {
    const extension = file.name.split('.').pop().toLowerCase();

    let rows = [];

    if (extension === 'csv') {
      const text = await file.text();
      rows = parseCSV(text);

    } else if (extension === 'xlsx' || extension === 'xls') {
      const buffer = await file.arrayBuffer();

      const workbook = XLSX.read(buffer, { type: 'array' });

      const firstSheetName = workbook.SheetNames[0];

      if (!firstSheetName) {
        throw new Error('Excel workbook contains no worksheets.');
      }

      const worksheet = workbook.Sheets[firstSheetName];

      const sheetRows = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: '',
        raw: false,
      });

      if (sheetRows.length < 2) {
        throw new Error('Excel file must contain headers and at least one data row.');
      }
    const normalizeHeader = (header) =>
  String(header ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_()]+/g, '')
    .replace(/[^a-z0-9]/g, '');

const headers = sheetRows[0].map(normalizeHeader);
console.log('Excel original headers:', sheetRows[0]);
console.log('Excel normalized headers:', headers);
const aliases = {
  rate_card_name: [
    'ratecardname',
    'ratecard',
    'cardname',
    'name'
  ],
  weight_from_grams: [
    'weightfromgrams',
    'fromgrams',
    'weightfrom',
    'fromweightgrams',
    'from'
  ],
  weight_to_grams: [
    'weighttograms',
    'tograms',
    'weightto',
    'toweightgrams',
    'to'
  ],
  zone_a: ['zonea', 'a', 'ratea'],
  zone_b: ['zoneb', 'b', 'rateb'],
  zone_c: ['zonec', 'c', 'ratec'],
  zone_d: ['zoned', 'd', 'rated'],
  zone_e: ['zonee', 'e', 'ratee'],
};

const findColumn = (field) =>
  headers.findIndex(header =>
    aliases[field].includes(header)
  );

const columnIndexes = Object.fromEntries(
  Object.keys(aliases).map(field => [
    field,
    findColumn(field)
  ])
);

const required = [
  'rate_card_name',
  'weight_from_grams',
  'weight_to_grams'
];

const missing = required.filter(
  field => columnIndexes[field] === -1
);

if (missing.length) {
  throw new Error(
    `Missing required Excel columns: ${missing.join(', ')}`
  );
}

if (
  !['zone_a', 'zone_b', 'zone_c', 'zone_d', 'zone_e']
    .some(field => columnIndexes[field] !== -1)
) {
  throw new Error('At least one zone rate column (A-E) is required.');
}

      const getValue = (values, column) => {
  const index = columnIndexes[column];

  return index === -1
    ? ''
    : String(values[index] ?? '').trim();
};

      rows = sheetRows
        .slice(1)
        .map((values, index) => {
          const rates = {};

          for (const zone of ZONES) {
            const value = getValue(values, `zone_${zone.toLowerCase()}`);

            rates[zone] = value === '' ? null : Number(value);
          }

          const fromValue = getValue(values, 'weight_from_grams');
          const toValue = getValue(values, 'weight_to_grams');

          return {
            rowNumber: index + 2,
            rate_card_name: getValue(values, 'rate_card_name'),
            description: getValue(values, 'description'),
            weight_from_grams: fromValue === '' ? NaN : Number(fromValue),
            weight_to_grams: toValue === '' ? NaN : Number(toValue),
            rates,
          };
        })
        .filter(row =>
          row.rate_card_name ||
          Number.isFinite(row.weight_from_grams) ||
          Number.isFinite(row.weight_to_grams)
        );

    } else {
      throw new Error('Please select a CSV or Excel file (.csv, .xlsx, .xls).');
    }

    if (rows.length === 0) {
      throw new Error('The uploaded file contains no valid data rows.');
    }

    const errors = [];
    const first = rows[0];

    if (!first.rate_card_name) {
      errors.push('Rate card name is required.');
    }

    rows.forEach(row => {
      if (!row.rate_card_name) {
        errors.push(`Row ${row.rowNumber}: Rate card name is required.`);
      } else if (
        row.rate_card_name.trim().toLowerCase() !==
        first.rate_card_name.trim().toLowerCase()
      ) {
        errors.push(`Row ${row.rowNumber}: Only one rate card is allowed per file.`);
      }

      if (
        !Number.isInteger(row.weight_from_grams) ||
        !Number.isInteger(row.weight_to_grams) ||
        row.weight_from_grams < 0 ||
        row.weight_to_grams <= row.weight_from_grams
      ) {
        errors.push(`Row ${row.rowNumber}: Invalid weight range.`);
      }

      const configuredRates = ZONES.filter(zone => row.rates[zone] !== null);

      if (configuredRates.length === 0) {
        errors.push(`Row ${row.rowNumber}: Enter at least one zone rate.`);
      }

      configuredRates.forEach(zone => {
        const rate = row.rates[zone];

        if (!Number.isFinite(rate) || rate < 0) {
          errors.push(`Row ${row.rowNumber}: Invalid rate for zone ${zone}.`);
        }
      });
    });

    const sorted = [...rows].sort(
      (a, b) => a.weight_from_grams - b.weight_from_grams
    );

    for (let i = 1; i < sorted.length; i++) {
      if (
        sorted[i].weight_from_grams <
        sorted[i - 1].weight_to_grams
      ) {
        errors.push(
          `Row ${sorted[i].rowNumber}: Weight slabs overlap.`
        );
      }
    }

    const descriptions = new Set(
      rows.map(row => row.description.trim())
    );

    if (descriptions.size > 1) {
      errors.push('Use the same description for every row in the rate card.');
    }

    setCsvRows(rows);
    setCsvErrors(errors);

  } catch (error) {
    console.error('Rate file parsing error:', error);
    setCsvErrors([error.message]);
  }
}
async function importCSV() {
  if (csvErrors.length > 0 || csvRows.length === 0) {
    notify('Please fix CSV validation errors first.', 'error');
    return;
  }

  setImportLoading(true);

  try {
    const sortedRows = [...csvRows].sort(
      (a, b) => a.weight_from_grams - b.weight_from_grams
    );

    const slabs = sortedRows.map(row => ({
      from: row.weight_from_grams,
      to: row.weight_to_grams,
      label: `${row.weight_from_grams}-${row.weight_to_grams} g`
    }));

    const rates = Object.fromEntries(
      ZONES.map(zone => [
        zone,
        sortedRows.map(row => row.rates[zone])
      ])
    );

    const card = {
      name: sortedRows[0].rate_card_name.trim(),
      description: sortedRows[0].description || '',
      slabs,
      rates,
      charges: []
    };

    const token = sessionStorage.getItem('shipnextToken');

    if (!token) {
      throw new Error('Authentication required. Please log in again.');
    }

    const response = await fetch(
      `${API_URL}/api/admin/rate-master/import`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          mode: importMode,
          card
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Rate card import failed.');
    }

    notify(result.message || 'Rate card imported successfully.', 'success');

    clearCSV();
    await loadRateCards();

  } catch (error) {
    console.error('Rate Master CSV import error:', error);
    notify(error.message || 'Unable to import rate card.', 'error');
  } finally {
    setImportLoading(false);
  }
}


  function clearCSV() {
    setCsvRows([]);
    setCsvErrors([]);
    setCsvFileName('');
    if (fileRef.current) fileRef.current.value = '';
  }
function renderOverview() {
  const totalSlabs = cards.reduce(
    (sum, card) => sum + (card.slabs?.length || 0),
    0
  );

  return (
    <>
      <div className="rm-stats-grid">
        <StatCard
          icon={<CreditCard />}
          label="Total Rate Cards"
          value={cards.length}
          note="View all rate cards"
          onClick={() => setActiveTab('cards')}
        />

        <StatCard
          icon={<Activity />}
          label="Active Rate Cards"
          value={activeCards.length}
          note="Currently active"
          onClick={() => setActiveTab('cards')}
        />

        <StatCard
          icon={<Users />}
          label="Assigned Customers"
          value={assignedCount}
          note="View customer assignments"
          onClick={() => setActiveTab('assignments')}
        />

        <StatCard
          icon={<Package />}
          label="Weight Slabs"
          value={totalSlabs}
          note="Across all rate cards"
          onClick={() => setActiveTab('cards')}
        />
      </div>

      <section className="rm-panel">
        <div className="rm-panel-heading">
          <div>
            <span className="rm-eyebrow">MANAGEMENT</span>
            <h2>Rate Master Overview</h2>
            <p>Manage customer-specific shipping prices from one place.</p>
          </div>

          <button className="rm-primary-btn" onClick={openNewCard}>
            <Plus size={17} /> Create Rate Card
          </button>
        </div>

        <div className="rm-zone-strip">
          {ZONES.map(zone => (
            <div className="rm-zone-box" key={zone}>
              <span>ZONE</span>
              <strong>{zone}</strong>
              <small>Pricing group</small>
            </div>
          ))}
        </div>

        <div className="rm-info-banner">
          <AlertCircle size={19} />
          <div>
            <strong>Standard pricing remains unchanged</strong>
            <p>
              Customers without an assigned special rate card will continue
              using the existing ShipNext standard calculator.
            </p>
          </div>
        </div>
      </section>

      <section className="rm-panel">
        <div className="rm-panel-heading">
          <div>
            <span className="rm-eyebrow">RECENT ACTIVITY</span>
            <h2>Latest Changes</h2>
          </div>

          <button
            className="rm-text-btn"
            onClick={() => {
              setActiveTab('history');
              loadHistory();
            }}
          >
            View History
          </button>
        </div>

        {history.length === 0 ? (
          <EmptyState text="No rate-card activity yet." />
        ) : (
          <div className="rm-activity-list">
            {history.slice(0, 5).map(item => (
              <div className="rm-activity-row" key={item.id}>
                <span className="rm-activity-icon">
                  <History size={16} />
                </span>
                <div>
                  <strong>{item.action || 'Rate card activity'}</strong>
                  <p>
                    {item.rateMaster?.name ||
                      item.details?.name ||
                      'Rate card'}
                  </p>
                </div>
                <small>
                  {item.createdAt
                    ? new Date(item.createdAt).toLocaleString('en-IN')
                    : '—'}
                </small>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

  function renderCards() {
    return (
      <section className="rm-panel">
        <div className="rm-panel-heading">
          <div>
            <span className="rm-eyebrow">PRICING CONFIGURATION</span>
            <h2>Customer Rate Cards</h2>
            <p>Create and manage special prices for selected customers.</p>
          </div>
          <button className="rm-primary-btn" onClick={openNewCard}>
            <Plus size={17} /> New Rate Card
          </button>
        </div>

        <div className="rm-toolbar">
          <div className="rm-search">
            <Search size={17} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search rate cards..."
            />
          </div>
          <div className="rm-filter">
            <Filter size={16} />
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <EmptyState text="No rate cards found. Create your first customer rate card." />
        ) : (
          <div className="rm-card-grid">
            {filteredCards.map(card => (
              <article className="rm-rate-card" key={card.id}>
                <div className="rm-rate-card-top">
                  <span className={`rm-status ${card.isActive ? 'active' : 'inactive'}`}>
                    {card.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                  <span className="rm-card-menu-label">CUSTOMER PRICING</span>
                </div>

                <h3>{card.name}</h3>
                <p>{card.description || 'Customer-specific shipping rate card'}</p>

                <div className="rm-card-meta">
                  <span><Package size={15} /> {card.slabs.length} slabs</span>
                  <span><Activity size={15} /> 5 zones</span>
                </div>

                <div className="rm-card-preview">
                  <span>ZONE A · FIRST SLAB</span>
                  <strong>{money(card.rates.A?.[0])}</strong>
                </div>

                <div className="rm-card-actions">
                  <button onClick={() => openEditCard(card)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button onClick={() => duplicateCard(card)}>
                    <Copy size={14} /> Duplicate
                  </button>
                  <button onClick={() => toggleCard(card)}>
                    <Power size={14} /> {card.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button className="danger" onClick={() => deleteCard(card)}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  function renderAssignments() {
    return (
      <>
        <section className="rm-panel">
          <div className="rm-panel-heading">
            <div>
              <span className="rm-eyebrow">CUSTOMER PRICING</span>
              <h2>Assign Rate Card</h2>
              <p>Choose a customer and assign their special rate card.</p>
            </div>
          </div>

          <form className="rm-assignment-form" onSubmit={assignCard}>
            <label>
              Select Customer
              <select
                value={selectedCustomer}
                onChange={e => setSelectedCustomer(e.target.value)}
                required
              >
                <option value="">Choose a customer</option>
                {customers.map(customer => (
                  <option key={customer.id} value={customer.id}>
                    {customer.companyName || customer.name || customer.email}
                    {customer.email ? ` — ${customer.email}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Select Rate Card
              <select
                value={selectedCard}
                onChange={e => setSelectedCard(e.target.value)}
                required
              >
                <option value="">Choose an active rate card</option>
                {activeCards.map(card => (
                  <option key={card.id} value={card.id}>{card.name}</option>
                ))}
              </select>
            </label>
             
<div className="rm-courier-selection">
  <label className="rm-courier-heading">
    Select Courier Companies
  </label>

  <div className="rm-courier-options">
    {COURIER_OPTIONS.map(courier => (
      <label
        key={courier.value}
        className={`rm-courier-option ${
          selectedCouriers.includes(courier.value)
            ? 'selected'
            : ''
        }`}
      >
        <input
          type="checkbox"
          checked={selectedCouriers.includes(courier.value)}
          onChange={e => {
            setSelectedCouriers(previous =>
              e.target.checked
                ? [...previous, courier.value]
                : previous.filter(value => value !== courier.value)
            );
          }}
        />

        <span>{courier.label}</span>
      </label>
    ))}
  </div>
</div>

            <button className="rm-primary-btn" type="submit">
              <Users size={17} /> Assign Rate Card
            </button>
          </form>
          {loadingCustomers && <p className="rm-muted">Loading customers...</p>}
        </section>

        <section className="rm-panel">
          <div className="rm-panel-heading">
            <div>
              <span className="rm-eyebrow">ASSIGNMENT RECORDS</span>
              <h2>Customer Assignments</h2>
            </div>
            <span className="rm-count">{assignments.length} assigned</span>
          </div>

          {assignments.length === 0 ? (
            <EmptyState text="No special rate cards assigned yet." />
          ) : (
            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Email</th>
                    <th>Assigned Rate Card</th>
<th>Courier Companies</th>
<th>Assigned On</th>
                    <th>Action</th>
                  </tr>
                </thead>
              

<tbody>
  {assignments.map(item => (
    <tr key={item.id}>
      {/* Customer */}
      <td>
        <strong>
          {item.customer?.companyName ||
            item.customer?.name ||
            'N/A'}
        </strong>
      </td>

      {/* Email */}
      <td>
        {item.customer?.email || 'N/A'}
      </td>

      {/* Assigned Rate Card */}
      <td>
        <span className="rm-rate-card-name">
          {item.rateMaster?.name || 'N/A'}
        </span>
      </td>

      {/* Courier Companies */}
      <td>
        <div className="rm-assigned-couriers">
          {(item.couriers || []).map(courier => (
            <span
              key={courier.id}
              className="rm-courier-tag"
            >
              {COURIER_OPTIONS.find(
                option => option.value === courier.courierPartner
              )?.label || courier.courierPartner}
            </span>
          ))}
        </div>
      </td>

      {/* Assigned On */}
      <td>
        {item.assignedAt
          ? new Date(item.assignedAt).toLocaleString('en-IN')
          : 'N/A'}
      </td>

      {/* Action */}
      <td>
        <button
          type="button"
          className="rm-icon-btn danger"
          onClick={() => removeAssignment(item)}
          title="Remove assignment"
        >
          <Trash2 size={16} />
        </button>
      </td>
    </tr>
  ))}
</tbody>


              </table>
            </div>
          )}
        </section>
      </>
    );
  }

  function renderImport() {
    return (
      <>
        <section className="rm-panel">
          <div className="rm-panel-heading">
            <div>
              <span className="rm-eyebrow">BULK OPERATIONS</span>
             <h2>Bulk Rate Import</h2>
<p>Upload a CSV or Excel file and validate the data before importing.</p>
            </div>
            <button className="rm-secondary-btn" onClick={downloadTemplate}>
              <Download size={16} /> Download Template
            </button>
          </div>

          <div className="rm-import-options">
            <label>
              Import behaviour
              <select
                value={importMode}
                onChange={e => setImportMode(e.target.value)}
              >
                <option value="CREATE">Create new records</option>
                <option value="UPDATE">Update existing records</option>
              </select>
            </label>
          
            
          </div>

          <div
            className="rm-upload-zone"
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file && fileRef.current) {
                const transfer = new DataTransfer();
                transfer.items.add(file);
                fileRef.current.files = transfer.files;
                handleCSV({ target: fileRef.current });
              }
            }}
          >
           <span className="rm-upload-icon">
  <Upload size={25} />
</span>

<strong>Choose a CSV or Excel file</strong>

<p>
  Supported formats: CSV (.csv), Excel (.xlsx, .xls).
  Upload one complete rate card with weight slabs and Zone A–E rates.
</p>


            <input
              ref={fileRef}
              type="file"
             accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleCSV}
              hidden
            />
          </div>

          {csvFileName && (
            <div className="rm-file-selected">
              <FileSpreadsheet size={19} />
              <span>{csvFileName}</span>
              <button onClick={clearCSV}><X size={17} /></button>
            </div>
          )}
        </section>

        {(csvRows.length > 0 || csvErrors.length > 0) && (
          <section className="rm-panel">
            <div className="rm-panel-heading">
              <div>
                <span className="rm-eyebrow">VALIDATION RESULTS</span>
                <h2>Import Preview</h2>
              </div>
              <span className={`rm-status ${csvErrors.length ? 'inactive' : 'active'}`}>
                {csvErrors.length ? 'ERRORS FOUND' : 'VALIDATION PASSED'}
              </span>
            </div>

            <div className="rm-validation-stats">
              <div><strong>{csvRows.length}</strong><span>Total rows</span></div>
              <div><strong>{Math.max(0, csvRows.length - csvErrors.length)}</strong><span>Potentially valid</span></div>
              <div><strong>{csvErrors.length}</strong><span>Validation errors</span></div>
            </div>

            {csvErrors.length > 0 && (
              <div className="rm-error-list">
                {csvErrors.map((error, index) => (
                  <p key={index}><AlertCircle size={15} /> {error}</p>
                ))}
              </div>
            )}

           
{csvRows.length > 0 && (
  <div className="rm-table-wrap">
    <table className="rm-table">
      <thead>
        <tr>
          <th>Row</th>
          <th>Weight Range</th>
          {ZONES.map(zone => (
            <th key={zone}>Zone {zone}</th>
          ))}
        </tr>
      </thead>

      <tbody>
        {csvRows.map(row => (
          <tr key={row.rowNumber}>
            <td>{row.rowNumber}</td>
            <td>
              {row.weight_from_grams}–{row.weight_to_grams} g
            </td>

            {ZONES.map(zone => (
              <td key={zone}>
                {row.rates[zone] === null
                  ? 'Not configured'
                  : money(row.rates[zone])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)}

            <div className="rm-import-footer">
              <button className="rm-secondary-btn" onClick={clearCSV}>
                Clear Preview
              </button>
              <button
  className="rm-primary-btn"
  disabled={
    csvErrors.length > 0 ||
    csvRows.length === 0 ||
    importLoading
  }
  onClick={importCSV}
>
  {importLoading ? (
    <><RefreshCw size={16} /> Importing...</>
  ) : (
    <><Check size={16} /> Import Rate Card</>
  )}
</button>
            </div>
          </section>
        )}
      </>
    );
  }
  function renderHistory() {
  if (historyLoading) {
    return <EmptyState text="Loading rate-card history..." />;
  }

  if (historyError) {
    return <EmptyState text={historyError} />;
  }

  if (!history.length) {
    return <EmptyState text="No rate-card activity yet." />;
  }

  const actionLabels = {
    ASSIGNED: 'Rate card assigned',
    UNASSIGNED: 'Rate card unassigned',
    CREATED: 'Rate card created',
    UPDATED: 'Rate card updated',
    ACTIVATED: 'Rate card activated',
    DEACTIVATED: 'Rate card deactivated',
    DELETED: 'Rate card deleted',
    CSV_IMPORTED: 'Rate card imported',
    CSV_UPDATED: 'Rate card updated through import'
  };

  return (
    <div className="rm-history-list">
      {history.map(item => (
        <div className="rm-history-row" key={item.id}>
          <span className="rm-history-icon">
            <History size={16} />
          </span>

          <div className="rm-history-main">
            <strong>
              {actionLabels[item.action] || item.action}
            </strong>

            <p>{item.rateCardName}</p>

            {item.customer && (
              <div className="rm-history-meta">
                <span>
                  Customer: {item.customer.companyName ||
                    item.customer.name ||
                    'Customer'}
                </span>
                <small>
                  {item.customer.email || 'Email unavailable'}
                </small>
              </div>
            )}

            {item.courierPartners?.length > 0 && (
              <small>
                Couriers: {item.courierPartners.join(', ')}
              </small>
            )}

            {item.details && Object.entries(item.details).map(
              ([key, value]) => (
                <small key={key}>
                  {key}: {Array.isArray(value)
                    ? value.join(', ')
                    : typeof value === 'object' && value !== null
                      ? JSON.stringify(value)
                      : String(value ?? '—')}
                </small>
              )
            )}

            <small>
              {item.createdAt
                ? new Date(item.createdAt).toLocaleString('en-IN')
                : 'Date unavailable'}
            </small>
          </div>
        </div>
      ))}
    </div>
  );
}
  function renderEditor() {
    if (!showEditor) return null;

    return (
      <div className="rm-modal-backdrop" onMouseDown={e => {
        if (e.target === e.currentTarget) setShowEditor(false);
      }}>
        <section className="rm-editor-modal">
          <div className="rm-editor-header">
            <div>
              <span className="rm-eyebrow">RATE CONFIGURATION</span>
              <h2>{editing ? 'Edit Rate Card' : 'Create Rate Card'}</h2>
              <p>Configure customer-specific prices by zone and weight slab.</p>
            </div>
            <button className="rm-icon-btn" onClick={() => setShowEditor(false)}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={saveCard}>
            <div className="rm-editor-body">
              <div className="rm-form-grid">
                <label>
                  Rate Card Name *
                  <input
                    value={form.name}
                    onChange={e => updateForm('name', e.target.value)}
                    placeholder="e.g. Premium Customer Rates"
                    required
                  />
                </label>
                <label>
                  Description
                  <input
                    value={form.description}
                    onChange={e => updateForm('description', e.target.value)}
                    placeholder="Optional description"
                  />
                </label>
              </div>
<div className="rm-form-grid">
  <label>
    Slab Calculation Method *
    <select
      value={form.slabCalculationMethod || 'MATCHING'}
      onChange={e =>
        updateForm('slabCalculationMethod', e.target.value)
      }
    >
      <option value="MATCHING">
        Matching Slab — Charge only the applicable slab
      </option>
      <option value="CUMULATIVE">
        Cumulative Slabs — Add all applicable slab rates
      </option>
    </select>
  </label>
</div>
              <div className="rm-section-heading">
                <div>
                  <h3>Zone-wise Rate Matrix</h3>
                  <p>Enter a price for every zone and weight slab.</p>
                </div>
                <span className="rm-mini-tag">INR</span>
              </div>

             {/* ZONE SELECTOR */}
<div className="rm-zone-section">
  <div className="rm-section-heading">
    <div>
      <h3>Zone-wise Shipping Rates</h3>
      <p>Select a zone to manage its weight-based prices.</p>
    </div>
  </div>

  <div className="rm-zone-tabs">
    {ZONES.map(zone => (
      <button
        type="button"
        key={zone}
        className={`rm-zone-tab ${selectedZone === zone ? 'active' : ''}`}
        onClick={() => setSelectedZone(zone)}
      >
        Zone {zone}
      </button>
    ))}
  </div>

  <div className="rm-slab-price-list">
    {form.slabs.map((slab, index) => (
      <div className="rm-slab-price-row" key={slab.id}>
        <div className="rm-slab-price-info">
          <strong>{slab.label}</strong>
          <small>{slab.from}g – {slab.to}g</small>
        </div>

        <label className="rm-zone-price-field">
          Rate for Zone {selectedZone}
          <div className="rm-price-input">
            <span>₹</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.rates[selectedZone]?.[index] ?? ''}
              onChange={e =>
                updateRate(selectedZone, index, e.target.value)
              }
              placeholder="Enter rate"
            />
          </div>
        </label>
      </div>
    ))}

    {form.slabs.length === 0 && (
      <p className="rm-empty-state">Add weight slabs to enter zone rates.</p>
    )}
  </div>
</div>

              <div className="rm-section-heading">
                <div>
                  <h3>Weight Slabs</h3>
                  <p>Define the billing weight ranges in grams.</p>
                </div>
                <button type="button" className="rm-secondary-btn" onClick={addSlab}>
                  <Plus size={15} /> Add Slab
                </button>
              </div>

              <div className="rm-slab-list">
                {form.slabs.map((slab, index) => (
                  <div className="rm-slab-row" key={slab.id}>
                    <label>
                      Slab {index + 1} — From (g)
                      <input
                        type="number"
                        min="0"
                        value={slab.from}
                        onChange={e => updateSlab(index, 'from', e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      To (g)
                      <input
                        type="number"
                        min="1"
                        value={slab.to}
                        onChange={e => updateSlab(index, 'to', e.target.value)}
                        required
                      />
                    </label>
                    <div className="rm-slab-label">
                      <span>DISPLAY RANGE</span>
                      <strong>{slab.from}–{slab.to} g</strong>
                    </div>
                    <button
                      type="button"
                      className="rm-icon-btn danger"
                      onClick={() => removeSlab(index)}
                      title="Remove slab"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
                 {/* CUSTOM COD PRICING */}
<div className="rm-cod-section">
  <div className="rm-section-heading">
    <div>
      <h3>Custom COD Pricing</h3>
      <p>Configure COD charges based on shipment order value.</p>
    </div>

    <button
      type="button"
      className="rm-add-cod-btn"
      onClick={addCodRule}
    >
      <Plus size={15} />
      Add COD Rule
    </button>
  </div>

  <div className="rm-cod-rules-list">
    {(form.codRules || []).map((rule, index) => (
      <div className="rm-cod-rule-card" key={rule.id}>
        <div className="rm-cod-rule-header">
          <label className="rm-charge-toggle">
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={e =>
                updateCodRule(index, 'enabled', e.target.checked)
              }
            />
            <strong>COD Rule {index + 1}</strong>
          </label>

          <button
            type="button"
            className="rm-cod-delete-btn"
            onClick={() => removeCodRule(index)}
            title="Delete COD rule"
          >
            <Trash2 size={16} />
          </button>
        </div>

        <div className="rm-cod-rule-fields">
          <label>
            Minimum Order Value (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={rule.minOrderValue}
              onChange={e =>
                updateCodRule(index, 'minOrderValue', e.target.value)
              }
              disabled={!rule.enabled}
              placeholder="0"
            />
          </label>

          <label>
            Maximum Order Value (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={rule.maxOrderValue}
              onChange={e =>
                updateCodRule(index, 'maxOrderValue', e.target.value)
              }
              disabled={!rule.enabled}
              placeholder="No upper limit"
            />
          </label>

          <label>
            Charge Type
            <select
              value={rule.type}
              onChange={e =>
                updateCodRule(index, 'type', e.target.value)
              }
              disabled={!rule.enabled}
            >
              <option value="FIXED">Fixed Amount (₹)</option>
              <option value="PERCENTAGE">Percentage (%)</option>
            </select>
          </label>

          <label>
            COD Charge
            <input
              type="number"
              min="0"
              step="0.01"
              value={rule.value}
              onChange={e =>
                updateCodRule(index, 'value', e.target.value)
              }
              disabled={!rule.enabled}
              placeholder="Enter charge"
            />
          </label>
        </div>
      </div>
    ))}

    {(!form.codRules || form.codRules.length === 0) && (
      <p className="rm-empty-state">
        No COD pricing rules added. Click Add COD Rule to configure one.
      </p>
    )}
  </div>
</div>


{/* RISK PROTECTION CONFIGURATION */}
<div className="rm-cod-section rm-risk-section">
  <div className="rm-section-heading">
    <div>
      <h3>Risk Protection</h3>
      <p>
        Configure Owner Risk and Courier Risk charges based on shipment value.
      </p>
    </div>

    <button
      type="button"
      className="rm-add-cod-btn"
      onClick={addRiskRule}
    >
      <Plus size={15} />
      Add Risk Rule
    </button>
  </div>

  <div className="rm-cod-rules-list">
    {(form.riskRules || []).map((rule, index) => (
      <div className="rm-cod-rule-card" key={rule.id}>
        <div className="rm-cod-rule-header">
          <label className="rm-charge-toggle">
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={e =>
                updateRiskRule(index, 'enabled', e.target.checked)
              }
            />
            <strong>
              {rule.riskType === 'OWNER'
                ? 'Owner Risk'
                : 'Courier Risk'}
            </strong>
          </label>

          <button
            type="button"
            className="rm-cod-delete-btn"
            onClick={() => removeRiskRule(index)}
            title="Delete risk rule"
          >
            <Trash2 size={16} />
          </button>
        </div>

        <div className="rm-cod-rule-fields">
          <label>
            Risk Type
            <select
              value={rule.riskType}
              onChange={e =>
                updateRiskRule(index, 'riskType', e.target.value)
              }
              disabled={!rule.enabled}
            >
              <option value="OWNER">Owner Risk</option>
              <option value="COURIER">Carrier Risk</option>
            </select>
          </label>

          <label>
            Minimum Shipment Value (₹)
            <input
              type="number"
              min="0"
              step="0.01"
              value={rule.minOrderValue}
              onChange={e =>
                updateRiskRule(index, 'minOrderValue', e.target.value)
              }
              disabled={!rule.enabled}
              placeholder="500"
            />
          </label>

          <label>
            Charge Type
            <select
              value={rule.type}
              onChange={e =>
                updateRiskRule(index, 'type', e.target.value)
              }
              disabled={!rule.enabled}
            >
              <option value="FIXED">Fixed Amount (₹)</option>
              <option value="PERCENTAGE">Percentage (%)</option>
            </select>
          </label>

          <label>
            Risk Charge
            <input
              type="number"
              min="0"
              step="0.01"
              value={rule.value}
              onChange={e =>
                updateRiskRule(index, 'value', e.target.value)
              }
              disabled={!rule.enabled}
              placeholder="Enter charge"
            />
          </label>
        </div>
      </div>
    ))}

    {(!form.riskRules || form.riskRules.length === 0) && (
      <p className="rm-empty-state">
        No Risk Protection rules configured. Click Add Risk Rule to add one.
      </p>
    )}
  </div>
</div>

              <div className="rm-section-heading">

                <div>
                  <h3>Additional Charges</h3>
                  <p>Configure optional fixed or percentage-based charges.</p>
                </div>
              </div>

              <div className="rm-charge-grid">
                {form.charges.map((charge, index) => (
                  <div className="rm-charge-card" key={charge.name}>
                    <label className="rm-charge-toggle">
                      <input
                        type="checkbox"
                        checked={charge.enabled}
                        onChange={e => updateCharge(index, 'enabled', e.target.checked)}
                      />
                      <strong>{charge.name}</strong>
                    </label>
                    <label>
                      Charge Type
                      <select
                        value={charge.type}
                        onChange={e => updateCharge(index, 'type', e.target.value)}
                      >
                        <option value="FIXED">Fixed amount (₹)</option>
                        <option value="PERCENTAGE">Percentage (%)</option>
                      </select>
                    </label>
                    <label>
                      Value
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={charge.value}
                        onChange={e => updateCharge(index, 'value', e.target.value)}
                        disabled={!charge.enabled}
                      />
                    </label>
                  </div>
                ))}
              </div>

              <label className="rm-active-toggle">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={e => updateForm('isActive', e.target.checked)}
                />
                <span>
                  <strong>Activate this rate card</strong>
                  <small>Only active cards can be assigned to customers.</small>
                </span>
              </label>
            </div>

            <div className="rm-editor-footer">
              <button
                type="button"
                className="rm-secondary-btn"
                onClick={() => setShowEditor(false)}
              >
                Cancel
              </button>
              <button type="submit" className="rm-primary-btn">
                <Save size={16} /> {editing ? 'Save Changes' : 'Create Rate Card'}
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="rate-master-page">
      <header className="rm-page-header">
        <button className="rm-back-btn" onClick={() => navigate('/admin')}>
          <ArrowLeft size={17} /> Back to Dashboard
        </button>

        <div className="rm-header-content">
          <span className="rm-eyebrow">SHIPNEXT ADMIN CONTROL</span>
          <h1>Rate Master</h1>
          <p>Customer pricing, rate cards and shipping charge management</p>
        </div>

        <div className="rm-header-mark">
          <IndianRupee size={22} />
        </div>
      </header>

      <nav className="rm-tabs">
        <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} icon={<LayoutDashboard />} label="Overview" />
        <TabButton active={activeTab === 'cards'} onClick={() => setActiveTab('cards')} icon={<CreditCard />} label="Rate Cards" />
        <TabButton active={activeTab === 'assignments'} onClick={() => setActiveTab('assignments')} icon={<Users />} label="Assignments" />
        <TabButton active={activeTab === 'import'} onClick={() => setActiveTab('import')} icon={<Upload />} label="Bulk Import" />
        <TabButton active={activeTab === 'history'} onClick={() => setActiveTab('history')} icon={<History />} label="History" />
      </nav>

      {message && (
        <div className={`rm-toast ${messageType}`}>
          {messageType === 'error' ? <AlertCircle size={17} /> : <Check size={17} />}
          {message}
          <button onClick={() => setMessage('')}><X size={15} /></button>
        </div>
      )}

      <main className="rm-content">
        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'cards' && renderCards()}
        {activeTab === 'assignments' && renderAssignments()}
        {activeTab === 'import' && renderImport()}
        {activeTab === 'history' && renderHistory()}
      </main>

      {renderEditor()}
    </div>
  );
}

function TabButton({ active, onClick, icon, label }) {
  return (
    <button
      type="button"
      className={`rm-tab ${active ? 'active' : ''}`}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
function StatCard({ icon, label, value, note, onClick }) {
  return (
    <article
      className={`rm-stat-card ${onClick ? 'rm-stat-card-clickable' : ''}`}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (onClick && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <span className="rm-stat-icon">{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        <p>{note}</p>
      </div>
    </article>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rm-empty-state">
      <span><FileSpreadsheet size={25} /></span>
      <p>{text}</p>
    </div>
  );
}
