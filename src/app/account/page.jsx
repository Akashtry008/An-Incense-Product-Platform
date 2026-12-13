import React, { useEffect, useState } from 'react';
import Link from '@/components/common/Link';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  Heart,
  MapPin,
  User,
  LogOut,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Edit3,
  Save,
  ShoppingBag,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useWishlist } from '@/context/WishlistContext';
import { useAuth } from '@/context/AuthContext';
import {
  INDIAN_STATES,
  normalizeIndianPhone,
  validateIndianPincode,
  verifyIndianPincodeLive,
  validateShippingAddress,
} from '@/lib/validation';

export default function AccountDashboardPage() {
  const navigate = useNavigate();
  const { showToast, showAlert } = useToast();
  const { wishlistIds } = useWishlist();
  const { user: authUser, openAuthModal, logout } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [activities, setActivities] = useState([]);

  // Address edit state
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState({
    fullName: '',
    phone: '',
    streetLine1: '',
    streetLine2: '',
    city: '',
    state: 'Uttar Pradesh',
    postalCode: '',
  });
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressErrors, setAddressErrors] = useState({});
  const [pinLookup, setPinLookup] = useState({ status: 'idle', message: '', pin: '' });

  // Authenticate user on mount
  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('vedapavitra_token') : null;
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch('/api/auth/me', { headers });
        if (!res.ok) {
          if (isMounted) openAuthModal({ mode: 'phone', redirectTo: '/account' });
          return;
        }
        const data = await res.json();
        if (data.user && isMounted) {
          setUser(data.user);
          setOrders(data.user.orders || []);
          setActivities(data.user.activities || []);
          if (data.user.shippingAddress) {
            setAddressForm(data.user.shippingAddress);
          }
          try {
            const subRes = await fetch('/api/subscriptions', { headers });
            if (subRes.ok) {
              const subData = await subRes.json();
              if (subData.success) setSubscriptions(subData.subscriptions || []);
            }
          } catch {}
        } else if (isMounted) {
          openAuthModal({ mode: 'phone', redirectTo: '/account' });
        }
      } catch (err) {
        if (isMounted) openAuthModal({ mode: 'phone', redirectTo: '/account' });
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    checkAuth();
    return () => {
      isMounted = false;
    };
  }, [authUser, openAuthModal]);

  const handleUpdateSubscription = async (subId, patch) => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('vedapavitra_token') : null;
      const res = await fetch(`/api/subscriptions/${subId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSubscriptions((prev) => prev.map((s) => (s.id === subId ? data.subscription : s)));
        showToast('Refill subscription updated!', 'success');
      } else {
        showToast(data.detail || 'Could not update subscription', 'error');
      }
    } catch {
      showToast('Failed to update subscription', 'error');
    }
  };

  const handleSignOut = () => {
    showAlert({
      title: 'Sign Out Confirmation',
      message: 'Are you sure you wish to log out from your devotee account?',
      type: 'warning',
      confirmText: 'Sign Out',
      cancelText: 'Stay Logged In',
      onConfirm: async () => {
        await logout();
        showToast('You have been safely signed out.', 'info');
        navigate('/');
      },
    });
  };

  const handleAddressPinChange = async (rawVal) => {
    const pin = String(rawVal || '').replace(/\D/g, '').slice(0, 6);
    setAddressForm((prev) => ({ ...prev, postalCode: pin }));
    setAddressErrors((prev) => ({ ...prev, postalCode: '' }));

    if (pin.length < 6) {
      setPinLookup({ status: 'idle', message: '', pin });
      return;
    }

    const prefixCheck = validateIndianPincode(pin);
    if (!prefixCheck.valid) {
      setPinLookup({ status: 'invalid', message: prefixCheck.error, pin });
      setAddressErrors((prev) => ({ ...prev, postalCode: prefixCheck.error }));
      return;
    }

    setPinLookup({ status: 'checking', message: 'Verifying PIN code...', pin });
    const live = await verifyIndianPincodeLive(pin);
    if (!live.valid) {
      setPinLookup({ status: 'invalid', message: live.error, pin });
      setAddressErrors((prev) => ({ ...prev, postalCode: live.error }));
      return;
    }

    setPinLookup({
      status: live.status,
      pin,
      message: live.area
        ? `Verified: ${live.area}, ${live.city}, ${live.state}`
        : `Valid region: ${live.city || live.suggestedCity}, ${live.state || live.suggestedState}`,
    });
    setAddressForm((prev) => ({
      ...prev,
      city: live.city || live.suggestedCity || prev.city,
      state: live.state || live.suggestedState || prev.state,
    }));
    setAddressErrors((prev) => ({ ...prev, postalCode: '', city: '', state: '' }));
  };

  const handleAddressSave = async (e) => {
    e.preventDefault();
    const check = validateShippingAddress(addressForm, { livePinStatus: pinLookup });
    if (!check.valid) {
      setAddressErrors(check.errors);
      const firstErr = Object.values(check.errors)[0];
      showToast(firstErr || 'Please correct highlighted address fields.', 'error');
      return;
    }
    setAddressErrors({});
    setIsSavingAddress(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('vedapavitra_token') : null;
      const res = await fetch('/api/account/address', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(check.cleaned),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUser((prev) => ({ ...prev, shippingAddress: data.shippingAddress }));
        setAddressForm(data.shippingAddress);
        setIsEditingAddress(false);
        showToast('Your sacred delivery address has been saved.', 'success');
      } else {
        showToast(data.detail || 'Could not update address', 'error');
      }
    } catch (err) {
      showToast('Network error while saving address', 'error');
    } finally {
      setIsSavingAddress(false);
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: '96px 0', textAlign: 'center', backgroundColor: '#FAF7F2', minHeight: '60vh' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', color: '#C8822A', fontSize: '1rem', fontWeight: 600 }}>
          <Loader2 className="animate-spin" size={20} /> Verifying Devotee Session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ padding: '72px 20px', textAlign: 'center', minHeight: '60vh', backgroundColor: '#FBF9F5' }}>
        <div style={{ maxWidth: '460px', margin: '0 auto', backgroundColor: '#FFF', border: '1px solid #EAE0D0', borderRadius: '16px', padding: '36px 28px' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.75rem', margin: '0 0 8px', color: '#1E1915' }}>
            Sign In to View Your Account
          </h2>
          <p style={{ color: '#6E655E', fontSize: '0.9rem', marginBottom: '22px' }}>
            Access your orders, saved addresses, and wishlist directly on the storefront.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal({ mode: 'phone', redirectTo: '/account' })}
            className="btn-primary"
            style={{ padding: '11px 28px' }}
          >
            Sign In / Register
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '36px 0 80px', backgroundColor: '#FAF7F2' }}>
      <div className="container" style={{ maxWidth: '1020px' }}>
        {/* Breadcrumb */}
        <div style={{ fontSize: '0.8125rem', color: '#6B635B', marginBottom: '20px' }}>
          <Link href="/" style={{ color: '#1C1917' }}>Home</Link> &gt; <span>My Devotee Account</span>
        </div>

        {/* Header Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '36px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#C8822A', fontWeight: 600 }}>
              Sacred Devotee Portal
            </span>
            <h1 className="heading-display" style={{ fontSize: '2.4rem', margin: '2px 0 0', color: '#1C1917' }}>
              Welcome, {user.firstName} {user.lastName}
            </h1>
            <p style={{ color: '#6B635B', fontSize: '0.92rem', margin: '4px 0 0' }}>
              {user.email} {user.phone && `• +91 ${user.phone}`}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {(user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') && (
              <Link
                href="/admin"
                className="btn btn-primary"
                style={{ padding: '8px 18px', fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <ShieldCheck size={15} /> Open Admin Console <ArrowRight size={14} />
              </Link>
            )}
            <button
              onClick={handleSignOut}
              className="btn btn-secondary"
              style={{ padding: '8px 18px', fontSize: '0.8125rem', display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <LogOut size={15} /> Sign Out
            </button>
          </div>
        </div>

        {/* Dashboard Navigation Cards */}
        <div className="grid-3" style={{ marginBottom: '40px' }}>
          <Link
            href="/account/orders"
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '12px',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-card-classic)',
              textDecoration: 'none',
              transition: 'all 0.25s ease',
            }}
          >
            <div style={{ width: '42px', height: '42px', borderRadius: '8px', backgroundColor: '#FDF6EC', color: '#C8822A', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
              <Package size={22} />
            </div>
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.2rem', marginBottom: '4px', color: '#1C1917' }}>
              Orders & Tracking
            </h3>
            <p style={{ color: '#6B635B', fontSize: '0.85rem', flex: 1, margin: '0 0 16px' }}>
              {orders.length} sacred orders placed with VedaPavitra
            </p>
            <span style={{ color: '#C8822A', fontWeight: 600, fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              View Orders <ArrowRight size={14} />
            </span>
          </Link>

          <Link
            href="/account/wishlist"
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '12px',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-card-classic)',
              textDecoration: 'none',
              transition: 'all 0.25s ease',
            }}
          >
            <div style={{ width: '42px', height: '42px', borderRadius: '8px', backgroundColor: '#FDF6EC', color: '#C8822A', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
              <Heart size={22} />
            </div>
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.2rem', marginBottom: '4px', color: '#1C1917' }}>
              Saved Offerings
            </h3>
            <p style={{ color: '#6B635B', fontSize: '0.85rem', flex: 1, margin: '0 0 16px' }}>
              {wishlistIds?.length || 0} cherished items saved in your wishlist
            </p>
            <span style={{ color: '#C8822A', fontWeight: 600, fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              View Wishlist <ArrowRight size={14} />
            </span>
          </Link>

          <div
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '12px',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-card-classic)',
            }}
          >
            <div style={{ width: '42px', height: '42px', borderRadius: '8px', backgroundColor: '#FDF6EC', color: '#C8822A', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
              <ShieldCheck size={22} />
            </div>
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.2rem', marginBottom: '4px', color: '#1C1917' }}>
              Gandhashastra Purity
            </h3>
            <p style={{ color: '#6B635B', fontSize: '0.85rem', flex: 1, margin: '0 0 16px' }}>
              100% Bambooless & Charcoal-Free Vedic formulation certified
            </p>
            <span style={{ color: '#1E5E3A', fontWeight: 600, fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <CheckCircle2 size={14} /> Verified Devotee
            </span>
          </div>
        </div>

        {/* Two-Column Grid: Delivery Address & Recent Orders */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '28px', marginBottom: '40px' }}>
          
          {/* SHIPPING ADDRESS CARD */}
          <div
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '14px',
              padding: '28px',
              boxShadow: 'var(--shadow-card-classic)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={20} color="#C8822A" />
                <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', margin: 0, color: '#1C1917' }}>
                  Delivery Address
                </h2>
              </div>
              {!isEditingAddress ? (
                <button
                  onClick={() => setIsEditingAddress(true)}
                  className="btn btn-secondary"
                  style={{ padding: '6px 14px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Edit3 size={13} /> Change Address
                </button>
              ) : (
                <button
                  onClick={() => setIsEditingAddress(false)}
                  style={{ background: 'none', border: 'none', color: '#8C827A', fontSize: '0.78rem', cursor: 'pointer' }}
                >
                  Cancel
                </button>
              )}
            </div>

            {!isEditingAddress ? (
              <div>
                {user.shippingAddress?.streetLine1 || user.shippingAddress?.city ? (
                  <div style={{ color: '#44403C', fontSize: '0.9rem', lineHeight: 1.6 }}>
                    <p style={{ fontWeight: 600, color: '#1C1917', margin: '0 0 4px' }}>
                      {user.shippingAddress.fullName || `${user.firstName} ${user.lastName}`}
                    </p>
                    <p style={{ margin: 0 }}>{user.shippingAddress.streetLine1}</p>
                    {user.shippingAddress.streetLine2 && <p style={{ margin: 0 }}>{user.shippingAddress.streetLine2}</p>}
                    <p style={{ margin: 0 }}>
                      {user.shippingAddress.city}, {user.shippingAddress.state} - {user.shippingAddress.postalCode}
                    </p>
                    {user.shippingAddress.phone && (
                      <p style={{ margin: '6px 0 0', color: '#6B635B' }}>
                        Phone: +91 {user.shippingAddress.phone}
                      </p>
                    )}
                  </div>
                ) : (
                  <div style={{ padding: '20px', backgroundColor: '#FDF8F0', borderRadius: '8px', border: '1px dashed #E8D5BF', textAlign: 'center' }}>
                    <p style={{ color: '#8A6D47', fontSize: '0.85rem', margin: '0 0 10px' }}>
                      No shipping address saved yet. Save your sacred delivery address for faster checkout.
                    </p>
                    <button
                      onClick={() => setIsEditingAddress(true)}
                      className="btn btn-primary"
                      style={{ padding: '7px 16px', fontSize: '0.8rem' }}
                    >
                      + Add Delivery Address
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Address Edit Form */
              <form onSubmit={handleAddressSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Full Recipient Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={addressForm.fullName || ''}
                    onChange={(e) => {
                      setAddressForm({ ...addressForm, fullName: e.target.value });
                      setAddressErrors((prev) => ({ ...prev, fullName: '' }));
                    }}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: addressErrors.fullName ? '1.5px solid #DC2626' : '1px solid #D6CEBE', fontSize: '0.85rem' }}
                  />
                  {addressErrors.fullName && <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: '#DC2626' }}>{addressErrors.fullName}</p>}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                      Contact Phone (10-digit) *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={addressForm.phone || ''}
                      onChange={(e) => {
                        const digits = normalizeIndianPhone(e.target.value);
                        setAddressForm({ ...addressForm, phone: digits });
                        setAddressErrors((prev) => ({ ...prev, phone: '' }));
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: addressErrors.phone ? '1.5px solid #DC2626' : '1px solid #D6CEBE', fontSize: '0.85rem' }}
                    />
                    {addressErrors.phone && <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: '#DC2626' }}>{addressErrors.phone}</p>}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                      PIN Code (6-digit) *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={addressForm.postalCode || ''}
                      onChange={(e) => handleAddressPinChange(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: addressErrors.postalCode ? '1.5px solid #DC2626' : '1px solid #D6CEBE', fontSize: '0.85rem' }}
                    />
                    {addressErrors.postalCode ? (
                      <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: '#DC2626' }}>{addressErrors.postalCode}</p>
                    ) : pinLookup.message ? (
                      <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: pinLookup.status === 'checking' ? '#92400E' : '#166534' }}>
                        {pinLookup.status === 'verified' ? '✓ ' : ''}{pinLookup.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    House / Building / Apartment *
                  </label>
                  <input
                    type="text"
                    required
                    value={addressForm.streetLine1 || ''}
                    onChange={(e) => {
                      setAddressForm({ ...addressForm, streetLine1: e.target.value });
                      setAddressErrors((prev) => ({ ...prev, streetLine1: '' }));
                    }}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: addressErrors.streetLine1 ? '1.5px solid #DC2626' : '1px solid #D6CEBE', fontSize: '0.85rem' }}
                  />
                  {addressErrors.streetLine1 && <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: '#DC2626' }}>{addressErrors.streetLine1}</p>}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Street / Sector / Landmark
                  </label>
                  <input
                    type="text"
                    value={addressForm.streetLine2 || ''}
                    onChange={(e) => setAddressForm({ ...addressForm, streetLine2: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6CEBE', fontSize: '0.85rem' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={addressForm.city || ''}
                      onChange={(e) => {
                        setAddressForm({ ...addressForm, city: e.target.value });
                        setAddressErrors((prev) => ({ ...prev, city: '' }));
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: addressErrors.city ? '1.5px solid #DC2626' : '1px solid #D6CEBE', fontSize: '0.85rem' }}
                    />
                    {addressErrors.city && <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: '#DC2626' }}>{addressErrors.city}</p>}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                      State *
                    </label>
                    <select
                      required
                      value={addressForm.state || 'Uttar Pradesh'}
                      onChange={(e) => {
                        const nextState = e.target.value;
                        setAddressForm({ ...addressForm, state: nextState });
                        if (addressForm.postalCode?.length === 6) {
                          const pinRes = validateIndianPincode(addressForm.postalCode, nextState);
                          setAddressErrors((prev) => ({ ...prev, state: '', postalCode: pinRes.valid ? '' : pinRes.error }));
                        } else {
                          setAddressErrors((prev) => ({ ...prev, state: '' }));
                        }
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: addressErrors.state ? '1.5px solid #DC2626' : '1px solid #D6CEBE', fontSize: '0.85rem', backgroundColor: '#FFF' }}
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    {addressErrors.state && <p style={{ margin: '4px 0 0', fontSize: '0.73rem', color: '#DC2626' }}>{addressErrors.state}</p>}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSavingAddress}
                  className="btn btn-primary"
                  style={{ marginTop: '8px', padding: '10px 0', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <Save size={15} /> {isSavingAddress ? 'Saving...' : 'Save Shipping Address'}
                </button>
              </form>
            )}
          </div>

          {/* RECENT ORDERS OVERVIEW CARD */}
          <div
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '14px',
              padding: '28px',
              boxShadow: 'var(--shadow-card-classic)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShoppingBag size={20} color="#C8822A" />
                <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', margin: 0, color: '#1C1917' }}>
                  Recent Orders
                </h2>
              </div>
              <Link href="/account/orders" style={{ fontSize: '0.8rem', color: '#C8822A', fontWeight: 600 }}>
                View All
              </Link>
            </div>

            {orders.length === 0 ? (
              <div style={{ padding: '24px 0', textAlign: 'center' }}>
                <p style={{ color: '#6B635B', fontSize: '0.88rem', margin: '0 0 14px' }}>
                  You have not placed any orders yet. Discover our sacred bambooless agarbatti and havan cups.
                </p>
                <Link href="/collections" className="btn btn-primary" style={{ padding: '8px 20px', fontSize: '0.82rem' }}>
                  Explore Sacred Catalog
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {orders.slice(0, 3).map((ord) => (
                  <div
                    key={ord.id || ord.orderNumber}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '8px',
                      backgroundColor: '#FAF7F2',
                      border: '1px solid #EAE3D6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1C1917' }}>
                        {ord.orderNumber}
                      </span>
                      <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: '#78716C' }}>
                        {ord.items?.length || 1} items • ₹{ord.total}
                      </p>
                    </div>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: ord.fulfillmentStatus === 'DELIVERED' ? '#DCFCE7' : '#FEF3C7',
                        color: ord.fulfillmentStatus === 'DELIVERED' ? '#166534' : '#B45309',
                      }}
                    >
                      {ord.fulfillmentStatus || 'PROCESSING'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* My Sacred Refill Subscriptions (Subscribe & Save 15%) */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '14px',
            padding: '24px 28px',
            marginBottom: '24px',
            boxShadow: 'var(--shadow-card-classic)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <RefreshCw size={18} color="#1E5E3A" />
              <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.15rem', margin: 0, color: '#1C1917' }}>
                My Sacred Refill Subscriptions (Save 15%)
              </h3>
            </div>
            <Link href="/collections" style={{ fontSize: '0.8rem', color: '#C8822A', fontWeight: 600 }}>
              Add New Refill Pack
            </Link>
          </div>

          {subscriptions.length === 0 ? (
            <p style={{ color: '#6B635B', fontSize: '0.86rem', margin: 0 }}>
              No active auto-refill plans yet. Choose <strong>Subscribe &amp; Save 15%</strong> on any product page for effortless monthly pooja refills!
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))', gap: '12px' }}>
              {subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  style={{
                    backgroundColor: '#FAF7F2',
                    border: '1px solid #E5DCCB',
                    borderRadius: '10px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {sub.image && (
                      <img src={sub.image} alt={sub.title} style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover' }} />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1C1917' }}>{sub.title}</div>
                      <div style={{ fontSize: '0.76rem', color: '#6B635B' }}>
                        Every {sub.cadenceDays} days • ₹{sub.price} (15% Off)
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '999px',
                        backgroundColor: sub.status === 'ACTIVE' ? '#DCFCE7' : sub.status === 'PAUSED' ? '#FEF3C7' : '#FEE2E2',
                        color: sub.status === 'ACTIVE' ? '#166534' : sub.status === 'PAUSED' ? '#92400E' : '#991B1B',
                      }}
                    >
                      {sub.status}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', paddingTop: '8px', borderTop: '1px dashed #DFD4C4' }}>
                    <select
                      value={sub.cadenceDays}
                      disabled={sub.status === 'CANCELLED'}
                      onChange={(e) => handleUpdateSubscription(sub.id, { cadenceDays: Number(e.target.value) })}
                      style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #D6CEBE', fontSize: '0.75rem', backgroundColor: '#FFF' }}
                    >
                      <option value={15}>Every 15 Days</option>
                      <option value={30}>Every 30 Days</option>
                      <option value={60}>Every 60 Days</option>
                    </select>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {sub.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateSubscription(sub.id, { status: 'PAUSED' })}
                          className="btn btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                        >
                          Pause
                        </button>
                      )}
                      {sub.status === 'PAUSED' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateSubscription(sub.id, { status: 'ACTIVE' })}
                          className="btn btn-primary"
                          style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                        >
                          Resume
                        </button>
                      )}
                      {sub.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateSubscription(sub.id, { status: 'CANCELLED' })}
                          style={{ padding: '4px 10px', fontSize: '0.74rem', borderRadius: '6px', border: '1px solid #FCA5A5', backgroundColor: '#FEF2F2', color: '#DC2626', cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Devotee Platform Activity Log */}
        {activities.length > 0 && (
          <div
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '14px',
              padding: '24px 28px',
              boxShadow: 'var(--shadow-card-classic)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <Clock size={18} color="#C8822A" />
              <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.15rem', margin: 0, color: '#1C1917' }}>
                Account Activity & Security Audit
              </h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {activities.slice(0, 5).map((act, i) => (
                <div
                  key={act.id || i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.8rem',
                    color: '#57534E',
                    padding: '6px 0',
                    borderBottom: i < 4 ? '1px solid #F5F1E8' : 'none',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ color: '#C8822A' }}>•</span> {act.description || act.action}
                  </span>
                  <span style={{ color: '#A8A29E', fontSize: '0.75rem' }}>
                    {new Date(act.timestamp).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
