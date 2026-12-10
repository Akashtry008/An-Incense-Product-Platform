import React, { useState, useEffect } from 'react';
import { Tag, Plus, CheckCircle2, Gift, Percent, ToggleLeft, ToggleRight, Sparkles, Edit2, Save, X, Compass } from 'lucide-react';
import { formatPrice, getAdminAuthHeaders } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import ImageUploadField from '@/components/admin/ImageUploadField';

export default function AdminPromotionsPage() {
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [permanentOffers, setPermanentOffers] = useState([]);
  const [ritualQuizEnabled, setRitualQuizEnabled] = useState(true);
  const [isTogglingQuiz, setIsTogglingQuiz] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [editingOffer, setEditingOffer] = useState(null);
  const [isSavingOffer, setIsSavingOffer] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discountType: 'PERCENTAGE',
    value: 15,
    minCartValue: 499,
    maxDiscount: 200,
    description: '',
  });

  useEffect(() => {
    loadCoupons();
    loadPermanentOffers();
    loadCatalogProducts();
    loadRitualQuizSetting();
  }, []);

  const loadRitualQuizSetting = async () => {
    try {
      const res = await fetch('/api/admin/settings', {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setRitualQuizEnabled(data?.ritualQuizEnabled !== false);
      }
    } catch {}
  };

  const handleToggleRitualQuiz = async () => {
    const nextEnabled = !ritualQuizEnabled;
    setIsTogglingQuiz(true);
    try {
      const res = await fetch('/api/admin/settings/ritual-quiz', {
        method: 'PATCH',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ritualQuizEnabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setRitualQuizEnabled(data.ritualQuizEnabled !== false);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('vedapavitra:settings-updated', { detail: { ritualQuizEnabled: data.ritualQuizEnabled !== false } }));
        }
        showToast?.(
          `Ritual Finder Quiz is now ${data.ritualQuizEnabled ? 'ACTIVE on storefront' : 'DISABLED'}`,
          'success'
        );
      } else {
        showToast?.(data.detail || 'Could not update Ritual Quiz setting', 'error');
      }
    } catch {
      showToast?.('Failed to update Ritual Quiz setting', 'error');
    } finally {
      setIsTogglingQuiz(false);
    }
  };

  const loadPermanentOffers = async () => {
    try {
      const res = await fetch('/api/admin/permanent-offers', {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setPermanentOffers(data.offers || []);
      }
    } catch (e) {
      console.log('Error loading permanent offers:', e);
    }
  };

  const loadCatalogProducts = async () => {
    try {
      const res = await fetch('/api/admin/products?limit=200');
      if (res.ok) {
        const data = await res.json();
        setCatalogProducts(data.products || []);
      }
    } catch {}
  };

  const handleTogglePermanentOffer = async (offer) => {
    try {
      const res = await fetch(`/api/admin/permanent-offers/${offer.id}/toggle`, {
        method: 'PATCH',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isEnabled: !offer.isEnabled }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPermanentOffers((prev) =>
          prev.map((item) => (item.id === offer.id ? data.offer : item))
        );
        showToast?.(
          `"${offer.title}" is now ${data.offer.isEnabled ? 'ACTIVE on storefront' : 'DISABLED'}`,
          'success'
        );
      } else {
        showToast?.(data.detail || 'Could not toggle offer', 'error');
      }
    } catch {
      showToast?.('Failed to toggle permanent offer', 'error');
    }
  };

  const handleSavePermanentOffer = async (e) => {
    e.preventDefault();
    if (!editingOffer) return;
    setIsSavingOffer(true);
    try {
      const payload = {
        ...editingOffer,
        bundlePrice: Number(editingOffer.bundlePrice) || 999,
        requiredCount: Math.max(1, Number(editingOffer.requiredCount) || 3),
        freeItems: editingOffer.allowFreeGifts
          ? (editingOffer.freeItems || []).slice(0, 2)
          : [],
      };
      const res = await fetch(`/api/admin/permanent-offers/${editingOffer.id}`, {
        method: 'PUT',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPermanentOffers((prev) =>
          prev.map((item) => (item.id === editingOffer.id ? data.offer : item))
        );
        showToast?.(`"${editingOffer.title}" saved successfully!`, 'success');
        setEditingOffer(null);
      } else {
        showToast?.(data.detail || 'Failed to update permanent offer', 'error');
      }
    } catch {
      showToast?.('Network error saving offer', 'error');
    } finally {
      setIsSavingOffer(false);
    }
  };

  const loadCoupons = async () => {
    try {
      const res = await fetch('/api/admin/promotions/list');
      if (res.ok) {
        const data = await res.json();
        setCoupons(data.coupons || []);
      }
    } catch (e) {
      console.log('Error loading coupons:', e);
    }
  };

  const handleToggleCoupon = async (couponId, currentStatus) => {
    try {
      const res = await fetch('/api/admin/promotions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: couponId,
          updates: { isActive: !currentStatus },
        }),
      });

      if (res.ok) {
        setCoupons((prev) =>
          prev.map((c) => (c.id === couponId ? { ...c, isActive: !currentStatus } : c))
        );
        showToast?.('Coupon status updated', 'success');
      }
    } catch (e) {
      showToast?.('Failed to toggle coupon', 'error');
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/promotions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCoupon),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create coupon');

      showToast?.(`Coupon ${newCoupon.code.toUpperCase()} created successfully!`, 'success');
      setCoupons((prev) => [data.coupon, ...prev]);
      setIsCreating(false);
      setNewCoupon({
        code: '',
        discountType: 'PERCENTAGE',
        value: 15,
        minCartValue: 499,
        maxDiscount: 200,
        description: '',
      });
    } catch (err) {
      showToast?.(err.message || 'Error creating coupon', 'error');
    }
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 className="heading-display" style={{ fontSize: '2rem', margin: '0 0 6px', color: '#1C1917' }}>
            Promotions, Coupons & Tiered Gifts
          </h1>
          <p style={{ color: '#6B635B', fontSize: '0.9rem', margin: 0 }}>
            Configure checkout discount codes and manage automated free gift threshold rules.
          </p>
        </div>

        <button
          onClick={() => setIsCreating(!isCreating)}
          className="btn btn-primary"
          style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Plus size={16} /> {isCreating ? 'Cancel' : 'Create New Coupon'}
        </button>
      </div>

      {/* Permanent Bundle Offers Dashboard */}
      <div
        style={{
          backgroundColor: '#FFFDF9',
          border: '1.5px solid #E4D5BE',
          borderRadius: '16px',
          padding: '24px',
          marginBottom: '32px',
          boxShadow: '0 4px 16px rgba(28, 25, 23, 0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={22} color="#C8822A" />
            <div>
              <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', color: '#1C1917', margin: 0 }}>
                Permanent Bundle Offers (Product &amp; Collection Sticky Bar)
              </h2>
              <p style={{ fontSize: '0.82rem', color: '#6B635B', margin: '2px 0 0' }}>
                Enable or disable either offer anytime and customize free bonus items for the 3-for-₹1,099 builder.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '18px' }}>
          {permanentOffers.map((offer) => (
            <div
              key={offer.id}
              style={{
                backgroundColor: '#FFF',
                border: offer.isEnabled ? '1.5px solid #C8822A' : '1px solid #E5E7EB',
                borderRadius: '14px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                opacity: offer.isEnabled ? 1 : 0.78,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: '999px',
                      backgroundColor: '#FAF0E4',
                      color: '#9D6616',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {offer.requiredCount} ITEMS • {formatPrice(offer.bundlePrice)}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleTogglePermanentOffer(offer)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      backgroundColor: offer.isEnabled ? '#DCFCE7' : '#F3F4F6',
                      color: offer.isEnabled ? '#166534' : '#6B7280',
                    }}
                  >
                    {offer.isEnabled ? <ToggleRight size={17} /> : <ToggleLeft size={17} />}
                    {offer.isEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.15rem', margin: '0 0 4px', color: '#1C1917' }}>
                  {offer.title}
                </h3>
                <p style={{ fontSize: '0.82rem', color: '#6B635B', margin: '0 0 12px' }}>
                  {offer.barLabel || offer.barText} — {offer.barSublabel || offer.barSubtext}
                </p>

                {offer.allowFreeGifts ? (
                  <div style={{ backgroundColor: '#FAF7F2', border: '1px solid #EAE3D6', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px' }}>
                    <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#9D6616', marginBottom: '8px', textTransform: 'uppercase' }}>
                      Included 2 Free Bonus Items
                    </span>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      {(offer.freeItems || []).map((gift, gIdx) => (
                        <div key={gift.id || gIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#FFF', padding: '6px 8px', borderRadius: '8px', border: '1px solid #EAE3D6' }}>
                          {gift.imageUrl && (
                            <img src={gift.imageUrl} alt={gift.title} style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover' }} />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {gift.title}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#78716C' }}>{gift.subtitle || 'Free Gift'}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.78rem', color: '#78716C', backgroundColor: '#F9FAFB', padding: '8px 12px', borderRadius: '8px', marginBottom: '12px' }}>
                    Flat Bundle Pricing — No free bonus items included in this offer.
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEditingOffer(JSON.parse(JSON.stringify(offer)))}
                className="btn btn-secondary"
                style={{ width: '100%', padding: '8px 12px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Edit2 size={14} /> {offer.allowFreeGifts ? 'Customize Offer & 2 Free Items' : 'Customize Offer Settings'}
              </button>
            </div>
          ))}
        </div>

        {/* Ritual Finder Quiz Toggle Control */}
        <div
          style={{
            marginTop: '18px',
            backgroundColor: '#FFF',
            border: ritualQuizEnabled ? '1.5px solid #C8822A' : '1px solid #E5E7EB',
            borderRadius: '14px',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            flexWrap: 'wrap',
            opacity: ritualQuizEnabled ? 1 : 0.78,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: '#FAF0E4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Compass size={19} color="#C8822A" />
            </div>
            <div>
              <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.05rem', margin: 0, color: '#1C1917' }}>
                3-Step Ritual Finder Quiz
              </h3>
              <p style={{ fontSize: '0.8rem', color: '#6B635B', margin: '2px 0 0' }}>
                Show or hide the interactive Ritual Finder Quiz button in the bottom sticky offer bar and Sadhna AI Assistant.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isTogglingQuiz}
            onClick={handleToggleRitualQuiz}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '999px',
              border: 'none',
              cursor: isTogglingQuiz ? 'wait' : 'pointer',
              fontSize: '0.8rem',
              fontWeight: 700,
              backgroundColor: ritualQuizEnabled ? '#DCFCE7' : '#F3F4F6',
              color: ritualQuizEnabled ? '#166534' : '#6B7280',
            }}
          >
            {ritualQuizEnabled ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
            {ritualQuizEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>
      </div>

      {/* Create Coupon Drawer / Card */}
      {isCreating && (
        <div
          style={{
            backgroundColor: '#FFF',
            border: '2px solid #C8822A',
            borderRadius: '14px',
            padding: '24px',
            marginBottom: '32px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
          }}
        >
          <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', color: '#1C1917', marginBottom: '16px' }}>
            New Promotional Coupon
          </h2>
          <form onSubmit={handleCreateCoupon} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                  Coupon Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. DIWALI25"
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D6D3D1',
                    fontSize: '0.875rem',
                    fontFamily: 'monospace',
                    fontWeight: 700,
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                  Discount Type
                </label>
                <select
                  value={newCoupon.discountType}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D6D3D1',
                    fontSize: '0.875rem',
                    backgroundColor: '#FFF',
                  }}
                >
                  <option value="PERCENTAGE">Percentage (%) Off</option>
                  <option value="FIXED_AMOUNT">Flat Amount (₹) Off</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                  Discount Value *
                </label>
                <input
                  type="number"
                  required
                  value={newCoupon.value}
                  onChange={(e) => setNewCoupon({ ...newCoupon, value: Number(e.target.value) })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D6D3D1',
                    fontSize: '0.875rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                  Min Cart Value (₹)
                </label>
                <input
                  type="number"
                  value={newCoupon.minCartValue}
                  onChange={(e) => setNewCoupon({ ...newCoupon, minCartValue: Number(e.target.value) })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D6D3D1',
                    fontSize: '0.875rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                  Max Cap Discount (₹)
                </label>
                <input
                  type="number"
                  value={newCoupon.maxDiscount}
                  onChange={(e) => setNewCoupon({ ...newCoupon, maxDiscount: Number(e.target.value) })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D6D3D1',
                    fontSize: '0.875rem',
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                Description / Purpose
              </label>
              <input
                type="text"
                placeholder="e.g. Special festival coupon for Instagram community"
                value={newCoupon.description}
                onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #D6D3D1',
                  fontSize: '0.875rem',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
              <button type="submit" className="btn btn-primary" style={{ fontSize: '0.85rem' }}>
                Save & Activate Coupon
              </button>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="btn btn-secondary"
                style={{ fontSize: '0.85rem' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Active Coupons Grid */}
      <div style={{ marginBottom: '40px' }}>
        <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.4rem', color: '#1C1917', marginBottom: '16px' }}>
          Discount Coupons ({coupons.length})
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '20px' }}>
          {coupons.map((coupon) => (
            <div
              key={coupon.id}
              style={{
                backgroundColor: '#FFF',
                border: '1px solid #EAE3D6',
                borderRadius: '12px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span
                    style={{
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      fontSize: '1.15rem',
                      color: '#C8822A',
                      backgroundColor: '#FAF0E4',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      letterSpacing: '0.05em',
                    }}
                  >
                    {coupon.code}
                  </span>
                  <button
                    onClick={() => handleToggleCoupon(coupon.id, coupon.isActive)}
                    style={{
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      padding: '4px 8px',
                      borderRadius: '12px',
                      backgroundColor: coupon.isActive ? '#DCFCE7' : '#F5F5F4',
                      color: coupon.isActive ? '#166534' : '#78716C',
                    }}
                  >
                    {coupon.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>

                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1C1917', marginBottom: '4px' }}>
                  {coupon.discountType === 'PERCENTAGE'
                    ? `${coupon.value}% Off Cart Value`
                    : `₹${coupon.value} Flat Off`}
                </div>

                <p style={{ fontSize: '0.8rem', color: '#6B635B', margin: '0 0 12px', lineHeight: 1.5 }}>
                  {coupon.description || 'Promotional discount voucher'}
                </p>
              </div>

              <div
                style={{
                  paddingTop: '12px',
                  borderTop: '1px solid #F5F1EB',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.75rem',
                  color: '#78716C',
                }}
              >
                <span>Min: {formatPrice(coupon.minCartValue || 0)}</span>
                {coupon.maxDiscount && <span>Max: {formatPrice(coupon.maxDiscount)}</span>}
                <span>Used: {coupon.usageCount || 0} times</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Automatic Free Gift Rules Section */}
      <div
        style={{
          backgroundColor: '#FFF',
          border: '1px solid #EAE3D6',
          borderRadius: '16px',
          padding: '28px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
          <Gift size={22} color="#C8822A" />
          <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', color: '#1C1917', margin: 0 }}>
            Automated Free Gift Tiers
          </h2>
        </div>
        <p style={{ color: '#6B635B', fontSize: '0.875rem', marginBottom: '20px' }}>
          These sacred gift rewards are automatically calculated and added to the customer cart by our server engine when the order subtotal reaches the tier threshold.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          <div
            style={{
              backgroundColor: '#FAF7F2',
              border: '1px solid #EAE3D6',
              borderRadius: '10px',
              padding: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#C8822A', textTransform: 'uppercase' }}>
                Tier 1 Gift
              </span>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#166534', backgroundColor: '#DCFCE7', padding: '2px 8px', borderRadius: '10px' }}>
                Auto-Injected
              </span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1C1917', marginBottom: '4px' }}>
              Royal Mysore Sandalwood Discovery Trial Pack
            </div>
            <div style={{ fontSize: '0.85rem', color: '#6B635B' }}>
              Spend Threshold: <strong>₹599+</strong>
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#FAF7F2',
              border: '1px solid #EAE3D6',
              borderRadius: '10px',
              padding: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#C8822A', textTransform: 'uppercase' }}>
                Free Shipping Rule
              </span>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#166534', backgroundColor: '#DCFCE7', padding: '2px 8px', borderRadius: '10px' }}>
                Pan-India
              </span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1C1917', marginBottom: '4px' }}>
              100% Free Express Delivery
            </div>
            <div style={{ fontSize: '0.85rem', color: '#6B635B' }}>
              Spend Threshold: <strong>₹499+</strong> (Otherwise ₹50 flat fee)
            </div>
          </div>
        </div>
      </div>

      {/* Edit Permanent Offer Modal */}
      {editingOffer && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1030,
            backgroundColor: 'rgba(28, 25, 23, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingOffer(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '660px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '26px',
              boxShadow: '0 24px 60px rgba(0,0,0,0.28)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', margin: 0, color: '#1C1917' }}>
                Edit Permanent Offer: {editingOffer.title}
              </h2>
              <button type="button" onClick={() => setEditingOffer(null)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSavePermanentOffer} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Modal Headline
                  </label>
                  <input
                    type="text"
                    required
                    value={editingOffer.title}
                    onChange={(e) => setEditingOffer({ ...editingOffer, title: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Modal Subtitle
                  </label>
                  <input
                    type="text"
                    value={editingOffer.subtitle || ''}
                    onChange={(e) => setEditingOffer({ ...editingOffer, subtitle: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  />
                </div>
              </div>

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Bottom Bar Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editingOffer.barLabel || editingOffer.barText || ''}
                    onChange={(e) => setEditingOffer({ ...editingOffer, barLabel: e.target.value, barText: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Bottom Bar Subtitle
                  </label>
                  <input
                    type="text"
                    value={editingOffer.barSublabel || editingOffer.barSubtext || ''}
                    onChange={(e) => setEditingOffer({ ...editingOffer, barSublabel: e.target.value, barSubtext: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  />
                </div>
              </div>

              <div className="vp-admin-grid-3">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Offer Price (₹)
                  </label>
                  <input
                    type="number"
                    min="99"
                    required
                    value={editingOffer.bundlePrice}
                    onChange={(e) => setEditingOffer({ ...editingOffer, bundlePrice: Number(e.target.value) })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Required Packs
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="10"
                    required
                    value={editingOffer.requiredCount}
                    onChange={(e) => setEditingOffer({ ...editingOffer, requiredCount: Number(e.target.value) })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    CTA Button Label
                  </label>
                  <input
                    type="text"
                    value={editingOffer.ctaText || 'Choose my 3'}
                    onChange={(e) => setEditingOffer({ ...editingOffer, ctaText: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  />
                </div>
              </div>

              {editingOffer.allowFreeGifts && (
                <div style={{ backgroundColor: '#FAF7F2', border: '1px solid #EAE3D6', borderRadius: '12px', padding: '16px' }}>
                  <h3 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#1C1917', margin: '0 0 12px' }}>
                    Configure the 2 Free Bonus Items (Always Free with This Offer)
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {[0, 1].map((giftIdx) => {
                      const gift = (editingOffer.freeItems || [])[giftIdx] || {
                        id: `free-${giftIdx + 1}`,
                        title: '',
                        subtitle: '',
                        imageUrl: '',
                        badgeText: 'FREE',
                      };
                      const updateGift = (patch) => {
                        const nextList = [...(editingOffer.freeItems || [])];
                        nextList[giftIdx] = { ...gift, ...patch };
                        setEditingOffer({ ...editingOffer, freeItems: nextList });
                      };

                      return (
                        <div key={giftIdx} style={{ backgroundColor: '#FFF', border: '1px solid #E5DCCB', borderRadius: '10px', padding: '14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#C8822A' }}>
                              FREE GIFT #{giftIdx + 1}
                            </span>
                            {catalogProducts.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  const picked = catalogProducts.find((p) => p.id === e.target.value);
                                  if (picked) {
                                    updateGift({
                                      productId: picked.id,
                                      title: picked.title,
                                      subtitle: picked.subtitle || 'Free Gift',
                                      imageUrl: picked.images?.[0]?.url || gift.imageUrl,
                                    });
                                  }
                                }}
                                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.75rem' }}
                              >
                                <option value="">Quick-pick from Catalog Products...</option>
                                {catalogProducts.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.title}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="vp-admin-grid-2" style={{ marginBottom: '10px' }}>
                            <input
                              type="text"
                              required
                              placeholder="Gift Title (e.g. 100 ml Chandan Attar)"
                              value={gift.title}
                              onChange={(e) => updateGift({ title: e.target.value })}
                              style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.82rem' }}
                            />
                            <input
                              type="text"
                              placeholder="Subtitle / Quantity (e.g. Complimentary)"
                              value={gift.subtitle || ''}
                              onChange={(e) => updateGift({ subtitle: e.target.value })}
                              style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.82rem' }}
                            />
                          </div>

                          <ImageUploadField
                            label={`Free Gift #${giftIdx + 1} Image`}
                            recommendedWidth={400}
                            recommendedHeight={400}
                            aspectRatioText="1:1 Square"
                            value={gift.imageUrl || ''}
                            onChange={(url) => updateGift({ imageUrl: url })}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button type="button" onClick={() => setEditingOffer(null)} className="btn btn-secondary" style={{ fontSize: '0.84rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={isSavingOffer} className="btn btn-primary" style={{ fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Save size={15} /> {isSavingOffer ? 'Saving...' : 'Save Permanent Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
