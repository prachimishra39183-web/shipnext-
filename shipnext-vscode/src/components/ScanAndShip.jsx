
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


function extractPhones(text) {
  const matches = String(text || '').matchAll(
    /(?:^|[^\d])(?:\+?91[\s-]*)?([6-9](?:[\s-]*\d){9})(?!\d)/g
  );

  return [...new Set(
    [...matches]
      .map((match) => match[1].replace(/\D/g, ''))
      .filter((phone) => /^[6-9]\d{9}$/.test(phone))
  )];
}

function extractPhone(text) {
  return extractPhones(text)[0] || '';
}

function extractPincodes(text) {
  return [...new Set(
    String(text || '').match(/\b[1-9]\d{5}\b/g) || []
  )];
}

function extractPincode(text) {
  return extractPincodes(text)[0] || '';
}


function getPartyHeading(line) {
  const text = cleanOCRLine(line)
    .replace(/[|]/g, ' ')
    .trim();

  const sender = /^(?:from|shipper|sender|consignor|pickup|pick\s*up|return\s*address|origin|dispatch\s*from|seller|sold\s*by|warehouse|fulfilled\s*by)\b\s*[:>\-]*\s*(.*)$/i;

  const receiver = /^(?:to|ship\s*to|deliver\s*to|delivery|receiver|recipient|consignee|customer|buyer|shipping\s*address|destination|deliver\s*at)\b\s*[:>\-]*\s*(.*)$/i;

  const senderMatch = text.match(sender);
  if (senderMatch) {
    return { party: 'sender', remainder: senderMatch[1] || '' };
  }

  const receiverMatch = text.match(receiver);
  if (receiverMatch) {
    return { party: 'receiver', remainder: receiverMatch[1] || '' };
  }

  return null;
}

