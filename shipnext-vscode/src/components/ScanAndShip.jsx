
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

  let raw = String(rawText)
    .replace(/&#x20;/gi, ' ')
    .replace(/\r/g, '\n');

  // First check structured data.
  Object.assign(result, parseStructuredData(raw));

  if (hasAddressDetails(result)) {
    return result;
  }

  // Check tracking URL.
  if (/^https?:\/\//i.test(raw.trim())) {
    Object.assign(result, parseUrlData(raw.trim()));

    if (hasAddressDetails(result)) {
      return result;
    }
  }

  // Important: split TO and FROM even when they appear
  // in the middle of an OCR line.
  raw = raw.replace(
    /\b(FROM|TO)\s*[:\-]+\s*/gi,
    '\n$1: '
  );

  const lines = raw
    .split(/\n|(?<=\.)\s{2,}/)
    .map(cleanLine)
    .filter(Boolean);

  const parties = {
    sender: [],
    receiver: [],
  };

  let currentParty = null;

  lines.forEach(line => {
    const heading = getHeading(line);

    if (heading) {
      currentParty = heading;

      // Keep text appearing after TO: or FROM:
      const content = line.replace(
        /^(?:from|to)\s*[:\-]?\s*/i,
        ''
      );

      if (content) {
        parties[currentParty].push(content);
      }

      return;
    }

    if (currentParty) {
      parties[currentParty].push(line);
    }
  });

  const parseParty = (partyLines, prefix) => {
    if (!partyLines.length) return;

    // Remove duplicate OCR lines.
    const uniqueLines = [
      ...new Map(
        partyLines.map(line => [
          line.toLowerCase().replace(/[^a-z0-9]/g, ''),
          line,
        ])
      ).values()
    ];

    const block = uniqueLines.join('\n');

    const phones = extractPhones(block);
    const pincodes = extractPincodes(block);

    const remaining = uniqueLines
      .filter(line =>
        !/^(?:awb|tracking|order|invoice|weight|cod|date|barcode|qr)\b/i.test(line)
      )
      .map(line =>
        cleanAddressLine(line)
          .replace(/\bMO\.?\s*NO\.?\s*[:\-]*/gi, ' ')
          .replace(/[\/|]+/g, ' ')
          .trim()
      )
      .filter(Boolean);

    // Name is usually the first meaningful text.
    let name = '';

    const nameIndex = remaining.findIndex(line =>
      /^(?:name|attn|attention)\s*[:\-]/i.test(line)
    );

    if (nameIndex >= 0) {
      name = remaining[nameIndex]
        .replace(/^(?:name|attn|attention)\s*[:\-]\s*/i, '');

      remaining.splice(nameIndex, 1);
    } else {
      name = remaining.shift() || '';
    }

    const address = remaining.join(', ');

    result[`${prefix}Name`] = name;
    result[`${prefix}Phone`] = phones.join(', ');
    result[`${prefix}Pincode`] = pincodes[0] || '';
    result[`${prefix}Address`] = address;

    const stateMatch = address.match(
      new RegExp(`\\b(${STATES.join('|')})\\b`, 'i')
    );

    if (stateMatch) {
      const state = stateMatch[1];

      if (prefix === 'delivery') {
        result.deliveryState = state;
      }

      const beforeState = address
        .slice(0, stateMatch.index)
        .split(',')
        .map(cleanLine)
        .filter(Boolean);

      let city = beforeState[beforeState.length - 1] || '';

      // Keep multi-word cities together.
      if (
        city.toUpperCase() === 'NEW' &&
        state.toUpperCase() === 'DELHI'
      ) {
        city = 'NEW DELHI';
      }

      result[`${prefix}City`] = city;
    }

    // If no state was identified, don't guess a city.
  };

  parseParty(parties.sender, 'pickup');
  parseParty(parties.receiver, 'delivery');

  console.log('SHIPNEXT DETECTED SENDER BLOCK:', parties.sender);
  console.log('SHIPNEXT DETECTED RECEIVER BLOCK:', parties.receiver);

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

    // PASS 1: Read the complete original image
    setMessage('Reading complete parcel label...');

    const fullResult = await Tesseract.recognize(file, 'eng', {
      logger: (info) => {
        if (info.status === 'recognizing text') {
          setMessage(
            `Reading complete label... ${Math.round(
              (info.progress || 0) * 100
            )}%`
          );
        }
      },
    });

    const fullText = fullResult.data.text || '';

    console.log('SHIPNEXT FULL IMAGE OCR:', fullText);

    // PASS 2: Enhance and enlarge the lower part of the image
    setMessage('Reading additional label details...');

    const bitmap = await createImageBitmap(file);
// Focus specifically on the sender section in the lower-left area.
const cropY = Math.floor(bitmap.height * 0.55);
const cropX = 0;
const cropWidth = Math.floor(bitmap.width * 0.80);
const cropHeight = Math.floor(bitmap.height * 0.42);
const scale = 4;

    const canvas = document.createElement('canvas');

  canvas.width = cropWidth * scale;
canvas.height = cropHeight * scale;

    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Unable to process this image.');
    }

    // Brighten shadows and improve text contrast
    ctx.filter = 'grayscale(1) brightness(1.3) contrast(1.8)';
ctx.filter = 'grayscale(1) brightness(1.7) contrast(2.2)';

ctx.drawImage(
  bitmap,
  cropX,
  cropY,
  cropWidth,
  cropHeight,
  0,
  0,
  canvas.width,
  canvas.height
);
    bitmap.close();

    // OCR on enhanced lower section
    const lowerResult = await Tesseract.recognize(canvas, 'eng', {
      logger: (info) => {
        if (info.status === 'recognizing text') {
          setMessage(
            `Reading sender details... ${Math.round(
              (info.progress || 0) * 100
            )}%`
          );
        }
      },
    });

    const lowerText = lowerResult.data.text || '';

    console.log('SHIPNEXT ENHANCED LOWER OCR:', lowerText);

    // Combine both OCR results
    const rawText = `${fullText}\n\n${lowerText}`;

    console.log('SHIPNEXT COMBINED OCR TEXT:', rawText);

    // Use your existing parser
    const parsed = parseScannedData(rawText);

    console.log('SHIPNEXT OCR RESULT:', parsed);

    if (!hasAddressDetails(parsed)) {
      setMessage(
        rawText
          ? `Text detected, but shipment details were not fully recognized:\n${rawText}`
          : 'No readable text was detected in this image.'
      );

      setError(
        'Could not identify shipment details. Please try a clearer photo.'
      );

      return;
    }

    setExtractedData(parsed);

    setMessage(
      'Label read successfully. Please review sender and receiver details.'
    );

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
