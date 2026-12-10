
import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import API_URL from '../config/api';
import './BookShipment.css';
const initialData = {
  paymentMode: 'PREPAID',
  codAmount: '',
  pickupName: '',
  pickupPhone: '',
  pickupAddress: '',
  pickupCity: '',
  pickupPincode: '',
  deliveryName: '',
  deliveryPhone: '',
  deliveryEmail: '',
  deliveryAddress: '',
  deliveryCity: '',
  deliveryState: '',
  deliveryPincode: '',
  rtoName: '',
  rtoPhone: '',
  rtoAddress: '',
  rtoCity: '',
  rtoPincode: '',
  alternateName: '',
  alternatePhone: '',
  alternateRelation: '',
  pickupDate: '',
  preferredDeliveryDate: '',
  shipmentType: 'DOCUMENT',
  itemCategory: '',
  itemName: '',
  itemDescription: '',
  quantity: '1',
  weight: '',
  length: '',
  width: '',
  height: '',
  productValue: '',
};

const courierNames = {
  DELHIVERY: 'Delhivery',
  SKYKING: 'Skyking',
  SHADOWFAX: 'Shadowfax',
  EKART: 'Ekart',
  SHIPPINGEXPRESS: 'ShippingExpress',
};

const modeNames = {
   AIR: 'AIR',
  SURFACE: 'SURFACE'
};

const Field = ({
  label,
  name,
  type = 'text',
  required = true,
  formData = {},
  handleChange,
  ...props
}) => (
  <div className="sn-wizard-field">
    <label htmlFor={name}>
      {label}{required ? ' *' : ''}
    </label>
    <input
      id={name}
      name={name}
      type={type}
      value={formData[name] ?? ''}
      onChange={handleChange || (() => {})}
      required={required}
      {...props}
    />
  </div>
);
const Area = ({
  label,
  name,
  required = true,
  formData,
  handleChange,
  minLength,
}) => (
  <div className="sn-wizard-field sn-wizard-full">
    <label htmlFor={name}>
      {label}{required ? ' *' : ''}
    </label>
    <textarea
      id={name}
      name={name}
      rows={3}
      value={formData[name] ?? ''}
      onChange={handleChange}
      required={required}
      minLength={minLength}
      placeholder="House/flat number, street, area and landmark"
    />
  </div>
);
const Select = ({
  label,
  name,
  children,
  formData,
  handleChange,
}) => (
  <div className="sn-wizard-field">
    <label htmlFor={name}>{label} *</label>
    <select
      id={name}
      name={name}
      value={formData[name] ?? ''}
      onChange={handleChange}
    >
      {children}
    </select>
  </div>
);

function BookShipment() {
 const navigate = useNavigate();
const location = useLocation();

const calculatorData = location.state || {};
console.log('PRICE HANDOFF CHECK:', {
  estimatedRate: calculatorData.estimatedRate,
  total: calculatorData.total,
  shippingCharge: calculatorData.shippingCharge,
  selectedCourier: calculatorData.selectedCourier,
  selectedMode: calculatorData.selectedMode,
});

console.log('RATE CALCULATOR DATA:', calculatorData);
const fromRateCalculator =
  calculatorData.fromRateCalculator === true;

const [formData, setFormData] = useState(() => ({
  ...initialData,
  pickupPincode: calculatorData.pickupPincode || '',
  deliveryPincode: calculatorData.deliveryPincode || '',
  weight: calculatorData.weight || '',
  productValue: calculatorData.shipmentValue || '',
  paymentMode: calculatorData.paymentMode || 'PREPAID',
  codAmount:
    calculatorData.paymentMode === 'COD'
      ? String(calculatorData.codAmount || '')
      : '',
}));
  const [pickupLocations, setPickupLocations] = useState([]);
const [selectedPickupId, setSelectedPickupId] = useState('');
const [showPickupForm, setShowPickupForm] = useState(false);
const [pickupLoading, setPickupLoading] = useState(false);
const [pickupError, setPickupError] = useState('');
  const [alternateEnabled, setAlternateEnabled] = useState(
  calculatorData.selectedCourier === 'EKART'
);
  const [sameRto, setSameRto] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [draftId, setDraftId] = useState('');

  // PIN CODE SERVICEABILITY
  const [courierResults, setCourierResults] = useState([]);
  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [serviceabilityError, setServiceabilityError] = useState('');
  const [hasCheckedServiceability, setHasCheckedServiceability] = useState(false);
  const [availableModes, setAvailableModes] = useState([]);
  const [assignedMode, setAssignedMode] = useState('');
  const [pickupLocation, setPickupLocation] = useState(null);
  const [deliveryLocation, setDeliveryLocation] = useState(null);

  // SHIPPING RATE CALCULATOR
const [rateMode, setRateMode] = useState(
  ['AIR', 'SURFACE'].includes(calculatorData.selectedMode)
    ? calculatorData.selectedMode
    : 'AIR'
);
const [selectedCourier, setSelectedCourier] = useState(
  calculatorData.selectedCourier || ''
);
const isSkykingSelected =
  rateMode?.includes('AIR') || selectedCourier === 'SKYKING';

const [shipmentWeight, setShipmentWeight] = useState(
  calculatorData.weight || '0.5'
);



const [ekartAccountType, setEkartAccountType] = useState(
  calculatorData.ekartAccountType || 'B2C'
);

// Automatically select Ekart account type based on shipment weight.
useEffect(() => {
  if (selectedCourier !== 'EKART') return;

  const requiredAccountType =
    Number(shipmentWeight) >= 5 ? 'B2B' : 'B2C';

  if (ekartAccountType !== requiredAccountType) {
    setEkartAccountType(requiredAccountType);
    setRateResult(null);
    setRateError('');
  }
}, [selectedCourier, shipmentWeight, ekartAccountType]);

const [rateResult, setRateResult] = useState(() => {
  const price = Number(calculatorData.estimatedRate);

  console.log('RATE INITIALIZER DIAGNOSTIC:', {
    fromRateCalculator: calculatorData.fromRateCalculator,
    estimatedRate: calculatorData.estimatedRate,
    convertedPrice: price,
    isValid: Number.isFinite(price) && price > 0,
  });

  if (
    calculatorData.fromRateCalculator === true &&
    Number.isFinite(price) &&
    price > 0
  ) {
    return {
      total: price,
      courier: calculatorData.selectedCourier,
      mode: calculatorData.selectedMode,
    };
  }

  return null;
});
console.log('INITIAL RATE RESULT:', rateResult);
useEffect(() => {
  if (isSkykingSelected && formData.paymentMode === 'COD') {
    setFormData((prev) => ({
      ...prev,
      paymentMode: 'PREPAID',
      codAmount: '',
    }));

    setRateResult(null);
    setRateError('');
  }
}, [isSkykingSelected, formData.paymentMode]);

useEffect(() => {
  const price = Number(calculatorData.estimatedRate);

  if (
    calculatorData.fromRateCalculator === true &&
    Number.isFinite(price) &&
    price > 0
  ) {
    setRateResult({
      total: price,
      courier: calculatorData.selectedCourier,
      mode: calculatorData.selectedMode,
    });

    setRateError('');
  }
}, [
  location.key,
  calculatorData.estimatedRate,
  calculatorData.selectedCourier,
  calculatorData.selectedMode,
  calculatorData.fromRateCalculator,
]);

useEffect(() => {
  console.log('RATE RESULT STATE CHANGED:', rateResult);
}, [rateResult]);

  const [rateError, setRateError] = useState('');
const [bookingTab, setBookingTab] = useState('single');
  // COURIER OPTIONS
const serviceableSurfaceCouriers = courierResults
  .filter((item) =>
    item.serviceable ||
    (
      item.courier === 'EKART' &&
      item.pickup?.available === true &&
      item.delivery?.available === true
    )
  )
  .map((item) => item.courier)
 .filter((courier) =>
  [
    'DELHIVERY',
    'SHADOWFAX',
    'EKART',
    'SKYKING',
    'SHIPPINGEXPRESS',
  ].includes(courier)
);

  // PACKAGE WEIGHT CALCULATIONS
  const deadWeight = Number(formData.weight) || 0;
  const length = Number(formData.length) || 0;
  const width = Number(formData.width) || 0;
  const height = Number(formData.height) || 0;

  // Volumetric divisor used for the displayed estimate.
  // Confirm your courier-specific divisor before using this for final billing.
  const volumetricWeight =
    length > 0 && width > 0 && height > 0
      ? (length * width * height) / 5000
      : 0;

  const applicableWeight = Math.max(deadWeight, volumetricWeight);

  const update = (name, value) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };
