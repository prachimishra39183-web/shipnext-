
import { LoaderCircle, Package } from 'lucide-react';
import './ShipNextLoader.css';

function ShipNextLoader() {
  return (
    <div className="sn-shipment-loading-screen">
      <div className="sn-shipment-loader-card">

        <img
          src="/logo.jpeg"
          alt="ShipNext"
          className="sn-shipment-loader-logo"
        />

        <div className="sn-shipment-loader-icon">
          <Package size={35} strokeWidth={1.7} />
          <span className="sn-shipment-spinner">
            <LoaderCircle size={19} strokeWidth={2.5} />
          </span>
        </div>

        <h2>Analyzing your data</h2>

        <p>
          Preparing your ShipNext experience...
        </p>

        <div className="sn-shipment-progress-track">
          <div className="sn-shipment-progress"></div>
        </div>

        <div className="sn-shipment-loader-footer">
          <span>SHIPNEXT</span>
          <span>SMART SHIPPING SOLUTIONS</span>
        </div>

      </div>
    </div>
  );
}

export default ShipNextLoader;
