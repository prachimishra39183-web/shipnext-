
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

function DocketSlip({ shipment, documentType = 'docket' }) {
  const [qrCode, setQrCode] = useState('');
  const barcodeRef = useRef(null);
  const awbNumber = shipment?.trackingId || '';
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
      `${window.location.origin}/track/${shipment.trackingId}`,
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
    if (!shipment) return;

   const barcodeValue = awbNumber;
    if (!barcodeValue || !barcodeRef.current) return;

    try {
      JsBarcode(barcodeRef.current, String(barcodeValue), {
        format: 'CODE128',
        lineColor: '#111827',
        width: 1.7,
        height: 55,
        displayValue: true,
        fontSize: 13,
        margin: 5,
      });
    } catch (error) {
      console.error('Barcode generation failed:', error);
    }
}, [awbNumber, documentType]);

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

  
{/* PROFESSIONAL SHIPNEXT SHIPPING LABEL */}
{documentType === 'label' && (
  <>
    <div id="shipnext-label" className="sn-professional-label">

      {/* TOP BRAND HEADER */}
      <div className="sn-label-header">
        <div className="sn-label-brand">
          <img src="/logo.jpeg" alt="ShipNext" />
          <span>SHIPPING LABEL</span>
        </div>

        <div className="sn-label-courier">
          <small>DELIVERY NETWORK</small>
          <strong>{courierName}</strong>
          <span>{paymentMode === 'COD' ? 'CASH ON DELIVERY' : 'PREPAID'}</span>
        </div>
      </div>

      {/* AWB / TRACKING */}
      <div className="sn-label-awb">
        <small>AWB / TRACKING NUMBER</small>
        <strong>{shipment.trackingId || 'AWB PENDING'}</strong>

        <div className="sn-label-barcode">
          <svg ref={barcodeRef} />
        </div>

        {shipment.docketNumber && (
          <span>Docket: {shipment.docketNumber}</span>
        )}
      </div>

      {/* DESTINATION */}
      <div className="sn-label-destination">
        <div className="sn-label-section-title">
          <span>DELIVER TO</span>
          <strong>DESTINATION</strong>
        </div>

        <div className="sn-label-recipient">
          {shipment.deliveryName}
        </div>

        <div className="sn-label-address">
          {shipment.deliveryAddress}
          <br />
          {shipment.deliveryCity}
        </div>

        <div className="sn-label-pincode">
          PIN CODE: {shipment.deliveryPincode}
        </div>

        <div className="sn-label-phone">
          {shipment.deliveryPhone}
        </div>
      </div>

      {/* PAYMENT AND PARCEL DETAILS */}
      <div className="sn-label-info-grid">
        <div>
          <small>PAYMENT MODE</small>
          <strong className={paymentMode === 'COD' ? 'sn-label-cod' : 'sn-label-prepaid'}>
            {paymentMode}
          </strong>
          {paymentMode === 'COD' && (
            <span>Collect ₹{Number(shipment.codAmount || 0).toFixed(2)}</span>
          )}
        </div>

        <div>
          <small>SHIPMENT WEIGHT</small>
          <strong>{weight} KG</strong>
        </div>

        <div>
          <small>SHIPPING MODE</small>
          <strong>{shipment.shippingMode || 'STANDARD'}</strong>
        </div>
      </div>

      {/* SENDER */}
      <div className="sn-label-sender">
        <div className="sn-label-section-title">
          <span>SHIP FROM</span>
        </div>

        <strong>{shipment.pickupName}</strong>
        <p>{shipment.pickupAddress}</p>
        <p>{shipment.pickupCity} - {shipment.pickupPincode}</p>
        <p>{shipment.pickupPhone}</p>
      </div>

      {/* RETURN ADDRESS */}
      <div className="sn-label-return">
        <small>RETURN ADDRESS</small>
        <p>
          {shipment.rtoName || shipment.pickupName}
          {' | '}
          {shipment.rtoAddress || shipment.pickupAddress}
        </p>
        <p>
          {shipment.rtoCity || shipment.pickupCity}
          {' - '}
          {shipment.rtoPincode || shipment.pickupPincode}
        </p>
      </div>

      {/* TRACKING QR */}
      <div className="sn-label-footer">
        {qrCode && (
          <img src={qrCode} alt="Shipment tracking QR code" />
        )}

        <div>
          <strong>SHIPNEXT</strong>
          <span>Scan to track your shipment</span>
          <span>Ship Smart. Deliver Faster.</span>
        </div>
      </div>

    </div>

    <div className="no-print" style={{
      textAlign: 'center',
      marginBottom: '35px',
    }}>
      <button
        type="button"
        onClick={() => printSection('label')}
        className="booking-submit"
      >
        Download Shipping Label (PDF)
      </button>
    </div>
  </>
)}

    </div>
  );
}

export default DocketSlip;
