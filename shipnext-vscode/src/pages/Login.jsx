
import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import API_URL from '../config/api';
import './Login.css';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [docketNumber, setDocketNumber] = useState('');
  const [loginMethod, setLoginMethod] = useState('account');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
const [resetStep, setResetStep] = useState(0);
const [resetEmail, setResetEmail] = useState('');
const [resetOtp, setResetOtp] = useState('');
const [newPassword, setNewPassword] = useState('');
const [confirmPassword, setConfirmPassword] = useState('');
const [resetLoading, setResetLoading] = useState(false);
const [resetError, setResetError] = useState('');
const [resetMessage, setResetMessage] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Login failed.');
      }

      sessionStorage.setItem('shipnextToken', data.token);
      sessionStorage.setItem('shipnextUser', JSON.stringify(data.user));

      if (data.user.role === 'ADMIN') navigate('/admin');
      else navigate('/dashboard');

    } catch (error) {
      setError(error.message || 'Unable to connect to ShipNext.');
    } finally {
      setLoading(false);
    }
  };

  const handleBookingAccess = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/booking-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docketNumber }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Booking verification failed.');
      }

      navigate('/dashboard', {
        state: {
          bookingAccess: true,
          shipment: data.shipment,
        },
      });

    } catch (error) {
      setError(error.message || 'Unable to verify Booking ID.');
    } finally {
      setLoading(false);
    }
  };

  const changeLoginMethod = (method) => {
    setLoginMethod(method);
    setError('');
  };

  const handleSendOTP = async (event) => {
  event.preventDefault();
  setResetError('');
  setResetMessage('');
  setResetLoading(true);

  try {
    const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: resetEmail }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Unable to send OTP.');
    }

    setResetMessage(data.message);
    setResetStep(2);
  } catch (error) {
    setResetError(error.message);
  } finally {
    setResetLoading(false);
  }
};