const applyPickupLocation = (location) => {
  if (!location) return;

  setSelectedPickupId(String(location.id));
  setShowPickupForm(false);

  setFormData(prev => ({
    ...prev,
    pickupName: location.contactName || '',
    pickupPhone: location.phone || '',
    pickupAddress: [
      location.address,
      location.landmark
    ].filter(Boolean).join(', '),
    pickupCity: [location.city, location.state]
      .filter(Boolean).join(', '),
    pickupPincode: location.pincode || '',
  }));

  setCourierResults([]);
  setAvailableModes([]);
  setAssignedMode('');
  setRateResult(null);
  setRateError('');
  setServiceabilityError('');
  setHasCheckedServiceability(false);
};

useEffect(() => {
  const loadPickupLocations = async () => {
    try {
      setPickupLoading(true);
      setPickupError('');

      const token = sessionStorage.getItem('shipnextToken');

      const response = await fetch(
        `${API_URL}/api/pickup-locations`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Unable to load pickup locations.'
        );
      }

      const locations = data.locations || [];

      setPickupLocations(locations);

      const defaultLocation =
        locations.find(location => location.isDefault) ||
        locations[0];

      if (defaultLocation && !fromRateCalculator) {
  applyPickupLocation(defaultLocation);
} else {
  setShowPickupForm(true);
}
    } catch (error) {
      setPickupError(error.message);
    } finally {
      setPickupLoading(false);
    }
  };

  loadPickupLocations();
}, []);
  const handleChange = (e) => {
    const { name, value } = e.target;

    update(name, value);
    if (name === 'paymentMode' || name === 'codAmount') {
  setRateResult(null);
  setRateError('');
}

    if (name === 'pickupPincode' || name === 'deliveryPincode') {
      setCourierResults([]);
      setAvailableModes([]);
      setAssignedMode('');
      setRateResult(null);
      setRateError('');
      setServiceabilityError('');
      setHasCheckedServiceability(false);
      setPickupLocation(null);
      setDeliveryLocation(null);
    }

    if (name === 'weight') {
      setShipmentWeight(value);
      setRateResult(null);
      setRateError('');
    }

    
  };

  const fieldProps = {
    formData,
    handleChange,
  };

  // CHECK PIN CODE SERVICEABILITY
  
const handleServiceabilityCheck = async (e) => {
  e?.preventDefault?.();

  const pickup = formData.pickupPincode.trim();
  const delivery = formData.deliveryPincode.trim();

  if (!/^\d{6}$/.test(pickup) || !/^\d{6}$/.test(delivery)) {
    setServiceabilityError('Please enter valid six-digit PIN codes.');
    return;
  }

  setCheckingServiceability(true);
  setServiceabilityError('');
  setCourierResults([]);
  setAvailableModes([]);
  setPickupLocation(null);
  setDeliveryLocation(null);
  setAssignedMode('');
  setRateResult(null);
  setRateError('');
  setHasCheckedServiceability(false);
  setSelectedCourier('');

  try {
    // STEP 1: Check courier serviceability
    const response = await fetch(
      `${API_URL}/api/serviceability/couriers/check`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupPincode: pickup,
          deliveryPincode: delivery,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'Unable to check PIN-code serviceability.'
      );
    }

    setPickupLocation(data.pickupLocation || null);
    setDeliveryLocation(data.deliveryLocation || null);

    const results = (data.courierResults || []).map((item) => ({
      ...item,
      courier: String(item.courier || '').trim().toUpperCase(),
    }));

    setCourierResults(results);

    // STEP 2: Check available shipping modes
    const modeResponse = await fetch(
      `${API_URL}/api/serviceability/check`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupPincode: pickup,
          deliveryPincode: delivery,
        }),
      }
    );

    const modeData = await modeResponse.json();

    if (modeData.blocked) {
      throw new Error(
        modeData.message || 'Service is unavailable for these PIN codes.'
      );
    }

    if (!modeResponse.ok || !modeData.success) {
      throw new Error(
        modeData.message || 'Unable to check available shipping modes.'
      );
    }

  const ekartPinCandidate = results.some(
  (item) =>
    item.courier === 'EKART' &&
    item.pickup?.available === true &&
    item.delivery?.available === true
);

const modes = [
  ...new Set([
    ...(Array.isArray(modeData.availableModes)
      ? modeData.availableModes.filter((mode) =>
          ['NORMAL_AIR', 'SURFACE'].includes(mode)
        )
      : []),
    ...(ekartPinCandidate ? ['SURFACE'] : []),
  ]),
];
setAvailableModes(modes);

   const preferredMode = calculatorData.selectedMode;

