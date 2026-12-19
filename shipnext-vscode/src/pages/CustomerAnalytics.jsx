
import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  GeoJSON,
  useMap,
} from 'react-leaflet';

import 'leaflet/dist/leaflet.css';

import L from 'leaflet';

import './CustomerAnalytics.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TABS = ['Overview', 'Pickup', 'In Transit', 'NDR / NPR', 'RTO'];

const COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#9333ea',
  '#ef4444',
  '#0891b2',
];

// Configure Leaflet's default marker icons
delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Chart colours
const CHART_COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#06b6d4',
];

// Safely convert values to numbers
const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

// Format percentages
const percentage = (value, total) => {
  if (!total) return '0.0%';
  return `${((value / total) * 100).toFixed(1)}%`;
};

// Convert date values safely
const formatDate = (value) => {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

// Normalize shipment status
const normalizeStatus = (status = '') =>
  String(status).trim().toUpperCase().replace(/[\s-]+/g, '_');
// Extract shipment list from API response
const extractShipments = (result) => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.shipments)) return result.shipments;
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.data?.shipments)) return result.data.shipments;
  return [];
};

// Identify shipment status
const getShipmentCategory = (shipment) => {
  const status = normalizeStatus(
    shipment?.status || shipment?.shipmentStatus || ''
  );

  if (status.includes('LOST') || status.includes('DAMAGED')) {
    return 'Lost / Damaged';
  }

  if (status.includes('RTO') && status.includes('DELIVER')) {
    return 'RTO Delivered';
  }

  if (status.includes('RTO')) {
    return 'RTO In Transit';
  }

  if (status.includes('NDR')) return 'NDR';
  if (status.includes('OFD') || status.includes('OUT_FOR_DELIVERY')) {
    return 'OFD';
  }

  if (status.includes('DELIVER')) return 'Delivered';

  if (status.includes('PICKUP_PENDING') || status === 'PENDING') {
    return 'Pickup Pending';
  }

  if (status.includes('PICKED')) return 'Picked Up';
  if (status.includes('CANCEL')) return 'Cancelled';
  if (status.includes('TRANSIT')) return 'In Transit';

  return 'Other';
};

// Count shipment categories
const countCategory = (shipments, category) =>
  shipments.filter(
    (shipment) => getShipmentCategory(shipment) === category
  ).length;





const INDIA_CENTER = [22.9734, 78.6569];

const INDIA_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Puducherry',
  'Chandigarh',
  'Andaman and Nicobar Islands',
  'Lakshadweep',
  'Dadra and Nagar Haveli and Daman and Diu',
];

const normalizeLocation = (value = '') =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const getDeliveryState = (shipment) => {
  const address = normalizeLocation(shipment.deliveryAddress);

  return INDIA_STATES.find((state) => {
    const normalizedState = normalizeLocation(state);

    return (
      ` ${address} `.includes(` ${normalizedState} `) ||
      address === normalizedState
    );
  }) || null;
};
const normalize = (value) =>
  String(value || '').toUpperCase().replace(/[\s-]+/g, '_');

const getStatus = (shipment) =>
  normalize(shipment.status);

const getNdrRecords = (shipment) =>
  Array.isArray(shipment.ndrRecords) ? shipment.ndrRecords : [];

const getRtoRecords = (shipment) =>
  Array.isArray(shipment.rtoRecords) ? shipment.rtoRecords : [];

const isNdrActionRequired = (record) =>
  ['OPEN', 'ACTION_REQUIRED'].includes(normalize(record.status));

const isRtoActive = (record) =>
  ['INITIATED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(
    normalize(record.status)
  );

const getLatestRecord = (records, dateField) =>
  [...records].sort(
    (a, b) =>
      new Date(b[dateField] || 0) - new Date(a[dateField] || 0)
  )[0] || null;



