
import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import API_URL from '../config/api';
import ScanAndShip from '../components/ScanAndShip';
import { Truck } from 'lucide-react';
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
 riskType: 'COURIER_RISK',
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
const editDraft = location.state?.editDraft || null;
const isEditingDraft = Boolean(editDraft);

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

const [formData, setFormData] = useState(() => {
  if (!editDraft) {
    return {
      ...initialData,
      riskType: calculatorData.riskType || 'OWNER_RISK',
      pickupPincode: calculatorData.pickupPincode || '',
      deliveryPincode: calculatorData.deliveryPincode || '',
     weight: calculatorData.weight || '',
length: calculatorData.length || calculatorData.packageLength || '',
width: calculatorData.width || calculatorData.packageWidth || '',
height: calculatorData.height || calculatorData.packageHeight || '',
productValue: calculatorData.shipmentValue || '',
      paymentMode: calculatorData.paymentMode || 'PREPAID',
      codAmount:
        calculatorData.paymentMode === 'COD'
          ? String(calculatorData.codAmount || '')
          : '',
    };
  }

  return {
    ...initialData,

    paymentMode: editDraft.paymentMode || 'PREPAID',
    codAmount: editDraft.codAmount ?? '',

    pickupName: editDraft.pickupName || '',
    pickupPhone: editDraft.pickupPhone || '',
    pickupAddress: editDraft.pickupAddress || '',
    pickupCity: editDraft.pickupCity || '',
    pickupPincode: editDraft.pickupPincode || '',

    deliveryName: editDraft.deliveryName || '',
    deliveryPhone: editDraft.deliveryPhone || '',
    deliveryEmail: editDraft.deliveryEmail || '',
    deliveryAddress: editDraft.deliveryAddress || '',
    deliveryCity: editDraft.deliveryCity || '',
    deliveryState: editDraft.deliveryState || '',
    deliveryPincode: editDraft.deliveryPincode || '',

    rtoName: editDraft.rtoName || '',
    rtoPhone: editDraft.rtoPhone || '',
    rtoAddress: editDraft.rtoAddress || '',
    rtoCity: editDraft.rtoCity || '',
    rtoPincode: editDraft.rtoPincode || '',

    alternateName: editDraft.alternateName || '',
    alternatePhone: editDraft.alternatePhone || '',
    alternateRelation: editDraft.alternateRelation || '',

    pickupDate: editDraft.pickupDate
      ? String(editDraft.pickupDate).slice(0, 10)
      : '',

    preferredDeliveryDate: editDraft.preferredDeliveryDate
      ? String(editDraft.preferredDeliveryDate).slice(0, 10)
      : '',

    shipmentType: editDraft.shipmentType || 'DOCUMENT',
    riskType: editDraft.riskType || 'COURIER_RISK',
    itemCategory: editDraft.itemCategory || '',
    itemName: editDraft.itemName || '',
    itemDescription: editDraft.itemDescription || '',

    quantity: String(editDraft.quantity || 1),

    weight: editDraft.weightGrams != null
      ? String(Number(editDraft.weightGrams) / 1000)
      : String(editDraft.weight || ''),

    length: editDraft.length ?? '',
    width: editDraft.width ?? '',
    height: editDraft.height ?? '',

    productValue: String(editDraft.productValue ?? ''),
  };
});
const [additionalShipments, setAdditionalShipments] = useState([]);
const createAdditionalShipment = () => ({
  id: `parcel-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  shipmentType: 'DOCUMENT',
  productValue: '',
  riskType: 'OWNER_RISK',
  itemName: '',
  itemCategory: '',
  itemDescription: '',
  quantity: '1',
  weight: '',
});

const addAdditionalShipment = () => {
  setAdditionalShipments(prev => [
    ...prev,
    createAdditionalShipment(),
  ]);
};

const updateAdditionalShipment = (id, name, value) => {
  setAdditionalShipments(prev =>
    prev.map(parcel =>
      parcel.id === id
        ? { ...parcel, [name]: value }
        : parcel
    )
  );
};

const removeAdditionalShipment = (id) => {
  setAdditionalShipments(prev =>
    prev.filter(parcel => parcel.id !== id)
  );
};
  const [pickupLocations, setPickupLocations] = useState([]);
const [selectedPickupId, setSelectedPickupId] = useState('');
const [showPickupForm, setShowPickupForm] = useState(false);
const [pickupLoading, setPickupLoading] = useState(false);
const [pickupError, setPickupError] = useState('');
const [alternateEnabled, setAlternateEnabled] = useState(
  editDraft
    ? Boolean(editDraft.alternateEnabled)
    : calculatorData.selectedCourier === 'EKART'
);
const [sameRto, setSameRto] = useState(
  editDraft ? (editDraft.sameRto ?? true) : true
);
  const [isSubmitting, setIsSubmitting] = useState(false);
const [draftId, setDraftId] = useState(editDraft?.id || '');
const [showScanner, setShowScanner] = useState(false);
const [scanNotice, setScanNotice] = useState('');
  // PIN CODE SERVICEABILITY
  const [courierResults, setCourierResults] = useState([]);
  const [assignedCouriers, setAssignedCouriers] = useState([]);
const [assignedRateMaster, setAssignedRateMaster] = useState(null);
const [loadingAssignment, setLoadingAssignment] = useState(true);
const [assignmentError, setAssignmentError] = useState('');
  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [serviceabilityError, setServiceabilityError] = useState('');
  const [hasCheckedServiceability, setHasCheckedServiceability] = useState(false);
  const [availableModes, setAvailableModes] = useState([]);
  const [assignedMode, setAssignedMode] = useState('');
  const [pickupLocation, setPickupLocation] = useState(null);
  const [deliveryLocation, setDeliveryLocation] = useState(null);
const [assignedCodRules, setAssignedCodRules] = useState([]);
const [assignedRiskRules, setAssignedRiskRules] = useState([]);
  // SHIPPING RATE CALCULATOR
const [rateMode, setRateMode] = useState(
  !editDraft && ['AIR', 'SURFACE'].includes(calculatorData.selectedMode)
    ? calculatorData.selectedMode
    : 'SURFACE'
);
const [selectedCourier, setSelectedCourier] = useState(
  editDraft ? '' : calculatorData.selectedCourier || ''
);
const isSkykingSelected =
  rateMode?.includes('AIR') || selectedCourier === 'SKYKING';

const [shipmentWeight, setShipmentWeight] = useState(() => {
  if (editDraft) {
    return editDraft.weightGrams != null
      ? String(Number(editDraft.weightGrams) / 1000)
      : String(editDraft.weight || '0.5');
  }

  return calculatorData.weight || '0.5';
});


const [ekartAccountType, setEkartAccountType] = useState(
  calculatorData.ekartAccountType || 'B2C'
);

const fetchCustomerAssignment = async () => {
  try {
    setLoadingAssignment(true);
    setAssignmentError('');

    const token =
      sessionStorage.getItem('shipnextToken') ||
      localStorage.getItem('shipnextToken');

    const response = await fetch(
      `${API_URL}/api/admin/rate-master/my-assignment`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json();

    // Customer has no special Rate Master:
    // Allow normal booking-page pricing.
    if (response.status === 404) {
      setAssignedCouriers([]);
      setAssignedRateMaster(null);
setAssignedRiskRules([]);
      setAssignedCodRules([]);
      setAssignmentError('');
      
      return;
    }

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'Unable to load your courier assignment.'
      );
    }

   setAssignedCouriers(data.assignment.couriers || []);
setAssignedRateMaster(data.assignment.rateMaster || null);

setAssignedCodRules(
  data.assignment.rateMaster?.codRules || []
);

setAssignedRiskRules(
  data.assignment.rateMaster?.riskRules || []
);

  } catch (error) {
    console.error('Customer assignment error:', error);

    setAssignedCouriers([]);
    setAssignedRateMaster(null);
    setAssignedCodRules([]);
    setAssignedRiskRules([]);
    setAssignmentError(error.message);

  } finally {
    setLoadingAssignment(false);
  }
};

useEffect(() => {
  fetchCustomerAssignment();
}, []);


// Automatically select Ekart account type based on shipment weight.
useEffect(() => {
  if (selectedCourier !== 'EKART') return;

  const requiredAccountType =
  Number(shipmentWeight) > 5 ? 'B2B' : 'B2C';

  if (ekartAccountType !== requiredAccountType) {
    setEkartAccountType(requiredAccountType);
    setRateResult(null);
    setRateError('');
  }
}, [selectedCourier, shipmentWeight, ekartAccountType]);

const [rateResult, setRateResult] = useState(() => {
  if (editDraft) return null;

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
  if (editDraft) return;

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

// COURIER OPTIONS

const serviceableSurfaceCouriers = courierResults
  .filter((item) => {
    const courier = String(item.courier || '')
      .trim()
      .toUpperCase();

    const isAllowedCourier = [
      'DELHIVERY',
      'SHADOWFAX',
      'EKART',
      'SKYKING',
    ].includes(courier);

    if (!isAllowedCourier) return false;

    // Ekart is selectable when both PINs are available.
    // Router verification will happen later.
    const isEkartPinEligible =
      courier === 'EKART' &&
      item.pickup?.available === true &&
      item.delivery?.available === true;

    const isNormallyServiceable = item.serviceable === true;

    return isNormallyServiceable || isEkartPinEligible;
  })
  .map((item) =>
    String(item.courier).trim().toUpperCase()
  )
  .filter((courier) =>
    !assignedRateMaster ||
    assignedCouriers.includes(courier)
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
  const handleScanExtract = (data) => {
  const allowedFields = [
    'pickupName',
    'pickupPhone',
    'pickupAddress',
    'pickupCity',
    'pickupPincode',
    'deliveryName',
    'deliveryPhone',
    'deliveryAddress',
    'deliveryCity',
    'deliveryState',
    'deliveryPincode',
  ];

  const updates = Object.fromEntries(
    allowedFields
      .filter((key) => String(data[key] || '').trim())
      .map((key) => [key, String(data[key]).trim()])
  );

  if (Object.keys(updates).length === 0) {
    setScanNotice('No recognizable shipment details were found. Please enter them manually.');
    return;
  }

  setFormData((prev) => ({
    ...prev,
    ...updates,
  }));

  setShowScanner(false);
  setScanNotice(
    'Scanned details added. Please review the pickup and delivery information.'
  );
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

      if (defaultLocation && !fromRateCalculator && !editDraft) {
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
if (loadingAssignment) {
  setServiceabilityError('Please wait while your courier assignment loads.');
  return;
}

if (assignmentError) {
  setServiceabilityError(assignmentError);
  return;
}

// Only special-rate customers need assigned courier validation.
if (assignedRateMaster && assignedCouriers.length === 0) {
  setServiceabilityError(
    'No courier companies have been assigned to your special Rate Master. Please contact ShipNext Admin.'
  );
  return;
}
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
       headers: {
  'Content-Type': 'application/json',
  Authorization: `Bearer ${
    sessionStorage.getItem('shipnextToken') ||
    localStorage.getItem('shipnextToken')
  }`,
},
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

  
const results = (data.courierResults || [])
  .map((item) => ({
    ...item,
    courier: String(item.courier || '').trim().toUpperCase(),
  }))
  .filter((item) =>
    !assignedRateMaster ||
    assignedCouriers.includes(item.courier)
  );
 console.log('FULL API RESPONSE:', data);

console.log(
  'RAW COURIER RESULTS:',
  data.courierResults
);

console.log(
  'EKART RAW RESULT:',
  (data.courierResults || []).find(
    item => String(item.courier || '').trim().toUpperCase() === 'EKART'
  )
);

console.log('FILTERED COURIER RESULTS:', results);
console.log('ASSIGNED COURIERS:', assignedCouriers);
console.log('RATE MASTER:', assignedRateMaster);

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
  results.some(
    (item) =>
      item.courier === 'EKART' &&
      item.pickup?.available === true &&
      item.delivery?.available === true
  );
   if (ekartAvailable) {
  setSelectedCourier('EKART');
  setAlternateEnabled(true);
} else {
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
  Number(shipmentWeight) > 5 &&
  ekartAccountType !== 'B2B'
) {
  setEkartAccountType('B2B');
  setRateError(
    'B2B is mandatory for Ekart shipments above 5 kg. Please calculate again.'
  );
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
// VALIDATE ADDITIONAL PARCELS
for (let i = 0; i < additionalShipments.length; i++) {
  const parcel = additionalShipments[i];

  if (
    !parcel.productValue ||
    Number(parcel.productValue) <= 0
  ) {
    setRateError(`Enter a valid shipment value for parcel ${i + 2}.`);
    return;
  }

  if (!parcel.weight || Number(parcel.weight) < 0.5) {
    setRateError(`Parcel ${i + 2} must weigh at least 0.5 kg.`);
    return;
  }

  if (
    parcel.shipmentType === 'NON_DOCUMENT' &&
    (!parcel.itemName.trim() || !parcel.itemCategory)
  ) {
    setRateError(`Complete the item details for parcel ${i + 2}.`);
    return;
  }

  if (
    parcel.shipmentType === 'NON_DOCUMENT' &&
    parcel.itemCategory === 'Other' &&
    !parcel.itemDescription.trim()
  ) {
    setRateError(`Enter the item description for parcel ${i + 2}.`);
    return;
  }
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

console.log('PREPARE RATES RESPONSE:', data);

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'Unable to calculate Ekart shipping charges.'
      );
    }

   const shippingCharge = Number(data.shippingCharge || 0);
const baseTotal = Number(
  data.totalPayable ?? data.total ?? data.shippingCharge ?? 0
);

const gstAmount = Number(data.gstAmount || 0);

const codCharge = formData.paymentMode === 'COD'
  ? Number(data.codCharge ?? Math.max(0, baseTotal - shippingCharge))
  : 0;

const finalTotal = Number(
  (baseTotal + totalRiskCharge).toFixed(2)
);

setRateResult({
  ...data,
  shippingCharge,
  gstAmount,
  codCharge,
ownerRiskCharge: totalRiskCharge,
  total: finalTotal,
  totalPayable: finalTotal,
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

  additionalShipments: additionalShipments.map(parcel => ({
    shipmentType: parcel.shipmentType,
    weight: Number(parcel.weight),
    productValue: Number(parcel.productValue),
    riskType: parcel.riskType,
    quantity: Number(parcel.quantity || 1),
  })),

  mode: rateMode,
  courier,

  paymentMode: formData.paymentMode,

  codAmount:
    formData.paymentMode === 'COD'
      ? Number(formData.codAmount)
      : 0,

  shipmentType: formData.shipmentType,

  shipmentValue: Number(formData.productValue),
riskType: formData.riskType,
  length: Number(formData.length || 0),
  breadth: Number(formData.width || 0),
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

const shippingCharge = Number(data.shippingCharge || 0);
const baseTotal = Number(data.total || 0);

const gstAmount = Number((shippingCharge * 0.18).toFixed(2));

const codCharge = formData.paymentMode === 'COD'
  ? Number(data.codCharge ?? Math.max(0, baseTotal - shippingCharge))
  : 0;

const finalTotal = Number(
  (
    shippingCharge +
    gstAmount +
    (formData.paymentMode === 'COD' ? estimatedCodCharge : 0) +
    totalRiskCharge
  ).toFixed(2)
);

setRateResult({
  ...data,
  shippingCharge,
  gstAmount,
  codCharge,
  ownerRiskCharge: totalRiskCharge,
  total: finalTotal,
  totalPayable: finalTotal,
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
console.log('DRAFT STATE CHECK:', {
  rateMode,
  selectedCourier,
  shipmentWeight,
  ekartAccountType,
});
   return {
  pickupLocationId: selectedPickupId || null,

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
      riskType: d.riskType,
      itemCategory: d.itemCategory,
      itemName:
  d.shipmentType === 'DOCUMENT'
    ? 'Document'
    : d.itemName,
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
    additionalShipments: additionalShipments.map((parcel) => ({
  shipmentType: parcel.shipmentType,
  productValue: Number(parcel.productValue),
  riskType: parcel.riskType,

  itemName:
    parcel.shipmentType === 'DOCUMENT'
      ? 'Document'
      : parcel.itemName,

  itemCategory:
    parcel.shipmentType === 'NON_DOCUMENT'
      ? parcel.itemCategory
      : null,

  itemDescription:
    parcel.shipmentType === 'NON_DOCUMENT'
      ? parcel.itemDescription
      : null,

  quantity: Number(parcel.quantity || 1),
  weight: Number(parcel.weight),
})),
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
       body: JSON.stringify((() => {
  const payload = buildDraftPayload();
  

  console.log('DRAFT PAYLOAD BEFORE SAVE:', payload);

  return payload;
})()),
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

const matchingCodRule = assignedCodRules.find(rule =>
  rule.enabled &&
  codAmountValue >= Number(rule.minOrderValue) &&
  (
    rule.maxOrderValue == null ||
    codAmountValue <= Number(rule.maxOrderValue)
  )
);

const estimatedCodCharge =
  codAmountValue <= 0
    ? 0
    : matchingCodRule
      ? Number(
          (
            matchingCodRule.type === 'FIXED'
              ? Number(matchingCodRule.value)
              : (codAmountValue * Number(matchingCodRule.value)) / 100
          ).toFixed(2)
        )
      : codAmountValue <= 2000
        ? 35
        : Number((codAmountValue * 0.015).toFixed(2));

const estimatedCodNet = Number(
  (codAmountValue - estimatedCodCharge).toFixed(2)
);
 
const productValueAmount = Number(formData.productValue || 0);

const selectedRiskType =
  formData.riskType === 'COURIER_RISK'
    ? 'COURIER'
    : 'OWNER';

const matchingRiskRule = assignedRiskRules.find(rule =>
  rule.enabled !== false &&
  rule.riskType === selectedRiskType &&
  productValueAmount >= Number(rule.minOrderValue ?? 0)
);

const ownerRiskCharge = matchingRiskRule
  ? Number(
    
      (
        matchingRiskRule.type === 'FIXED'
          ? Number(matchingRiskRule.value || 0)
          : (
              productValueAmount *
              Number(matchingRiskRule.value || 0)
            ) / 100
      ).toFixed(2)
    )
    
  : assignedRateMaster
    ? 0
    : (
        formData.riskType === 'COURIER_RISK' &&
        productValueAmount > 500
          ? Number((productValueAmount * 0.02).toFixed(2))
          : 0
      );
      // CALCULATE RISK CHARGE FOR ADDITIONAL PARCELS
const additionalRiskCharge = additionalShipments.reduce(
  (total, parcel) => {
    const parcelValue = Number(parcel.productValue || 0);

    const parcelRiskType =
      parcel.riskType === 'COURIER_RISK'
        ? 'COURIER'
        : 'OWNER';

    const parcelRiskRule = assignedRiskRules.find(rule =>
      rule.enabled !== false &&
      rule.riskType === parcelRiskType &&
      parcelValue >= Number(rule.minOrderValue ?? 0)
    );

    const parcelRiskCharge = parcelRiskRule
      ? (
          parcelRiskRule.type === 'FIXED'
            ? Number(parcelRiskRule.value || 0)
            : (
                parcelValue *
                Number(parcelRiskRule.value || 0)
              ) / 100
        )
      : assignedRateMaster
        ? 0
        : (
            parcel.riskType === 'COURIER_RISK' &&
            parcelValue > 500
              ? parcelValue * 0.02
              : 0
          );

    return total + Number(parcelRiskCharge.toFixed(2));
  },
  0
);

const totalRiskCharge = Number(
  (ownerRiskCharge + additionalRiskCharge).toFixed(2)
);
      console.log('RATE MASTER RISK CHECK:', {
  assignedRateMaster,
  assignedRiskRules,
  productValueAmount,
  selectedRiskType,
  matchingRiskRule,
  calculatedRiskCharge: ownerRiskCharge,
});
return (
  <div className="sn-wizard-page">
    <main className="sn-wizard-container">
      <header className="sn-booking-page-header">
        <div>
          <Link to="/dashboard" className="sn-booking-back">
            ← Dashboard
          </Link>
          <h1>{isEditingDraft ? 'Edit Shipment Draft' : 'Book a Shipment'}</h1>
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
      </header>

      {bookingTab === 'single' && (
        <div className="sn-booking-form">
            <section className="sn-scan-ship-card">
 <div className="sn-scan-icon-header">
  <Truck size={38} strokeWidth={1.8} />
</div>
  <button
    type="button"
    className="sn-scan-ship-button"
    onClick={() => {
      setScanNotice('');
      setShowScanner(true);
    }}
  >
    Scan Parcel Label
  </button>

  {scanNotice && (
    <p className="sn-scan-ship-notice">{scanNotice}</p>
  )}
</section>

{showScanner && (
  <ScanAndShip
    onExtract={handleScanExtract}
    onClose={() => setShowScanner(false)}
  />
)}
          {/* PINCODE DETAILS / SERVICEABILITY */}
          {!fromRateCalculator && (
            <section className="sn-booking-section">
              <div className="sn-booking-section-title">
                <h2>1. PINCODE DETAILS</h2>
              </div>

              <div className="sn-booking-grid">
                <Field
                  {...fieldProps}
                  label="Pickup PIN Code"
                  name="pickupPincode"
                  placeholder="6-digit PIN"
                  maxLength={6}
                  inputMode="numeric"
                />
                <Field
                  {...fieldProps}
                  label="Delivery PIN Code"
                  name="deliveryPincode"
                  placeholder="6-digit PIN"
                  maxLength={6}
                  inputMode="numeric"
                />
              </div>

              <button
                type="button"
                className="sn-booking-outline-btn"
                onClick={handleServiceabilityCheck}
                disabled={checkingServiceability}
              >
                {checkingServiceability
                  ? 'Checking...'
                  : 'Check Serviceability'}
              </button>

              {serviceabilityError && (
                <p className="sn-booking-error">{serviceabilityError}</p>
              )}

              {hasCheckedServiceability && (
                <div className="sn-booking-result">
                  <div className="sn-booking-grid">
                    <div>
                      <strong>Pickup Location</strong>
                      <p>
                        {pickupLocation
                          ? `${pickupLocation.district || ''}, ${pickupLocation.stateCode || ''}`
                          : formData.pickupPincode}
                      </p>
                    </div>
                    <div>
                      <strong>Delivery Location</strong>
                      <p>
                        {deliveryLocation
                          ? `${deliveryLocation.district || ''}, ${deliveryLocation.stateCode || ''}`
                          : formData.deliveryPincode}
                      </p>
                    </div>
                  </div>

                  <div className="sn-booking-availability">
                    {courierResults.map((item) => (
                      <div key={item.courier}>
                        <span>
                          {courierNames[item.courier] || item.courier}
                        </span>
                        <strong
                          className={
                            item.serviceable ||
                            (
                              item.courier === 'EKART' &&
                              item.pickup?.available &&
                              item.delivery?.available
                            )
                              ? 'available'
                              : 'unavailable'
                          }
                        >
                          {item.courier === 'EKART' &&
                          item.pickup?.available &&
                          item.delivery?.available
                            ? 'Verification required'
                            : item.serviceable
                              ? 'Available'
                              : 'Unavailable'}
                        </strong>
                      </div>
                    ))}
                  </div>

                  
                   
                </div>
              )}
            </section>
          )}

          {fromRateCalculator && (
            <section className="sn-booking-section">
              <div className="sn-booking-section-title">
                <h2>Selected Shipping Option</h2>
              </div>
              <div className="sn-booking-inline-summary">
                <span>
                  Pickup PIN: <strong>{formData.pickupPincode}</strong>
                </span>
                <span>
                  Delivery PIN: <strong>{formData.deliveryPincode}</strong>
                </span>
                <span>
                  Courier: <strong>
                    {courierNames[selectedCourier] || selectedCourier}
                  </strong>
                </span>
                <span>
                  Mode: <strong>{modeNames[rateMode] || rateMode}</strong>
                </span>
                <span>
                  Weight: <strong>{formData.weight} kg</strong>
                </span>
                <span>
                  Rate: <strong>
                    ₹{Number(calculatorData.estimatedRate || 0).toFixed(2)}
                  </strong>
                </span>
              </div>
            </section>
          )}

          {/* SHIPMENT TYPE AND RISK TYPE */}
          <section className="sn-booking-section">
            <div className="sn-booking-section-title">
              <h2>2. SHIPMENT TYPE & RISK TYPE</h2>
            </div>

            <div className="sn-booking-grid">
              <Select {...fieldProps} label="Shipment Type" name="shipmentType">
                <option value="DOCUMENT">Documents</option>
                <option value="NON_DOCUMENT">Non-Documents</option>
              </Select>
                 <Field
                {...fieldProps}
                label="Shipment Value (₹)"
                name="productValue"
                type="number"
                min="1"
                step="0.01"
              />
             {formData.riskType === 'COURIER_RISK' &&
  matchingRiskRule && (
    <div className="risk-charge-notice">
      <strong>
        Carrier Risk Charge
        {matchingRiskRule.type === 'PERCENTAGE'
          ? ` (${Number(matchingRiskRule.value)}%)`
          : ''}
      </strong>

      <p>
        {matchingRiskRule.type === 'PERCENTAGE'
          ? `${Number(matchingRiskRule.value)}%`
          : `₹${Number(matchingRiskRule.value).toFixed(2)}`}
        {' '}applies when shipment value exceeds
        {' '}₹{Number(matchingRiskRule.minOrderValue || 0).toFixed(2)}.
      </p>
    </div>
)}
             <Select {...fieldProps} label="Risk Type" name="riskType">
  <option value="COURIER_RISK">Carrier Risk</option>
  <option value="OWNER_RISK">Owner Risk</option>
</Select>

{formData.riskType === 'COURIER_RISK' &&
  Number(formData.productValue) > 500 &&
  Number(rateResult?.ownerRiskCharge || 0) > 0 && (
    <div>
      <span>
  Courier Risk Charge
  {matchingRiskRule?.type === 'PERCENTAGE'
    ? ` (${Number(matchingRiskRule.value)}%)`
    : ''}
</span>
      <strong>
        ₹{Number(rateResult?.ownerRiskCharge || 0).toFixed(2)}
      </strong>
    </div>
  )}
              <Field
                {...fieldProps}
                label="Product / Item Name"
                name="itemName"
              />

              {formData.shipmentType === 'NON_DOCUMENT' && (
                <>
                  <Select {...fieldProps} label="Item Category" name="itemCategory">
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
                      rows={2}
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
    label="Shipment Weight (kg)"
    name="weight"
    type="number"
    min="0.5"
    step="0.01"
  />

            </div>
          </section>
                 
<button
  type="button"
  className="sn-wizard-next"
  onClick={addAdditionalShipment}
>
  + Add More Shipment
</button>

{additionalShipments.map((parcel, index) => {
  const parcelFieldProps = {
    formData: parcel,
    handleChange: (e) =>
      updateAdditionalShipment(
        parcel.id,
        e.target.name,
        e.target.value
      ),
  };

  return (
    <section
      className="sn-booking-section"
      key={parcel.id}
    >
      <div className="sn-booking-section-title">
        <h2>
          {index + 3}. SHIPMENT TYPE & RISK TYPE — PARCEL {index + 2}
        </h2>

        <button
          type="button"
          className="sn-booking-text-btn"
          onClick={() => removeAdditionalShipment(parcel.id)}
        >
          Remove
        </button>
      </div>

      <div className="sn-booking-grid">
        <Select
          {...parcelFieldProps}
          label="Shipment Type"
          name="shipmentType"
        >
          <option value="DOCUMENT">Documents</option>
          <option value="NON_DOCUMENT">Non-Documents</option>
        </Select>

        <Field
          {...parcelFieldProps}
          label="Shipment Value (₹)"
          name="productValue"
          type="number"
          min="1"
          step="0.01"
        />

        <Select
          {...parcelFieldProps}
          label="Risk Type"
          name="riskType"
        >
          <option value="COURIER_RISK">Carrier Risk</option>
          <option value="OWNER_RISK">Owner Risk</option>
        </Select>

        <Field
          {...parcelFieldProps}
          label="Product / Item Name"
          name="itemName"
        />

        {parcel.shipmentType === 'NON_DOCUMENT' && (
          <>
            <Select
              {...parcelFieldProps}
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
                rows={2}
                value={parcel.itemDescription}
                onChange={parcelFieldProps.handleChange}
              />
            </div>
          </>
        )}

        <Field
          {...parcelFieldProps}
          label="Quantity"
          name="quantity"
          type="number"
          min="1"
        />

        <Field
          {...parcelFieldProps}
          label="Shipment Weight (kg)"
          name="weight"
          type="number"
          min="0.5"
          step="0.01"
        />
      </div>
    </section>
  );
})}


          <div className="sn-booking-payment-rate-row">

  {/* PAYMENT METHOD */}
  <section className="sn-booking-section">
            <div className="sn-booking-section-title">
              <h2>3. PAYMENT METHOD</h2>
            </div>

            {fromRateCalculator ? (
              <div className="sn-booking-inline-summary">
                <span>
                  Selected: <strong>
                    {formData.paymentMode === 'COD'
                      ? 'Cash on Delivery'
                      : 'Prepaid'}
                  </strong>
                </span>
                {formData.paymentMode === 'COD' && (
                  <span>
                    COD Amount: <strong>
                      ₹{Number(formData.codAmount || 0).toFixed(2)}
                    </strong>
                  </span>
                )}
              </div>
            ) : (
              <>
                
<div className="sn-booking-payment-options">
  <label>
    <input
      type="radio"
      name="paymentMode"
      value="PREPAID"
      checked={formData.paymentMode === 'PREPAID'}
      onChange={handleChange}
    />
    Prepaid
  </label>

  {!isSkykingSelected && (
    <label>
      <input
        type="radio"
        name="paymentMode"
        value="COD"
        checked={formData.paymentMode === 'COD'}
        onChange={handleChange}
      />
      Cash on Delivery (COD)
    </label>
  )}
</div>


                {isSkykingSelected && formData.paymentMode === 'COD' && (
  <p className="sn-booking-note">
    Skyking shipments are available with Prepaid payment only.
  </p>
)}

                {formData.paymentMode === 'COD' && (
                  <>
                    <div className="sn-booking-grid">
                      <Field
                        {...fieldProps}
                        label="COD Collection Amount (₹)"
                        name="codAmount"
                        type="number"
                        min="0.01"
                        step="0.01"
                      />
                    </div>

                    {codAmountValue > 0 && (
                      <div className="sn-booking-inline-summary">
                        <span>
                          COD Charge: <strong>
                            ₹{estimatedCodCharge.toFixed(2)}
                          </strong>
                        </span>
                       
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          
          </section>

          {/* SHIPPING RATE CALCULATOR */}
          {!fromRateCalculator && (
            <section className="sn-booking-section">
              <div className="sn-booking-section-title">
                <h2> SHIPPING RATE CALCULATOR</h2>
              </div>

              {availableModes.length > 0 && (
                <>
                  <div className="sn-booking-grid">
                    <div className="sn-wizard-field">
                      <label>Shipping Mode *</label>
                      <select
                        value={rateMode}
                        onChange={(e) => {
                          const newMode = e.target.value;
                          setRateMode(newMode);
                          setRateResult(null);
                          setRateError('');
                          setSelectedCourier(
                            newMode.includes('AIR') ? 'SKYKING' : ''
                          );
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
                      ) : (
                        <select
                          value={selectedCourier}
                          onChange={(e) => {
                            setSelectedCourier(e.target.value);
                            setRateResult(null);
                            setRateError('');
                          }}
                        >
                          <option value="">Select courier</option>
                          {serviceableSurfaceCouriers.map((courier) => (
                            <option key={courier} value={courier}>
                              {courierNames[courier]}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                  </div>

                  <button
                    type="button"
                    className="sn-booking-outline-btn"
                    onClick={handleRateCalculation}
                    disabled={
                      !rateMode ||
                      !shipmentWeight ||
                      Number(shipmentWeight) < 0.5 ||
                      (!rateMode.includes('AIR') && !selectedCourier)
                    }
                  >
                    Calculate Shipping Charges
                  </button>

                  {rateError && (
                    <p className="sn-booking-error">{rateError}</p>
                  )}

                 
{rateResult && (
  <div className="sn-booking-price">
    <h3>Shipping Cost Breakdown</h3>

    <div>
      <span>Shipping Charge</span>
      <strong>₹{Number(rateResult.shippingCharge || 0).toFixed(2)}</strong>
    </div>

   
<div>
  <span>GST (18% on Shipping Charge)</span>
  <strong>
    ₹{Number(rateResult.gstAmount || 0).toFixed(2)}
  </strong>
</div>

{formData.paymentMode === 'COD' && (
  <div>
    <span>COD Charges (No GST)</span>
    <strong>
     ₹{Number(estimatedCodCharge || 0).toFixed(2)}
    </strong>
  </div>
)}

<div>
 <span>
  Total Risk Protection (All Parcels) — No GST
</span>

  <strong>₹{Number(totalRiskCharge || 0).toFixed(2)}</strong>
</div>

<div className="sn-booking-total">
  <span>Total Payable</span>
  <strong>
    ₹{Number(
      rateResult.totalPayable ?? rateResult.total ?? 0
    ).toFixed(2)}
  </strong>
</div>

  </div>
)}

                </>
              )}
            </section>
          )}

          {fromRateCalculator && (
            <section className="sn-booking-section">
              <div className="sn-booking-section-title">
                <h2>Selected Shipping Option</h2>
              </div>
              <div className="sn-booking-inline-summary">
                <span>
                  Pickup PIN: <strong>{formData.pickupPincode}</strong>
                </span>
                <span>
                  Delivery PIN: <strong>{formData.deliveryPincode}</strong>
                </span>
                <span>
                  Courier: <strong>
                    {courierNames[selectedCourier] || selectedCourier}
                  </strong>
                </span>
                <span>
                  Mode: <strong>{modeNames[rateMode] || rateMode}</strong>
                </span>
                <span>
                  Weight: <strong>{formData.weight} kg</strong>
                </span>
                <span>
                  Rate: <strong>
                    ₹{Number(calculatorData.estimatedRate || 0).toFixed(2)}
                  </strong>
                </span>
              </div>
               </section>
          )}

</div>

          {/* DELIVERY DETAILS */}

          <section className="sn-booking-section">
            <div className="sn-booking-section-title">
              <h2>4. DELIVERY DETAILS</h2>
            </div>

            <div className="sn-booking-grid">
              <Field {...fieldProps} label="Receiver Full Name" name="deliveryName" />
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
              />
              <Field {...fieldProps} label="City" name="deliveryCity" />
              <Field {...fieldProps} label="State" name="deliveryState" />
              <Area
                {...fieldProps}
                label="Complete Delivery Address"
                name="deliveryAddress"
                minLength={selectedCourier === 'EKART' ? 10 : undefined}
              />
            </div>

            {selectedCourier === 'EKART' && (
              <p className="sn-booking-note">
                Ekart requires a complete delivery address of at least 10 characters.
              </p>
            )}

            <label className="sn-booking-check">
              <input
                type="checkbox"
                checked={alternateEnabled}
                onChange={(e) => setAlternateEnabled(e.target.checked)}
                disabled={selectedCourier === 'EKART'}
              />
              Add alternate receiver
              {selectedCourier === 'EKART' && ' (Required for Ekart)'}
            </label>

            {(alternateEnabled || selectedCourier === 'EKART') && (
              <div className="sn-booking-grid sn-booking-alternate">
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
                  inputMode="numeric"
                />
                <Field
                  {...fieldProps}
                  label="Relationship"
                  name="alternateRelation"
                  required={false}
                />
              </div>
            )}
          </section>

          {/* PACKAGE DETAILS */}
          <section className="sn-booking-section">
            <div className="sn-booking-section-title">
              <h2>5. PACKAGE DETAILS</h2>
            </div>

            <div className="sn-booking-grid">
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
            </div>



            <p className="sn-booking-muted">
              Volumetric estimate uses a divisor of 5000. Actual courier billing rules may differ.
            </p>
          </section>

         
<div className="sn-booking-address-row">

  {/* RTO ADDRESS */}
  <section className="sn-booking-section">
    <div className="sn-booking-section-title">
      <h2>6. RTO ADDRESS</h2>
    </div>

    <label className="sn-booking-check">
      <input
        type="checkbox"
        checked={sameRto}
        onChange={(e) => setSameRto(e.target.checked)}
      />
      Use pickup address as RTO address
    </label>

    {!sameRto && (
      <div className="sn-booking-grid">
        <Field {...fieldProps} label="RTO Contact Name" name="rtoName" />
        <Field
          {...fieldProps}
          label="RTO Contact Number"
          name="rtoPhone"
          type="tel"
          maxLength={10}
        />
        <Area {...fieldProps} label="RTO Address" name="rtoAddress" />
        <Field {...fieldProps} label="RTO City" name="rtoCity" />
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
      <p className="sn-booking-muted">
        Your pickup address will be used as the return address.
      </p>
    )}
  </section>

  {/* PICKUP ADDRESS */}
  <section className="sn-booking-section">
    <div className="sn-booking-section-title">
      <h2>7. PICKUP ADDRESS</h2>
    </div>

    {selectedPickupId && !showPickupForm && (
      <div className="sn-booking-saved-address">
        <div>
          <strong>{formData.pickupName}</strong>
          <p>{formData.pickupPhone}</p>
          <p>{formData.pickupAddress}</p>
          <p>{formData.pickupCity} – {formData.pickupPincode}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowPickupForm(true)}
        >
          Change Address
        </button>
      </div>
    )}

    {showPickupForm && (
      <>
        <div className="sn-booking-grid">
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
          <Field {...fieldProps} label="City" name="pickupCity" />
          <Field
            {...fieldProps}
            label="Preferred Pickup Date"
            name="pickupDate"
            type="date"
            required={false}
          />
        </div>

        <div className="sn-wizard-field sn-booking-saved-select">
          <label htmlFor="savedPickupLocation">
            Saved Pickup Location
          </label>
          <select
            id="savedPickupLocation"
            value={selectedPickupId}
            onChange={(e) => {
              const location = pickupLocations.find(
                (item) => String(item.id) === e.target.value
              );
              if (location) applyPickupLocation(location);
            }}
            disabled={pickupLoading || pickupLocations.length === 0}
          >
            <option value="">
              {pickupLoading
                ? 'Loading addresses...'
                : 'Select saved address'}
            </option>
            {pickupLocations.map((location) => (
              <option key={location.id} value={String(location.id)}>
                {location.locationName}
                {location.isDefault ? ' (Default)' : ''}
                {' - '}{location.pincode}
              </option>
            ))}
          </select>
          {pickupError && (
            <p className="sn-booking-error">{pickupError}</p>
          )}
        </div>

        {selectedPickupId && (
          <button
            type="button"
            className="sn-booking-text-btn"
            onClick={() => setShowPickupForm(false)}
          >
            Done
          </button>
        )}
      </>
    )}
  </section>

</div>

          {/* SUBMIT */}
          <div className="sn-wizard-actions">
            <button
              type="button"
              className="sn-wizard-next"
              onClick={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? 'Saving Shipment...'
                : isEditingDraft
  ? 'Save Changes & Continue →'
  : 'Continue to Payment →'}
            </button>
          </div>
        </div>
      )}

      {bookingTab === 'bulk' && (
        <div className="sn-booking-bulk">
          <h2>Bulk Booking</h2>
          <p>Upload multiple shipments and create orders together.</p>
          <Link to="/bulk-booking" className="sn-wizard-next">
            Open Bulk Booking →
          </Link>
        </div>
      )}
    </main>
  </div>
);

}

export default BookShipment;