const defaultMode =
  preferredMode && modes.includes(preferredMode)
    ? preferredMode
    : modeData.assignedMode && modes.includes(modeData.assignedMode)
      ? modeData.assignedMode
      : modes[0];
   if (defaultMode) {
  setRateMode(defaultMode);

  if (defaultMode.includes('AIR')) {
    setSelectedCourier('SKYKING');
  } else {
    // Preserve EKART if it was selected from the calculator
    // and is available for both pickup and delivery.
    const ekartAvailable =
      courierResults.some(
        (item) =>
          item.courier === 'EKART' &&
          item.pickup?.available === true &&
          item.delivery?.available === true
      );

    if (
      calculatorData.selectedCourier === 'EKART' &&
      ekartAvailable
    ) {
      setSelectedCourier('EKART');
      setAlternateEnabled(true);
    } else {
      // Surface courier must be selected manually.
      setSelectedCourier('');
    }
  }
}

    console.log('SHIPNEXT COURIER RESULTS:', results);

    // Mark serviceability check as completed.
    setHasCheckedServiceability(true);

  } catch (error) {
    setServiceabilityError(
      error.message || 'Unable to check serviceability.'
    );
  } finally {
    setCheckingServiceability(false);
  }
};

  
  // BUILD DRAFT PAYLOAD

