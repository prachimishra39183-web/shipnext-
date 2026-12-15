
import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import Tesseract from 'tesseract.js';

const EMPTY_RESULT = {
  pickupName: '',
  pickupPhone: '',
  pickupAddress: '',
  pickupCity: '',
  pickupPincode: '',
  deliveryName: '',
  deliveryPhone: '',
  deliveryAddress: '',
  deliveryCity: '',
  deliveryState: '',
  deliveryPincode: '',
};

const ALIASES = {
  pickupName: ['pickupname', 'sendername', 'fromname', 'shippername', 'consignorname'],
  pickupPhone: ['pickupphone', 'senderphone', 'sendercontact', 'fromphone', 'shipperphone'],
  pickupAddress: ['pickupaddress', 'senderaddress', 'fromaddress', 'shipperaddress'],
  pickupCity: ['pickupcity', 'sendercity', 'fromcity'],
  pickupPincode: ['pickuppincode', 'senderpincode', 'frompincode', 'senderpostalcode'],

  deliveryName: ['deliveryname', 'receivername', 'recipientname', 'toname', 'consigneename'],
  deliveryPhone: ['deliveryphone', 'receiverphone', 'recipientphone', 'tophone', 'consigneephone'],
  deliveryAddress: ['deliveryaddress', 'receiveraddress', 'recipientaddress', 'toaddress', 'consigneeaddress'],
  deliveryCity: ['deliverycity', 'receivercity', 'recipientcity', 'tocity'],
  deliveryState: ['deliverystate', 'receiverstate', 'tostate'],
  deliveryPincode: ['deliverypincode', 'receiverpincode', 'topincode', 'recipientpostalcode'],
};

const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar',
  'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi',
];

const cleanLine = (value) =>
  String(value || '')
    .replace(/[|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:;,.-]+|[\s:;,.-]+$/g, '')
    .trim();

const normalizeKey = (value) =>
  String(value || '').toLowerCase().replace(/[^a-z]/g, '');

function extractPhones(text) {
  const matches = String(text || '').match(
    /(?:\+?91[\s-]*)?[6-9](?:[\s-]*\d){9}/g
  ) || [];

  return [...new Set(
    matches
      .map(value => value.replace(/\D/g, '').slice(-10))
      .filter(value => /^[6-9]\d{9}$/.test(value))
  )];
}

function extractPincodes(text) {
  return [...new Set(
    String(text || '').match(/\b[1-9]\d{5}\b/g) || []
  )];
}