const handleVerifyOTP = async (event) => {
  event.preventDefault();
  setResetError('');
  setResetMessage('');
  setResetLoading(true);

  try {
    const response = await fetch(`${API_URL}/api/auth/verify-reset-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: resetEmail,
        otp: resetOtp,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'OTP verification failed.');
    }

    setResetMessage('OTP verified successfully.');
    setResetStep(3);
  } catch (error) {
    setResetError(error.message);
  } finally {
    setResetLoading(false);
  }
};

const handleResetPassword = async (event) => {
  event.preventDefault();
  setResetError('');
  setResetMessage('');

  if (newPassword.length < 8) {
    setResetError('Password must be at least 8 characters.');
    return;
  }

  if (newPassword !== confirmPassword) {
    setResetError('Passwords do not match.');
    return;
  }

  setResetLoading(true);

  try {
    const response = await fetch(`${API_URL}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: resetEmail,
        otp: resetOtp,
        newPassword,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Password reset failed.');
    }

    setResetMessage('Password reset successfully. You can now log in.');
    setResetStep(0);
    setEmail(resetEmail);
    setPassword('');
    setResetOtp('');
    setNewPassword('');
    setConfirmPassword('');
  } catch (error) {
    setResetError(error.message);
  } finally {
    setResetLoading(false);
  }
};

  return (
    <div className="sn-login-page">
      <div className="sn-login-background">
        <div className="sn-login-glow sn-login-glow-one" />
        <div className="sn-login-glow sn-login-glow-two" />
        <div className="sn-login-grid" />
      </div>

      <header className="sn-login-topbar">
        

      
      </header>

      <main className="sn-login-content">
        <section className="sn-login-showcase">
          <span className="sn-login-kicker">
            <span className="sn-login-kicker-line" />
            THE SMARTER WAY TO SHIP
          </span>

          <h1>
            Move your
            <br />
            business <span>forward.</span>
          </h1>

          <p className="sn-login-showcase-description">
            One powerful platform for your shipping operations.
            Manage bookings, track shipments and stay in control
            of your logistics journey.
          </p>

          <div className="sn-login-feature-list">
            <div className="sn-login-feature">
              <span className="sn-login-feature-number">01</span>
              <div>
                <strong>Unified Shipping</strong>
                <small>All your shipments in one place</small>
              </div>
            </div>

            <div className="sn-login-feature">
              <span className="sn-login-feature-number">02</span>
              <div>
                <strong>Real-time Visibility</strong>
                <small>Stay informed at every step</small>
              </div>
            </div>

            <div className="sn-login-feature">
              <span className="sn-login-feature-number">03</span>
              <div>
                <strong>Business Control</strong>
                <small>Manage your logistics with confidence</small>
              </div>
            </div>
          </div>

          <div className="sn-login-showcase-footer">
            <span>SHIP SMARTER.</span>
            <span>GROW FASTER.</span>
          </div>
        </section>

        <section className="sn-login-card">
          <div className="sn-login-card-top">
            <span className="sn-login-card-label">SECURE ACCESS PORTAL</span>
            <span className="sn-login-secure-indicator">
              <span /> SECURE
            </span>
          </div>

          <div className="sn-login-heading">
            <h2>Welcome <span>back.</span></h2>
            <p>Sign in to continue your ShipNext journey.</p>
          </div>
            {resetStep === 0 ? (
  <>
          <div className="sn-login-switch">
            <button
              type="button"
              onClick={() => changeLoginMethod('account')}
              className={loginMethod === 'account' ? 'active' : ''}
            >
              Account Login
            </button>

            <button
              type="button"
              onClick={() => changeLoginMethod('booking')}
              className={loginMethod === 'booking' ? 'active' : ''}
            >
              Booking Access
            </button>
          </div>

          {loginMethod === 'account' ? (
            <form className="sn-login-form" onSubmit={handleLogin}>
              <div className="sn-login-field">
                <label htmlFor="email">EMAIL ADDRESS</label>
                <input
                  id="email"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>

             
<div className="sn-login-field">
  <label htmlFor="password">PASSWORD</label>

  <div className="sn-password-wrapper">
    <input
      id="password"
      type={showPassword ? 'text' : 'password'}
      placeholder="Enter your password"
      value={password}
      onChange={(e) => setPassword(e.target.value)}
      autoComplete="current-password"
      required
    />

    <button
      type="button"
      className="sn-password-toggle"
      onClick={() => setShowPassword((prev) => !prev)}
      aria-label={showPassword ? 'Hide password' : 'Show password'}
    >
      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
    </button>
  </div>
</div>
            <div className="sn-forgot-password-row">
  <button
    type="button"
    onClick={() => {
      setResetEmail(email);
      setResetStep(1);
      setResetError('');
      setResetMessage('');
    }}
  >
    Forgot Password?
  </button>
</div>
              {error && (
                <div className="sn-login-error">{error}</div>
              )}

              <button
                type="submit"
                className="sn-login-submit"
                disabled={loading}
              >
                <span>{loading ? 'Signing you in...' : 'Login In to ShipNext'}</span>
                <span className="sn-login-submit-arrow">→</span>
              </button>
            </form>
          ) : (
            <form className="sn-login-form" onSubmit={handleBookingAccess}>
              <div className="sn-login-booking-intro">
                <span className="sn-login-booking-line" />
                <p>
                  Access your shipment details using the Booking ID
                  or docket number provided by ShipNext.
                </p>
              </div>

              <div className="sn-login-field">
                <label htmlFor="docketNumber">BOOKING ID / DOCKET NUMBER</label>
                <input
                  id="docketNumber"
                  type="text"
                  placeholder="e.g. SNX123456"
                  value={docketNumber}
                  onChange={(e) => setDocketNumber(e.target.value.toUpperCase())}
                  required
                />
              </div>

              {error && (
                <div className="sn-login-error">{error}</div>
              )}

              <button
                type="submit"
                className="sn-login-submit"
                disabled={loading}
              >
                <span>{loading ? 'Verifying booking...' : 'Access My Booking'}</span>
                <span className="sn-login-submit-arrow">→</span>
              </button>
            </form>
          )}
  </>
) : (
  <div className="sn-reset-panel">
    <div className="sn-login-heading">
      <h2>
        {resetStep === 1 && <>Reset <span>password.</span></>}
        {resetStep === 2 && <>Verify <span>OTP.</span></>}
        {resetStep === 3 && <>Create new <span>password.</span></>}
      </h2>

      <p>
        {resetStep === 1 && 'Enter your registered email address.'}
        {resetStep === 2 && 'Enter the 6-digit OTP sent to your email.'}
        {resetStep === 3 && 'Choose a secure new password for your account.'}
      </p>
    </div>

    {resetStep === 1 && (
      <form className="sn-login-form" onSubmit={handleSendOTP}>
        <div className="sn-login-field">
          <label>REGISTERED EMAIL ADDRESS</label>
          <input
            type="email"
            placeholder="name@company.com"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            required
          />
        </div>

        <button className="sn-login-submit" disabled={resetLoading}>
          <span>{resetLoading ? 'Sending OTP...' : 'Send OTP'}</span>
          <span>→</span>
        </button>
      </form>
    )}

    {resetStep === 2 && (
      <form className="sn-login-form" onSubmit={handleVerifyOTP}>
        <div className="sn-login-field">
          <label>6-DIGIT OTP</label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter OTP"
            value={resetOtp}
            onChange={(e) =>
              setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            required
          />
        </div>

        <button className="sn-login-submit" disabled={resetLoading}>
          <span>{resetLoading ? 'Verifying...' : 'Verify OTP'}</span>
          <span>→</span>
        </button>

        <button
          type="button"
          className="sn-reset-back"
          onClick={() => {
            setResetStep(1);
            setResetError('');
            setResetMessage('');
          }}
        >
          Change email address
        </button>
      </form>
    )}

    {resetStep === 3 && (
      <form className="sn-login-form" onSubmit={handleResetPassword}>
        <div className="sn-login-field">
          <label>NEW PASSWORD</label>
          <input
            type="password"
            placeholder="Enter new password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>

        <div className="sn-login-field">
          <label>CONFIRM NEW PASSWORD</label>
          <input
            type="password"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>

        <button className="sn-login-submit" disabled={resetLoading}>
          <span>{resetLoading ? 'Updating password...' : 'Reset Password'}</span>
          <span>→</span>
        </button>
      </form>
    )}

    {resetError && (
      <div className="sn-login-error">{resetError}</div>
    )}

    {resetMessage && (
      <div className="sn-reset-success">{resetMessage}</div>
    )}

    <button
      type="button"
      className="sn-reset-back"
      onClick={() => {
        setResetStep(0);
        setResetError('');
        setResetMessage('');
      }}
    >
      ← Back to Login
    </button>
  </div>
)}
          <div className="sn-login-divider">
            <span />
            <small>NEW TO SHIPNEXT?</small>
            <span />
          </div>

          <a href="/register" className="sn-login-register">
            Create your ShipNext account <span>→</span>
          </a>

          <div className="sn-login-card-footer">
            <span>SHIPNEXT</span>
            <span>LOGISTICS, REIMAGINED.</span>
          </div>
        </section>
      </main>

      <footer className="sn-login-bottom">
        <span>© {new Date().getFullYear()} SHIPNEXT. ALL RIGHTS RESERVED.</span>
        <span>YOUR SHIPPING. OUR PRIORITY.</span>
      </footer>
    </div>
  );
}

export default Login;