const handleRateCalculation = async () => {
  const isEkart = selectedCourier === 'EKART';
if (
  isEkart &&
  Number(shipmentWeight) >= 5 &&
  ekartAccountType !== 'B2B'
) {
  setEkartAccountType('B2B');
  setRateError('B2B is mandatory for Ekart shipments of 10 kg or more. Please calculate again.');
  return;
}
  if (isEkart) {
    const requiredEkartFields = [
      ['Pickup contact name', formData.pickupName],
      ['Pickup phone', formData.pickupPhone],
      ['Pickup address', formData.pickupAddress],
      ['Pickup city', formData.pickupCity],
      ['Delivery contact name', formData.deliveryName],
      ['Delivery phone', formData.deliveryPhone],
      ['Delivery address', formData.deliveryAddress],
      ['Delivery city', formData.deliveryCity],
      ['Alternate contact name', formData.alternateName],
      ['Alternate phone', formData.alternatePhone],
      ['Product name', formData.itemName],
      ['Product value', formData.productValue],
      ['Parcel weight', formData.weight],
      ['Parcel length', formData.length],
      ['Parcel width', formData.width],
      ['Parcel height', formData.height],
    ];

    const missingField = requiredEkartFields.find(
      ([, value]) => !String(value ?? '').trim()
    );

    if (missingField) {
      setRateError(
        `Please complete ${missingField[0]} before calculating Ekart charges.`
      );
      return;
    }

    if (formData.deliveryAddress.trim().length < 10) {
      setRateError(
        'Ekart requires a complete delivery address of at least 10 characters.'
      );
      return;
    }

    if (!/^\d{10}$/.test(formData.alternatePhone.trim())) {
      setRateError(
        'Please enter a valid 10-digit alternate phone number.'
      );
      return;
    }

    if (!/^\d{10}$/.test(formData.deliveryPhone.trim())) {
      setRateError('Please enter a valid 10-digit receiver phone number.');
      return;
    }

    if (!/^\d{10}$/.test(formData.pickupPhone.trim())) {
      setRateError('Please enter a valid 10-digit pickup phone number.');
      return;
    }

    if (Number(formData.weight) < 0.5) {
      setRateError('Minimum shipment weight is 0.5 kg.');
      return;
    }

    if (
      Number(formData.length) <= 0 ||
      Number(formData.width) <= 0 ||
      Number(formData.height) <= 0
    ) {
      setRateError('Please enter valid parcel dimensions.');
      return;
    }

    if (Number(formData.productValue) <= 0) {
      setRateError('Please enter a valid product value.');
      return;
    }

    if (
      formData.paymentMode === 'COD' &&
      Number(formData.codAmount) <= 0
    ) {
      setRateError('Please enter a valid COD collection amount.');
      return;
    }

    setAlternateEnabled(true);
  }
  if (formData.paymentMode === 'COD') {
  const codAmount = Number(formData.codAmount);

  if (!Number.isFinite(codAmount) || codAmount <= 0) {
    setRateError('Please enter a valid COD collection amount.');
    return;
  }
}
  if (!hasCheckedServiceability) {
    setRateError('Please check PIN code serviceability first.');
    return;
  }

  if (!rateMode) {
    setRateError('Please select a shipping mode.');
    return;
  }

  const courier = rateMode.includes('AIR')
    ? 'SKYKING'
    : selectedCourier;

  if (!courier) {
    setRateError('Please select a Surface courier partner.');
    return;
  }
  if (courier === 'SKYKING' && formData.paymentMode === 'COD') {
  setRateError('Skyking shipments are available only with Prepaid payment.');
  return;
}

  if (!shipmentWeight || Number(shipmentWeight) < 0.5) {
    setRateError('Minimum shipment weight is 0.5 kg.');
    return;
  }

setRateError('');
setRateResult(null);

try {
  // EKART: SAVE DRAFT AND GET ACTUAL EKART API PRICE
  if (courier === 'EKART') {
    if (!formData.length || !formData.width || !formData.height) {
      throw new Error('Please enter parcel length, width and height.');
    }

    if (!formData.productValue || Number(formData.productValue) <= 0) {
      throw new Error('Please enter a valid product value.');
    }

    if (
      formData.paymentMode === 'COD' &&
      (!formData.codAmount || Number(formData.codAmount) <= 0)
    ) {
      throw new Error('Please enter a valid COD amount.');
    }

    const draftId = await saveDraft();

    if (!draftId) {
      throw new Error('Unable to save shipment draft.');
    }

    const response = await fetch(
      `${API_URL}/api/shipments/drafts/${draftId}/prepare-rates`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionStorage.getItem('shipnextToken')}`,
        },
       body: JSON.stringify({
  mode: rateMode,
  courier: 'EKART',
  ekartAccountType,
}),
      }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'Unable to calculate Ekart shipping charges.'
      );
    }

   setRateResult({
  ...data,
  total: Number(data.totalPayable ?? data.total ?? data.shippingCharge),
  courier: 'EKART',
  mode: rateMode,
});

    return;
  }

  
// CUSTOMER RATE QUOTE — NO DRAFT CREATION
const token = sessionStorage.getItem('shipnextToken');

if (!token) {
  navigate('/login');
  throw new Error('Please log in to calculate shipping charges.');
}

const response = await fetch(
  `${API_URL}/api/serviceability/customer-quote`,
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
   body: JSON.stringify({
  pickupPincode: formData.pickupPincode,
  deliveryPincode: formData.deliveryPincode,
  weight: Number(shipmentWeight),
  mode: rateMode,
  courier,

  // Customer payment details
  paymentMode: formData.paymentMode,
  codAmount:
    formData.paymentMode === 'COD'
      ? Number(formData.codAmount)
      : 0,

  shipmentType: formData.shipmentType,
  length: Number(formData.length || 0),
  width: Number(formData.width || 0),
  height: Number(formData.height || 0),
}),
  }
);

const data = await response.json();

if (!response.ok || !data.success) {
  throw new Error(
    data.message || 'Unable to calculate shipping charges.'
  );
}

setRateResult({
  ...data,
  total: Number(data.total),
  courier,
  mode: rateMode,
});


} catch (error) {
  setRateError(
    error.message || 'Unable to calculate shipping charges.'
  );
}

};

  const buildDraftPayload = () => {
    const d = formData;

    return {
      pickupName: d.pickupName,
      pickupPhone: d.pickupPhone,
      pickupAddress: d.pickupAddress,
      pickupCity: d.pickupCity,
      pickupPincode: d.pickupPincode,

      deliveryName: d.deliveryName,
      deliveryPhone: d.deliveryPhone,
      deliveryAddress: d.deliveryAddress,
      deliveryCity: d.deliveryCity,
      deliveryPincode: d.deliveryPincode,
      
      deliveryName: d.deliveryName,
deliveryPhone: d.deliveryPhone,
deliveryEmail: d.deliveryEmail,
deliveryAddress: d.deliveryAddress,
deliveryCity: d.deliveryCity,
deliveryState: d.deliveryState,
deliveryPincode: d.deliveryPincode,

      weight: shipmentWeight,
      productValue: Number(d.productValue),
      paymentMode: d.paymentMode,
      codAmount: d.paymentMode === 'COD' ? d.codAmount : null,

      shipmentType: d.shipmentType,
      itemCategory: d.itemCategory,
      itemName: d.itemName,
      itemDescription: d.itemDescription,

      sameRto,
      rtoName: sameRto ? null : d.rtoName,
      rtoPhone: sameRto ? null : d.rtoPhone,
      rtoAddress: sameRto ? null : d.rtoAddress,
      rtoCity: sameRto ? null : d.rtoCity,
      rtoPincode: sameRto ? null : d.rtoPincode,

      alternateEnabled,
      alternateName: alternateEnabled ? d.alternateName : null,
      alternatePhone: alternateEnabled ? d.alternatePhone : null,
      alternateRelation: alternateEnabled ? d.alternateRelation : null,

      pickupDate: d.pickupDate || null,
      preferredDeliveryDate: d.preferredDeliveryDate || null,

      quantity: Number(d.quantity || 1),
      length: d.length || null,
      width: d.width || null,
      height: d.height || null,

      shippingMode: rateMode,
selectedCourier: rateMode.includes('AIR') ? 'SKYKING' : selectedCourier,

ekartAccountType:
  selectedCourier === 'EKART' ? ekartAccountType : 'B2C',

quotedShippingCharge:
  rateResult?.total ??
  (fromRateCalculator
    ? Number(calculatorData.estimatedRate)
    : null),
    };
  };

  // SAVE DRAFT
  const saveDraft = async () => {
    const token = sessionStorage.getItem('shipnextToken');

    if (!token) {
      navigate('/login');
      throw new Error('Please log in before saving your shipment.');
    }

    const response = await fetch(
      draftId
        ? `${API_URL}/api/shipments/drafts/${draftId}`
        : `${API_URL}/api/shipments/drafts`,
      {
        method: draftId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(buildDraftPayload()),
      }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Unable to save shipment details.');
    }

    const savedId = data.draft.id;

    setDraftId(savedId);
    sessionStorage.setItem('shipnextDraftId', savedId);

    return savedId;
  };

  // FINAL SUBMISSION

const validateStep = (step) => {
  const requiredFields = {
    0: ['pickupPincode', 'deliveryPincode'],
    1: ['pickupName', 'pickupPhone', 'pickupAddress', 'pickupCity'],
   2: [
  'deliveryName',
  'deliveryPhone',
  'deliveryEmail',
  'deliveryAddress',
  'deliveryCity',
  'deliveryState',
],
    3: [],
    4: ['itemName', 'productValue'],
    5: ['weight'],
    6: [],
  };

  const missingFields = (requiredFields[step] || []).filter(
    (field) => !String(formData[field] ?? '').trim()
  );

  if (missingFields.length > 0) {
    alert('Please complete all required fields before continuing.');
    return false;
  }

  if (step === 0 && !fromRateCalculator && !hasCheckedServiceability) {
    alert('Please check PIN code serviceability first.');
    return false;
  }
console.log('BOOKING RATE CHECK:', {
  fromRateCalculator,
  rateResult,
  calculatorData,
});
const savedPrice = Number(
  rateResult?.total ?? calculatorData.estimatedRate
);

if (
  step === 0 &&
  fromRateCalculator &&
  (!Number.isFinite(savedPrice) || savedPrice <= 0)
) {
  alert('The selected shipping rate is missing. Please return to the rate calculator.');
  return false;
}
  if (
    step === 1 &&
    !/^\d{10}$/.test(formData.pickupPhone)
  ) {
    alert('Please enter a valid 10-digit pickup phone number.');
    return false;
  }
if (
  step === 2 &&
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    String(formData.deliveryEmail).trim()
  )
) {
  alert('Please enter a valid recipient email address.');
  return false;
}
  if (
    step === 2 &&
    !/^\d{10}$/.test(formData.deliveryPhone)
  ) {
    alert('Please enter a valid 10-digit delivery phone number.');
    return false;
  }

  if (step === 5 && Number(formData.weight) < 0.5) {
    alert('Minimum shipment weight is 0.5 kg.');
    return false;
  }
if (step === 6 && selectedCourier === 'EKART') {
  const dimensions = [
    ['Length', formData.length],
    ['Width', formData.width],
    ['Height', formData.height],
  ];

  for (const [label, value] of dimensions) {
    if (!value || Number(value) <= 0) {
      alert(`Please enter a valid package ${label.toLowerCase()}.`);
      return false;
    }
  }
}
  return true;
};

  
const handleSubmit = async () => {
  for (let currentStep = 0; currentStep <= 6; currentStep++) {
    if (!validateStep(currentStep)) {
      return;
    }
  }

  try {
    setIsSubmitting(true);

    // VERIFY EKART ROUTE WITH COMPLETE PARCEL DETAILS
    if (selectedCourier === 'EKART') {
      const verificationResponse = await fetch(
        `${API_URL}/api/serviceability/ekart/verify-route`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionStorage.getItem('shipnextToken')}`,
          },
          body: JSON.stringify({
            pickupPincode: formData.pickupPincode,
            deliveryPincode: formData.deliveryPincode,
            length: Number(formData.length),
            width: Number(formData.width),
            height: Number(formData.height),
            weight: Number(formData.weight),
            paymentMode: formData.paymentMode,
            productValue: Number(formData.productValue),
            codAmount:
              formData.paymentMode === 'COD'
                ? Number(formData.codAmount)
                : undefined,
            mode: rateMode,
ekartAccountType,
          }),
        }
      );

      const verificationData = await verificationResponse.json();

      if (!verificationResponse.ok || !verificationData.success) {
        throw new Error(
          verificationData.message || 'Ekart route verification failed.'
        );
      }
    }

    const savedId = await saveDraft();

    navigate('/shipping-charges', {
      state: { draftId: savedId },
    });
  } catch (error) {
    alert(error.message || 'Unable to save shipment details.');
  } finally {
    setIsSubmitting(false);
  }
};

