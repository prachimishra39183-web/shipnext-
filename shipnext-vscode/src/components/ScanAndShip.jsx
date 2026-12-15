
import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Link } from 'react-router-dom';
import Tesseract from 'tesseract.js';

const emptyResult = {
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

function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

const FIELD_ALIASES = {
  pickupName: ['pickupname', 'sendername', 'fromname', 'shippername'],
  pickupPhone: ['pickupphone', 'senderphone', 'fromphone', 'shipperphone'],
  pickupAddress: ['pickupaddress', 'senderaddress', 'fromaddress'],
  pickupCity: ['pickupcity', 'sendercity', 'fromcity'],
  pickupPincode: ['pickuppincode', 'senderpincode', 'frompincode'],
  deliveryName: ['deliveryname', 'receivername', 'toname', 'consigneename'],
  deliveryPhone: ['deliveryphone', 'receiverphone', 'tophone', 'consigneephone'],
  deliveryAddress: ['deliveryaddress', 'receiveraddress', 'toaddress', 'consigneeaddress'],
  deliveryCity: ['deliverycity', 'receivercity', 'tocity'],
  deliveryState: ['deliverystate', 'receiverstate', 'tostate'],
  deliveryPincode: ['deliverypincode', 'receiverpincode', 'topincode'],
};

function cleanOCRLine(line) {
  return String(line || '')
    .replace(/[|]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:;,.-]+|[\s:;,.-]+$/g, '')
    .trim();
}

function extractPhone(text) {
  const match = String(text || '').match(
    /(?:\+91[\s-]?)?([6-9]\d{9})\b/
  );

  return match ? match[1] : '';
}

function extractPincode(text) {
  const match = String(text || '').match(/\b([1-9]\d{5})\b/);
  return match ? match[1] : '';
}

function parseScannedData(rawText) {
  const result = { ...emptyResult };

  if (!rawText || !String(rawText).trim()) return result;

  // 1. Try structured JSON first.
  try {
    const json = JSON.parse(rawText);
    const source = json.data && typeof json.data === 'object'
      ? json.data
      : json;

    Object.entries(FIELD_ALIASES).forEach(([field, aliases]) => {
      const key = Object.keys(source).find((item) =>
        aliases.includes(normalizeKey(item))
      );

      if (key && typeof source[key] === 'string') {
        result[field] = source[key].trim();
      }
    });

    if (Object.values(result).some(Boolean)) return result;
  } catch {
    // Continue with OCR text.
  }

  const lines = String(rawText)
    .split(/\r?\n/)
    .map(cleanOCRLine)
    .filter(Boolean);

  const isSenderHeading = (line) =>
    /\b(ship\s*from|sender|consignor|pickup\s*address|from\s*address)\b/i.test(line);

  const isReceiverHeading = (line) =>
    /\b(ship\s*to|deliver\s*to|receiver|consignee|recipient|delivery\s*address|to\s*address)\b/i.test(line);

  const senderIndex = lines.findIndex(isSenderHeading);
  const receiverIndex = lines.findIndex(isReceiverHeading);

  const getSection = (startIndex, otherIndex) => {
    if (startIndex < 0) return [];

    const endIndex = otherIndex > startIndex
      ? otherIndex
      : lines.length;

    return lines.slice(startIndex + 1, endIndex);
  };

  let senderLines = [];
  let receiverLines = [];

  if (senderIndex >= 0 && receiverIndex >= 0) {
    senderLines = senderIndex < receiverIndex
      ? getSection(senderIndex, receiverIndex)
      : getSection(senderIndex, -1);

    receiverLines = senderIndex < receiverIndex
      ? getSection(receiverIndex, -1)
      : getSection(receiverIndex, senderIndex);
  } else if (senderIndex >= 0) {
    senderLines = getSection(senderIndex, -1);
  } else if (receiverIndex >= 0) {
    receiverLines = getSection(receiverIndex, -1);
  }

  // 2. Extract labelled fields, e.g. "Phone: 9876543210".
  const labelledFields = {
    pickupPhone: /\b(?:sender|pickup|from)\s*(?:phone|mobile|contact)\s*[:\-]?\s*(.*)/i,
    deliveryPhone: /\b(?:receiver|delivery|consignee|recipient|to)\s*(?:phone|mobile|contact)\s*[:\-]?\s*(.*)/i,
    pickupPincode: /\b(?:pickup|sender|from)\s*(?:pin(?:code)?|postal\s*code)\s*[:\-]?\s*(.*)/i,
    deliveryPincode: /\b(?:delivery|receiver|consignee|to)\s*(?:pin(?:code)?|postal\s*code)\s*[:\-]?\s*(.*)/i,
  };

  lines.forEach((line) => {
    Object.entries(labelledFields).forEach(([field, pattern]) => {
      const match = line.match(pattern);
      if (!match) return;

      if (field.toLowerCase().includes('phone')) {
        result[field] = extractPhone(match[1]);
      } else {
        result[field] = extractPincode(match[1]);
      }
    });
  });

  // 3. Parse each sender/receiver block independently.
  const parseParty = (partyLines, prefix) => {
    if (!partyLines.length) return;

    const block = partyLines.join('\n');
    const phone = extractPhone(block);
    const pincode = extractPincode(block);

    const remaining = partyLines.filter((line) =>
      !/(?:\+91[\s-]?)?[6-9]\d{9}/.test(line) &&
      !/\b[1-9]\d{5}\b/.test(line) &&
      !/\b(?:phone|mobile|contact|pin(?:code)?|postal\s*code)\b/i.test(line)
    );

    const nameIndex = remaining.findIndex((line) =>
      /\b(?:name|attn|attention)\s*[:\-]/i.test(line)
    );

    const nameLine = nameIndex >= 0
      ? remaining[nameIndex].replace(/^.*?\b(?:name|attn|attention)\s*[:\-]\s*/i, '')
      : remaining[0] || '';

    const addressLines = remaining.filter((line, index) => {
      if (index === 0 && nameIndex < 0) return false;
      if (index === nameIndex) return false;
      return true;
    });

    result[`${prefix}Name`] ||= nameLine;
    result[`${prefix}Phone`] ||= phone;
    result[`${prefix}Pincode`] ||= pincode;
    result[`${prefix}Address`] ||= addressLines.join(', ');

    const cityStateLine = addressLines.join(' ');

    const stateMatch = cityStateLine.match(
      /\b(Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|Delhi)\b/i
    );

    if (prefix === 'delivery' && stateMatch) {
      result.deliveryState ||= stateMatch[0];
    }
  };

  parseParty(senderLines, 'pickup');
  parseParty(receiverLines, 'delivery');

  // 4. Conservative fallback: use phone/pincode order only
  // when the label has no identifiable sender/receiver sections.
  if (senderIndex < 0 && receiverIndex < 0) {
    const phones = [...String(rawText).matchAll(
      /(?:\+91[\s-]?)?([6-9]\d{9})\b/g
    )].map((match) => match[1]);

    const pins = [...String(rawText).matchAll(
      /\b([1-9]\d{5})\b/g
    )].map((match) => match[1]);

    result.deliveryPhone ||= phones[0] || '';
    result.pickupPincode ||= pins[0] || '';
    result.deliveryPincode ||= pins[1] || '';
  }

  return result;
}