function cleanAddressLine(line) {
  return cleanLine(line)
    .replace(/(?:\+?91[\s-]*)?[6-9](?:[\s-]*\d){9}/g, ' ')
    .replace(/\b[1-9]\d{5}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getHeading(line) {
  const text = cleanLine(line);

  if (/^(?:from|ship\s*from|sender|shipper|consignor|pickup|return\s*address|origin|seller|sold\s*by|warehouse)\b/i.test(text)) {
    return 'sender';
  }

  if (/^(?:to|ship\s*to|deliver\s*to|receiver|recipient|consignee|delivery|customer|buyer|shipping\s*address|destination)\b/i.test(text)) {
    return 'receiver';
  }

  return null;
}

function parseStructuredData(raw) {
  const result = { ...EMPTY_RESULT };

  try {
    let data = JSON.parse(raw);

    if (data.data && typeof data.data === 'object') {
      data = data.data;
    }

    if (typeof data === 'object' && data !== null) {
      const entries = Object.entries(data);

      Object.entries(ALIASES).forEach(([field, aliases]) => {
        const found = entries.find(([key]) =>
          aliases.includes(normalizeKey(key))
        );

        if (found && typeof found[1] === 'string') {
          result[field] = found[1].trim();
        }
      });
    }
  } catch {
    // Not JSON.
  }

  return result;
}

function parseUrlData(raw) {
  const result = { ...EMPTY_RESULT };

  try {
    const url = new URL(raw);

    const params = Object.fromEntries(url.searchParams.entries());

    return parseStructuredData(JSON.stringify(params));
  } catch {
    return result;
  }
}

function parseScannedData(rawText) {
  const result = { ...EMPTY_RESULT };

  if (!rawText || !String(rawText).trim()) {
    return result;
  }

  const raw = String(rawText).trim();

  // 1. Try structured JSON.
  Object.assign(result, parseStructuredData(raw));

  if (hasAddressDetails(result)) {
    return result;
  }

  // 2. Try a tracking URL.
  if (/^https?:\/\//i.test(raw)) {
    Object.assign(result, parseUrlData(raw));

    if (hasAddressDetails(result)) {
      return result;
    }
  }

  // 3. Read ordinary printed label text.
  const lines = raw
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);

  const parties = {
    sender: [],
    receiver: [],
  };

  let currentParty = null;

  lines.forEach((line) => {
    const heading = getHeading(line);

    if (heading) {
      currentParty = heading;
      return;
    }

    if (currentParty) {
      parties[currentParty].push(line);
    }
  });

  const parseParty = (partyLines, prefix) => {
    if (!partyLines.length) return;

    const block = partyLines.join('\n');
    const phones = extractPhones(block);
    const pincodes = extractPincodes(block);

    const remaining = partyLines
      .filter(line =>
        !/^(?:awb|tracking|order|invoice|weight|cod|date|barcode|qr)\b/i.test(line)
      )
      .map(cleanAddressLine)
      .filter(Boolean);

    const nameIndex = remaining.findIndex(line =>
      /^(?:name|attn|attention)\s*[:\-]/i.test(line)
    );

    let name = '';

    if (nameIndex >= 0) {
      name = remaining[nameIndex]
        .replace(/^(?:name|attn|attention)\s*[:\-]\s*/i, '');
      remaining.splice(nameIndex, 1);
    } else {
      name = remaining.shift() || '';
    }

    const address = remaining.join(', ');

    result[`${prefix}Name`] ||= name;
    result[`${prefix}Phone`] ||= phones.join(', ');
    result[`${prefix}Pincode`] ||= pincodes[0] || '';
    result[`${prefix}Address`] ||= address;

    const stateMatch = address.match(
      new RegExp(`\\b(${STATES.join('|')})\\b`, 'i')
    );

    if (stateMatch) {
      if (prefix === 'delivery') {
        result.deliveryState ||= stateMatch[1];
      }

      const beforeState = address
        .slice(0, stateMatch.index)
        .split(',')
        .map(cleanLine)
        .filter(Boolean);

      result[`${prefix}City`] ||= beforeState[beforeState.length - 1] || '';
    }

    if (!result[`${prefix}City`] && pincodes.length) {
      const lastLine = remaining[remaining.length - 1] || '';
      const city = lastLine.replace(/[0-9]/g, '').trim();

      if (/^[a-zA-Z\s.-]+$/.test(city)) {
        result[`${prefix}City`] = city;
      }
    }
  };

  // 4. Parse sender and receiver sections.
  parseParty(parties.sender, 'pickup');
  parseParty(parties.receiver, 'delivery');

  // 5. Fallback for labels without sender/receiver headings.
  if (!parties.sender.length && !parties.receiver.length) {
    const phones = extractPhones(raw);
    const pincodes = extractPincodes(raw);

    const usefulLines = lines.filter(line =>
      !/^(?:awb|tracking|order|invoice|weight|cod|date|barcode|qr)\b/i.test(line) &&
      !extractPhones(line).length &&
      !extractPincodes(line).length
    );

    result.pickupPhone = phones[0] || '';
    result.deliveryPhone = phones[1] || '';

    result.pickupPincode = pincodes[0] || '';
    result.deliveryPincode = pincodes[1] || '';

    result.pickupName = usefulLines[0] || '';
    result.deliveryName = usefulLines[1] || '';

    result.pickupAddress = usefulLines.slice(2, 4).join(', ');
    result.deliveryAddress = usefulLines.slice(4).join(', ');
  }

  return result;
}

function hasAddressDetails(data) {
  return Boolean(
    data.pickupName ||
    data.pickupPhone ||
    data.pickupAddress ||
    data.pickupPincode ||
    data.deliveryName ||
    data.deliveryPhone ||
    data.deliveryAddress ||
    data.deliveryPincode
  );
}

export default function ScanAndShip({ onExtract, onClose }) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const streamRef = useRef(null);

  const [mode, setMode] = useState('photo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [extractedData, setExtractedData] = useState(null);

  const stopCamera = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;

    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (mode !== 'camera') return;

    let active = true;

    const startCamera = async () => {
      try {
        setError('');
        setMessage('Requesting camera permission...');

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Live camera access is unavailable. Open ShipNext using HTTPS in an updated browser.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });

        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;

        if (!video) {
          throw new Error('Camera preview could not be initialized.');
        }

        video.srcObject = stream;
        await video.play();

        const reader = new BrowserMultiFormatReader();

        controlsRef.current = await reader.decodeFromVideoElement(
          video,
          (scanResult) => {
            if (!active || !scanResult) return;

            const qrText = scanResult.getText();

            console.log('SHIPNEXT SCAN CONTENT:', qrText);

            const parsed = parseScannedData(qrText);

            console.log('SHIPNEXT SCAN RESULT:', parsed);

            if (hasAddressDetails(parsed)) {
              active = false;
              stopCamera();

              setExtractedData(parsed);
              setMessage('Shipment information detected. Please review the details.');
            } else {
              setMessage(
                'Code detected, but it does not contain a complete address. Use Read Label Photo to read the printed address.'
              );
            }
          }
        );

        if (active) {
          setMessage('Camera ready. Point it at the QR code or barcode.');
        }
      } catch (err) {
        console.error('ShipNext camera error:', err);

        if (active) {
          setError(err.message || 'Unable to open camera. Check camera permission.');
        }

        stopCamera();
      }
    };

    startCamera();

    return () => {
      active = false;
      stopCamera();
    };
  }, [mode]);

  const handleImage = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setLoading(true);
    setError('');
    setMessage('Preparing parcel label...');
    setExtractedData(null);

    try {
      if (!file.type.startsWith('image/')) {
        throw new Error('Please select a JPG, PNG or WEBP image.');
      }

      const result = await Tesseract.recognize(file, 'eng', {
        logger: (info) => {
          if (info.status === 'recognizing text') {
            setMessage(
              `Reading label... ${Math.round((info.progress || 0) * 100)}%`
            );
          }
        },
      });

      const rawText = result.data.text || '';

      console.log('SHIPNEXT OCR TEXT:', rawText);

      const parsed = parseScannedData(rawText);

      console.log('SHIPNEXT OCR RESULT:', parsed);

      if (!hasAddressDetails(parsed)) {
        setMessage(
          rawText
            ? `Text detected, but addresses were not recognized:\n${rawText}`
            : 'No readable text was detected in this image.'
        );

        setError(
          'Could not identify shipment details. Please try a clearer photo.'
        );

        return;
      }

      setExtractedData(parsed);
      setMessage('Label read successfully. Please review the extracted details.');
    } catch (err) {
      console.error('ShipNext OCR error:', err);
      setError(err.message || 'Unable to read this parcel label.');
    } finally {
      setLoading(false);
      event.target.value = '';
    }
  };

  const updateField = (field, value) => {
    setExtractedData(previous => ({
      ...previous,
      [field]: value,
    }));
  };

  const sections = [
    {
      title: 'PICKUP / SENDER DETAILS',
      fields: [
        ['pickupName', 'Sender Name'],
        ['pickupPhone', 'Sender Phone'],
        ['pickupAddress', 'Pickup Address'],
        ['pickupCity', 'Pickup City'],
        ['pickupPincode', 'Pickup Pincode'],
      ],
    },
    {
      title: 'DELIVERY / RECEIVER DETAILS',
      fields: [
        ['deliveryName', 'Receiver Name'],
        ['deliveryPhone', 'Receiver Phone'],
        ['deliveryAddress', 'Delivery Address'],
        ['deliveryCity', 'Delivery City'],
        ['deliveryState', 'Delivery State'],
        ['deliveryPincode', 'Delivery Pincode'],
      ],
    },
  ];

  return (
    <div className="sn-scan-overlay">
      <div className="sn-scan-panel">

        <div className="sn-scan-heading">
          <div>
            <span>SHIPNEXT SCAN & SHIP</span>
            <h2>Scan Parcel Label</h2>
            <p>Scan a QR/barcode or read a printed parcel label.</p>
          </div>

          <button type="button" onClick={onClose}>✕</button>
        </div>

        <div className="sn-scan-tabs">
          <button
            type="button"
            className={mode === 'camera' ? 'active' : ''}
            onClick={() => {
              setError('');
              setMessage('');
              setExtractedData(null);
              setMode('camera');
            }}
          >
            Scan Code
          </button>

          <button
            type="button"
            className={mode === 'photo' ? 'active' : ''}
            onClick={() => {
              stopCamera();
              setError('');
              setMessage('');
              setExtractedData(null);
              setMode('photo');
            }}
          >
            Read Label Photo
          </button>
        </div>

        {mode === 'camera' ? (
          <div className="sn-scan-camera">
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
            />
            <p>Position the QR code or barcode inside the camera view.</p>
          </div>
        ) : (
          <div className="sn-scan-upload">
            <label>
              <span>📁</span>
              <strong>Upload Existing Parcel Label</strong>
              <small>Select a label image from your gallery.</small>

              <input
                type="file"
                accept="image/*"
                onChange={handleImage}
                disabled={loading}
              />
            </label>

            <label className="sn-scan-camera-upload">
              <span>📷</span>
              <strong>Take Parcel Label Photo</strong>
              <small>Capture a new label using your phone camera.</small>

              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImage}
                disabled={loading}
              />
            </label>
          </div>
        )}

        {loading && <p>Reading label, please wait...</p>}

        {message && (
          <p className="sn-scan-message">{message}</p>
        )}

        {error && (
          <div className="sn-scan-error">
            <p>{error}</p>
          </div>
        )}

        {extractedData && (
          <div className="sn-scan-review">
            <div className="sn-scan-review-heading">
              <h3>Review Shipment Details</h3>
              <p>Check and correct the information before continuing.</p>
            </div>

            {sections.map(section => (
              <div className="sn-scan-review-section" key={section.title}>
                <h4>{section.title}</h4>

                <div className="sn-scan-review-grid">
                  {section.fields.map(([field, label]) => (
                    <label key={field}>
                      <span>{label}</span>
                      <input
                        type="text"
                        value={extractedData[field] || ''}
                        placeholder={`Enter ${label.toLowerCase()}`}
                        onChange={event =>
                          updateField(field, event.target.value)
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}

            <button
              type="button"
              className="sn-scan-confirm"
              onClick={() => onExtract(extractedData)}
            >
              Confirm & Fill Booking Form
            </button>
          </div>
        )}

        <button
          type="button"
          className="sn-scan-cancel"
          onClick={() => {
            stopCamera();
            onClose();
          }}
        >
          Cancel
        </button>

      </div>
    </div>
  );
}
