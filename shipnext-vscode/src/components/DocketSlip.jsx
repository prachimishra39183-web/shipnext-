
import { useEffect, useRef, useState, useId } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

function DocketSlip({ shipment, documentType = 'docket' }) {
  const [qrCode, setQrCode] = useState('');
  const barcodeRef = useRef(null);
  const componentId = useId().replace(/:/g, '');

const docketId = `shipnext-docket-${componentId}`;
const labelId = `shipnext-label-${componentId}`;
  const courierAwb =
  shipment?.courierAwb ||
  shipment?.awbNumber ||
  shipment?.awb ||
  shipment?.trackingId ||
  '';
console.log('SHIPMENT DATA:', shipment);
const courierName = String(
  shipment?.courierPartner ||
  shipment?.selectedCourier ||
  shipment?.courier ||
  'SHIPNEXT'
).toUpperCase();
  useEffect(() => {
    if (!shipment?.trackingId) return;

    QRCode.toDataURL(
  `https://www.shipnexts.com/track/${encodeURIComponent(shipment.trackingId)}`,
      {
        width: 180,
        margin: 2,
        errorCorrectionLevel: 'H',
      }
    )
      .then(setQrCode)
      .catch((error) =>
        console.error('QR generation failed:', error)
      );
  }, [shipment?.trackingId]);

useEffect(() => {
  if (!shipment || !barcodeRef.current || !courierAwb) return;

  try {
    JsBarcode(barcodeRef.current, String(courierAwb), {
      format: 'CODE128',
      lineColor: '#111111',
      width: 1.8,
      height: 42,
      displayValue: true,
      fontSize: 12,
      fontOptions: 'bold',
      margin: 3,
    });
  } catch (error) {
    console.error('Courier AWB barcode generation failed:', error);
  }
}, [courierAwb, documentType]);

  if (!shipment) return null;

  const primaryWeight = shipment.weightGrams
  ? Number(shipment.weightGrams) / 1000
  : Number(shipment.weight || 0);

const additionalWeight = Array.isArray(shipment.additionalShipments)
  ? shipment.additionalShipments.reduce(
      (total, parcel) => total + Number(parcel.weight || 0),
      0
    )
  : 0;

const weight = (primaryWeight + additionalWeight).toFixed(2);
   
const paymentMode = shipment.paymentMode || 'PREPAID';

const printSection = (section) => {
  const isDocket = section === 'docket';
  const targetId = isDocket ? docketId : labelId;

  const element = document.getElementById(targetId);

  if (!element) {
    alert(isDocket ? 'Docket not found.' : 'Shipping label not found.');
    return;
  }

  // Remove previous temporary print elements
  document.getElementById('shipnext-print-root')?.remove();
  document.getElementById('shipnext-print-style')?.remove();

  // Create a separate print-only container
  const printRoot = document.createElement('div');
  printRoot.id = 'shipnext-print-root';

  // Copy only the selected document
  const printClone = element.cloneNode(true);
  printRoot.appendChild(printClone);

  document.body.appendChild(printRoot);

  // Create isolated print styling
  const printStyle = document.createElement('style');
  printStyle.id = 'shipnext-print-style';

  printStyle.textContent = `
    @media print {
      @page {
        ${isDocket
          ? 'size: A4 portrait; margin: 10mm;'
          : 'size: 4in 6.8in; margin: 0;'}
      }

      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        background: white !important;
      }

      body > *:not(#shipnext-print-root) {
        display: none !important;
      }

#shipnext-print-root {
  display: block !important;
  position: relative !important;
  visibility: visible !important;
  opacity: 1 !important;
  width: ${isDocket ? '100%' : '4in'} !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
  background: #ffffff !important;
  box-sizing: border-box !important;
}

#shipnext-print-root > * {
  display: ${isDocket ? 'block' : 'flex'} !important;
  flex-direction: column !important;
  position: relative !important;
  visibility: visible !important;
  opacity: 1 !important;
  width: ${isDocket ? '100%' : '4in'} !important;
height: ${isDocket ? 'auto' : '6.8in'} !important;
min-height: ${isDocket ? '0' : '6.8in'} !important;
max-height: none !important;
overflow: visible !important;
  max-height: ${isDocket ? 'none' : '6.8in'} !important;
  margin: 0 !important;
  box-sizing: border-box !important;

  background: #ffffff !important;
  color: #e9ebee !important;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}

#shipnext-print-root * {
  visibility: visible !important;
  opacity: 1 !important;
  color-adjust: exact !important;
}
      #shipnext-print-root .no-print {
        display: none !important;
      }
    }
  `;

  document.head.appendChild(printStyle);

  const cleanup = () => {
    printRoot.remove();
    printStyle.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  setTimeout(() => {
    window.print();
  }, 300);
};

  const headingStyle = {
    background: '#f3f4f6',
    padding: '7px 9px',
    fontWeight: 'bold',
    fontSize: '13px',
    borderBottom: '1px solid #cbd5e1',
    margin: 0,
  };

  const valueStyle = {
    padding: '8px 9px',
    fontSize: '12px',
    lineHeight: 1.5,
    overflowWrap: 'anywhere',
  };

  return (
    <div className="shipnext-document-container">
             
      {/* ORIGINAL SHIPNEXT DOCKET DESIGN */}
      {documentType === 'docket' && (
        <>
          <div
            id={docketId}
            style={{
              maxWidth: '550px',
              margin: '25px auto',
              padding: '30px',
              background: '#fff',
              color: '#172033',
              border: '2px solid #172033',
              borderRadius: '10px',
              fontFamily: 'Arial, sans-serif',
            }}
          >
            {/* HEADER */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '3px solid #ff3b1f',
              paddingBottom: '18px',
            }}>
              <img
                src="/logo.jpeg"
                alt="ShipNext"
                style={{
                  height: '45px',
                  width: 'auto',
                  objectFit: 'contain',
                }}
              />

              <strong style={{
                fontSize: '16px',
                background: '#ffe1d8',
                padding: '3px 6px',
              }}>
                SHIPPING DOCKET
              </strong>
            </div>

            {/* DOCKET NUMBER AND QR CODE */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '20px',
              marginTop: '22px',
            }}>
              <div>
                <p style={{ margin: '3px 0' }}>
                  <strong>Docket Number</strong>
                </p>

                <h2 style={{
                  color: '#ff3b1f',
                  margin: '0 0 4px',
                  fontSize: '21px',
                }}>
                  {shipment.docketNumber}
                </h2>

                <p style={{ margin: '3px 0' }}>
                  <strong>Tracking ID:</strong> {shipment.trackingId}
                </p>

                <p style={{ margin: '3px 0' }}>
                  <strong>Status:</strong> {shipment.status}
                </p>
              </div>

              {qrCode && (
                <img
                  src={qrCode}
                  alt="Shipment tracking QR code"
                  style={{
                    width: '130px',
                    height: '130px',
                    flexShrink: 0,
                  }}
                />
              )}
            </div>

            <hr />

           {/* PICKUP & DELIVERY DETAILS - SIDE BY SIDE */}
<div
  style={{
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '12px',
    margin: '12px 0',
  }}
>
  {/* PICKUP DETAILS */}
  <div
    style={{
      border: '1px solid #ddd',
      borderRadius: '6px',
      padding: '10px',
      minWidth: 0,
    }}
  >
    <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>
      Pickup Details
    </h3>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>Sender:</strong> {shipment.pickupName}
    </p>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>Mobile:</strong> {shipment.pickupPhone}
    </p>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>Address:</strong> {shipment.pickupAddress}
    </p>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>PIN Code:</strong> {shipment.pickupPincode}
    </p>
  </div>

  {/* DELIVERY DETAILS */}
  <div
    style={{
      border: '1px solid #ddd',
      borderRadius: '6px',
      padding: '10px',
      minWidth: 0,
    }}
  >
    <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>
      Delivery Details
    </h3>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>Receiver:</strong> {shipment.deliveryName}
    </p>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>Mobile:</strong> {shipment.deliveryPhone}
    </p>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>Address:</strong> {shipment.deliveryAddress}
    </p>
    <p style={{ margin: '4px 0', fontSize: '12px' }}>
      <strong>PIN Code:</strong> {shipment.deliveryPincode}
    </p>
  </div>
</div>

<hr />
            {/* PARCEL DETAILS */}
            <h3 style={{ margin: '5px 0' }}>Parcel Details</h3>
            <p><strong>Weight:</strong> {weight} kg</p>
            <p><strong>Shipping Mode:</strong> {shipment.shippingMode}</p>
            <p>
              <strong>Shipping Charge:</strong>{' '}
              ₹{Number(shipment.shippingCharge || 0).toFixed(2)}
            </p>

            <hr />

            {/* FOOTER */}
            <p style={{
              textAlign: 'center',
              fontSize: '12px',
              marginTop: '18px',
            }}>
              Thank you for choosing ShipNext.
              <br />
              Scan the QR code to track your shipment.
            </p>
          </div>

          <div className="no-print" style={{
            textAlign: 'center',
            marginBottom: '35px',
          }}>
            <button
              type="button"
              onClick={() => printSection('docket')}
              className="booking-submit"
            >
              Download Docket Slip (PDF)
            </button>
          </div>
        </>
      )}

 
{/* PROFESSIONAL COURIER SHIPPING LABEL */}
{documentType === 'label' && (() => {
  const courierLogos = {
    DELHIVERY: '/delhivery.jpeg',
    SHADOWFAX: '/shadowfax.jpeg',
    EKART: '/ekart.jpeg',
    SKYKING: '/skyking.jpeg',
  };

  const courierLogo = courierLogos[courierName];

  const courierAwb =
    shipment.courierAwb ||
    shipment.awbNumber ||
    shipment.awb ||
    shipment.trackingId ||
    '';

  const isSkyking = courierName.includes('SKYKING');

  // This must be populated from the courier's official
  // label/QR API response. Never use the ShipNext tracking QR here.
  const officialCourierQr = shipment.courierLabelQrUrl || '';

  return (
    <>
      <div id={labelId} className="sn-courier-label">

        {/* COURIER HEADER */}
        <div className="sn-cl-header">
          <div className="sn-cl-courier">
            {courierLogo ? (
              <img src={courierLogo} alt={courierName} />
            ) : (
              <strong>{courierName}</strong>
            )}
            <span>COURIER PARTNER</span>
          </div>

          <div className="sn-cl-shipnext">
            <img src="/logo.jpeg" alt="ShipNext" />
            <span>SHIPPING LABEL</span>
          </div>
        </div>

        {/* COURIER AWB / CONSIGNMENT NUMBER */}
        <div className="sn-cl-awb">
          <div>
            <small>
              {isSkyking
                ? 'SKYKING CONSIGNMENT NUMBER (C-NOTE)'
                : 'COURIER AWB NUMBER'}
            </small>

            <strong>{courierAwb || 'AWB PENDING'}</strong>

            <span>
              Docket: {shipment.docketNumber || '—'}
            </span>
          </div>

          {/* Display only an official courier QR supplied by its API */}
          {!isSkyking && officialCourierQr && (
            <img
              src={officialCourierQr}
              alt={`${courierName} official QR code`}
            />
          )}
        </div>

        {/* AWB BARCODE */}
        {courierAwb && (
          <div className="sn-cl-barcode">
            <svg ref={barcodeRef} />
          </div>
        )}

        {/* DESTINATION */}
        <div className="sn-cl-destination">
          <div className="sn-cl-section-heading">
            DELIVER TO
          </div>

          <strong className="sn-cl-recipient">
            {shipment.deliveryName || '—'}
          </strong>

          <p>{shipment.deliveryAddress || ''}</p>
          <p>{shipment.deliveryCity || ''}</p>

          <p className="sn-cl-phone">
            PHONE: {shipment.deliveryPhone || '—'}
          </p>

          <div className="sn-cl-pincode">
            {shipment.deliveryPincode || '------'}
          </div>
        </div>

        {/* PAYMENT AND PARCEL DETAILS */}
        <div className="sn-cl-info">
          <div>
            <small>PAYMENT MODE</small>

            <strong className={
              paymentMode === 'COD' ? 'sn-cl-cod' : ''
            }>
              {paymentMode}
            </strong>

            {paymentMode === 'COD' && (
              <span>
                COLLECT ₹
                {Number(shipment.codAmount || 0).toFixed(2)}
              </span>
            )}
          </div>

          <div>
            <small>WEIGHT</small>
            <strong>{weight} KG</strong>
          </div>

          <div>
            <small>SHIPMENT MODE</small>
            <strong>{shipment.shippingMode || 'STANDARD'}</strong>
          </div>
        </div>

        {/* SENDER */}
        <div className="sn-cl-sender">
          <div className="sn-cl-section-heading">
            SHIP FROM
          </div>

          <strong>{shipment.pickupName || '—'}</strong>

          <p>{shipment.pickupAddress || ''}</p>

          <p>
            {shipment.pickupCity || ''}
            {' - '}
            {shipment.pickupPincode || ''}
          </p>

          <p>PHONE: {shipment.pickupPhone || '—'}</p>
        </div>

        {/* RETURN ADDRESS */}
        <div className="sn-cl-return">
          <small>RETURN ADDRESS</small>

          <p>
            {shipment.rtoName || shipment.pickupName || '—'}
          </p>

          <p>
            {shipment.rtoAddress || shipment.pickupAddress || ''}
          </p>

          <p>
            {shipment.rtoCity || shipment.pickupCity || ''}
            {' - '}
            {shipment.rtoPincode || shipment.pickupPincode || ''}
          </p>
        </div>

        {/* FOOTER */}
        <div className="sn-cl-footer">
          <strong>{courierName}</strong>
          <span>Powered by ShipNext</span>
        </div>

      </div>

      <div className="no-print sn-cl-print-button">
        <button
          type="button"
          onClick={() => printSection('label')}
          className="booking-submit"
        >
          Print Shipping Label (4 × 6)
        </button>
      </div>
    </>
  );
})()}



    </div>
  );
}

export default DocketSlip;
