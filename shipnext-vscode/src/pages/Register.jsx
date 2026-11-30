
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API_URL from '../config/api';
import './Register.css';

function Register() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleChange = (event) => {
    setFormData((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match!');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName: formData.fullName,
          email: formData.email,
          phone: formData.phone,
          password: formData.password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed.');
      }

      alert('Your ShipNext account has been created successfully!');
      navigate('/login');
    } catch (error) {
      setError(error.message || 'Unable to connect to ShipNext.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sn-register-page">
      <div className="sn-register-glow sn-register-glow-one" />
      <div className="sn-register-glow sn-register-glow-two" />

      <header className="sn-register-header">
           

        <Link to="/login" className="sn-register-header-link">
          Already registered? <span>Sign In</span>
        </Link>
      </header>

      <main className="sn-register-container">
        <section className="sn-register-intro">
          <span className="sn-register-eyebrow">
            SHIPNEXT / CUSTOMER REGISTRATION
          </span>

          <h1>
            Start shipping.
            <span> Start growing.</span>
          </h1>

          <p>
            Create your ShipNext account and access a smarter,
            more connected shipping experience.
          </p>

          <div className="sn-register-highlights">
            <div>
              <strong>01</strong>
              <span>Quick Registration</span>
            </div>
            <div>
              <strong>02</strong>
              <span>Account Access</span>
            </div>
            <div>
              <strong>03</strong>
              <span>Start Shipping</span>
            </div>
          </div>
        </section>

        <section className="sn-register-card">
          <div className="sn-register-card-heading">
            <div>
              <span>CREATE YOUR ACCOUNT</span>
              <h2>Join ShipNext</h2>
              <p>Enter your details to get started.</p>
            </div>
            <div className="sn-register-card-number">01</div>
          </div>

          <form onSubmit={handleRegister}>
            <div className="sn-register-section-title">
              <span>01</span>
              Account Information
            </div>

            <div className="sn-register-fields">
              <div className="sn-register-field full">
                <label htmlFor="fullName">Full Name</label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  placeholder="Enter your full name"
                  value={formData.fullName}
                  onChange={handleChange}
                  autoComplete="name"
                  required
                />
              </div>

              <div className="sn-register-field">
                <label htmlFor="registerEmail">Email Address</label>
                <input
                  id="registerEmail"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  autoComplete="email"
                  required
                />
              </div>

              <div className="sn-register-field">
                <label htmlFor="phone">Mobile Number</label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="10-digit mobile number"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  value={formData.phone}
                  onChange={handleChange}
                  autoComplete="tel"
                  required
                />
              </div>

              <div className="sn-register-field">
                <label htmlFor="registerPassword">Password</label>
                <input
                  id="registerPassword"
                  name="password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="sn-register-field">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  placeholder="Re-enter your password"
                  minLength={8}
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="sn-register-error">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="sn-register-submit"
              disabled={loading}
            >
              {loading ? 'Creating Your Account...' : 'Create ShipNext Account'}
              <span>→</span>
            </button>

            <p className="sn-register-secure-note">
              You can complete your KYC verification later from your account.
            </p>
          </form>
        </section>
      </main>

      <footer className="sn-register-footer">
        © {new Date().getFullYear()} SHIPNEXT
        <span>•</span>
        YOUR SHIPPING. OUR PRIORITY.
      </footer>
    </div>
  );
}

export default Register;
