import React, { useState, useEffect } from 'react';
import { Tag, Plus, CheckCircle2, Gift, Percent, ToggleLeft, ToggleRight, Sparkles, Edit2, Save, X, Compass, MessageCircle, Trash2 } from 'lucide-react';
import { formatPrice, getAdminAuthHeaders } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import ImageUploadField from '@/components/admin/ImageUploadField';

export default function AdminPromotionsPage() {
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [permanentOffers, setPermanentOffers] = useState([]);
  const [ritualQuizEnabled, setRitualQuizEnabled] = useState(true);
  const [isTogglingQuiz, setIsTogglingQuiz] = useState(false);
  const [chatbotEnabled, setChatbotEnabled] = useState(true);
  const [isTogglingChatbot, setIsTogglingChatbot] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [editingOffer, setEditingOffer] = useState(null);
  const [isSavingOffer, setIsSavingOffer] = useState(false);
  const [automatedTiers, setAutomatedTiers] = useState([]);
  const [editingTier, setEditingTier] = useState(null);
  const [isSavingTier, setIsSavingTier] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [isSavingCoupon, setIsSavingCoupon] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { kind: 'coupon' | 'tier', item }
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
    loadAutomatedTiers();
    loadCatalogProducts();
    loadRitualQuizSetting();
  }, []);

  const loadAutomatedTiers = async () => {
    try {
      const res = await fetch('/api/admin/automated-tiers', {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setAutomatedTiers(data.tiers || []);
      }
    } catch (e) {
      console.log('Error loading automated tiers:', e);
    }
  };

  const handleToggleAutomatedTier = async (tier) => {
    try {
      const res = await fetch(`/api/admin/automated-tiers/${tier.id}/toggle`, {
        method: 'PATCH',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAutomatedTiers(data.tiers || []);
        showToast?.(
          `"${tier.title}" is now ${data.tier?.isEnabled ? 'ACTIVE on storefront' : 'DISABLED'}`,
          'success'
        );
      } else {
        showToast?.(data.detail || 'Could not toggle tier', 'error');
      }
    } catch {
      showToast?.('Failed to toggle automated tier', 'error');
    }
  };

  const handleSaveAutomatedTier = async (e) => {
    e.preventDefault();
    if (!editingTier) return;
    setIsSavingTier(true);
    try {
      const isNewTier = Boolean(editingTier._isNew);
      const payload = { ...editingTier };
      delete payload._isNew;
      const res = await fetch(
        isNewTier ? '/api/admin/automated-tiers' : `/api/admin/automated-tiers/${editingTier.id}`,
        {
          method: isNewTier ? 'POST' : 'PUT',
          headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setAutomatedTiers(data.tiers || []);
        showToast?.(`"${payload.title}" saved successfully!`, 'success');
        setEditingTier(null);
      } else {
        showToast?.(data.detail || 'Failed to save tier', 'error');
      }
    } catch {
      showToast?.('Network error saving tier', 'error');
    } finally {
      setIsSavingTier(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    const { kind, item } = deleteConfirm;
    try {
      if (kind === 'coupon') {
        const res = await fetch(`/api/admin/promotions/${encodeURIComponent(item.id || item.code)}`, {
          method: 'DELETE',
          headers: getAdminAuthHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          setCoupons((prev) => prev.filter((c) => c.id !== item.id));
          showToast?.(`Coupon "${item.code}" deleted`, 'success');
        } else {
          showToast?.(data.detail || 'Failed to delete coupon', 'error');
        }
      } else if (kind === 'tier') {
        const res = await fetch(`/api/admin/automated-tiers/${encodeURIComponent(item.id)}`, {
          method: 'DELETE',
          headers: getAdminAuthHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          setAutomatedTiers(data.tiers || []);
          showToast?.(`Tier "${item.title}" deleted`, 'success');
        } else {
          showToast?.(data.detail || 'Failed to delete tier', 'error');
        }
      }
    } catch {
      showToast?.('Network error while deleting', 'error');
    } finally {
      setDeleteConfirm(null);
    }
  };

  const loadRitualQuizSetting = async () => {
    try {
      const res = await fetch('/api/admin/settings', {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setRitualQuizEnabled(data?.ritualQuizEnabled !== false);
        setChatbotEnabled(data?.chatbotEnabled !== false);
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

  const handleToggleChatbot = async () => {
    const nextEnabled = !chatbotEnabled;
    setIsTogglingChatbot(true);
    try {
      const res = await fetch('/api/admin/settings/chatbot', {
        method: 'PATCH',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ chatbotEnabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setChatbotEnabled(data.chatbotEnabled !== false);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('vedapavitra:settings-updated', { detail: { chatbotEnabled: data.chatbotEnabled !== false } }));
        }
        showToast?.(
          `Sadhna AI Chatbot is now ${data.chatbotEnabled ? 'ACTIVE on storefront' : 'DISABLED'}`,
          'success'
        );
      } else {
        showToast?.(data.detail || 'Could not update Chatbot setting', 'error');
      }
    } catch {
      showToast?.('Failed to update Chatbot setting', 'error');
    } finally {
      setIsTogglingChatbot(false);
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
      const isNewOffer = Boolean(editingOffer._isNew);
      const payload = {
        ...editingOffer,
        bundlePrice: Number(editingOffer.bundlePrice) || 999,
        requiredCount: Math.max(1, Number(editingOffer.requiredCount) || 3),
        freeItems: editingOffer.allowFreeGifts
          ? (editingOffer.freeItems || []).slice(0, 2)
          : [],
      };
      delete payload._isNew;
      const res = await fetch(
        isNewOffer ? '/api/admin/permanent-offers' : `/api/admin/permanent-offers/${editingOffer.id}`,
        {
          method: isNewOffer ? 'POST' : 'PUT',
          headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        if (isNewOffer) {
          setPermanentOffers((prev) => [...prev, data.offer]);
        } else {
          setPermanentOffers((prev) =>
            prev.map((item) => (item.id === editingOffer.id ? data.offer : item))
          );
        }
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
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: couponId,
          updates: { isActive: !currentStatus },
        }),
      });

      if (res.ok) {
        setCoupons((prev) =>
          prev.map((c) => (c.id === couponId ? { ...c, isActive: !currentStatus } : c))
        );
        showToast?.(`Coupon ${!currentStatus ? 'activated' : 'disabled'}`, 'success');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast?.(data.detail || 'Could not update coupon status', 'error');
      }
    } catch (e) {
      showToast?.('Failed to toggle coupon', 'error');
    }
  };

  const handleSaveCouponEdit = async (e) => {
    e.preventDefault();
    if (!editingCoupon) return;
    setIsSavingCoupon(true);
    try {
      const res = await fetch(`/api/admin/promotions/${encodeURIComponent(editingCoupon.id)}`, {
        method: 'PUT',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          ...editingCoupon,
          value: Number(editingCoupon.value) || 0,
          minCartValue: Number(editingCoupon.minCartValue) || 0,
          maxDiscount: Number(editingCoupon.maxDiscount) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setCoupons((prev) => prev.map((c) => (c.id === editingCoupon.id ? data.coupon : c)));
        showToast?.(`Coupon "${data.coupon.code}" updated!`, 'success');
        setEditingCoupon(null);
      } else {
        showToast?.(data.detail || 'Failed to update coupon', 'error');
      }
    } catch {
      showToast?.('Network error updating coupon', 'error');
    } finally {
      setIsSavingCoupon(false);
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/promotions', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newCoupon),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || data.error || 'Failed to create coupon');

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
                Enable or disable any offer anytime. Paid combo items &amp; free gifts are enforced as one pure combo in Cart &amp; Checkout.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setEditingOffer({
                _isNew: true,
                title: 'Pick Any 3 Sacred Packs',
                subtitle: 'Choose 3 signature packs at a special combo price',
                barLabel: 'Any 3 packs ₹1,099',
                barSublabel: '+ pure combo offer',
                ctaText: 'Choose my 3',
                requiredCount: 3,
                bundlePrice: 1099,
                allowFreeGifts: false,
                isEnabled: true,
                freeItems: [],
              })
            }
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', padding: '8px 14px' }}
          >
            <Plus size={15} /> Add New Bundle Offer
          </button>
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

        {/* Feature Visibility Toggles: Ritual Finder Quiz + Sadhna AI Chatbot */}
        <div style={{ marginTop: '18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '14px' }}>
          <div
            style={{
              backgroundColor: '#FFF',
              border: ritualQuizEnabled ? '1.5px solid #C8822A' : '1px solid #E5E7EB',
              borderRadius: '14px',
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              opacity: ritualQuizEnabled ? 1 : 0.78,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '180px' }}>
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
                <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1rem', margin: 0, color: '#1C1917' }}>
                  3-Step Ritual Finder Quiz
                </h3>
                <p style={{ fontSize: '0.78rem', color: '#6B635B', margin: '2px 0 0' }}>
                  Sticky bar &amp; chat quiz prompt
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

          <div
            style={{
              backgroundColor: '#FFF',
              border: chatbotEnabled ? '1.5px solid #C8822A' : '1px solid #E5E7EB',
              borderRadius: '14px',
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              opacity: chatbotEnabled ? 1 : 0.78,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '180px' }}>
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
                <MessageCircle size={19} color="#C8822A" />
              </div>
              <div>
                <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1rem', margin: 0, color: '#1C1917' }}>
                  Sadhna AI Chatbot
                </h3>
                <p style={{ fontSize: '0.78rem', color: '#6B635B', margin: '2px 0 0' }}>
                  Floating storefront AI assistant
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isTogglingChatbot}
              onClick={handleToggleChatbot}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '999px',
                border: 'none',
                cursor: isTogglingChatbot ? 'wait' : 'pointer',
                fontSize: '0.8rem',
                fontWeight: 700,
                backgroundColor: chatbotEnabled ? '#DCFCE7' : '#F3F4F6',
                color: chatbotEnabled ? '#166534' : '#6B7280',
              }}
            >
              {chatbotEnabled ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
              {chatbotEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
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
                border: coupon.isActive ? '1px solid #EAE3D6' : '1px solid #E5E7EB',
                borderRadius: '12px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                opacity: coupon.isActive ? 1 : 0.72,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px' }}>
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
                    type="button"
                    onClick={() => handleToggleCoupon(coupon.id, coupon.isActive)}
                    style={{
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      backgroundColor: coupon.isActive ? '#DCFCE7' : '#F3F4F6',
                      color: coupon.isActive ? '#166534' : '#6B7280',
                    }}
                  >
                    {coupon.isActive ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                    {coupon.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>

                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1C1917', marginBottom: '4px' }}>
                  {(coupon.discountType || coupon.type || 'PERCENTAGE').toUpperCase() === 'PERCENTAGE'
                    ? `${coupon.value}% Off Cart Value`
                    : `₹${coupon.value} Flat Off`}
                </div>

                <p style={{ fontSize: '0.8rem', color: '#6B635B', margin: '0 0 12px', lineHeight: 1.5 }}>
                  {coupon.description || 'Promotional discount voucher'}
                </p>
              </div>

              <div>
                <div
                  style={{
                    paddingTop: '12px',
                    borderTop: '1px solid #F5F1EB',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.75rem',
                    color: '#78716C',
                    marginBottom: '12px',
                  }}
                >
                  <span>Min: {formatPrice(coupon.minCartValue || coupon.minOrderValue || 0)}</span>
                  {Number(coupon.maxDiscount) > 0 && <span>Max: {formatPrice(coupon.maxDiscount)}</span>}
                  <span>Used: {coupon.usageCount || 0} times</span>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingCoupon({
                        ...coupon,
                        discountType: (coupon.discountType || coupon.type || 'PERCENTAGE').toUpperCase(),
                        minCartValue: coupon.minCartValue ?? coupon.minOrderValue ?? 0,
                        maxDiscount: coupon.maxDiscount ?? 0,
                      })
                    }
                    className="btn btn-secondary"
                    style={{ flex: 1, padding: '6px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                  >
                    <Edit2 size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm({ kind: 'coupon', item: coupon })}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid #FECACA',
                      backgroundColor: '#FEF2F2',
                      color: '#B91C1C',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Automated Free Gift Tiers & Shipping Rules Section */}
      <div
        style={{
          backgroundColor: '#FFF',
          border: '1px solid #EAE3D6',
          borderRadius: '16px',
          padding: '28px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Gift size={22} color="#C8822A" />
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', color: '#1C1917', margin: 0 }}>
              Automated Free Gift Tiers ({automatedTiers.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={() =>
              setEditingTier({
                _isNew: true,
                tierType: 'FREE_GIFT',
                badgeLabel: 'Bonus Gift Tier',
                title: 'Complimentary Sacred Trial Pack',
                giftProductId: '',
                giftImageUrl: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=400&q=80',
                minSpend: 999,
                flatFee: 0,
                statusLabel: 'Auto-Injected',
                isEnabled: true,
              })
            }
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', padding: '7px 14px' }}
          >
            <Plus size={15} /> Add Automated Tier
          </button>
        </div>

        <p style={{ color: '#6B635B', fontSize: '0.875rem', marginBottom: '20px' }}>
          Edit thresholds, toggle rules on/off, or delete tiers. Active rewards are automatically enforced in Cart &amp; Checkout.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          {automatedTiers.map((tier) => (
            <div
              key={tier.id}
              style={{
                backgroundColor: '#FAF7F2',
                border: tier.isEnabled !== false ? '1.5px solid #DFC7A2' : '1px solid #E5E7EB',
                borderRadius: '12px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                opacity: tier.isEnabled !== false ? 1 : 0.72,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#C8822A', textTransform: 'uppercase' }}>
                    {tier.badgeLabel || (tier.tierType === 'FREE_SHIPPING' ? 'Free Shipping Rule' : 'Gift Tier')}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleToggleAutomatedTier(tier)}
                    style={{
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      backgroundColor: tier.isEnabled !== false ? '#DCFCE7' : '#F3F4F6',
                      color: tier.isEnabled !== false ? '#166534' : '#6B7280',
                    }}
                  >
                    {tier.isEnabled !== false ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                    {tier.isEnabled !== false ? (tier.statusLabel || 'Enabled') : 'Disabled'}
                  </button>
                </div>

                <div style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1C1917', marginBottom: '4px' }}>
                  {tier.title}
                </div>
                <div style={{ fontSize: '0.85rem', color: '#6B635B', marginBottom: '14px' }}>
                  Spend Threshold: <strong>{formatPrice(tier.minSpend || 0)}+</strong>
                  {tier.tierType === 'FREE_SHIPPING' && Number(tier.flatFee) > 0
                    ? ` (Otherwise ${formatPrice(tier.flatFee)} flat fee)`
                    : ''}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setEditingTier({ ...tier })}
                  className="btn btn-secondary"
                  style={{ flex: 1, padding: '6px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                >
                  <Edit2 size={13} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirm({ kind: 'tier', item: tier })}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid #FECACA',
                    backgroundColor: '#FEF2F2',
                    color: '#B91C1C',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit Coupon Modal */}
      {editingCoupon && (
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
            if (e.target === e.currentTarget) setEditingCoupon(null);
          }}
        >
          <div style={{ backgroundColor: '#FFF', borderRadius: '16px', width: '100%', maxWidth: '520px', padding: '26px', boxShadow: '0 24px 60px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.3rem', margin: 0, color: '#1C1917' }}>
                Edit Coupon: {editingCoupon.code}
              </h2>
              <button type="button" onClick={() => setEditingCoupon(null)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCouponEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Coupon Code</label>
                  <input
                    type="text"
                    required
                    value={editingCoupon.code || ''}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1', fontFamily: 'monospace', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Discount Type</label>
                  <select
                    value={editingCoupon.discountType || 'PERCENTAGE'}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, discountType: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1', backgroundColor: '#FFF' }}
                  >
                    <option value="PERCENTAGE">Percentage (%) Off</option>
                    <option value="FIXED_AMOUNT">Flat Amount (₹) Off</option>
                  </select>
                </div>
              </div>

              <div className="vp-admin-grid-3">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Discount Value</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editingCoupon.value ?? 0}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, value: Number(e.target.value) })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Min Cart (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingCoupon.minCartValue ?? 0}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, minCartValue: Number(e.target.value) })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Max Cap (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingCoupon.maxDiscount ?? 0}
                    onChange={(e) => setEditingCoupon({ ...editingCoupon, maxDiscount: Number(e.target.value) })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Description</label>
                <input
                  type="text"
                  value={editingCoupon.description || ''}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, description: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={editingCoupon.isActive !== false}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, isActive: e.target.checked })}
                  style={{ accentColor: '#C8822A' }}
                />
                Coupon is Active
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => setEditingCoupon(null)} className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={isSavingCoupon} className="btn btn-primary" style={{ fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Save size={15} /> {isSavingCoupon ? 'Saving...' : 'Save Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Add Automated Tier Modal */}
      {editingTier && (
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
            if (e.target === e.currentTarget) setEditingTier(null);
          }}
        >
          <div style={{ backgroundColor: '#FFF', borderRadius: '16px', width: '100%', maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto', padding: '26px', boxShadow: '0 24px 60px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.3rem', margin: 0, color: '#1C1917' }}>
                {editingTier._isNew ? 'Add Automated Reward Tier' : `Edit Tier: ${editingTier.badgeLabel || editingTier.title}`}
              </h2>
              <button type="button" onClick={() => setEditingTier(null)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveAutomatedTier} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Tier Type</label>
                  <select
                    value={editingTier.tierType || 'FREE_GIFT'}
                    onChange={(e) => setEditingTier({ ...editingTier, tierType: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1', backgroundColor: '#FFF' }}
                  >
                    <option value="FREE_GIFT">Automated Free Gift Tier</option>
                    <option value="FREE_SHIPPING">Free Shipping Threshold Rule</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Badge Label</label>
                  <input
                    type="text"
                    required
                    value={editingTier.badgeLabel || ''}
                    onChange={(e) => setEditingTier({ ...editingTier, badgeLabel: e.target.value })}
                    placeholder="e.g. Tier 1 Gift"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Title / Reward Name</label>
                <input
                  type="text"
                  required
                  value={editingTier.title || ''}
                  onChange={(e) => setEditingTier({ ...editingTier, title: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                />
              </div>

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Min Spend Threshold (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editingTier.minSpend ?? 499}
                    onChange={(e) => setEditingTier({ ...editingTier, minSpend: Number(e.target.value) })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                  />
                </div>
                {editingTier.tierType === 'FREE_SHIPPING' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Flat Fee Below Threshold (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingTier.flatFee ?? 50}
                      onChange={(e) => setEditingTier({ ...editingTier, flatFee: Number(e.target.value) })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                    />
                  </div>
                ) : (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Status Tag</label>
                    <input
                      type="text"
                      value={editingTier.statusLabel || 'Auto-Injected'}
                      onChange={(e) => setEditingTier({ ...editingTier, statusLabel: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1' }}
                    />
                  </div>
                )}
              </div>

              {editingTier.tierType !== 'FREE_SHIPPING' && (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Link Catalog Gift Product (Optional)</label>
                    <select
                      value={editingTier.giftProductId || ''}
                      onChange={(e) => {
                        const chosen = catalogProducts.find((p) => p.id === e.target.value);
                        setEditingTier({
                          ...editingTier,
                          giftProductId: e.target.value,
                          title: chosen ? chosen.title : editingTier.title,
                          giftImageUrl: chosen?.images?.[0]?.url || editingTier.giftImageUrl,
                        });
                      }}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6D3D1', backgroundColor: '#FFF' }}
                    >
                      <option value="">-- Custom Gift / Keep Existing --</option>
                      {catalogProducts.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </div>

                  <ImageUploadField
                    label="Reward Gift Image"
                    recommendedWidth={400}
                    recommendedHeight={400}
                    aspectRatioText="1:1 Square"
                    responsiveSpecs={{
                      desktop: '56×56 px checkout + 64×64 drawer',
                      tablet: '56×56 px drawer & summary',
                      mobile: '46×46 px compact cart row',
                    }}
                    value={editingTier.giftImageUrl || ''}
                    onChange={(url) => setEditingTier({ ...editingTier, giftImageUrl: url })}
                    previewHeight={80}
                  />
                </>
              )}

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={editingTier.isEnabled !== false}
                  onChange={(e) => setEditingTier({ ...editingTier, isEnabled: e.target.checked })}
                  style={{ accentColor: '#C8822A' }}
                />
                Enable this tier on Storefront
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => setEditingTier(null)} className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={isSavingTier} className="btn btn-primary" style={{ fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Save size={15} /> {isSavingTier ? 'Saving...' : 'Save Tier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1040,
            backgroundColor: 'rgba(28, 25, 23, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteConfirm(null);
          }}
        >
          <div style={{ backgroundColor: '#FFF', borderRadius: '16px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 24px 60px rgba(0,0,0,0.28)' }}>
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', color: '#1C1917', margin: '0 0 8px' }}>
              Confirm Deletion
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#6B635B', margin: '0 0 20px', lineHeight: 1.5 }}>
              Remove {deleteConfirm.kind === 'coupon' ? `coupon "${deleteConfirm.item.code}"` : `automated tier "${deleteConfirm.item.title}"`} permanently?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => setDeleteConfirm(null)} className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                style={{
                  padding: '9px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#B91C1C',
                  color: '#FFF',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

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
                            responsiveSpecs={{
                              desktop: '76×92 px offer shelf slot',
                              tablet: '72×86 px offer shelf slot',
                              mobile: '62×82 px offer shelf slot',
                            }}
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