function parseScannedData(rawText) {
  const result = { ...emptyResult };

  if (!rawText || !String(rawText).trim()) return result;

  // 1. Structured JSON labels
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
    // Continue with OCR parsing.
  }

  const lines = String(rawText)
    .split(/\r?\n/)
    .map(cleanOCRLine)
    .filter(Boolean);

  // 2. Detect sender and receiver sections.
  const parties = {
    sender: [],
    receiver: [],
  };

  let currentParty = null;

  lines.forEach((line) => {
    const heading = getPartyHeading(line);

    if (heading) {
      currentParty = heading.party;

      if (heading.remainder) {
        parties[currentParty].push(heading.remainder);
      }

      return;
    }

    if (currentParty) {
      parties[currentParty].push(line);
    }
  });

  // 3. Extract fields from each party independently.
  const parseParty = (partyLines, prefix) => {
    if (!partyLines.length) return;

    const block = partyLines.join('\n');

    const phones = extractPhones(block);
    const pincodes = extractPincodes(block);

    // Remove only phone and pincode values, not their entire lines.
    const remaining = partyLines
      .map((line) =>
        line
          .replace(
            /(?:\+?91[\s-]*)?[6-9](?:[\s-]*\d){9}/g,
            ' '
          )
          .replace(/\b[1-9]\d{5}\b/g, ' ')
          .replace(/\b(?:phone|mobile|contact|pin(?:code)?|postal\s*code)\b\s*[:\-]?/gi, ' ')
          .replace(/\s+/g, ' ')
          .replace(/^[\s,;:>\-]+|[\s,;:>\-]+$/g, '')
          .trim()
      )
      .filter(Boolean);

    const nameIndex = remaining.findIndex((line) =>
      /\b(?:name|attn|attention)\s*[:\-]/i.test(line)
    );

    const nameLine = nameIndex >= 0
      ? remaining[nameIndex].replace(
          /^.*?\b(?:name|attn|attention)\s*[:\-]\s*/i,
          ''
        )
      : remaining[0] || '';

    const addressLines = remaining.filter((line, index) => {
      if (index === nameIndex) return false;
      if (nameIndex < 0 && index === 0) return false;
      return true;
    });

    result[`${prefix}Name`] ||= nameLine;
    result[`${prefix}Phone`] ||= phones.join(', ');
    result[`${prefix}Pincode`] ||= pincodes[0] || '';
    result[`${prefix}Address`] ||= addressLines.join(', ');

    // 4. Detect Indian state and city conservatively.
    const addressText = remaining.join(', ');

    const states = [
      'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar',
      'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
      'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
      'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
      'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
      'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
      'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi'
    ];

    const stateRegex = new RegExp(
      `\\b(${states.join('|')})\\b`,
      'i'
    );

    const stateMatch = addressText.match(stateRegex);

    if (stateMatch) {
      const state = stateMatch[1];

      if (prefix === 'delivery') {
        result.deliveryState ||= state;
      }

      const beforeState = addressText
        .slice(0, stateMatch.index)
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);

      const city = beforeState[beforeState.length - 1] || '';

      if (city && /^[a-zA-Z\s.-]+$/.test(city)) {
        result[`${prefix}City`] ||= city;
      }
    } else if (pincodes.length) {
      const lastAddressLine = remaining[remaining.length - 1] || '';
      const cityCandidate = lastAddressLine
        .replace(/[0-9]/g, '')
        .replace(/[-,]/g, ' ')
        .trim();

      if (
        cityCandidate &&
        /^[a-zA-Z\s.]+$/.test(cityCandidate)
      ) {
        result[`${prefix}City`] ||= cityCandidate;
      }
    }
  };

  parseParty(parties.sender, 'pickup');
  parseParty(parties.receiver, 'delivery');

  // 5. Conservative fallback when no party headings were detected.
  if (!parties.sender.length && !parties.receiver.length) {
    const phones = extractPhones(rawText);
    const pincodes = extractPincodes(rawText);

    result.deliveryPhone = phones[0] || '';
    result.pickupPincode = pincodes[0] || '';
    result.deliveryPincode = pincodes[1] || '';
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
  let stream = null;
  let reader = null;

  const startCamera = async () => {
    try {
      setError('');
      setMessage('Requesting camera permission...');

      if (!window.isSecureContext) {
        throw new Error(
          'Camera access requires HTTPS. Please open ShipNext using its secure website URL.'
        );
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Your browser does not support live camera access. Please use an updated Chrome or Safari browser.'
        );
      }

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' }
        }
      });

      if (!active) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      const video = videoRef.current;

      if (!video) {
        throw new Error('Camera preview could not be initialized.');
      }

      video.srcObject = stream;
      await video.play();

      if (!active) return;

      setMessage('Camera ready. Point it at the parcel barcode.');

      reader = new BrowserMultiFormatReader();

      controlsRef.current = await reader.decodeFromVideoElement(
        video,
        (result) => {
          if (!active || !result) return;

          const qrText = result.getText();

console.log('SHIPNEXT QR CONTENT:', qrText);

const parsed = parseScannedData(qrText);

console.log('SHIPNEXT QR PARSED DATA:', parsed);

          if (Object.values(parsed).some(Boolean)) {
            active = false;

            controlsRef.current?.stop();
            stream?.getTracks().forEach(track => track.stop());

            setExtractedData(parsed);
            setMessage(
              'Label scanned successfully. Review the extracted details below.'
            );
          } else {
            setMessage(
              'Barcode detected, but no shipment details were found.'
            );
          }
        }
      );

    } catch (err) {
      console.error('ShipNext camera error:', err);

      if (active) {
        setError(
          err.message ||
          'Unable to open camera. Please check camera permission.'
        );
      }

      stream?.getTracks().forEach(track => track.stop());
    }
  };

  startCamera();

  return () => {
    active = false;

    controlsRef.current?.stop();
    controlsRef.current = null;

    stream?.getTracks().forEach(track => track.stop());

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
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
      throw new Error(
        'Currently, please upload a JPG, PNG, WEBP or other supported image.'
      );
    }

    const result = await Tesseract.recognize(
      file,
      'eng',
      {
        logger: (info) => {
          if (info.status === 'recognizing text') {
            setMessage(
              `Reading parcel label... ${Math.round(
                (info.progress || 0) * 100
              )}%`
            );
          }
        },
      }
    );

    const rawText = result.data.text || '';

    console.log('SHIPNEXT OCR OUTPUT:', rawText);

    const parsed = parseScannedData(rawText);

    const hasDetails = Object.values(parsed).some(
      (value) => String(value || '').trim()
    );

   if (!hasDetails) {
  setMessage(
    `OCR detected text:\n${rawText || 'NO TEXT DETECTED'}`
  );

  setError(
    'Text was detected, but shipment details could not be identified.'
  );

  console.log('RAW OCR TEXT:', rawText);
  console.log('PARSED RESULT:', parsed);

  return;
}

    setExtractedData(parsed);
    setMessage(
      'Label successfully read. Please review and correct the details.'
    );

  } catch (err) {
    console.error('ShipNext scanner error:', err);

    setError(
      err.message || 'Unable to read this parcel label.'
    );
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
    <small>Select a parcel label photo from your gallery.</small>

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
    <small>Open your phone camera and capture a new label.</small>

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
