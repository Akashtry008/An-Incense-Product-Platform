import React, { useState } from 'react';
import { Sparkles, X, ArrowRight, ArrowLeft, ShoppingBag, CheckCircle2, RotateCcw } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { formatPrice } from '@/lib/utils';
import Link from '@/components/common/Link';

const PURPOSES = [
  { id: 'daily_aarti', label: 'Daily Mandir Aarti', desc: 'Crisp morning & evening household prayers' },
  { id: 'meditation', label: 'Meditation & Yoga', desc: 'Calm focus during Brahmamuhurta & dhyana' },
  { id: 'havan', label: 'Sacred Havan & Cleansing', desc: 'Purify home energy & festive rituals' },
  { id: 'gifting', label: 'Auspicious Gifting', desc: 'Griha Pravesh, weddings & temple offerings' },
];

const SMOKE_LEVELS = [
  { id: 'ultra_mild', label: 'Ultra-Mild & Breath-Safe', desc: 'Ideal for apartments, kids & sensitive elders' },
  { id: 'balanced', label: 'Balanced Botanical Smoke', desc: 'Clean everyday presence without soot' },
  { id: 'rich', label: 'Rich Temple Havan Aroma', desc: 'Full-bodied resin & cow-ghee warmth' },
];

const AROMAS = [
  { id: 'sandalwood', label: 'Royal Sandalwood (Chandan)', desc: 'Timeless Mysore heartwood & kesar' },
  { id: 'floral', label: 'Sacred Florals (Gulab / Mogra)', desc: 'Fresh temple garlands & honeyed blossoms' },
  { id: 'resin', label: 'Temple Resins (Loban / Guggal)', desc: 'Deep earthy balsamic & sambrani warmth' },
  { id: 'herbal', label: 'Vedic Herbs & Panchagavya', desc: 'Tulsi, camphor, cow ghee & bilona' },
];

