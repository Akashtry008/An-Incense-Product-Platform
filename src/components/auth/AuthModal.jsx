import React, { useState, useEffect } from 'react';
import Link from '@/components/common/Link';
import { X, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { validatePerfectEmail, validateIndianPhone } from '@/lib/validation';

export default function AuthModal() {
  const {
    isAuthModalOpen,
    authMode,
    setAuthMode,
    closeAuthModal,
    handleAuthSuccess,
  } = useAuth();
  const { showToast } = useToast();

  // Brand identity from /api/settings
  const [brand, setBrand] = useState({
    name: 'VedaPavitra',
    tagline: 'Pure Vedic Samagri',
    logo: '',
  });

  // Phone form state
  const [phone, setPhone] = useState('');
  const [needsProfile, setNeedsProfile] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [notifyOffers, setNotifyOffers] = useState(true);

  // Email login/register/forgot state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [resetStep, setResetStep] = useState(1); // 1: request code, 2: verify & set password
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setBrand({
            name: data.brandName || 'VedaPavitra',
            tagline: data.brandTagline || 'Pure Vedic Samagri',
            logo: data.brandLogo || '',
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthModalOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    setNeedsProfile(false);
    setResetStep(1);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [isAuthModalOpen, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  const switchMode = (nextMode) => {
    setErrorMsg('');
    setInfoMsg('');
    setNeedsProfile(false);
    setResetStep(1);
    setAuthMode(nextMode);
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    const phoneCheck = validateIndianPhone(phone, { required: true });
    if (!phoneCheck.valid) {
      setErrorMsg(phoneCheck.error);
      return;
    }

    let cleanedEmail = '';
    if (needsProfile && profileEmail.trim()) {
      const emailCheck = validatePerfectEmail(profileEmail, { required: false });
      if (!emailCheck.valid) {
        setErrorMsg(emailCheck.error);
        return;
      }
      cleanedEmail = emailCheck.value;
    }

    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneCheck.digits,
          firstName: needsProfile ? profileName.trim() : '',
          email: cleanedEmail,
          notifyOffers,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Authentication failed');

      if (data.needsProfile) {
        setNeedsProfile(true);
        setInfoMsg('Almost done! Enter your name to create your account.');
        return;
      }

      showToast?.(data.message || 'Signed in successfully!', 'success');
      handleAuthSuccess(data);
    } catch (err) {
      setErrorMsg(err.message || 'Unable to sign in with mobile.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    const emailCheck = validatePerfectEmail(email, { required: true });
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error);
      return;
    }
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailCheck.value, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status >= 500) {
          throw new Error(data.detail || 'Server is temporarily unavailable. Please try again in a moment.');
        }
        throw new Error(data.detail || 'Invalid email or password');
      }

      showToast?.('Welcome back! Signed in successfully.', 'success');
      handleAuthSuccess(data);
    } catch (err) {
      setErrorMsg(err.message || 'Login failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailRegister = async (e) => {
    e.preventDefault();
    const emailCheck = validatePerfectEmail(email, { required: true });
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error);
      return;
    }
    const phoneCheck = validateIndianPhone(phone, { required: Boolean(phone.trim()) });
    if (phone.trim() && !phoneCheck.valid) {
      setErrorMsg(phoneCheck.error);
      return;
    }
    if (!firstName.trim() || firstName.trim().length < 2) {
      setErrorMsg('Please enter your first name (minimum 2 characters).');
      return;
    }
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: emailCheck.value,
          phone: phoneCheck.digits,
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Registration failed');

      showToast?.(data.message || 'Account created successfully!', 'success');
      handleAuthSuccess(data);
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    const emailCheck = validatePerfectEmail(email, { required: true });
    if (!emailCheck.valid) {
      setErrorMsg(emailCheck.error);
      return;
    }
    setIsLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (resetStep === 1) {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailCheck.value }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Unable to send reset code');
        setInfoMsg(
          data.demoCode
            ? `Verification code sent (Dev Code: ${data.demoCode})`
            : '6-digit verification code sent to your email.'
        );
        setResetStep(2);
      } else {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailCheck.value, code: resetCode.trim(), newPassword }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Invalid reset code');
        showToast?.('Password updated! Please sign in.', 'success');
        switchMode('email-login');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Password reset failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Sign in or Register at ${brand.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(18, 14, 12, 0.58)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      {/* Sadhna-Inspired Deep Maroon Frame Fitted Within One Screen */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '780px',
          maxHeight: 'calc(100vh - 32px)',
          overflowY: 'auto',
          backgroundColor: '#5B1010',
          borderRadius: '18px',
          padding: '18px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close login modal"
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            backgroundColor: 'rgba(255, 255, 255, 0.16)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            zIndex: 10,
          }}
        >
          <X size={16} />
        </button>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: '16px',
            alignItems: 'stretch',
          }}
        >
          {/* Left Panel: Brand Logo & Journey Tagline */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '28px 18px',
              color: '#FFFFFF',
              gap: '22px',
            }}
          >
            {/* Brand Logo */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              {brand.logo ? (
                <div
                  style={{
                    backgroundColor: 'rgba(255, 253, 249, 0.96)',
                    padding: '10px 18px',
                    borderRadius: '12px',
                    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
                  }}
                >
                  <img
                    src={brand.logo}
                    alt={brand.name}
                    style={{
                      maxHeight: '52px',
                      maxWidth: '185px',
                      objectFit: 'contain',
                      display: 'block',
                    }}
                  />
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '50%',
                      border: '1.5px solid rgba(255, 255, 255, 0.75)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: 'var(--font-serif)',
                      fontSize: '1.4rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                    }}
                  >
                    {brand.name.charAt(0)}
                  </div>
                  <div style={{ textAlign: 'left' }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: '1.55rem',
                        fontWeight: 700,
                        lineHeight: 1.05,
                        color: '#FFFFFF',
                      }}
                    >
                      {brand.name}
                    </div>
                    <div
                      style={{
                        fontSize: '0.62rem',
                        textTransform: 'uppercase',
                        letterSpacing: '0.16em',
                        color: 'rgba(255, 240, 219, 0.82)',
                        marginTop: '3px',
                      }}
                    >
                      {brand.tagline}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <h2
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: '1.45rem',
                  fontWeight: 600,
                  color: '#FFFFFF',
                  margin: '0 0 6px',
                  lineHeight: 1.25,
                }}
              >
                Start your {brand.name} Journey!
              </h2>
              <p
                style={{
                  fontSize: '0.8rem',
                  color: 'rgba(255, 238, 220, 0.78)',
                  margin: 0,
                  maxWidth: '260px',
                  lineHeight: 1.5,
                }}
              >
                Quick sign-in for faster checkout, live order tracking &amp; exclusive member offers.
              </p>
            </div>
          </div>

          {/* Right Panel: Crisp White Auth Card */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              padding: '26px 22px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.14)',
            }}
          >
            {errorMsg && (
              <div
                style={{
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  marginBottom: '12px',
                }}
              >
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div
                style={{
                  backgroundColor: '#EAF4EE',
                  border: '1px solid #BBE2CA',
                  color: '#1E5E3A',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  marginBottom: '12px',
                }}
              >
                <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
                <span>{infoMsg}</span>
              </div>
            )}

            {/* MODE 1: MOBILE NUMBER QUICK AUTH (DEFAULT, MATCHES SCREENSHOT) */}
            {authMode === 'phone' && (
              <form onSubmit={handlePhoneSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    border: '1px solid #D1D5DB',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    backgroundColor: '#FFFFFF',
                    height: '44px',
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '0 12px',
                      height: '100%',
                      borderRight: '1px solid #E5E7EB',
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      color: '#1F2937',
                      backgroundColor: '#FAFAFA',
                      flexShrink: 0,
                    }}
                  >
                    <span role="img" aria-label="India">🇮🇳</span>
                    <span>+91</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    autoFocus
                    placeholder="Enter Mobile Number"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      if (needsProfile) setNeedsProfile(false);
                    }}
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      padding: '0 12px',
                      fontSize: '0.9rem',
                      color: '#1E1915',
                      backgroundColor: 'transparent',
                    }}
                  />
                </div>

                {needsProfile && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    <input
                      type="text"
                      required
                      placeholder="Your Full Name *"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid #D1D5DB',
                        fontSize: '0.86rem',
                      }}
                    />
                    <input
                      type="email"
                      placeholder="Email Address (Optional, for order & weekly updates)"
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid #D1D5DB',
                        fontSize: '0.86rem',
                      }}
                    />
                  </div>
                )}

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.78rem',
                    color: '#4B5563',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={notifyOffers}
                    onChange={(e) => setNotifyOffers(e.target.checked)}
                    style={{ accentColor: '#1E1915', width: '14px', height: '14px' }}
                  />
                  <span>Notify me with offers &amp; updates</span>
                </label>

                <button
                  type="submit"
                  disabled={isLoading}
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '8px',
                    backgroundColor: '#D18E2E',
                    color: '#FFFFFF',
                    fontSize: '0.92rem',
                    fontWeight: 600,
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s ease',
                  }}
                >
                  {isLoading ? 'Please wait...' : needsProfile ? 'Complete & Continue' : 'Submit'}
                </button>

                <p
                  style={{
                    fontSize: '0.7rem',
                    color: '#6B7280',
                    textAlign: 'center',
                    lineHeight: 1.45,
                    margin: '4px 0 0',
                  }}
                >
                  I accept that I have read &amp; understood your{' '}
                  <Link
                    href="/pages/privacy-policy"
                    onClick={closeAuthModal}
                    style={{ color: '#374151', textDecoration: 'underline' }}
                  >
                    Privacy Policy
                  </Link>{' '}
                  and{' '}
                  <Link
                    href="/pages/terms-and-conditions"
                    onClick={closeAuthModal}
                    style={{ color: '#374151', textDecoration: 'underline' }}
                  >
                    T&amp;Cs
                  </Link>
                  .
                </p>

                <div
                  style={{
                    borderTop: '1px solid #F3F4F6',
                    paddingTop: '10px',
                    marginTop: '2px',
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '14px',
                    fontSize: '0.76rem',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => switchMode('email-login')}
                    style={{ color: '#9D6616', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Sign in with Email
                  </button>
                  <span style={{ color: '#D1D5DB' }}>|</span>
                  <button
                    type="button"
                    onClick={() => switchMode('email-register')}
                    style={{ color: '#4B5563', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Register with Email
                  </button>
                </div>
              </form>
            )}

            {/* MODE 2: EMAIL LOGIN */}
            {authMode === 'email-login' && (
              <form onSubmit={handleEmailLogin} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', margin: 0, color: '#1E1915', fontWeight: 700 }}>
                    Sign In with Email
                  </h3>
                  <button
                    type="button"
                    onClick={() => switchMode('phone')}
                    style={{ fontSize: '0.75rem', color: '#9D6616', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <ArrowLeft size={12} /> Mobile
                  </button>
                </div>

                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.86rem' }}
                />
                <input
                  type="password"
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.86rem' }}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                  <button type="button" onClick={() => switchMode('forgot')} style={{ color: '#6B7280', textDecoration: 'underline' }}>
                    Forgot password?
                  </button>
                  <button type="button" onClick={() => switchMode('email-register')} style={{ color: '#9D6616', fontWeight: 600 }}>
                    Create account
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  style={{
                    width: '100%',
                    height: '40px',
                    borderRadius: '8px',
                    backgroundColor: '#D18E2E',
                    color: '#FFFFFF',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isLoading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {/* MODE 3: EMAIL REGISTER */}
            {authMode === 'email-register' && (
              <form onSubmit={handleEmailRegister} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', margin: 0, color: '#1E1915', fontWeight: 700 }}>
                    Create Account
                  </h3>
                  <button
                    type="button"
                    onClick={() => switchMode('phone')}
                    style={{ fontSize: '0.75rem', color: '#9D6616', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <ArrowLeft size={12} /> Mobile
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <input
                    type="text"
                    required
                    placeholder="First Name *"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.84rem' }}
                  />
                  <input
                    type="text"
                    placeholder="Last Name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.84rem' }}
                  />
                </div>

                <input
                  type="email"
                  required
                  placeholder="Email Address *"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.84rem' }}
                />

                <input
                  type="tel"
                  placeholder="Mobile Number (10 digits)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.84rem' }}
                />

                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password (min 6 chars) *"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.84rem' }}
                />

                <button
                  type="submit"
                  disabled={isLoading}
                  style={{
                    width: '100%',
                    height: '40px',
                    borderRadius: '8px',
                    backgroundColor: '#D18E2E',
                    color: '#FFFFFF',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isLoading ? 'Creating...' : 'Create Account'}
                </button>

                <div style={{ textAlign: 'center', fontSize: '0.75rem', color: '#6B7280' }}>
                  Already registered?{' '}
                  <button type="button" onClick={() => switchMode('email-login')} style={{ color: '#9D6616', fontWeight: 600 }}>
                    Sign in
                  </button>
                </div>
              </form>
            )}

            {/* MODE 4: FORGOT PASSWORD */}
            {authMode === 'forgot' && (
              <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.2rem', margin: 0, color: '#1E1915', fontWeight: 700 }}>
                    Reset Password
                  </h3>
                  <button
                    type="button"
                    onClick={() => switchMode('email-login')}
                    style={{ fontSize: '0.75rem', color: '#9D6616', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <ArrowLeft size={12} /> Back
                  </button>
                </div>

                <input
                  type="email"
                  required
                  placeholder="Registered Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={resetStep === 2}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.86rem' }}
                />

                {resetStep === 2 && (
                  <>
                    <input
                      type="text"
                      required
                      placeholder="6-Digit Verification Code"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.86rem' }}
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="New Password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.86rem' }}
                    />
                  </>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  style={{
                    width: '100%',
                    height: '40px',
                    borderRadius: '8px',
                    backgroundColor: '#D18E2E',
                    color: '#FFFFFF',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {isLoading ? 'Processing...' : resetStep === 1 ? 'Send Reset Code' : 'Update Password'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
