
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

function DocketSlip({ shipment, documentType = 'docket' }) {
  const [qrCode, setQrCode] = useState('');
  const barcodeRef = useRef(null);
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

  const weight = shipment.weightGrams
    ? (Number(shipment.weightGrams) / 1000).toFixed(2)
    : Number(shipment.weight || 0).toFixed(2);

   
const paymentMode = shipment.paymentMode || 'PREPAID';

const printSection = (section) => {
  const isDocket = section === 'docket';

  const element = document.getElementById(
    isDocket ? 'shipnext-docket' : 'shipnext-label'
  );

  if (!element) {
    alert(isDocket ? 'Docket not found.' : 'Shipping label not found.');
    return;
  }

  // Remove any previous print styling
  const oldStyle = document.getElementById('shipnext-print-style');
  if (oldStyle) oldStyle.remove();

  const printStyle = document.createElement('style');
  printStyle.id = 'shipnext-print-style';

  printStyle.textContent = `
    @media print {
      @page {
        ${isDocket
          ? 'size: A4 portrait; margin: 10mm;'
          : 'size: 4in 6in; margin: 0;'}
      }

      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: white !important;
      }

      body * {
        visibility: hidden !important;
      }

      #${isDocket ? 'shipnext-docket' : 'shipnext-label'},
      #${isDocket ? 'shipnext-docket' : 'shipnext-label'} * {
        visibility: visible !important;
      }

      #${isDocket ? 'shipnext-docket' : 'shipnext-label'} {
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        ${isDocket
          ? 'width: 100% !important; max-width: 100% !important;'
          : 'width: 4in !important; height: 6in !important;'}
        margin: 0 !important;
        background: white !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      .no-print {
        display: none !important;
      }
    }
  `;

  document.head.appendChild(printStyle);

  const cleanup = () => {
    document.body.classList.remove('print-label', 'print-docket');
    printStyle.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  setTimeout(() => {
    document.body.classList.remove('print-label', 'print-docket');

document.body.classList.add(
  isDocket ? 'print-docket' : 'print-label'
);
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
            id="shipnext-docket"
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
      <div id="shipnext-label" className="sn-courier-label">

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