const getDate = (shipment) => {
  const value =
    shipment.createdAt ||
    shipment.bookingDate ||
    shipment.createdOn ||
    shipment.processingDate;

  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getCourier = (shipment) =>
  shipment.courierPartner || shipment.courier || 'Not assigned';

const getPickupCity = (shipment) =>
  shipment.pickupCity ||
  shipment.pickupAddress?.city ||
  shipment.originCity ||
  'Not available';

const getCoordinates = (shipment) => {
  const latitude = Number(
    shipment.pickupLatitude ??
    shipment.pickupLat ??
    shipment.pickupAddress?.latitude
  );

  const longitude = Number(
    shipment.pickupLongitude ??
    shipment.pickupLng ??
    shipment.pickupAddress?.longitude
  );

  if (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  ) {
    return [latitude, longitude];
  }

  return null;
};

const isStatus = (status, values) => values.includes(status);

const downloadCSV = (filename, rows) => {
  if (!rows.length) {
    alert('No data available to export.');
    return;
  }

  const headers = Object.keys(rows[0]);

  const escapeCSV = (value) =>
    `"${String(value ?? '').replace(/"/g, '""')}"`;

  const csv = [
    headers.map(escapeCSV).join(','),
    ...rows.map((row) =>
      headers.map((header) => escapeCSV(row[header])).join(',')
    ),
  ].join('\n');

  const blob = new Blob([csv], {
    type: 'text/csv;charset=utf-8;',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
};

function MetricCard({ label, value, detail, color = 'blue' }) {
  return (
    <div className={`ca-metric-card ca-${color}`}>
      <span className="ca-metric-label">{label}</span>
      <strong className="ca-metric-value">{value}</strong>
      {detail && <span className="ca-metric-detail">{detail}</span>}
    </div>
  );
}

function Section({ title, action, children }) {
  return (
    <section className="ca-section">
      <div className="ca-section-heading">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}


function ShipmentMap({ shipments }) {
  const [mapShipments, setMapShipments] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [mapError, setMapError] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;

    async function loadMapLocations() {
      try {
        setLoading(true);
        setMapError('');

        const token = sessionStorage.getItem('shipnextToken');

        const response = await fetch(
          `${API_URL}/api/shipments/map-locations`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || 'Unable to load map locations.');
        }

        if (!cancelled) {
          setMapShipments(data.shipments || []);
        }
      } catch (error) {
        if (!cancelled) {
          setMapError(error.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadMapLocations();

    return () => {
      cancelled = true;
    };
  }, [shipments]);

  const markers = mapShipments.flatMap((shipment) => {
    const result = [];

    if (shipment.pickup) {
      result.push({
        id: `${shipment.id}-pickup`,
        position: [
          shipment.pickup.latitude,
          shipment.pickup.longitude,
        ],
        type: 'Pickup',
        shipment,
        location: shipment.pickup,
      });
    }

    if (shipment.delivery) {
      result.push({
        id: `${shipment.id}-delivery`,
        position: [
          shipment.delivery.latitude,
          shipment.delivery.longitude,
        ],
        type: 'Delivery',
        shipment,
        location: shipment.delivery,
      });
    }

    return result;
  });

  if (loading) {
    return (
      <div className="ca-empty">
        Loading shipment locations...
      </div>
    );
  }

  if (mapError) {
    return (
      <div className="ca-empty">
        <h3>Unable to load shipment map</h3>
        <p>{mapError}</p>
      </div>
    );
  }

  if (!markers.length) {
    return (
      <div className="ca-empty">
        <h3>Shipment locations unavailable</h3>
        <p>
          Coordinates could not be retrieved for your shipment PIN codes.
          Please check your Mappls Location Coordinates entitlement.
        </p>
      </div>
    );
  }

  return (
    <div className="ca-map-wrapper">
      <MapContainer
        center={markers[0].position}
        zoom={5}
        scrollWheelZoom
        className="ca-map"
      >
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {markers.map((marker) => (
          <Marker
            key={marker.id}
            position={marker.position}
          >
            <Popup>
              <strong>{marker.type} Location</strong>
              <br />
              Tracking ID: {marker.shipment.trackingId}
              <br />
              PIN: {marker.location.pincode}
              <br />
              {marker.location.city}, {marker.location.state}
              <br />
              Status: {marker.shipment.status}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function RtoStateLayer({
  geoJson,
  stateData,
  selectedState,
  onSelectState,
}) {
  const map = useMap();

  useEffect(() => {
    if (!geoJson) return;

    const stateLookup = new Map(
      stateData.map((item) => [
        normalizeLocation(item.state),
        item,
      ])
    );

    const getStateName = (feature) =>
      feature.properties?.NAME_1 ||
      feature.properties?.ST_NM ||
      feature.properties?.name ||
      feature.properties?.NAME ||
      '';

    const getColor = (percentage) => {
      if (percentage >= 50) return '#991b1b';
      if (percentage >= 30) return '#dc2626';
      if (percentage >= 15) return '#f97316';
      if (percentage > 0) return '#fbbf24';
      return '#334155';
    };

    const layer = L.geoJSON(geoJson, {
      style: (feature) => {
        const stateName = getStateName(feature);
        const item = stateLookup.get(
          normalizeLocation(stateName)
        );

        const isSelected =
          normalizeLocation(stateName) ===
          normalizeLocation(selectedState);

        return {
          fillColor: getColor(item?.rtoPercentage || 0),
          color: isSelected ? '#ffffff' : '#64748b',
          weight: isSelected ? 2.5 : 1,
          fillOpacity: item ? 0.85 : 0.25,
        };
      },

      onEachFeature: (feature, featureLayer) => {
        const stateName = getStateName(feature);

        const item = stateLookup.get(
          normalizeLocation(stateName)
        );

        featureLayer.bindTooltip(
          `${stateName} | Shipments: ${item?.totalShipments || 0} | RTO: ${item?.rtoShipments || 0} | RTO Rate: ${(item?.rtoPercentage || 0).toFixed(1)}%`
        );

        featureLayer.on({
          click: () => {
            onSelectState(stateName);
          },
        });
      },
    });

    layer.addTo(map);

    return () => {
      map.removeLayer(layer);
    };
  }, [map, geoJson, stateData, selectedState, onSelectState]);

  return null;
}

function RtoIndiaMap({
  stateData,
  selectedState,
  onSelectState,
}) {
  const [geoJson, setGeoJson] = useState(null);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    let active = true;

    fetch(
      'https://raw.githubusercontent.com/geohacker/india/master/state/india_state.geojson'
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error('Unable to load India map');
        }
        return response.json();
      })
      .then((data) => {
        if (active) setGeoJson(data);
      })
      .catch(() => {
        if (active) setMapError(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="ca-rto-map">
      {mapError ? (
        <p>Unable to load the India map. Please check your internet connection.</p>
      ) : !geoJson ? (
        <p>Loading India map...</p>
      ) : (
        <MapContainer
          center={[22.9734, 78.6569]}
          zoom={4}
          scrollWheelZoom={false}
          style={{
            height: '360px',
            width: '100%',
            background: '#0f172a',
            borderRadius: '12px',
          }}
        >
          <RtoStateLayer
            geoJson={geoJson}
            stateData={stateData}
            selectedState={selectedState}
            onSelectState={onSelectState}
          />
        </MapContainer>
      )}

      <div className="ca-rto-map-legend">
        <span>RTO Rate</span>
        <span><i style={{ background: '#fbbf24' }} /> Below 15%</span>
        <span><i style={{ background: '#f97316' }} /> 15–29%</span>
        <span><i style={{ background: '#dc2626' }} /> 30–49%</span>
        <span><i style={{ background: '#991b1b' }} /> 50%+</span>
        <span><i style={{ background: '#334155' }} /> No matched data</span>
      </div>
    </div>
  );
}
export default function CustomerAnalytics() {
  const [activeTab, setActiveTab] = useState('Overview');
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
const [selectedRtoCity, setSelectedRtoCity] = useState('');
const [selectedRtoState, setSelectedRtoState] = useState('');
  useEffect(() => {
    const fetchShipments = async () => {
      try {
        setLoading(true);
        setError('');

        const token = sessionStorage.getItem('shipnextToken');

        if (!token) {
          throw new Error('Please log in again to view your analytics.');
        }

        const response = await fetch(`${API_URL}/api/shipments/my`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Unable to load shipment analytics.');
        }

        const records = Array.isArray(result)
          ? result
          : result.shipments || result.data || result.records || [];

        setShipments(Array.isArray(records) ? records : []);
      } catch (err) {
        setError(err.message || 'Something went wrong.');
      } finally {
        setLoading(false);
      }
    };

    fetchShipments();
  }, []);

  const filtered = useMemo(() => {
    return shipments.filter((shipment) => {
      const date = getDate(shipment);

      if (!date) return !startDate && !endDate;

      if (startDate && date < new Date(`${startDate}T00:00:00`)) {
        return false;
      }

      if (endDate && date > new Date(`${endDate}T23:59:59.999`)) {
        return false;
      }

      return true;
    });
  }, [shipments, startDate, endDate]);

  
  const rtoCityData = Object.values(
  filtered.reduce((acc, shipment) => {
    const city =
      shipment.deliveryCity?.trim() ||
      shipment.deliveryAddress?.trim() ||
      'Location Not Available';

    if (!acc[city]) {
      acc[city] = {
        city,
        totalShipments: 0,
        rtoShipments: 0,
      };
    }

    acc[city].totalShipments += 1;

    const hasRto =
      getRtoRecords(shipment).length > 0 ||
      getStatus(shipment).includes('RTO');

    if (hasRto) {
      acc[city].rtoShipments += 1;
    }

    return acc;
  }, {})
)

  .map((item) => ({
    ...item,
    rtoPercentage:
      item.totalShipments > 0
        ? (item.rtoShipments / item.totalShipments) * 100
        : 0,
  }))
  .sort((a, b) => b.rtoPercentage - a.rtoPercentage);

  const rtoStateData = Object.values(
  filtered.reduce((acc, shipment) => {
    const state = getDeliveryState(shipment);

    if (!state) return acc;

    if (!acc[state]) {
      acc[state] = {
        state,
        totalShipments: 0,
        rtoShipments: 0,
      };
    }

    acc[state].totalShipments += 1;

    const hasRto =
      getRtoRecords(shipment).length > 0 ||
      getStatus(shipment).includes('RTO');

    if (hasRto) {
      acc[state].rtoShipments += 1;
    }

    return acc;
  }, {})
).map((item) => ({
  ...item,
  rtoPercentage:
    item.totalShipments > 0
      ? (item.rtoShipments / item.totalShipments) * 100
      : 0,
}));
const stats = useMemo(() => {
  const total = shipments.length;

  const count = (statuses) =>
    shipments.filter((shipment) =>
      statuses.includes(getStatus(shipment))
    ).length;

  const pending = count(['PENDING', 'CONFIRMED']);
  const picked = count([
    'PICKED_UP',
    'IN_TRANSIT',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'RTO',
    
  ]);
  const pickedUp = count(['PICKED_UP']);
  const inTransit = count(['IN_TRANSIT']);
  const ofd = count(['OUT_FOR_DELIVERY']);
  const delivered = count(['DELIVERED']);
  const cancelled = count(['CANCELLED']);
  const rtoShipments = shipments.filter(
  (shipment) => getRtoRecords(shipment).length > 0
).length;

  const ndrRecords = shipments.flatMap(getNdrRecords);
  const rtoRecords = shipments.flatMap(getRtoRecords);

  const ndrActionRequired = ndrRecords.filter(
    isNdrActionRequired
  ).length;

  const rtoInTransit = rtoRecords.filter((record) =>
    ['IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(
      normalize(record.status)
    )
  ).length;

  const rtoDelivered = rtoRecords.filter(
    (record) => normalize(record.status) === 'DELIVERED_TO_SELLER'
  ).length;


  const rtoStateData = Object.values(
  filtered.reduce((acc, shipment) => {
    const state = getDeliveryState(shipment);

    if (!state) return acc;

    if (!acc[state]) {
      acc[state] = {
        state,
        totalShipments: 0,
        rtoShipments: 0,
      };
    }

    acc[state].totalShipments += 1;

    const hasRto =
      getRtoRecords(shipment).length > 0 ||
      getStatus(shipment).includes('RTO');

    if (hasRto) {
      acc[state].rtoShipments += 1;
    }

    return acc;
  }, {})
).map((item) => ({
  ...item,
  rtoPercentage:
    item.totalShipments > 0
      ? (item.rtoShipments / item.totalShipments) * 100
      : 0,
}));
  return {
    total,
    pending,
    picked,
    pickedUp,
    inTransit,
    ofd,
    delivered,
    cancelled,
    rtoShipments,
    rtoRecords: rtoRecords.length,
    rtoInTransit,
    rtoDelivered,
    ndrTotal: ndrRecords.length,
    ndrActionRequired,
    firstAttemptPercent: percentage(
  ndrRecords.filter(
    (record) =>
      record.attemptNumber === 1 &&
      normalize(record.status) === 'DELIVERED'
  ).length,
  delivered
),
    
ndrAttemptFunnel: [
  {
    name: '1st Attempt',
    value: ndrRecords.filter(r => r.attemptNumber === 1).length,
  },
  {
    name: '2nd Attempt',
    value: ndrRecords.filter(r => r.attemptNumber === 2).length,
  },
  {
    name: '3rd Attempt',
    value: ndrRecords.filter(r => r.attemptNumber === 3).length,
  },
  {
    name: '3+ Attempts',
    value: ndrRecords.filter(r => r.attemptNumber >= 4).length,
  },
],

    pickedPercent: percentage(picked, total),
    deliveryPercent: percentage(delivered, total),
    rtoPercent: percentage(rtoShipments, total),
    pickupPendingPercent: percentage(pending, total),
  };
}, [shipments]);


const pickupChart = useMemo(() => {
  const grouped = {};

  filtered.forEach((shipment) => {
    const date = getDate(shipment);
    if (!date) return;

    const key = date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });

    if (!grouped[key]) {
      grouped[key] = {
        date: key,
        Manifested: 0,
        Picked: 0,
        Pending: 0,
        Cancelled: 0,
      };
    }

    grouped[key].Manifested += 1;

    const status = getStatus(shipment);

    if (status === 'PICKED_UP') {
      grouped[key].Picked += 1;
    }

    if (['PENDING', 'CONFIRMED'].includes(status)) {
      grouped[key].Pending += 1;
    }

    if (status === 'CANCELLED') {
      grouped[key].Cancelled += 1;
    }
  });

  return Object.values(grouped);
}, [filtered]);

const statusChart = useMemo(() => [
  { name: 'Pending', value: stats.pending },
  {
    name: 'Picked Up',
    value: stats.pickedUp,
  },
  { name: 'In Transit', value: stats.inTransit },
  { name: 'Out for Delivery', value: stats.ofd },
  { name: 'Delivered', value: stats.delivered },
  { name: 'Cancelled', value: stats.cancelled },
  { name: 'RTO', value: stats.rtoShipments },
], [stats]);

const statusRows = [
  ['Cancelled', stats.cancelled],
  ['Pickup Pending', stats.pending],
  ['Picked Up', shipments.filter(s => getStatus(s) === 'PICKED_UP').length],
  ['In Transit', stats.inTransit],
  ['Out for Delivery', stats.ofd],
  ['Delivered', stats.delivered],
  ['RTO Shipments', stats.rtoShipments],
  ['NDR Records', stats.ndrTotal],
  ['RTO Records', stats.rtoRecords],
  ['Total Shipments', stats.total],
];


  const overviewData = useMemo(() => {
    const records = filtered;
    const total = records.length;

    const hasStatus = (shipment, values) =>
      values.includes(getStatus(shipment));

    const pickedCount = records.filter((s) =>
      hasStatus(s, [
        'PICKED', 'PICKED_UP', 'IN_TRANSIT',
        'OUT_FOR_DELIVERY', 'OFD', 'DELIVERED',
      ])
    ).length;

    const deliveredCount = records.filter((s) =>
      getShipmentCategory(s) === 'Delivered'
    ).length;

    const cancelledCount = records.filter((s) =>
      getShipmentCategory(s) === 'Cancelled'
    ).length;

    const pendingCount = records.filter((s) =>
      ['PENDING', 'CONFIRMED', 'PICKUP_PENDING'].includes(getStatus(s))
    ).length;

    const ofdCount = records.filter((s) =>
      getShipmentCategory(s) === 'OFD'
    ).length;

    const inTransitCount = records.filter((s) =>
      getShipmentCategory(s) === 'In Transit'
    ).length;

    const rtoCount = records.filter((s) =>
      getShipmentCategory(s).startsWith('RTO') ||
      getRtoRecords(s).length > 0
    ).length;

    const ndrRecords = records.flatMap(getNdrRecords);
    const ndrActionCount = ndrRecords.filter(isNdrActionRequired).length;

    const firstAttemptDelivered = ndrRecords.filter((record) =>
      Number(record.attemptNumber) === 1 &&
      normalize(record.status) === 'DELIVERED'
    ).length;

    const firstAttemptRate = deliveredCount
      ? (firstAttemptDelivered / deliveredCount) * 100
      : null;

    const daily = {};
    records.forEach((shipment) => {
      const date = getDate(shipment);
      if (!date) return;

      const key = date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: '2-digit',
      });

      if (!daily[key]) {
        daily[key] = {
          date: key,
          Manifested: 0,
          Picked: 0,
          Delivered: 0,
          Returned: 0,
        };
      }

      daily[key].Manifested += 1;

      if (['PICKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'OFD', 'DELIVERED'].includes(getStatus(shipment))) {
        daily[key].Picked += 1;
      }

      if (getShipmentCategory(shipment) === 'Delivered') {
        daily[key].Delivered += 1;
      }

      if (
        getShipmentCategory(shipment).startsWith('RTO') ||
        getRtoRecords(shipment).length > 0
      ) {
        daily[key].Returned += 1;
      }
    });

    const courierGroups = {};
    records.forEach((shipment) => {
      const courier = getCourier(shipment);
      if (!courierGroups[courier]) {
        courierGroups[courier] = {
          courier,
          manifested: 0,
          cancelled: 0,
          pending: 0,
          inTransit: 0,
          ofd: 0,
          ndr: 0,
          delivered: 0,
          rto: 0,
          lost: 0,
        };
      }

      const row = courierGroups[courier];
      const category = getShipmentCategory(shipment);

      row.manifested += 1;
      if (category === 'Cancelled') row.cancelled += 1;
      if (category === 'Pickup Pending') row.pending += 1;
      if (category === 'In Transit') row.inTransit += 1;
      if (category === 'OFD') row.ofd += 1;
      if (category === 'NDR') row.ndr += 1;
      if (category === 'Delivered') row.delivered += 1;
      if (category.startsWith('RTO')) row.rto += 1;
      if (category === 'Lost / Damaged') row.lost += 1;
    });

    const productGroups = {};
    records.forEach((shipment) => {
      const product =
        shipment.itemCategory ||
        shipment.productName ||
        shipment.product ||
        'Other / Not specified';

      if (!productGroups[product]) {
        productGroups[product] = {
          product,
          manifested: 0,
          cancelled: 0,
          pending: 0,
          inTransit: 0,
          ofd: 0,
          ndr: 0,
          delivered: 0,
          rto: 0,
          lost: 0,
        };
      }

      const row = productGroups[product];
      const category = getShipmentCategory(shipment);

      row.manifested += 1;
      if (category === 'Cancelled') row.cancelled += 1;
      if (category === 'Pickup Pending') row.pending += 1;
      if (category === 'In Transit') row.inTransit += 1;
      if (category === 'OFD') row.ofd += 1;
      if (category === 'NDR') row.ndr += 1;
      if (category === 'Delivered') row.delivered += 1;
      if (category.startsWith('RTO')) row.rto += 1;
      if (category === 'Lost / Damaged') row.lost += 1;
    });

    const priceSlabs = [
      { label: 'Up to ₹500', min: 0, max: 500 },
      { label: '₹500 – ₹1,000', min: 500, max: 1000 },
      { label: '₹1,000 – ₹1,500', min: 1000, max: 1500 },
      { label: '₹1,500 – ₹2,000', min: 1500, max: 2000 },
      { label: '₹2,000 – ₹5,000', min: 2000, max: 5000 },
      { label: 'Above ₹5,000', min: 5000, max: Infinity },
    ].map((slab, index, all) => {
      const matching = records.filter((shipment) => {
        const value = toNumber(
          shipment.productValue ?? shipment.orderValue ?? shipment.declaredValue
        );

        if (value <= 0) return false;

        return index === all.length - 1
          ? value > slab.min
          : value > slab.min && value <= slab.max;
      });

      return {
        label: slab.label,
        total: matching.length,
        cod: matching.filter((s) =>
          normalize(s.paymentMode || s.recipientPaymentMode) === 'COD'
        ).length,
        prepaid: matching.filter((s) =>
          normalize(s.paymentMode || s.recipientPaymentMode) === 'PREPAID'
        ).length,
      };
    });

    const stateGroups = {};
    records.forEach((shipment) => {
      const state = getDeliveryState(shipment);
      if (!state) return;

      if (!stateGroups[state]) {
        stateGroups[state] = {
          state,
          manifested: 0,
          picked: 0,
          delivered: 0,
        };
      }

      const row = stateGroups[state];
      row.manifested += 1;

      if (['PICKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'OFD', 'DELIVERED'].includes(getStatus(shipment))) {
        row.picked += 1;
      }

      if (getShipmentCategory(shipment) === 'Delivered') {
        row.delivered += 1;
      }
    });

    const productValues = records
      .map((s) => toNumber(s.productValue ?? s.orderValue ?? s.declaredValue))
      .filter((value) => value > 0);

    const gmv = productValues.reduce((sum, value) => sum + value, 0);

    return {
      total,
      pickedCount,
      deliveredCount,
      cancelledCount,
      pendingCount,
      inTransitCount,
      ofdCount,
      rtoCount,
      ndrRecords,
      ndrActionCount,
      firstAttemptRate,
      dailyRows: Object.values(daily),
      courierRows: Object.values(courierGroups),
      productRows: Object.values(productGroups),
      priceSlabs,
      stateRows: Object.values(stateGroups).sort(
        (a, b) => b.manifested - a.manifested
      ),
      gmv,
      valuedShipmentCount: productValues.length,
      averageOrderValue: productValues.length ? gmv / productValues.length : 0,
      pickedPercent: total ? (pickedCount / total) * 100 : 0,
      deliveryPercent: total ? (deliveredCount / total) * 100 : 0,
      rtoPercent: total ? (rtoCount / total) * 100 : 0,
    };
  }, [filtered]);


  const pickupRows = useMemo(() => {
    const grouped = {};

    filtered.forEach((shipment) => {
      const city = getPickupCity(shipment);
      if (!grouped[city]) {
        grouped[city] = {
          city,
          total: 0,
          picked: 0,
          pending: 0,
        };
      }

      grouped[city].total += 1;

      if (['PICKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'OFD', 'DELIVERED'].includes(getStatus(shipment))) {
        grouped[city].picked += 1;
      }

      if (['PENDING', 'PICKUP_PENDING', 'CONFIRMED'].includes(getStatus(shipment))) {
        grouped[city].pending += 1;
      }
    });

    return Object.values(grouped);
  }, [filtered]);

  const exportShipments = () => {
    downloadCSV(
      'shipnext-analytics-shipments.csv',
      filtered.map((shipment) => ({
        Tracking_ID: shipment.trackingId || shipment.awbNumber || shipment.id || '',
        Date: getDate(shipment)?.toLocaleDateString('en-IN') || '',
        Status: shipment.status || '',
        Courier: getCourier(shipment),
        Pickup_City: getPickupCity(shipment),
        Delivery_City: shipment.deliveryCity || '',
      }))
    );
  };

  if (loading) {
    return <div className="ca-page"><div className="ca-loading">Loading your analytics...</div></div>;
  }

  if (error) {
    return (
      <div className="ca-page">
        <div className="ca-error">{error}</div>
      </div>
    );
  }

  return (
    <main className="ca-page">
      <header className="ca-header">
  <Link to="/dashboard" className="ca-back-btn">
    <ArrowLeft size={17} />
    <span>Back to Dashboard</span>
  </Link>

  <div className="ca-header-center">
    <span className="ca-eyebrow">SHIPNEXT INSIGHTS</span>
    <h1>Analytics &amp; Performance</h1>
    <p>Track your shipment performance and delivery operations.</p>
  </div>

  
</header>
      <div className="ca-toolbar">
        <div className="ca-date-filter">
          <label>
            From
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </label>

          <button onClick={() => { setStartDate(''); setEndDate(''); }}>
            Clear dates
          </button>
        </div>

        <span className="ca-record-count">
          {filtered.length} shipments in selected period
        </span>
      </div>

      <nav className="ca-tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            className={activeTab === tab ? 'active' : ''}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>

               
      {activeTab === 'Overview' && (
        <>
          {/* KEY METRICS */}
          <Section title="Key Metrics">
            <div className="ca-metric-grid">
              <MetricCard label="Manifested" value={overviewData.total} color="blue" />
              <MetricCard label="Picked %" value={`${overviewData.pickedPercent.toFixed(1)}%`} detail={`${overviewData.pickedCount} shipments`} color="purple" />
              <MetricCard label="Delivery %" value={`${overviewData.deliveryPercent.toFixed(1)}%`} detail={`${overviewData.deliveredCount} delivered`} color="green" />
              <MetricCard label="RTO %" value={`${overviewData.rtoPercent.toFixed(1)}%`} detail={`${overviewData.rtoCount} returns`} color="red" />
              <MetricCard label="In TAT %" value="—" detail="TAT data not available" color="cyan" />
              <MetricCard label="First Attempt Delivery %" value={overviewData.firstAttemptRate === null ? '—' : `${overviewData.firstAttemptRate.toFixed(1)}%`} detail="Based on available attempt records" color="orange" />
            </div>
          </Section>

          {/* ACTION REQUIRED */}
          <Section title="Action Required">
            <div className="ca-metric-grid">
              <MetricCard label="Forward NDR" value={overviewData.ndrActionCount} detail="Open / action required" color="orange" />
              <MetricCard label="Reverse NPR" value="—" detail="NPR data not available" color="slate" />
            </div>
          </Section>

          {/* SHIPMENT STATUS */}
          <div className="ca-two-column">
            <Section title="Forward Shipments">
              <div className="ca-table-wrap">
                <table>
                  <thead>
                    <tr><th>Status</th><th>Shipments</th></tr>
                  </thead>
                  <tbody>
                    {[
                      ['Cancelled', overviewData.cancelledCount],
                      ['Pickup Pending', overviewData.pendingCount],
                      ['In Transit', overviewData.inTransitCount],
                      ['OFD', overviewData.ofdCount],
                      ['NDR', overviewData.ndrRecords.length],
                      ['Delivered', overviewData.deliveredCount],
                      ['RTO', overviewData.rtoCount],
                      ['Total', overviewData.total],
                    ].map(([label, value]) => (
                      <tr key={label}><td>{label}</td><td>{value}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section title="Shipment Status Distribution">
              <div className="ca-chart">
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Cancelled', value: overviewData.cancelledCount },
                        { name: 'Pickup Pending', value: overviewData.pendingCount },
                        { name: 'In Transit', value: overviewData.inTransitCount },
                        { name: 'OFD', value: overviewData.ofdCount },
                        { name: 'Delivered', value: overviewData.deliveredCount },
                        { name: 'RTO', value: overviewData.rtoCount },
                      ].filter((item) => item.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={90}
                      label
                    >
                      {COLORS.map((color, index) => (
                        <Cell key={index} fill={color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Section>
          </div>

          {/* DAILY TRENDS */}
          <Section title="Shipments Daily Trends">
            {overviewData.dailyRows.length ? (
              <div className="ca-chart">
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={overviewData.dailyRows}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="Manifested" stroke="#2563eb" strokeWidth={2} />
                    <Line type="monotone" dataKey="Picked" stroke="#16a34a" strokeWidth={2} />
                    <Line type="monotone" dataKey="Delivered" stroke="#0891b2" strokeWidth={2} />
                    <Line type="monotone" dataKey="Returned" stroke="#ef4444" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="ca-empty">No dated shipment records available.</div>
            )}
          </Section>

          {/* COURIER STATISTICS */}
          <Section title="Courier and Shipment Statistics">
            <div className="ca-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Courier</th><th>Manifested</th><th>Cancelled</th>
                    <th>Pickup Pending</th><th>In Transit</th><th>OFD</th>
                    <th>NDR</th><th>Delivered</th><th>RTO</th>
                    <th>Lost / Damaged</th><th>Delivery %</th><th>RTO %</th>
                  </tr>
                </thead>
                <tbody>
                  {overviewData.courierRows.map((row) => (
                    <tr key={row.courier}>
                      <td>{row.courier}</td>
                      <td>{row.manifested}</td>
                      <td>{row.cancelled}</td>
                      <td>{row.pending}</td>
                      <td>{row.inTransit}</td>
                      <td>{row.ofd}</td>
                      <td>{row.ndr}</td>
                      <td>{row.delivered}</td>
                      <td>{row.rto}</td>
                      <td>{row.lost}</td>
                      <td>{percentage(row.delivered, row.manifested)}</td>
                      <td>{percentage(row.rto, row.manifested)}</td>
                    </tr>
                  ))}
                  {!overviewData.courierRows.length && (
                    <tr><td colSpan="12">No courier data available.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Section>

          {/* DELIVERY PERFORMANCE */}
          <Section title="Delivery Performance">
            <div className="ca-metric-grid">
              <MetricCard label="Average OFD Per Day" value="—" detail="Requires daily tracking events" color="purple" />
              <MetricCard label="Average NDR Per Day" value="—" detail="Requires dated NDR events" color="orange" />
              <MetricCard label="Out for Delivery" value={overviewData.ofdCount} color="cyan" />
              <MetricCard label="Delivered Shipments" value={overviewData.deliveredCount} color="green" />
            </div>
            <p className="ca-info">
              Delivery attempts and destination-city arrival data require courier tracking event history.
            </p>
          </Section>

          {/* ZONE PERFORMANCE */}
          <Section title="Zone Wise Performance">
            <div className="ca-empty">
              Zone-wise Forward TAT, Reverse TAT, RTO TAT and breach statistics
              require shipment zone and tracking timestamp data.
            </div>
          </Section>

          {/* STATE PERFORMANCE */}
          <Section title="State Wise Shipment Performance">
            <div className="ca-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Delivery State</th>
                    <th>Manifested</th>
                    <th>Picked</th>
                    <th>Delivered</th>
                    <th>Delivery %</th>
                  </tr>
                </thead>
                <tbody>
                  {overviewData.stateRows.map((row) => (
                    <tr key={row.state}>
                      <td>{row.state}</td>
                      <td>{row.manifested}</td>
                      <td>{row.picked}</td>
                      <td>{row.delivered}</td>
                      <td>{percentage(row.delivered, row.manifested)}</td>
                    </tr>
                  ))}
                  {!overviewData.stateRows.length && (
                    <tr><td colSpan="5">No delivery state information found in shipment addresses.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Section>

          {/* REVENUE */}
          <Section title="Revenue Performance">
            <div className="ca-metric-grid">
              <MetricCard label="GMV Processed" value={overviewData.gmv ? `₹${overviewData.gmv.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'} detail="Based on declared product value" color="green" />
              <MetricCard label="Valued Shipments" value={overviewData.valuedShipmentCount} detail="Shipments with product value" color="blue" />
              <MetricCard label="Average Order Value" value={overviewData.averageOrderValue ? `₹${overviewData.averageOrderValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'} detail="Based on available product values" color="purple" />
            </div>
          </Section>

          {/* SETTLEMENT */}
          <Section title="Settlement Summary">
            <div className="ca-empty">
              Settlement amounts are not available in the current shipment analytics response.
              Connect COD remittance and payment settlement records to display prepaid and COD settlements.
            </div>
          </Section>

          {/* PRODUCT STATISTICS */}
          <Section title="Product Information">
            <div className="ca-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th><th>Manifested</th><th>Cancelled</th>
                    <th>Pickup Pending</th><th>In Transit</th><th>OFD</th>
                    <th>NDR</th><th>Delivered</th><th>RTO</th>
                    <th>Lost / Damaged</th><th>Delivery %</th><th>RTO %</th>
                  </tr>
                </thead>
                <tbody>
                  {overviewData.productRows.map((row) => (
                    <tr key={row.product}>
                      <td>{row.product}</td>
                      <td>{row.manifested}</td>
                      <td>{row.cancelled}</td>
                      <td>{row.pending}</td>
                      <td>{row.inTransit}</td>
                      <td>{row.ofd}</td>
                      <td>{row.ndr}</td>
                      <td>{row.delivered}</td>
                      <td>{row.rto}</td>
                      <td>{row.lost}</td>
                      <td>{percentage(row.delivered, row.manifested)}</td>
                      <td>{percentage(row.rto, row.manifested)}</td>
                    </tr>
                  ))}
                  {!overviewData.productRows.length && (
                    <tr><td colSpan="12">No product information available.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Section>

          {/* SHIPMENT DISTRIBUTION */}
          <Section title="Price and Payment Type Distribution">
            <div className="ca-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Price Slab</th>
                    <th>Total Shipments</th>
                    <th>COD Shipments</th>
                    <th>Prepaid Shipments</th>
                  </tr>
                </thead>
                <tbody>
                  {overviewData.priceSlabs.map((row) => (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td>{row.total}</td>
                      <td>{row.cod}</td>
                      <td>{row.prepaid}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ca-info">
              Price distribution uses productValue, orderValue or declaredValue
              when present in the shipment response. Shipments without a value are excluded.
            </p>
          </Section>

          {/* EXISTING SHIPMENT MAP */}
          <Section title="Shipment Location Map">
            <ShipmentMap shipments={filtered} />
          </Section>
{/* RTO STATE PERFORMANCE AND INDIA HEATMAP */}
<div className="ca-rto-map-city-row">

  {/* LEFT: STATE PERFORMANCE */}
  <Section title="RTO Performance by Delivery State">
    <div className="ca-table-wrap ca-rto-section">
      <table className="ca-rto-table">
        <thead>
          <tr>
            <th>Delivery State</th>
            <th>Total Shipments</th>
            <th>RTO Shipments</th>
            <th>RTO %</th>
          </tr>
        </thead>

        <tbody>
          {rtoStateData.length ? (
            rtoStateData.map((item) => (
              <tr
                key={item.state}
                className={
                  selectedRtoState === item.state
                    ? 'ca-rto-selected'
                    : ''
                }
              >
                <td>
                  <button
                    type="button"
                    className="ca-rto-city-btn"
                    onClick={() => setSelectedRtoState(item.state)}
                  >
                    {item.state}
                  </button>
                </td>
                <td>{item.totalShipments}</td>
                <td>{item.rtoShipments}</td>
                <td>{item.rtoPercentage.toFixed(2)}%</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="4">No delivery state data available.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Section>

  {/* RIGHT: INDIA STATE HEATMAP */}
  <Section title="India RTO Performance Heatmap">
    <RtoIndiaMap
      stateData={rtoStateData}
      selectedState={selectedRtoState}
      onSelectState={setSelectedRtoState}
    />

    {selectedRtoState && (
      <div className="ca-rto-state-details">
        <h3>{selectedRtoState}</h3>

        {(() => {
          const item = rtoStateData.find(
            (state) =>
              normalizeLocation(state.state) ===
              normalizeLocation(selectedRtoState)
          );

          return item ? (
            <>
              <p>Total Shipments: {item.totalShipments}</p>
              <p>RTO Shipments: {item.rtoShipments}</p>
              <p>RTO Percentage: {item.rtoPercentage.toFixed(2)}%</p>
            </>
          ) : (
            <p>No shipment data matched this state.</p>
          );
        })()}

        <button
          type="button"
          onClick={() => setSelectedRtoState('')}
        >
          Clear State Selection
        </button>
      </div>
    )}
  </Section>
</div>

{/* SELECTED STATE SHIPMENT DETAILS */}
{selectedRtoState && (
  <Section
    title={`RTO Shipment Details — ${selectedRtoState}`}
    action={
      <button
        type="button"
        className="ca-rto-clear"
        onClick={() => setSelectedRtoState('')}
      >
        Clear Selection
      </button>
    }
  >
    <div className="ca-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Tracking ID</th>
            <th>Shipment Status</th>
            <th>RTO Record Status</th>
            <th>RTO Records</th>
            <th>Booking Date</th>
          </tr>
        </thead>

        <tbody>
          {filtered
            .filter((shipment) => {
              const state = shipment.deliveryState?.trim();

              return (
                state &&
                normalizeLocation(state) ===
                  normalizeLocation(selectedRtoState) &&
                (
                  getRtoRecords(shipment).length > 0 ||
                  getStatus(shipment).includes('RTO')
                )
              );
            })
            .map((shipment) => {
              const records = getRtoRecords(shipment);

              return (
                <tr key={shipment.id}>
                  <td>
                    {shipment.trackingId || shipment.courierAwb || '—'}
                  </td>
                  <td>{getStatus(shipment).replace(/_/g, ' ')}</td>
                  <td>
                    {records.length
                      ? records
                          .map((record) =>
                            normalize(record.status).replace(/_/g, ' ')
                          )
                          .join(', ')
                      : 'No RTO record'}
                  </td>
                  <td>{records.length}</td>
                  <td>{formatDate(getDate(shipment))}</td>
                </tr>
              );
            })}

          {!filtered.some((shipment) => {
            const state = shipment.deliveryState?.trim();

            return (
              state &&
              normalizeLocation(state) ===
                normalizeLocation(selectedRtoState) &&
              (
                getRtoRecords(shipment).length > 0 ||
                getStatus(shipment).includes('RTO')
              )
            );
          }) && (
            <tr>
              <td colSpan="5">
                No RTO shipments found for this state.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Section>
)}
        </>
      )}

      {activeTab === 'Pickup' && (
        <>
          
<div className="ca-metric-grid">
  <MetricCard
    label="Total Shipments"
    value={stats.total}
    detail="All booked shipments"
    color="blue"
  />

  <MetricCard
    label="Pickup Pending"
    value={stats.pending}
    detail={`${stats.pickupPendingPercent} of total shipments`}
    color="orange"
  />

  <MetricCard
    label="In Transit"
    value={stats.inTransit}
    detail="Currently in transit"
    color="cyan"
  />

  <MetricCard
    label="Out for Delivery"
    value={stats.ofd}
    detail="Currently out for delivery"
    color="purple"
  />

  <MetricCard
    label="Delivered"
    value={stats.delivered}
    detail={`${stats.deliveryPercent} of total shipments`}
    color="green"
  />

  <MetricCard
    label="RTO Shipments"
    value={stats.rtoShipments}
    detail={`${stats.rtoPercent} of total shipments`}
    color="red"
  />

  <MetricCard
    label="NDR Records"
    value={stats.ndrTotal}
    detail={`${stats.ndrActionRequired} open or action-required`}
    color="amber"
  />

  <MetricCard
    label="Cancelled"
    value={stats.cancelled}
    detail="Cancelled shipments"
    color="slate"
  />
</div>

          <Section title="Booking Date vs Current Pickup Status">
            <div className="ca-chart">
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={pickupChart}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Manifested" fill="#2563eb" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="Picked" fill="#16a34a" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="Pending" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>

          <Section
            title="Pickup Location Performance"
            action={<button className="ca-small-btn" onClick={() => downloadCSV('shipnext-pickup-performance.csv', pickupRows)}>Export CSV</button>}
          >
            <div className="ca-table-wrap">
              <table>
                <thead>
                  <tr><th>Pickup City</th><th>Total</th><th>Picked</th><th>Pickup Pending</th></tr>
                </thead>
                <tbody>
                  {pickupRows.map((row) => (
                    <tr key={row.city}>
                      <td>{row.city}</td><td>{row.total}</td><td>{row.picked}</td><td>{row.pending}</td>
                    </tr>
                  ))}
                  {!pickupRows.length && <tr><td colSpan="4">No pickup records found.</td></tr>}
                </tbody>
              </table>
            </div>
          </Section>

{/* IN TRANSIT ANALYTICS */}

<div className="ca-metric-grid">
  <MetricCard
    label="In Transit"
    value={stats.inTransit}
    detail="Shipments moving through network"
    color="cyan"
  />

  <MetricCard
    label="Out for Delivery"
    value={stats.ofd}
    detail="Currently out for delivery"
    color="purple"
  />

  <MetricCard
    label="Delivered"
    value={stats.delivered}
    detail={`${stats.deliveryPercent} delivery rate`}
    color="green"
  />

  <MetricCard
    label="RTO Shipments"
    value={stats.rtoShipments}
    detail={`${stats.rtoPercent} of total shipments`}
    color="red"
  />
</div>

<Section title="Shipment Movement by Booking Date">
  <div className="ca-chart">
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={pickupChart}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Legend />
        <Bar dataKey="Manifested" fill="#2563eb" radius={[5, 5, 0, 0]} />
        <Bar dataKey="Picked" fill="#16a34a" radius={[5, 5, 0, 0]} />
        <Bar dataKey="Pending" fill="#f59e0b" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>
</Section>

{/* NDR / NPR ANALYTICS */}

<div className="ca-metric-grid">
  <MetricCard
    label="Total NDR"
    value={stats.ndrTotal}
    detail="Forward delivery exceptions"
    color="amber"
  />

  <MetricCard
    label="Open / Action Required"
    value={stats.ndrActionRequired}
    detail="Pending customer or delivery action"
    color="orange"
  />

  <MetricCard
    label="Reverse NPR"
    value="—"
    detail="NPR records not available in this feed"
    color="slate"
  />
</div>

<Section title="NDR / NPR Information">
  <div className="ca-table-wrap">
    <table>
      <thead>
        <tr>
          <th>Metric</th>
          <th>Records</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Forward NDR</td>
          <td>{stats.ndrTotal}</td>
          <td>Delivery exception records</td>
        </tr>
        <tr>
          <td>Action Required</td>
          <td>{stats.ndrActionRequired}</td>
          <td>Requires attention</td>
        </tr>
        <tr>
          <td>Reverse NPR</td>
          <td>—</td>
          <td>Data unavailable</td>
        </tr>
      </tbody>
    </table>
  </div>
</Section>

{/* RTO ANALYTICS */}

<div className="ca-metric-grid">
  <MetricCard
    label="Total RTO"
    value={stats.rtoShipments}
    detail="Return shipments"
    color="red"
  />

  <MetricCard
    label="RTO Delivered"
    value={stats.rtoDelivered}
    detail="Returned to origin"
    color="green"
  />

  <MetricCard
    label="RTO In Transit"
    value={stats.rtoInTransit}
    detail="Returns in progress"
    color="orange"
  />

  <MetricCard
    label="RTO Rate"
    value={stats.rtoPercent}
    detail="Of total shipments"
    color="purple"
  />
</div>

<Section title="RTO Performance by Delivery City">
  <div className="ca-table-wrap ca-rto-section">
    <table className="ca-rto-table">
      <thead>
        <tr>
          <th>Delivery City</th>
          <th>Total Shipments</th>
          <th>RTO Shipments</th>
          <th>RTO %</th>
        </tr>
      </thead>
      <tbody>
        {rtoCityData.length > 0 ? (
          rtoCityData.map((item) => (
            <tr key={item.city}>
              <td>{item.city}</td>
              <td>{item.totalShipments}</td>
              <td>{item.rtoShipments}</td>
              <td>{item.rtoPercentage.toFixed(2)}%</td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan="4">No RTO location data available.</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
</Section>

<Section title="India RTO Performance Heatmap">
  <RtoIndiaMap
    stateData={rtoStateData}
    selectedState={selectedRtoState}
    onSelectState={setSelectedRtoState}
  />
</Section>


        </>
      )}

      {activeTab === 'In Transit' && (
        <>
          
<div className="ca-metric-grid">
  <MetricCard label="All NDR" value={stats.ndrTotal} color="orange" />
  <MetricCard label="Open" value={shipments.flatMap(getNdrRecords).filter(r => normalize(r.status) === 'OPEN').length} color="red" />
  <MetricCard label="Action Required" value={stats.ndrActionRequired} color="amber" />
  <MetricCard label="Reattempt Scheduled" value={shipments.flatMap(getNdrRecords).filter(r => normalize(r.status) === 'REATTEMPT_SCHEDULED').length} color="purple" />
  <MetricCard label="Resolved" value={shipments.flatMap(getNdrRecords).filter(r => normalize(r.status) === 'RESOLVED').length} color="green" />
  <MetricCard label="RTO Initiated" value={shipments.flatMap(getNdrRecords).filter(r => normalize(r.status) === 'RTO_INITIATED').length} color="cyan" />
</div>

        
<Section title="Shipment Movement Statistics">
  <div className="ca-chart">
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={[
        { status: 'Picked Up', count: shipments.filter(s => getStatus(s) === 'PICKED_UP').length },
        { status: 'In Transit', count: stats.inTransit },
        { status: 'Out for Delivery', count: stats.ofd },
        { status: 'Delivered', count: stats.delivered },
        { status: 'RTO', count: stats.rtoShipments },
        { status: 'Cancelled', count: stats.cancelled },
      ]}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="status" />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>
</Section>

          
<Section title="Customer Shipments In-Transit Statistics">
  <div className="ca-table-wrap">
    <table>
      <thead>
        <tr>
          <th>Pickup City</th>
          <th>Total Shipments</th>
          <th>Picked Up</th>
          <th>In Transit</th>
          <th>Out for Delivery</th>
          <th>Delivered</th>
          <th>RTO</th>
        </tr>
      </thead>

      <tbody>
        {(() => {
          const cityGroups = {};

          filtered.forEach((shipment) => {
            const city = getPickupCity(shipment) || 'Unknown';
            const status = getStatus(shipment);

            if (!cityGroups[city]) {
              cityGroups[city] = {
                total: 0,
                pickedUp: 0,
                inTransit: 0,
                outForDelivery: 0,
                delivered: 0,
                rto: 0,
              };
            }

            const group = cityGroups[city];
            group.total += 1;

            if (status === 'PICKED_UP') group.pickedUp += 1;
            if (status === 'IN_TRANSIT') group.inTransit += 1;
            if (status === 'OUT_FOR_DELIVERY') group.outForDelivery += 1;
            if (status === 'DELIVERED') group.delivered += 1;

            if (getRtoRecords(shipment).length > 0) {
              group.rto += 1;
            }
          });

          return Object.entries(cityGroups).map(([city, data]) => (
            <tr key={city}>
              <td>{city}</td>
              <td>{data.total}</td>
              <td>{data.pickedUp}</td>
              <td>{data.inTransit}</td>
              <td>{data.outForDelivery}</td>
              <td>{data.delivered}</td>
              <td>{data.rto}</td>
            </tr>
          ));
        })()}

        {!filtered.length && (
          <tr>
            <td colSpan="7">No shipment records found.</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>

  <p className="ca-info">
    Counts are based on current shipment statuses. Historical transit
    duration and zone-wise TAT require additional tracking timestamps.
  </p>
</Section>

        </>
      )}

      {activeTab === 'NDR / NPR' && (
        <>
          <div className="ca-metric-grid">
            <MetricCard label="All NDR" value={stats.ndr} color="orange" />
            <MetricCard label="Live NDR" value="—" detail="Action state not available" color="red" />
            <MetricCard label="Action Required" value="—" detail="Requires NDR action records" color="amber" />
            <MetricCard label="Action Requested" value="—" detail="Requires NDR action records" color="purple" />
            <MetricCard label="Reverse NPR" value="—" detail="NPR records not available" color="cyan" />
          </div>

          <Section title="NDR Attempt Funnel">
          
{stats.ndrTotal > 0 ? (
  <div className="ca-chart">
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={stats.ndrAttemptFunnel}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis allowDecimals={false} />
        <Tooltip />
        <Bar dataKey="value" fill="#f59e0b" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>
) : (
  <div className="ca-empty">
    No NDR attempt records are available for this period.
  </div>
)}

          </Section>

          
<Section title="NDR Shipment Records">
  <div className="ca-table-wrap">
    <table>
      <thead>
        <tr>
          <th>Tracking ID</th>
          <th>Courier</th>
          <th>Attempt</th>
          <th>Reason</th>
          <th>NDR Status</th>
          <th>Reported At</th>
        </tr>
      </thead>
      <tbody>
        {filtered.flatMap(shipment =>
          getNdrRecords(shipment).map(record => ({
            shipment,
            record,
          }))
        ).map(({ shipment, record }) => (
          <tr key={record.id}>
            <td>{shipment.trackingId || '—'}</td>
            <td>{getCourier(shipment)}</td>
            <td>{record.attemptNumber}</td>
            <td>{record.reason || '—'}</td>
            <td>{normalize(record.status).replace(/_/g, ' ')}</td>
            <td>{formatDate(record.reportedAt)}</td>
          </tr>
        ))}
        {!filtered.some(shipment => getNdrRecords(shipment).length > 0) && (
          <tr>
            <td colSpan="6">No NDR records found in this period.</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
</Section>

        </>
      )}

    
{activeTab === 'RTO' && (
  <>
    <div className="ca-metric-grid">
      <MetricCard label="RTO %" value={stats.rtoPercent} color="red" />
      <MetricCard label="RTO Delivered" value={stats.rtoDelivered} color="orange" />
      <MetricCard label="RTO In Transit" value={stats.rtoInTransit} color="purple" />
    </div>

    <Section title="RTO Shipment Distribution">
      <div className="ca-chart">
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={[
            { name: 'Initiated', value: filtered.flatMap(getRtoRecords).filter(r => normalize(r.status) === 'INITIATED').length },
            { name: 'In Transit', value: filtered.flatMap(getRtoRecords).filter(r => normalize(r.status) === 'IN_TRANSIT').length },
            { name: 'Out for Delivery', value: filtered.flatMap(getRtoRecords).filter(r => normalize(r.status) === 'OUT_FOR_DELIVERY').length },
            { name: 'Delivered to Seller', value: filtered.flatMap(getRtoRecords).filter(r => normalize(r.status) === 'DELIVERED_TO_SELLER').length },
            { name: 'Cancelled', value: filtered.flatMap(getRtoRecords).filter(r => normalize(r.status) === 'CANCELLED').length },
          ]}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Line type="monotone" dataKey="value" stroke="#ef4444" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Section>


<div className="ca-rto-map-city-row">

  {/* LEFT: CITY PERFORMANCE */}
 {/* LEFT: STATE PERFORMANCE */}
<Section title="RTO Performance by Delivery State">
  <div className="ca-table-wrap ca-rto-section">
    <table className="ca-rto-table">
      <thead>
        <tr>
          <th>Delivery State</th>
          <th>Total Shipments</th>
          <th>RTO Shipments</th>
          <th>RTO %</th>
        </tr>
      </thead>

      <tbody>
        {rtoStateData.length > 0 ? (
          rtoStateData.map((item) => (
            <tr
              key={item.state}
              className={
                selectedRtoState === item.state
                  ? 'ca-rto-selected'
                  : ''
              }
            >
              <td>
                <button
                  type="button"
                  className="ca-rto-city-btn"
                  onClick={() => setSelectedRtoState(item.state)}
                >
                  {item.state}
                </button>
              </td>
              <td>{item.totalShipments}</td>
              <td>{item.rtoShipments}</td>
              <td>{item.rtoPercentage.toFixed(2)}%</td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan="4">No delivery state data available.</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
</Section>
  {/* RIGHT: INDIA RTO HEATMAP */}
  <Section title="India RTO Heatmap">
    <RtoIndiaMap
      stateData={rtoStateData}
      selectedState={selectedRtoState}
      onSelectState={setSelectedRtoState}
    />

    {selectedRtoState && (
      <div className="ca-rto-state-details">
        <h3>{selectedRtoState}</h3>

        {(() => {
          const item = rtoStateData.find(
            (state) =>
              normalizeLocation(state.state) ===
              normalizeLocation(selectedRtoState)
          );

          return item ? (
            <div>
              <p>Total Shipments: {item.totalShipments}</p>
              <p>RTO Shipments: {item.rtoShipments}</p>
              <p>RTO Percentage: {item.rtoPercentage.toFixed(2)}%</p>
            </div>
          ) : (
            <p>No shipment data matched this state.</p>
          );
        })()}

        <button
          type="button"
          onClick={() => setSelectedRtoState('')}
        >
          Clear State Selection
        </button>
      </div>
    )}
  </Section>

</div>

{/* SELECTED CITY DETAILS — BELOW BOTH COLUMNS */}
{/* SELECTED STATE DETAILS — BELOW BOTH COLUMNS */}
{selectedRtoState && (
  <Section
    title={`RTO Shipment Details — ${selectedRtoState}`}
    action={
      <button
        type="button"
        className="ca-rto-clear"
        onClick={() => setSelectedRtoState('')}
      >
        Clear Selection
      </button>
    }
  >
    <div className="ca-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Tracking ID</th>
            <th>Shipment Status</th>
            <th>RTO Record Status</th>
            <th>RTO Records</th>
            <th>Booking Date</th>
          </tr>
        </thead>

        <tbody>
          {filtered
            .filter((shipment) => {
              const state =
                shipment.deliveryState?.trim() ||
                shipment.deliveryAddress?.trim() ||
                'Location Not Available';

              return (
                normalizeLocation(state) ===
                  normalizeLocation(selectedRtoState) &&
                (
                  getRtoRecords(shipment).length > 0 ||
                  getStatus(shipment).includes('RTO')
                )
              );
            })
            .map((shipment) => {
              const records = getRtoRecords(shipment);

              return (
                <tr key={shipment.id}>
                  <td>
                    {shipment.trackingId || shipment.courierAwb || '—'}
                  </td>
                  <td>{getStatus(shipment).replace(/_/g, ' ')}</td>
                  <td>
                    {records.length
                      ? records
                          .map((record) =>
                            normalize(record.status).replace(/_/g, ' ')
                          )
                          .join(', ')
                      : 'No RTO record'}
                  </td>
                  <td>{records.length}</td>
                  <td>{formatDate(getDate(shipment))}</td>
                </tr>
              );
            })}

          {!filtered.some((shipment) => {
            const state =
              shipment.deliveryState?.trim() ||
              shipment.deliveryAddress?.trim() ||
              'Location Not Available';

            return (
              normalizeLocation(state) ===
                normalizeLocation(selectedRtoState) &&
              (
                getRtoRecords(shipment).length > 0 ||
                getStatus(shipment).includes('RTO')
              )
            );
          }) && (
            <tr>
              <td colSpan="5">
                No RTO shipments found for this state.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Section>
)}


  </>
)}


      <footer className="ca-footer">
        Analytics are calculated from shipment records available to your ShipNext account.
      </footer>
    </main>
  );
}
