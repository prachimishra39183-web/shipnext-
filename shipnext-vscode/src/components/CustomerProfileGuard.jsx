
import { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import API_URL from '../config/api';
import ShipNextLoader from './ShipNextLoader.jsx';

function CustomerProfileGuard() {
  const [checking, setChecking] = useState(true);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const checkProfile = async () => {
      try {
        const token = sessionStorage.getItem('shipnextToken');

        if (!token) {
          window.location.href = '/login';
          return;
        }

        const response = await fetch(`${API_URL}/api/profile/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to verify your profile.');
        }

        const profile = data.profile || {};

        const isComplete =
          Boolean(profile.fullName?.trim()) &&
          Boolean(profile.email?.trim()) &&
          Boolean(profile.phone?.trim()) &&
          Boolean(profile.address?.trim()) &&
          Boolean(profile.pincode?.trim());

        if (active) {
          setCompleted(isComplete);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Unable to verify your profile.');
        }
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    };

    checkProfile();

    return () => {
      active = false;
    };
  }, []);

  if (checking) {
    return <ShipNextLoader />;
  }

  if (error) {
    return (
      <div className="sn-profile-alert error">
        {error}
        <button onClick={() => window.location.reload()}>
          Try Again
        </button>
      </div>
    );
  }

  if (!completed) {
    return <Navigate to="/profile" replace />;
  }

  return <Outlet />;
}

export default CustomerProfileGuard;
