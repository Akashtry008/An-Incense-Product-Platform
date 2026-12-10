import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, X, Check, Gift, ShoppingBag, Plus, Compass } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { formatPrice } from '@/lib/utils';
import RitualFinderModal from './RitualFinderModal';

function getOfferBarTitle(offer) {
  return offer?.barLabel || offer?.barText || offer?.title || `Any ${offer?.requiredCount || 3} packs ${formatPrice(offer?.bundlePrice || 1099)}`;
}

function getOfferBarSubtitle(offer) {
  const explicit = offer?.barSublabel || offer?.barSubtext;
  if (explicit) return explicit;
  if (offer?.allowFreeGifts && Array.isArray(offer.freeItems) && offer.freeItems.length > 0) {
    return '+ ' + offer.freeItems.map((g) => g.title).filter(Boolean).join(' + ');
  }
  return `Pick any ${offer?.requiredCount || 3} products flat ${formatPrice(offer?.bundlePrice || 999)}`;
}

export default function PermanentBundleBarModal({ categorySlug = '', extraBottomOffset = 0 }) {
  const { addPermanentOfferBundle, isLoading: cartLoading } = useCart();
  const { showToast } = useToast();

  const [offers, setOffers] = useState([]);
  const [products, setProducts] = useState([]);
  const [activeOffer, setActiveOffer] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const [isBarMinimized, setIsBarMinimized] = useState(false);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [ritualQuizEnabled, setRitualQuizEnabled] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/permanent-offers').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/products?limit=80').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/settings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([offerData, prodData, settingsData]) => {
      if (cancelled) return;
      if (offerData?.success && Array.isArray(offerData.offers)) {
        setOffers(offerData.offers);
      }
      if (prodData?.products) {
        setProducts(prodData.products);
      }
      if (settingsData && typeof settingsData.ritualQuizEnabled === 'boolean') {
        setRitualQuizEnabled(settingsData.ritualQuizEnabled);
        if (!settingsData.ritualQuizEnabled) setIsQuizOpen(false);
      }
    });
    const onSettingsUpdated = (e) => {
      if (typeof e?.detail?.ritualQuizEnabled === 'boolean') {
        setRitualQuizEnabled(e.detail.ritualQuizEnabled);
        if (!e.detail.ritualQuizEnabled) setIsQuizOpen(false);
      }
    };
    window.addEventListener('vedapavitra:settings-updated', onSettingsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('vedapavitra:settings-updated', onSettingsUpdated);
    };
  }, []);

  useEffect(() => {
    if (!activeOffer) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setActiveOffer(null);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [activeOffer]);

  const pickerProducts = useMemo(() => {
    if (!activeOffer || !products.length) return products;
    const allowedCats = activeOffer.allowedCategorySlugs || activeOffer.eligibleCategoryIds || [];
    if (allowedCats.length > 0) {
      const catMatches = products.filter(
        (p) =>
          allowedCats.includes(p.category) ||
          (Array.isArray(p.categoryIds) && p.categoryIds.some((c) => allowedCats.includes(c))) ||
          (categorySlug && p.category === categorySlug && allowedCats.includes(categorySlug))
      );
      if (catMatches.length >= (activeOffer.requiredCount || 3)) {
        return catMatches;
      }
    }
    return products;
  }, [activeOffer, products, categorySlug]);

  if (!offers || offers.length === 0) return null;

  const openOfferBuilder = (offer) => {
    setActiveOffer(offer);
    setSelectedItems([]);
  };

  const switchOfferTab = (offer) => {
    setActiveOffer(offer);
    setSelectedItems((prev) => prev.slice(0, offer.requiredCount || 3));
  };

  const requiredCount = activeOffer?.requiredCount || 3;
  const remainingCount = Math.max(0, requiredCount - selectedItems.length);
  const isComplete = selectedItems.length === requiredCount;

  const handleSelectProduct = (prod) => {
    if (!activeOffer) return;
    const defaultVar = prod.variants?.find((v) => v.isDefault) || prod.variants?.[0];
    if (!defaultVar || (defaultVar.stockQuantity !== undefined && defaultVar.stockQuantity <= 0)) {
      showToast?.('This pack is currently out of stock', 'info');
      return;
    }
    setSelectedItems((prev) => {
      if (prev.length >= requiredCount) {
        const next = [...prev];
        next[requiredCount - 1] = {
          uid: `${prod.id}-${Date.now()}`,
          product: prod,
          variant: defaultVar,
        };
        return next;
      }
      return [
        ...prev,
        {
          uid: `${prod.id}-${Date.now()}-${prev.length}`,
          product: prod,
          variant: defaultVar,
        },
      ];
    });
  };

  const handleRemoveSlot = (slotIdx) => {
    setSelectedItems((prev) => prev.filter((_, idx) => idx !== slotIdx));
  };

  const handleConfirmBundle = async () => {
    if (!activeOffer || !isComplete) return;
    const payloadItems = selectedItems.map((s) => ({
      productId: s.product.id,
      variantId: s.variant.id,
    }));
    const result = await addPermanentOfferBundle(activeOffer.id, payloadItems);
    if (result?.success) {
      showToast?.(result.message || `${activeOffer.title} added to cart!`, 'success');
      setActiveOffer(null);
      setSelectedItems([]);
    } else {
      showToast?.(result?.message || 'Could not add bundle to cart', 'error');
    }
  };

  const countPickedForProduct = (productId) =>
    selectedItems.filter((s) => s.product.id === productId).length;

  return (
    <>
      {/* Bottom Permanent Offer Dock */}
      {isBarMinimized ? (
        <div
          style={{
            position: 'fixed',
            bottom: `${16 + extraBottomOffset}px`,
            left: '16px',
            zIndex: 82,
          }}
        >
          <button
            type="button"
            onClick={() => setIsBarMinimized(false)}
            className="vp-offer-bar-animate"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 16px',
              borderRadius: '999px',
              backgroundColor: '#3E2716',
              color: '#FDF6EC',
              border: '1px solid rgba(212, 165, 89, 0.55)',
              boxShadow: '0 8px 24px rgba(28, 25, 23, 0.28)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Sparkles size={15} color="#E6B86A" />
            <span>Bundle Offers ({offers.length})</span>
          </button>
        </div>
      ) : (
        <div
          className="vp-offer-bar-animate vp-bundle-bar"
          style={{
            position: 'fixed',
            bottom: `${extraBottomOffset}px`,
            left: 0,
            right: 0,
            zIndex: 82,
            backgroundColor: '#F6EDE0',
            borderTop: '1.5px solid #C89B5B',
            boxShadow: '0 -8px 28px rgba(28, 25, 23, 0.14)',
          }}
        >
          <div className="container vp-bundle-bar-inner">
            {offers.map((offer, idx) => (
              <div
                key={offer.id}
                className={`vp-bundle-offer-row ${idx > 0 ? 'vp-bundle-offer-divider' : ''}`}
              >
                <div className="vp-bundle-offer-copy">
                  <div className="vp-bundle-offer-title">{getOfferBarTitle(offer)}</div>
                  <div className="vp-bundle-offer-sub">{getOfferBarSubtitle(offer)}</div>
                </div>

                <button
                  type="button"
                  onClick={() => openOfferBuilder(offer)}
                  className="vp-bundle-offer-cta"
                  style={{
                    backgroundColor: idx === 0 ? '#8C5B1A' : '#1E5E3A',
                  }}
                >
                  {offer.ctaText || `Choose my ${offer.requiredCount || 3}`}
                </button>
              </div>
            ))}

            {ritualQuizEnabled && (
              <button
                type="button"
                onClick={() => setIsQuizOpen(true)}
                style={{
                  padding: '8px 13px',
                  borderRadius: '999px',
                  border: '1px solid #C89B5B',
                  backgroundColor: '#FFFDF9',
                  color: '#7D5428',
                  fontSize: '0.77rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap',
                }}
              >
                <Compass size={14} color="#C8822A" /> Ritual Finder Quiz
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsBarMinimized(true)}
              aria-label="Minimize offers bar"
              title="Minimize offer bar"
              className="vp-bundle-bar-close"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Centered Responsive Animated Bundle Builder Modal */}
      {activeOffer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeOffer.modalHeading || activeOffer.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveOffer(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            backgroundColor: 'rgba(20, 14, 9, 0.72)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px',
          }}
        >
          <div className="vp-pop-in vp-bundle-modal">
            {/* Left Showcase Panel */}
            <div className="vp-bundle-left">
              <div className="vp-bundle-shelf-card">
                <div style={{ textAlign: 'center', marginBottom: '18px' }}>
                  <h2
                    style={{
                      fontFamily: 'Georgia, serif',
                      fontSize: 'clamp(1.25rem, 2.4vw, 1.85rem)',
                      color: '#2B1D12',
                      margin: '0 0 2px',
                      fontWeight: 600,
                    }}
                  >
                    {activeOffer.modalHeading || activeOffer.title}
                  </h2>
                  <p
                    style={{
                      fontFamily: 'Georgia, serif',
                      fontStyle: 'italic',
                      fontSize: 'clamp(0.84rem, 1.6vw, 1rem)',
                      color: '#A3681C',
                      margin: 0,
                    }}
                  >
                    {activeOffer.modalSubheading ||
                      activeOffer.subtitle ||
                      (activeOffer.allowFreeGifts ? 'Plus 2 complimentary gifts included free' : 'Zero extras — pure bundle value')}
                  </p>
                </div>

                {/* Slots Shelf */}
                <div
                  className="vp-bundle-slots-grid"
                  style={{
                    gridTemplateColumns: `repeat(${
                      requiredCount + (activeOffer.allowFreeGifts ? (activeOffer.freeItems?.length || 0) : 0)
                    }, minmax(0, 1fr))`,
                  }}
                >
                  {[...Array(requiredCount)].map((_, slotIdx) => {
                    const picked = selectedItems[slotIdx];
                    const isNextEmpty = slotIdx === selectedItems.length;
                    return (
                      <div key={`slot-${slotIdx}`} style={{ textAlign: 'center', minWidth: 0 }}>
                        <div
                          onClick={() => picked && handleRemoveSlot(slotIdx)}
                          title={picked ? 'Click to remove from slot' : `Select Pack ${slotIdx + 1}`}
                          className={`vp-bundle-slot-box ${isNextEmpty ? 'vp-slot-active-pulse' : picked ? 'vp-pop-in' : ''}`}
                          style={{
                            border: picked
                              ? '2px solid #FFF'
                              : isNextEmpty
                              ? '1.5px solid #F6D8A8'
                              : '1px solid rgba(255, 244, 224, 0.45)',
                            background: picked
                              ? '#FFFDF9'
                              : 'linear-gradient(180deg, rgba(61,37,18,0.42) 0%, rgba(112,73,40,0.28) 100%)',
                            cursor: picked ? 'pointer' : 'default',
                            boxShadow: picked ? '0 8px 18px rgba(28, 20, 12, 0.25)' : 'inset 0 4px 10px rgba(28, 16, 8, 0.25)',
                          }}
                        >
                          {picked ? (
                            <>
                              <img
                                src={picked.product.images?.[0]?.url}
                                alt={picked.product.title}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                              <span
                                style={{
                                  position: 'absolute',
                                  top: '4px',
                                  right: '4px',
                                  width: '18px',
                                  height: '18px',
                                  borderRadius: '50%',
                                  backgroundColor: 'rgba(28, 25, 23, 0.78)',
                                  color: '#FFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <X size={10} />
                              </span>
                            </>
                          ) : (
                            <Plus size={16} color={isNextEmpty ? '#FBE3B8' : 'rgba(255,244,224,0.45)'} />
                          )}
                        </div>
                        <div className="vp-bundle-slot-label">
                          {picked ? picked.product.title.split(' ').slice(0, 2).join(' ') : `Pack ${slotIdx + 1}`}
                        </div>
                      </div>
                    );
                  })}

                  {/* Free Gifts ONLY when allowFreeGifts = true */}
                  {activeOffer.allowFreeGifts &&
                    (activeOffer.freeItems || []).map((gift, gIdx) => (
                      <div key={gift.id || gIdx} style={{ textAlign: 'center', minWidth: 0 }}>
                        <div
                          className="vp-bundle-gift-box"
                          style={{
                            border: '2px solid #D4A14B',
                            backgroundColor: '#FFFDF9',
                          }}
                        >
                          <img
                            src={gift.imageUrl || gift.image || 'https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=400&q=80'}
                            alt={gift.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              top: '4px',
                              left: '4px',
                              backgroundColor: '#1E5E3A',
                              color: '#FFF',
                              fontSize: '0.58rem',
                              fontWeight: 700,
                              padding: '1px 5px',
                              borderRadius: '999px',
                            }}
                          >
                            FREE
                          </span>
                        </div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#8F5B14', marginTop: '5px', lineHeight: 1.15 }}>
                          Free
                        </div>
                        <div className="vp-bundle-slot-label" style={{ fontSize: '0.64rem', color: '#4A3828' }}>
                          {gift.title}
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {activeOffer.allowFreeGifts && activeOffer.freeItems?.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '10px', fontSize: '0.75rem', color: '#7D5428', justifyContent: 'center', textAlign: 'center' }}>
                  <Gift size={14} color="#C8822A" style={{ flexShrink: 0 }} />
                  <span>Both complimentary sacred items are automatically added free at checkout.</span>
                </div>
              )}
            </div>

            {/* Right Picker Panel */}
            <div className="vp-bundle-right">
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {offers.map((of) => (
                      <button
                        key={of.id}
                        type="button"
                        onClick={() => switchOfferTab(of)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '999px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          border: activeOffer.id === of.id ? '1.5px solid #C8822A' : '1px solid #E5D7C3',
                          backgroundColor: activeOffer.id === of.id ? '#FDF6EC' : '#FFF',
                          color: activeOffer.id === of.id ? '#8F5B14' : '#6B635B',
                          cursor: 'pointer',
                        }}
                      >
                        {of.requiredCount} for ₹{of.bundlePrice}
                        {of.allowFreeGifts ? ' + 2 Free' : ''}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveOffer(null);
                        setIsQuizOpen(true);
                      }}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        border: '1px dashed #C8822A',
                        backgroundColor: '#FFFDF9',
                        color: '#9D6616',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Compass size={12} /> Quiz Me
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveOffer(null)}
                    aria-label="Close bundle modal"
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      border: '1px solid #EAE0D0',
                      backgroundColor: '#FAF7F2',
                      color: '#575049',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="vp-bundle-picker-grid">
                  {pickerProducts.slice(0, 24).map((prod) => {
                    const countPicked = countPickedForProduct(prod.id);
                    const img =
                      prod.images?.[0]?.url ||
                      'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=400&q=80';
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handleSelectProduct(prod)}
                        style={{
                          position: 'relative',
                          backgroundColor: countPicked > 0 ? '#FDF6EC' : '#FAF7F2',
                          border: countPicked > 0 ? '1.5px solid #C8822A' : '1px solid #EAE0D0',
                          borderRadius: '10px',
                          padding: '8px 6px',
                          textAlign: 'center',
                          cursor: 'pointer',
                          transition: 'transform 0.18s ease, border-color 0.18s ease',
                        }}
                      >
                        {countPicked > 0 && (
                          <span
                            className="vp-pop-in"
                            style={{
                              position: 'absolute',
                              top: '5px',
                              right: '5px',
                              backgroundColor: '#C8822A',
                              color: '#FFF',
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '999px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '2px',
                            }}
                          >
                            <Check size={10} /> {countPicked}
                          </span>
                        )}
                        <div style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: '8px', overflow: 'hidden', marginBottom: '6px', backgroundColor: '#FFF' }}>
                          <img
                            src={img}
                            alt={prod.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </div>
                        <div
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            color: '#1E1915',
                            lineHeight: 1.25,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {prod.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '14px',
                  marginTop: '16px',
                  paddingTop: '14px',
                  borderTop: '1px solid #EFE6D8',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1E1915', lineHeight: 1.15 }}>
                    {formatPrice(activeOffer.bundlePrice)}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: '#78716C' }}>
                    {formatPrice(Math.round((activeOffer.bundlePrice || 999) / requiredCount))} / pack
                    {activeOffer.allowFreeGifts ? ' + 2 Free Gifts' : ''}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isComplete || cartLoading}
                  onClick={handleConfirmBundle}
                  style={{
                    flex: '1 1 200px',
                    padding: '12px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: isComplete ? 'pointer' : 'not-allowed',
                    backgroundColor: isComplete ? '#5C3A21' : '#DFC7A2',
                    color: isComplete ? '#FFFDF9' : '#574230',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    transition: 'all 0.25s ease',
                    boxShadow: isComplete ? '0 8px 20px rgba(92, 58, 33, 0.25)' : 'none',
                  }}
                >
                  <ShoppingBag size={16} />
                  {cartLoading
                    ? 'Adding Bundle...'
                    : isComplete
                    ? `Add to Cart — ${formatPrice(activeOffer.bundlePrice)}`
                    : `Pick ${remainingCount} more (${selectedItems.length}/${requiredCount})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive 3-Step Ritual & Aroma Finder Modal */}
      {ritualQuizEnabled && (
        <RitualFinderModal isOpen={isQuizOpen} onClose={() => setIsQuizOpen(false)} />
      )}
    </>
  );
}