export default function ScanAndShip({ onExtract, onClose }) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);

  const [mode, setMode] = useState('camera');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
const [extractedData, setExtractedData] = useState(null);
  useEffect(() => {
    if (mode !== 'camera') return;

    let active = true;
    const reader = new BrowserMultiFormatReader();

    const startCamera = async () => {
      try {
        controlsRef.current =
          await reader.decodeFromVideoDevice(
            undefined,
            videoRef.current,
            (result) => {
              if (!active || !result) return;

              const parsed = parseScannedData(result.getText());

              if (Object.values(parsed).some(Boolean)) {
  active = false;
  controlsRef.current?.stop();
  setExtractedData(parsed);
  setMessage('Label scanned successfully. Review the extracted details below.');
} else {

                setMessage(
                  'Code scanned, but it does not contain recognizable address details.'
                );
              }
            }
          );
      } catch (err) {
        setError(
          'Unable to access the camera. Please allow camera permission or upload a parcel-label photo.'
        );
      }
    };

    startCamera();

    return () => {
      active = false;
      controlsRef.current?.stop();
    };
  }, [mode, onExtract]);

  const handleImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError('');
    setMessage('Reading parcel label...');

    try {
      const result = await Tesseract.recognize(file, 'eng');
      const parsed = parseScannedData(result.data.text);

      if (!Object.values(parsed).some(Boolean)) {
        setError(
          'Could not identify address details. Please try a clearer, well-lit photo.'
        );
        return;
      }

      setExtractedData(parsed);
setMessage('Label read successfully. Please review the extracted details.');
    } catch (err) {
      setError('Unable to read this image. Please try another photo.');
    } finally {
      setLoading(false);
      event.target.value = '';
    }
  };

  return (
    <div className="sn-scan-overlay">
      <div className="sn-scan-panel">
        <div className="sn-scan-heading">
          <div>
            <span>SHIPNEXT SCAN & SHIP</span>
            <h2>Scan Parcel Label</h2>
            <p>Scan a QR/barcode or upload a parcel-label photo.</p>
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
              setMode('camera');
            }}
          >
            Scan Code
          </button>

          <button
            type="button"
            className={mode === 'photo' ? 'active' : ''}
            onClick={() => {
              setError('');
              setMessage('');
              setMode('photo');
            }}
          >
            Read Label Photo
          </button>
        </div>

        {mode === 'camera' ? (
          <div className="sn-scan-camera">
            <video ref={videoRef} muted playsInline />
            <p>Position the QR code or barcode inside the camera view.</p>
          </div>
        ) : (
          <div className="sn-scan-upload">
            <label>
              <span>📷</span>
              <strong>Take or upload parcel label photo</strong>
              <small>Keep the sender and receiver addresses clearly visible.</small>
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


{extractedData && (
  <div className="sn-scan-review">
    <div className="sn-scan-review-heading">
      <h3>Review Shipment Details</h3>
      <p>Check and correct the extracted information before continuing.</p>
    </div>

    {[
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
    ].map((section) => (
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
                onChange={(event) =>
                  setExtractedData((prev) => ({
                    ...prev,
                    [field]: event.target.value,
                  }))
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
      onClick={() => {
        onExtract(extractedData);
      }}
    >
      Confirm & Fill Booking Form
    </button>
  </div>
)}


        {loading && <p>Reading label, please wait...</p>}
        {message && <p className="sn-scan-message">{message}</p>}
        {error && (
  <div className="sn-scan-error">
    <p>{error}</p>

    {mode === 'camera' && (
      <button
        type="button"
        onClick={() => {
          setError('');
          setMessage('');
          setExtractedData(null);
          setMode('photo');
          setTimeout(() => setMode('camera'), 100);
        }}
      >
        Retry Camera
      </button>
    )}
  </div>
)}

        <button
          type="button"
          className="sn-scan-cancel"
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