export default function RitualFinderModal({ isOpen, onClose }) {
  const { addPermanentOfferBundle, isLoading: cartLoading } = useCart();
  const { showToast } = useToast();

  const [step, setStep] = useState(1); // 1 | 2 | 3 | 4 (result)
  const [answers, setAnswers] = useState({
    purpose: 'daily_aarti',
    smokeSensitivity: 'ultra_mild',
    aromaPreference: 'sandalwood',
  });
  const [isFinding, setIsFinding] = useState(false);
  const [result, setResult] = useState(null);

  if (!isOpen) return null;

  const fetchRecommendations = async (finalAnswers) => {
    setIsFinding(true);
    try {
      const res = await fetch('/api/recommendations/ritual-finder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finalAnswers),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setResult(data);
        setStep(4);
      } else {
        showToast(data?.detail || 'Could not generate ritual recommendations', 'error');
        if (res.status === 403) onClose?.();
      }
    } catch {
      showToast('Network error loading ritual matches', 'error');
    } finally {
      setIsFinding(false);
    }
  };

  const handleAddRecommendedBundle = async (offer) => {
    if (!result?.products?.length) return;
    const picked = result.products.slice(0, offer.requiredCount || 3).map((p) => ({
      productId: p.id,
      variantId: (p.variants?.find((v) => v.isDefault) || p.variants?.[0])?.id || 'default',
    }));
    const resp = await addPermanentOfferBundle(offer.id, picked);
    if (resp?.success) {
      showToast(resp.message || 'Personalized 3-pack ritual added to cart!', 'success');
      onClose?.();
    } else {
      showToast(resp?.message || 'Could not add personalized bundle', 'error');
    }
  };

  const resetQuiz = () => {
    setStep(1);
    setResult(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sacred Aroma & Ritual Finder Quiz"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1120,
        backgroundColor: 'rgba(18, 13, 9, 0.74)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="vp-pop-in"
        style={{
          width: '100%',
          maxWidth: '640px',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: '#FFFDF9',
          borderRadius: '20px',
          border: '1.5px solid #D9C3A3',
          boxShadow: '0 28px 72px rgba(0, 0, 0, 0.38)',
          padding: '26px',
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close ritual finder"
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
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
          }}
        >
          <X size={16} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
          <Sparkles size={17} color="#C8822A" />
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#C8822A', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {step <= 3 ? `Ritual Finder • Step ${step} of 3` : 'Your Personalized Sanctuary Match'}
          </span>
        </div>

        {/* Progress Bar */}
        <div style={{ height: '4px', backgroundColor: '#EFE6D8', borderRadius: '999px', marginBottom: '20px', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${step === 4 ? 100 : (step / 3) * 100}%`,
              backgroundColor: '#C8822A',
              transition: 'width 0.3s ease',
            }}
          />
        </div>

        {step === 1 && (
          <div>
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.45rem', color: '#1C1917', margin: '0 0 6px' }}>
              What is your primary sacred ritual?
            </h2>
            <p style={{ fontSize: '0.86rem', color: '#6B635B', margin: '0 0 16px' }}>
              Select the occasion you want these packs crafted for.
            </p>
            <div className="vp-admin-grid-2">
              {PURPOSES.map((opt) => {
                const active = answers.purpose === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAnswers((prev) => ({ ...prev, purpose: opt.id }));
                      setStep(2);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '14px',
                      borderRadius: '12px',
                      border: active ? '2px solid #C8822A' : '1px solid #EAE0D0',
                      backgroundColor: active ? '#FDF6EC' : '#FAF7F2',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1C1917', marginBottom: '3px' }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: '0.77rem', color: '#6B635B', lineHeight: 1.4 }}>{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.45rem', color: '#1C1917', margin: '0 0 6px' }}>
              How gentle should the smoke be?
            </h2>
            <p style={{ fontSize: '0.86rem', color: '#6B635B', margin: '0 0 16px' }}>
              All VedaPavitra blends are 100% charcoal-free; choose your aroma intensity.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
              {SMOKE_LEVELS.map((opt) => {
                const active = answers.smokeSensitivity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAnswers((prev) => ({ ...prev, smokeSensitivity: opt.id }));
                      setStep(3);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '13px 16px',
                      borderRadius: '12px',
                      border: active ? '2px solid #C8822A' : '1px solid #EAE0D0',
                      backgroundColor: active ? '#FDF6EC' : '#FAF7F2',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1C1917', marginBottom: '2px' }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: '0.77rem', color: '#6B635B' }}>{opt.desc}</div>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => setStep(1)} className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '7px 14px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <ArrowLeft size={14} /> Back
            </button>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.45rem', color: '#1C1917', margin: '0 0 6px' }}>
              Which fragrance family speaks to your soul?
            </h2>
            <p style={{ fontSize: '0.86rem', color: '#6B635B', margin: '0 0 16px' }}>
              We will match the top 3 in-stock packs for your personalized bundle.
            </p>
            <div className="vp-admin-grid-2" style={{ marginBottom: '16px' }}>
              {AROMAS.map((opt) => {
                const active = answers.aromaPreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isFinding}
                    onClick={() => {
                      const next = { ...answers, aromaPreference: opt.id };
                      setAnswers(next);
                      fetchRecommendations(next);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '14px',
                      borderRadius: '12px',
                      border: active ? '2px solid #C8822A' : '1px solid #EAE0D0',
                      backgroundColor: active ? '#FDF6EC' : '#FAF7F2',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1C1917', marginBottom: '3px' }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: '0.77rem', color: '#6B635B', lineHeight: 1.4 }}>{opt.desc}</div>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => setStep(2)} className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '7px 14px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <ArrowLeft size={14} /> Back
            </button>
          </div>
        )}

        {step === 4 && result && (
          <div>
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.45rem', color: '#1C1917', margin: '0 0 4px' }}>
              {result.headline}
            </h2>
            <p style={{ fontSize: '0.84rem', color: '#6B635B', margin: '0 0 18px', textTransform: 'capitalize' }}>
              {result.rationale}
            </p>

            <div className="vp-admin-grid-3" style={{ marginBottom: '18px' }}>
              {(result.products || []).map((prod) => (
                <Link
                  key={prod.id}
                  href={`/products/${prod.slug}`}
                  onClick={onClose}
                  style={{
                    backgroundColor: '#FAF7F2',
                    border: '1px solid #E5D7C3',
                    borderRadius: '12px',
                    padding: '10px',
                    textDecoration: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#FFF' }}>
                    <img
                      src={prod.images?.[0]?.url}
                      alt={prod.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1C1917', lineHeight: 1.3 }}>
                    {prod.title}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#A3681C', fontWeight: 600 }}>
                    {formatPrice(prod.variants?.[0]?.price || 299)}
                  </div>
                </Link>
              ))}
            </div>

            {Array.isArray(result.availableOffers) && result.availableOffers.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
                {result.availableOffers.map((of, i) => (
                  <button
                    key={of.id}
                    type="button"
                    disabled={cartLoading}
                    onClick={() => handleAddRecommendedBundle(of)}
                    className="btn-primary"
                    style={{
                      width: '100%',
                      padding: '11px 16px',
                      fontSize: '0.88rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      backgroundColor: i === 0 ? '#5C3A21' : '#1E5E3A',
                      borderColor: 'transparent',
                    }}
                  >
                    <ShoppingBag size={16} />
                    <span>
                      Add All 3 Matched Packs — {formatPrice(of.bundlePrice)}
                      {of.allowFreeGifts ? ' (+ 2 Free Bonus Gifts!)' : ''}
                    </span>
                    <ArrowRight size={15} />
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={resetQuiz}
                className="btn btn-secondary"
                style={{ padding: '7px 14px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <RotateCcw size={13} /> Retake Quiz
              </button>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', color: '#1E5E3A', fontWeight: 600 }}>
                <CheckCircle2 size={14} /> 100% Charcoal-Free Guarantee
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
