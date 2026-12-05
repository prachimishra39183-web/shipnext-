
import DocketSlip from '../components/DocketSlip';

function LabelPreview() {
  const sampleShipment = {
    trackingId: 'SN20261204001',
    docketNumber: 'SNGP-20261205-A1B2C3D4',

    courierAwb: '123456789012',
    courierPartner: 'DELHIVERY',

    pickupName: 'ShipNext Sender',
    pickupPhone: '9876543210',
    pickupAddress: 'Ring Road, Surat, Gujarat',
    pickupCity: 'Surat',
    pickupPincode: '395010',

    deliveryName: 'Abhinav Mishraa',
    deliveryPhone: '9876501234',
    deliveryAddress: 'Andheri West, Near Station',
    deliveryCity: 'Mumbai',
    deliveryPincode: '400058',

    weight: 0.5,
    weightGrams: 500,
    shippingMode: 'SURFACE',
    paymentMode: 'COD',
    codAmount: 1500,

    courierLabelQrUrl: '',
    rtoName: 'ShipNext Sender',
    rtoAddress: 'Ring Road, Surat, Gujarat',
    rtoCity: 'Surat',
    rtoPincode: '395010',
  };

  return (
    <DocketSlip
      shipment={sampleShipment}
      documentType="label"
    />
  );
}

export default LabelPreview;
