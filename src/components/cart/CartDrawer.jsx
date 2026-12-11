import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Link from '@/components/common/Link';
import { X, Trash2, ArrowRight, CheckCircle2, Tag, ShoppingBag, Gift, Plus } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { formatPrice } from '@/lib/utils';
import { db } from '@/lib/db';

export default function CartDrawer() {
  const navigate = useNavigate();
  const {
    cart,
    totals,
    itemCount,
    isDrawerOpen,
    closeDrawer,
    addToCart,
    updateQuantity,
    removeItem,
    applyCoupon,
    removeCoupon,
  } = useCart();
  const { openAuthModal } = useAuth();

  const [couponCode, setCouponCode] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [upsellProducts, setUpsellProducts] = useState([]);

  useEffect(() => {
    if (!isDrawerOpen || upsellProducts.length > 0) return;
    fetch('/api/products?limit=12')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = data?.products || db.getProducts({ limit: 12 })?.products || [];
        setUpsellProducts(list);
      })
      .catch(() => {
        const list = db.getProducts({ limit: 12 })?.products || [];
        setUpsellProducts(list);
      });
  }, [isDrawerOpen, upsellProducts.length]);

  const handleProceedToCheckout = async (e) => {
    e.preventDefault();
    closeDrawer();
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('vedapavitra_token') : null;
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          navigate('/checkout');
          return;
        }
      }
    } catch (err) {}
    openAuthModal({ mode: 'phone', redirectTo: '/checkout' });
  };

  if (!isDrawerOpen) return null;

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setIsApplyingCoupon(true);
    await applyCoupon(couponCode.trim());
    setIsApplyingCoupon(false);
    setCouponCode('');
  };

  const freeShipThreshold = Number(totals?.freeShippingThreshold || 0);
  const freeGiftThreshold = Number(totals?.freeGiftThreshold || 0);
  const hasShippingRule = totals?.hasShippingRule !== false && freeShipThreshold > 0;
  const hasGiftRule = totals?.hasGiftRule === true && freeGiftThreshold > 0;

  const freeShippingPct = hasShippingRule
    ? Math.min(100, Math.round(((freeShipThreshold - (totals?.amountNeededForFreeShipping || 0)) / freeShipThreshold) * 100))
    : 100;
  const amountNeededForGift = hasGiftRule
    ? Math.max(0, Number(totals?.amountNeededForGift ?? (freeGiftThreshold - (totals?.subtotal || 0))))
    : 0;
  const overallProgressPct = hasGiftRule
    ? Math.min(100, Math.round(((totals?.subtotal || 0) / freeGiftThreshold) * 100))
    : freeShippingPct;

  const cartProductIds = new Set((cart?.items || []).map((i) => i.productId || i.product?.id));
  const recommendedUpsells = upsellProducts
    .filter((p) => !cartProductIds.has(p.id) && p.variants?.[0]?.id)
    .slice(0, 3);

  return (
    <div className="cart-drawer-overlay" onClick={closeDrawer}>
      <div className="cart-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {/* Header */}
        <div className="cart-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShoppingBag size={20} color="#C8822A" />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 600 }}>Your Sacred Cart</h3>
            <span style={{ fontSize: '0.8125rem', color: '#6B635B' }}>({itemCount} items)</span>
          </div>
          <button onClick={closeDrawer} style={{ color: '#6B635B', padding: '4px' }} aria-label="Close cart">
            <X size={20} />
          </button>
        </div>

        {/* Dual-Tier Free Shipping + Free Sacred Gift Milestone Meter */}
        {(hasShippingRule || hasGiftRule) && (
          <div style={{ padding: '14px 24px', backgroundColor: '#FAF8F5', borderBottom: '1px solid var(--border-color)' }}>
            <div className="free-shipping-bar">
              {hasShippingRule && totals.amountNeededForFreeShipping > 0 ? (
                <p>
                  Add <strong>{formatPrice(totals.amountNeededForFreeShipping)}</strong> more to unlock{' '}
                  <strong>FREE Pan-India Delivery!</strong>
                </p>
              ) : hasGiftRule && amountNeededForGift > 0 ? (
                <p style={{ color: '#9B3828', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Gift size={15} /> {hasShippingRule ? 'Free Delivery Unlocked! ' : ''}Add <strong>{formatPrice(amountNeededForGift)}</strong> for <strong>{totals.freeGiftTitle || 'Free Sacred Gift'}</strong>
                </p>
              ) : (
                <p style={{ color: '#1E5E3A', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={16} />
                  {hasShippingRule && hasGiftRule
                    ? 'Free Delivery & Complimentary Sacred Gift Unlocked!'
                    : hasGiftRule
                    ? `${totals.freeGiftTitle || 'Complimentary Sacred Gift'} Unlocked!`
                    : 'Free Pan-India Delivery Unlocked!'}
                </p>
              )}
              <div className="progress-track" style={{ position: 'relative' }}>
                <div
                  className="progress-fill"
                  style={{ width: `${hasShippingRule && totals.amountNeededForFreeShipping > 0 ? freeShippingPct : overallProgressPct}%` }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#78716C', marginTop: '5px' }}>
                {hasShippingRule && <span>Free Shipping ({formatPrice(freeShipThreshold)})</span>}
                {hasGiftRule && <span>Free Gift ({formatPrice(freeGiftThreshold)})</span>}
              </div>
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="cart-drawer-body">
          {!cart || cart.items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: '#6B635B' }}>
              <ShoppingBag size={48} color="#D4C5B3" style={{ margin: '0 auto 16px' }} />
              <h4 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#1C1917', marginBottom: '8px' }}>
                Your cart is empty
              </h4>
              <p style={{ fontSize: '0.875rem', marginBottom: '24px' }}>
                Explore our sacred collection of bambooless incense and havan cups.
              </p>
              <Link href="/collections" onClick={closeDrawer} className="btn-primary">
                Shop Best Sellers
              </Link>
            </div>
          ) : (
            cart.items.map((item) => {
              const displayTitle = item.product?.title || item.title || 'Sacred Product';
              const displayVariant = item.variant?.title || item.variantTitle || 'Standard Pack';
              const displayPrice = Number(item.variant?.price ?? item.price ?? 0);
              const displayImg =
                item.product?.images?.[0]?.url ||
                item.variant?.image ||
                item.image ||
                'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=200&q=80';
              return (
                <div key={item.id} className="cart-item-row">
                  <img
                    src={displayImg}
                    alt={displayTitle}
                    className="cart-item-img"
                  />

                  <div className="cart-item-info">
                    <div>
                      <h4 className="cart-item-title">{displayTitle}</h4>
                      <p className="cart-item-variant">
                        {displayVariant}
                        {item.isSubscription && (
                          <span
                            style={{
                              marginLeft: '6px',
                              backgroundColor: '#ECFDF5',
                              color: '#047857',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '0.67rem',
                            }}
                          >
                            REFILL 15% OFF
                          </span>
                        )}
                        {item.isPureCombo && (
                          <span
                            style={{
                              marginLeft: '6px',
                              backgroundColor: '#FAF0E4',
                              color: '#9D6616',
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '0.67rem',
                            }}
                          >
                            PURE COMBO
                          </span>
                        )}
                        {item.isGiftItem && (
                          <span
                            style={{
                              marginLeft: '6px',
                              backgroundColor: '#EAF4EE',
                              color: '#1E5E3A',
                              fontWeight: 600,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '0.6875rem',
                            }}
                          >
                            FREE GIFT
                          </span>
                        )}
                      </p>
                      {item.isPureCombo && (
                        <div style={{ marginTop: '6px', padding: '6px 8px', borderRadius: '8px', backgroundColor: '#FAF7F2', border: '1px solid #EAE0D0', fontSize: '0.72rem', color: '#44403C' }}>
                          {(item.comboItems || []).map((sub, idx) => (
                            <div key={`${sub.productId}-${idx}`} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              • {sub.title} <span style={{ color: '#78716C' }}>({sub.variantTitle})</span>
                            </div>
                          ))}
                          {(item.freeGifts || []).map((fg, gIdx) => (
                            <div key={`${fg.id}-${gIdx}`} style={{ color: '#1E5E3A', fontWeight: 600, marginTop: '2px' }}>
                              + {fg.title} • FREE
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '8px' }}>
                      {item.isGiftItem ? (
                        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#1E5E3A' }}>
                          FREE
                        </span>
                      ) : item.isBundleItem && !item.isPureCombo ? (
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#A3681C', backgroundColor: '#FDF6EC', padding: '2px 8px', borderRadius: '999px' }}>
                          Bundle Qty: {item.quantity || 1}
                        </span>
                      ) : (
                        <div className="cart-stepper">
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            aria-label="Decrease quantity"
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.9375rem' }}>
                          {item.isGiftItem ? '₹0' : formatPrice(displayPrice * (item.quantity || 1))}
                        </span>

                        {!item.isGiftItem && (
                          <button
                            onClick={() => removeItem(item.id)}
                            style={{ color: '#9CA3AF', padding: '4px' }}
                            aria-label="Remove item"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Last-Minute Ritual Add-Ons Upsell Shelf */}
          {cart && cart.items.length > 0 && recommendedUpsells.length > 0 && (
            <div style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px dashed #DFD4C4' }}>
              <p style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#78716C', marginBottom: '10px' }}>
                Pair With Your Pooja Ritual
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recommendedUpsells.map((up) => {
                  const v = up.variants?.[0];
                  return (
                    <div
                      key={up.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        backgroundColor: '#FAF8F5',
                        border: '1px solid #EAE1D3',
                      }}
                    >
                      <img
                        src={up.images?.[0]?.url}
                        alt={up.title}
                        style={{ width: '42px', height: '42px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Link
                          href={`/products/${up.slug}`}
                          onClick={closeDrawer}
                          style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {up.title}
                        </Link>
                        <span style={{ fontSize: '0.75rem', color: '#C8822A', fontWeight: 600 }}>
                          {formatPrice(v?.price)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(up.id, v.id, 1)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '999px',
                          backgroundColor: '#FFF',
                          border: '1px solid #C8822A',
                          color: '#C8822A',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          flexShrink: 0,
                        }}
                      >
                        <Plus size={12} /> Add
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer & Totals */}
        {cart && cart.items.length > 0 && (
          <div className="cart-drawer-footer">
            {/* Coupon Application Box */}
            <div style={{ marginBottom: '16px' }}>
              {cart.appliedCoupon ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    backgroundColor: '#EAF4EE',
                    borderRadius: '6px',
                    border: '1px solid #C2E2CD',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#1E5E3A', fontSize: '0.875rem', fontWeight: 600 }}>
                    <Tag size={16} /> Code {cart.appliedCoupon} Active
                  </div>
                  <button
                    onClick={removeCoupon}
                    style={{ fontSize: '0.75rem', color: '#991B1B', fontWeight: 600 }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Coupon (e.g. VEDIC10)"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      backgroundColor: '#FFF',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isApplyingCoupon}
                    className="btn-secondary"
                    style={{ padding: '8px 14px', fontSize: '0.8125rem' }}
                  >
                    Apply
                  </button>
                </form>
              )}
            </div>

            {/* Calculations Breakdown */}
            <div className="summary-row">
              <span style={{ color: '#6B635B' }}>Subtotal</span>
              <span style={{ fontWeight: 500 }}>{formatPrice(totals.subtotal)}</span>
            </div>

            {totals.discountTotal > 0 && (
              <div className="summary-row" style={{ color: '#1E5E3A' }}>
                <span>Coupon Savings</span>
                <span style={{ fontWeight: 600 }}>-{formatPrice(totals.discountTotal)}</span>
              </div>
            )}

            <div className="summary-row">
              <span style={{ color: '#6B635B' }}>Shipping</span>
              <span style={{ fontWeight: 500 }}>
                {totals.shippingTotal === 0 ? 'FREE' : formatPrice(totals.shippingTotal)}
              </span>
            </div>

            <div className="summary-row total">
              <span>Estimated Total</span>
              <span style={{ color: '#C8822A' }}>{formatPrice(totals.grandTotal)}</span>
            </div>

            <p style={{ fontSize: '0.75rem', color: '#948A7F', marginBottom: '16px' }}>
              All taxes included. Secure payment via Razorpay / UPI / Cards.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                onClick={handleProceedToCheckout}
                className="btn-primary btn-full"
                style={{ fontSize: '1rem', padding: '14px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                Proceed to Checkout <ArrowRight size={18} />
              </button>

              <Link
                href="/cart"
                onClick={closeDrawer}
                style={{ textAlign: 'center', fontSize: '0.875rem', color: '#6B635B', textDecoration: 'underline' }}
              >
                View Full Cart
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