const codAmountValue = Number(formData.codAmount || 0);

const estimatedCodCharge =
  codAmountValue > 0
    ? codAmountValue <= 2000
      ? 35
      : Number((codAmountValue * 0.015).toFixed(2))
    : 0;

const estimatedCodNet = Number(
  (codAmountValue - estimatedCodCharge).toFixed(2)
);
  return (
    <div className="sn-wizard-page">
    

      <main className="sn-wizard-container">

                  {/* PAGE HEADER */}
<div className="sn-wizard-top">
  <div>
       <header className="sn-wizard-header">
        
        <Link to="/dashboard">← Dashboard</Link>
      </header>
    
  </div>

   <div className="sn-booking-tabs">
  <button
    type="button"
    className={bookingTab === 'single' ? 'active' : ''}
    onClick={() => setBookingTab('single')}
  >
    Single Order
  </button>

  <button
    type="button"
    className={bookingTab === 'bulk' ? 'active' : ''}
    onClick={() => setBookingTab('bulk')}
  >
    Bulk Booking
  </button>
</div>
</div>

{/* BOOKING CONTENT */}
<div className="sn-wizard-layout">
  <section className="sn-wizard-panel">

    {/* SINGLE ORDER TAB */}
    {bookingTab === 'single' && (
      <>
        

        <div className="sn-wizard-content sn-booking-two-column">
          {/* 1. PIN CODE SERVICEABILITY */}
  <div className="sn-booking-column">
{!fromRateCalculator && (
  <section className="sn-booking-section">
    <div className="sn-wizard-grid">

      <Field
        {...fieldProps}
        label="Pickup PIN Code"
        name="pickupPincode"
        placeholder="6-digit pickup PIN"
        inputMode="numeric"
        maxLength={6}
      />

      <Field
        {...fieldProps}
        label="Delivery PIN Code"
        name="deliveryPincode"
        placeholder="6-digit delivery PIN"
        inputMode="numeric"
        maxLength={6}
      />

      <div className="sn-wizard-full">
        <button
          type="button"
          className="sn-wizard-primary"
          onClick={handleServiceabilityCheck}
          disabled={checkingServiceability}
        >
          {checkingServiceability
            ? 'Checking PIN Codes...'
            : 'Check Serviceability →'}
        </button>
      </div>

      {serviceabilityError && (
        <div className="sn-wizard-error sn-wizard-full">
          {serviceabilityError}
        </div>
      )}

      {hasCheckedServiceability && (
        <>


                  
                      <div className="sn-wizard-full sn-booking-location-grid">
                        <div className="sn-booking-location-card">
                          <strong>Pickup Location</strong>
                          <p>
                            {pickupLocation
                              ? `${pickupLocation.district || 'District unavailable'}, ${pickupLocation.stateCode || 'State unavailable'}`
                              : 'Location details unavailable'}
                          </p>
                          <small>PIN: {formData.pickupPincode}</small>
                        </div>

                        <div className="sn-booking-location-card">
                          <strong>Delivery Location</strong>
                          <p>
                            {deliveryLocation
                              ? `${deliveryLocation.district || 'District unavailable'}, ${deliveryLocation.stateCode || 'State unavailable'}`
                              : 'Location details unavailable'}
                          </p>
                          <small>PIN: {formData.deliveryPincode}</small>
                        </div>
                      </div>

                      <div className="sn-booking-serviceability sn-wizard-full">
                        <h3>ShipNext Serviceability Results</h3>

                        <div className="sn-booking-courier-grid">
                          {courierResults.map((item) => (
                            <div
                              className="sn-booking-courier-card"
                              key={item.courier}
                            >
                              <strong>
                                {courierNames[item.courier] || item.courier}
                              </strong>
                              <span className={
  item.serviceable ? 'available' : 'unavailable'
}>
  {item.courier === 'EKART' &&
   item.pickup?.available === true &&
   item.delivery?.available === true
    ? 'Route verification required'
    : item.serviceable
      ? '✓ Available'
      : '✕ Unavailable'}
</span>
                            </div>
                          ))}
                        </div>
                                  <h4>Available Shipping Modes</h4>

                        {availableModes.length > 0 ? (
                          <div className="sn-booking-mode-grid">
                            {availableModes.map((mode) => (
                              <div
                                className="sn-booking-mode-card"
                                key={mode}
                              >
                                <span>{modeNames[mode] || mode}</span>
                                {assignedMode === mode && (
                                  <small>Recommended</small>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p>No shipping modes are available.</p>
                        )}

                        {availableModes.length > 0 && (
                          <div className="sn-booking-rate">
                            <h3>Calculate Shipping Charges</h3>
                            <p>
                              Select your shipping mode, courier and parcel weight.
                            </p>

                            <div className="sn-wizard-grid">
                              <div className="sn-wizard-field">
                                <label>Shipping Mode *</label>
                                <select
                                  value={rateMode}
                                  onChange={(e) => {
                                    const newMode = e.target.value;
                                    setRateMode(newMode);
                                    setRateResult(null);
                                    setRateError('');

                                    if (newMode.includes('AIR')) {
                                      setSelectedCourier('SKYKING');
                                    } else {
                                      setSelectedCourier('');
                                    }
                                  }}
                                >
                                  {availableModes.map((mode) => (
                                    <option key={mode} value={mode}>
                                      {modeNames[mode] || mode}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sn-wizard-field">
                                <label>Courier Partner *</label>
                                {rateMode.includes('AIR') ? (
                                  <input value="Skyking" disabled />
                                ) : serviceableSurfaceCouriers.length > 0 ? (
                                  <select
                                    value={selectedCourier}
                                    
                                    onChange={(e) => {
                                      setSelectedCourier(e.target.value);
                                      setRateResult(null);
                                      setRateError('');
                                    }}
                                  >
                                     <option value="">Select courier partner</option>
                                    {serviceableSurfaceCouriers.map((courier) => (
                                      <option key={courier} value={courier}>
                                        {courierNames[courier]}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    value="No surface courier available"
                                    disabled
                                  />
                                )}
                              </div>

                            

                              <div className="sn-wizard-field">
                                <label>Shipment Weight (kg) *</label>
                                <input
                                  type="number"
                                  min="0.5"
                                  step="0.01"
                                  value={shipmentWeight}
                                  onChange={(e) => {
                                    setShipmentWeight(e.target.value);
                                    setRateResult(null);
                                    setRateError('');
                                  }}
                                  placeholder="Example: 0.5"
                                />
                              </div>
                            </div>

                            <button
                              type="button"
                              className="sn-wizard-primary"
                              onClick={handleRateCalculation}
                              disabled={
  !rateMode ||
  !shipmentWeight ||
  Number(shipmentWeight) < 0.5 ||
  (
    !rateMode.includes('AIR') &&
    !selectedCourier
  )
}
                            >
                              Calculate Shipping Charges →
                            </button>

                            {rateError && (
                              <div className="sn-wizard-error">
                                {rateError}
                              </div>
                            )}
                         
{rateResult && (
  <div className="sn-booking-rate-result">
    <span>SHIPPING PRICE BREAKDOWN</span>

    <div className="sn-booking-rate-details">

      <p>
        Shipping Mode:
        <strong>
          {modeNames[rateResult.mode] || rateResult.mode}
        </strong>
      </p>

      <p>
        Courier:
        <strong>
          {courierNames[rateResult.courier] || rateResult.courier}
        </strong>
      </p>

      <div className="sn-price-breakdown">
        <p>
          Shipping Charge:
          <strong>
            ₹{Number(rateResult.shippingCharge || 0).toFixed(2)}
          </strong>
        </p>

        {formData.paymentMode === 'PREPAID' && (
          <p>
            GST (18%):
            <strong>
              ₹{Number(rateResult.gstAmount || 0).toFixed(2)}
            </strong>
          </p>
        )}

        {formData.paymentMode === 'COD' && (
          <>
            <p>
              COD Collection Amount:
              <strong>
                ₹{Number(rateResult.codAmount || 0).toFixed(2)}
              </strong>
            </p>

            <p>
              COD Fee:
              <strong>
                ₹{Number(rateResult.codFee || 0).toFixed(2)}
              </strong>
            </p>

            <small>
              No additional GST is charged on COD shipments.
            </small>
          </>
        )}
      </div>

      {rateResult.courier === 'EKART' ? (
        <>
          {rateResult.tat && (
            <p>
              Estimated Delivery:
              <strong>
                {rateResult.tat.min}–{rateResult.tat.max} days
              </strong>
            </p>
          )}
        </>
      ) : (
        <>
          <p>
            Chargeable Weight:
            <strong>{rateResult.weight} kg</strong>
          </p>

          <p>
            First 500g:
            <strong>
              ₹{Number(rateResult.base || 0).toFixed(2)}
            </strong>
          </p>

          <p>
            Additional Weight Charges:
            <strong>
              ₹{Number(rateResult.additionalCharge || 0).toFixed(2)}
            </strong>
          </p>
        </>
      )}
    </div>

    <div className="sn-price-total">
      <span>Total Amount Payable</span>
      <h2>
        ₹{Number(
          rateResult.totalPayable ?? rateResult.total ?? 0
        ).toFixed(2)}
      </h2>
    </div>

    <small>
      Final charges are subject to shipment verification.
    </small>
  </div>
)}

   
                          </div>
                        )}
                      </div>
                    </>
              )}
                </div>
              </section>
    )}
              {fromRateCalculator && (
  <section className="sn-booking-section">
    <div className="sn-booking-serviceability">
      <h3>Shipping Rate Already Calculated</h3>
      <p>
        Your PIN codes have already been checked using the
        Shipping Rate Calculator.
      </p>

      <div className="sn-booking-location-grid">
        <div className="sn-booking-location-card">
          <strong>Pickup PIN</strong>
          <p>{formData.pickupPincode}</p>
        </div>

        <div className="sn-booking-location-card">
          <strong>Delivery PIN</strong>
          <p>{formData.deliveryPincode}</p>
        </div>
      </div>

      <div className="sn-booking-rate-result">
        <span>SELECTED SHIPPING OPTION</span>
        <h3>
          {courierNames[selectedCourier] || selectedCourier}
        </h3>
        <p>{modeNames[rateMode] || rateMode}</p>
        <h2>₹{Number(calculatorData.estimatedRate || 0).toFixed(2)}</h2>
        <p>Weight: {formData.weight} kg</p>
      </div>
    </div>
  </section>
)}
     {/* 5. PRODUCT DETAILS */}
              <section className="sn-booking-section">
                <div className="sn-booking-section-title">
                  <span>05</span>
                  <div>
                    <h2>Product Details</h2>
                    <p>Enter the details of the item being shipped.</p>
                  </div>
                </div>

                <div className="sn-wizard-grid">
                  <Select {...fieldProps} label="Shipment Type" name="shipmentType">
                    <option value="DOCUMENT">Documents</option>
                    <option value="NON_DOCUMENT">Non-Documents</option>
                  </Select>

                  <Field
                    {...fieldProps}
                    label="Product / Item Name"
                    name="itemName"
                  />

                  {formData.shipmentType === 'NON_DOCUMENT' && (
                    <>
                      <Select
                        {...fieldProps}
                        label="Item Category"
                        name="itemCategory"
                      >
                        <option value="">Select category</option>
                        <option value="Clothes">Clothes</option>
                        <option value="Electronics">Electronics</option>
                        <option value="Accessories">Accessories</option>
                        <option value="Household Items">Household Items</option>
                        <option value="Gifts">Gifts</option>
                        <option value="Other">Other</option>
                      </Select>

                      <div className="sn-wizard-field">
                        <label>Item Description</label>
                        <textarea
                          name="itemDescription"
                          rows={3}
                          value={formData.itemDescription}
                          onChange={handleChange}
                        />
                      </div>
                    </>
                  )}

                  <Field
                    {...fieldProps}
                    label="Quantity"
                    name="quantity"
                    type="number"
                    min="1"
                  />

                  <Field
                    {...fieldProps}
                    label="Declared Value (₹)"
                    name="productValue"
                    type="number"
                    min="1"
                    step="0.01"
                  />
                </div>
              </section>
              
              {/* 6. PACKAGE DETAILS */}
              <section className="sn-booking-section">
                <div className="sn-booking-section-title">
                  <span>06</span>
                  <div>
                    <h2>Package Details</h2>
                    
                  </div>
                </div>

                <div className="sn-wizard-grid">
                  <Field
                    {...fieldProps}
                    label="Dead Weight (kg) – Minimum 0.5 kg"
                    name="weight"
                    type="number"
                    min="0.5"
                    step="0.01"
                  />

                 {(formData.shipmentType === 'NON_DOCUMENT' ||
  selectedCourier === 'EKART') && (
  <>
    <Field
      {...fieldProps}
      label="Length (cm)"
      name="length"
      type="number"
      min="0.01"
      step="0.01"
      required={false}
    />

    <Field
      {...fieldProps}
      label="Width (cm)"
      name="width"
      type="number"
      min="0.01"
      step="0.01"
      required={false}
    />

    <Field
      {...fieldProps}
      label="Height (cm)"
      name="height"
      type="number"
      min="0.01"
      step="0.01"
      required={false}
    />
  </>
)}
                  <div className="sn-wizard-full sn-booking-weight-summary">
                    <div>
                      <span>Dead Weight</span>
                      <strong>{deadWeight.toFixed(2)} kg</strong>
                    </div>
                    <div>
                      <span>Volumetric Weight</span>
                      <strong>{volumetricWeight.toFixed(2)} kg</strong>
                    </div>
                    <div>
                      <span>Applicable Weight</span>
                      <strong>{applicableWeight.toFixed(2)} kg</strong>
                    </div>
                    <small>
                      Applicable weight is the higher of dead weight or
                      volumetric weight. The displayed volumetric estimate
                      uses a divisor of 5000; actual courier billing rules
                      may differ.
                    </small>
                  </div>
                </div>
              </section>


               
{/* PICKUP ADDRESS */}
<section className="sn-booking-section">
  <div className="sn-booking-section-title">
    <span>02</span>
    <div>
      <h2>Pickup Address</h2>
      <p>Enter the sender and pickup address details.</p>
    </div>
  </div>

  {/* COLLAPSED ADDRESS SUMMARY */}
  {selectedPickupId && !showPickupForm && (
    <div className="sn-pickup-selected-summary">
      <div>
        <strong>{formData.pickupName}</strong>
        <p>{formData.pickupPhone}</p>
        <p>{formData.pickupAddress}</p>
        <p>{formData.pickupCity} - {formData.pickupPincode}</p>
      </div>

      <button
        type="button"
        onClick={() => setShowPickupForm(true)}
      >
        Change Pickup Address
      </button>
    </div>
  )}

  {/* EDITABLE PICKUP FORM */}
  {showPickupForm && (
    <>
      <div className="sn-wizard-grid">
        <Field
          {...fieldProps}
          label="Pickup Contact Name"
          name="pickupName"
        />

        <Field
          {...fieldProps}
          label="Contact Number"
          name="pickupPhone"
          type="tel"
          maxLength={10}
          inputMode="numeric"
        />

        <Area
          {...fieldProps}
          label="Pickup Address"
          name="pickupAddress"
        />

        <Field
          {...fieldProps}
          label="City"
          name="pickupCity"
        />

        <Field
          {...fieldProps}
          label="Preferred Pickup Date"
          name="pickupDate"
          type="date"
          required={false}
        />
      </div>

      <div className="sn-wizard-field sn-wizard-full">
        <label htmlFor="savedPickupLocation">
          Select Saved Pickup Location
        </label>

        <select
          id="savedPickupLocation"
          value={selectedPickupId}
          onChange={(e) => {
            const location = pickupLocations.find(
              item => String(item.id) === e.target.value
            );

            if (location) {
              applyPickupLocation(location);
            }
          }}
          disabled={pickupLoading || pickupLocations.length === 0}
        >
          <option value="">
            {pickupLoading
              ? 'Loading pickup addresses...'
              : pickupLocations.length === 0
                ? 'No saved pickup addresses'
                : 'Select a pickup address'}
          </option>

          {pickupLocations.map(location => (
            <option key={location.id} value={String(location.id)}>
              {location.locationName}
              {location.isDefault ? ' (Default)' : ''}
              {' - '}
              {location.pincode}
            </option>
          ))}
        </select>

        {pickupError && (
          <p className="sn-field-error">{pickupError}</p>
        )}

        <small>
          Your default pickup address is automatically selected from Settings.
        </small>
      </div>

      {selectedPickupId && (
        <button
          type="button"
          onClick={() => setShowPickupForm(false)}
        >
          Done
        </button>
      )}
    </>
  )}
</section>
         
    
</div>
     <div className="sn-booking-column">

      
 {/* 3. DELIVERY DETAILS */}
              <section className="sn-booking-section">
                <div className="sn-booking-section-title">
                  <span>03</span>
                  <div>
                    <h2>Delivery Details</h2>
                    <p>Enter the receiver's delivery information.</p>
                  </div>
                </div>

                <div className="sn-wizard-grid">
                  <Field
                    {...fieldProps}
                    label="Receiver Full Name"
                    name="deliveryName"
                  />
                  <Field
                    {...fieldProps}
                    label="Contact Number"
                    name="deliveryPhone"
                    type="tel"
                    maxLength={10}
                    inputMode="numeric"
                  />
                  <Field
  {...fieldProps}
  label="Recipient Email"
  name="deliveryEmail"
  type="email"
  required
/>
                 <Area
  {...fieldProps}
  label="Complete Delivery Address"
  name="deliveryAddress"
  minLength={selectedCourier === 'EKART' ? 10 : undefined}
/>

{selectedCourier === 'EKART' && (
  <div className="sn-wizard-info sn-wizard-full">
    Ekart requires a complete delivery address of at least 10 characters.
    Include the house or flat number, street, area and landmark.
  </div>
)}
                  <Field
                    {...fieldProps}
                    label="City"
                    name="deliveryCity"
                  />
                 <Field
  {...fieldProps}
  label="State"
  name="deliveryState"
  required
/>

                  {selectedCourier === 'EKART' ? (
  <div className="sn-wizard-full sn-wizard-info">
    <strong>Ekart Alternate Contact – Mandatory</strong>
    <p>
      Please provide an alternate contact person and a valid
      10-digit mobile number for delivery coordination.
    </p>
  </div>
) : (
  <div className="sn-wizard-full sn-wizard-subsection">
    <label className="sn-wizard-checkbox">
      <input
        type="checkbox"
        checked={alternateEnabled}
        onChange={(e) =>
          setAlternateEnabled(e.target.checked)
        }
      />
      Add alternate receiver (optional)
    </label>
  </div>
)}

{(alternateEnabled || selectedCourier === 'EKART') && (
  <>
    <Field
      {...fieldProps}
      label="Alternate Person Name"
      name="alternateName"
    />

    <Field
      {...fieldProps}
      label="Alternate Mobile Number"
      name="alternatePhone"
      type="tel"
      maxLength={10}
      minLength={10}
      inputMode="numeric"
      pattern="[0-9]{10}"
    />

    <Field
      {...fieldProps}
      label="Relationship"
      name="alternateRelation"
      required={false}
    />
  </>
)}
                </div>
              </section>

 {/* 7. RTO DETAILS */}
              <section className="sn-booking-section">
                <div className="sn-booking-section-title">
                  <span>07</span>
                  <div>
                    <h2>RTO Details</h2>
                    <p>Choose the return-to-origin address for this shipment.</p>
                  </div>
                </div>

                <label className="sn-wizard-checkbox sn-wizard-rto-toggle">
                  <input
                    type="checkbox"
                    checked={sameRto}
                    onChange={(e) => setSameRto(e.target.checked)}
                  />
                  Use pickup address as RTO address
                </label>

                {!sameRto && (
                  <div className="sn-wizard-grid sn-wizard-rto-grid">
                    <Field
                      {...fieldProps}
                      label="RTO Contact Name"
                      name="rtoName"
                    />
                    <Field
                      {...fieldProps}
                      label="RTO Contact Number"
                      name="rtoPhone"
                      type="tel"
                      maxLength={10}
                    />
                    <Area
                      {...fieldProps}
                      label="RTO Address"
                      name="rtoAddress"
                    />
                    <Field
                      {...fieldProps}
                      label="RTO City"
                      name="rtoCity"
                    />
                    <Field
                      {...fieldProps}
                      label="RTO PIN Code"
                      name="rtoPincode"
                      maxLength={6}
                      inputMode="numeric"
                    />
                  </div>
                )}

                {sameRto && (
                  <div className="sn-wizard-info">
                    Your pickup address will be used as the return address.
                  </div>
                )}
              </section>
              
               {/* 4. PAYMENT METHOD */}

{fromRateCalculator ? (
  <section className="sn-booking-section">
    <div className="sn-booking-serviceability sn-payment-calculator-summary">
      <h3>Payment Method Already Selected</h3>
      <p>
        Your payment preference was selected using the Shipping Rate Calculator.
      </p>

      <div className="sn-booking-rate-result">
        <span>SELECTED PAYMENT METHOD</span>

        <h3>
          {formData.paymentMode === 'COD'
            ? 'Cash on Delivery (COD)'
            : 'Prepaid'}
        </h3>

        <p>
          {formData.paymentMode === 'COD'
            ? 'Receiver pays on delivery'
            : 'Payment made in advance'}
        </p>

        {formData.paymentMode === 'COD' && (
          <div className="sn-payment-cod-summary">
            <span>COD Collection Amount</span>
            <strong>
              ₹{Number(formData.codAmount || 0).toFixed(2)}
            </strong>
          </div>
        )}
      </div>
    </div>
  </section>
) : (
  <section className="sn-booking-section">
    <div className="sn-booking-section-title">
      <span>04</span>
      <div>
        <h2>Payment Method</h2>
        <p>Select the payment mode chosen by your buyer.</p>
      </div>
    </div>

    <div className="sn-wizard-payment">
      <label className={`sn-wizard-payment-card ${
        formData.paymentMode === 'PREPAID' ? 'selected' : ''
      }`}>
        <input
          type="radio"
          name="paymentMode"
          value="PREPAID"
          checked={formData.paymentMode === 'PREPAID'}
          onChange={handleChange}
        />
        <span className="sn-wizard-radio" />
        <span>
          <strong>Prepaid</strong>
          <small>Payment made in advance</small>
        </span>
      </label>

    
   {isSkykingSelected && formData.paymentMode === 'COD' && (
  <div className="sn-cod-unavailable">
    <strong>COD unavailable</strong>
    <span>Skyking shipments support Prepaid payment only.</span>
  </div>
)}

{!isSkykingSelected && (
  <>
    <label className={`sn-wizard-payment-card ${
      formData.paymentMode === 'COD' ? 'selected' : ''
    }`}>
      <input
        type="radio"
        name="paymentMode"
        value="COD"
        checked={formData.paymentMode === 'COD'}
        onChange={handleChange}
      />
      <span className="sn-wizard-radio" />
      <span>
        <strong>Cash on Delivery (COD)</strong>
        <small>Receiver pays on delivery</small>
      </span>
    </label>

    {formData.paymentMode === 'COD' && (
      <>
        <div className="sn-wizard-field sn-wizard-cod">
          <label>COD Collection Amount (₹) *</label>
          <input
            type="number"
            name="codAmount"
            min="0.01"
            step="0.01"
            value={formData.codAmount}
            onChange={handleChange}
            placeholder="Enter amount to collect"
          />
        </div>

        {codAmountValue > 0 && (
          <div className="sn-cod-mini-notice">
            <span>
              COD Charge: <strong>₹{estimatedCodCharge.toFixed(2)}</strong>
            </span>
            <span>
              You receive: <strong>₹{estimatedCodNet.toFixed(2)}</strong>
            </span>
            <small>
              ₹35 up to ₹2,000 | 1.5% above ₹2,000
            </small>
          </div>
        )}
      </>
    )}
  </>
)}
   
    </div>
  </section>
)}
             

            
  </div>
            </div>

                     {/* FINAL ACTION */}
            <div className="sn-wizard-actions">
              <button
                type="button"
                className="sn-wizard-next"
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? 'Saving Shipment...'
                  : 'Continue to Payment →'}
              </button>
            </div>

                 
        </>
      )}

      {bookingTab === 'bulk' && (
        <>
          <div className="sn-wizard-panel-heading">
            <div>
              <h2>Bulk Booking</h2>
              <p>Upload multiple shipments and create orders together.</p>
            </div>
          </div>

          <div className="sn-wizard-content">
            <div className="sn-booking-section">
              <h2>Bulk Shipment Booking</h2>
              <p>Upload your Excel or CSV file to create multiple shipments.</p>

              <Link to="/bulk-booking" className="sn-wizard-next">
                Open Bulk Booking →
              </Link>
            </div>
          </div>
        </>
      )}

    </section>
  </div>
</main>
</div>
);
}

export default BookShipment;