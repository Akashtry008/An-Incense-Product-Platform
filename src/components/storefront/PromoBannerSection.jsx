import React, { useState } from 'react';
import Link from '@/components/common/Link';
import { Gift, ArrowRight, CheckCircle2 } from 'lucide-react';

export default function PromoBannerSection({ content, hampers }) {
  if (!content && (!hampers || hampers.length === 0)) return null;

  const rawList =
    Array.isArray(hampers) && hampers.length > 0
      ? hampers
      : Array.isArray(content?.hampers) && content.hampers.length > 0
      ? content.hampers
      : content
      ? [content]
      : [];

  const validHampers = rawList.filter((h) => h && h.isActive !== false);
  const hampersList = validHampers.length > 0 ? validHampers : rawList;

  const [selectedIndex, setSelectedIndex] = useState(0);
  if (hampersList.length === 0) return null;

  const activeHamper = hampersList[selectedIndex] || hampersList[0] || {};

  const features =
    activeHamper.features && activeHamper.features.length > 0
      ? activeHamper.features
      : [
          '40x Mysore Sandalwood Sticks',
          '12x Cow Ghee Havan Cups',
          'Solid Brass Diya Included',
        ];

  return (
    <section style={{ padding: '48px 0', backgroundColor: 'var(--bg-sand)' }} aria-label="Festive Promotion">
      <div className="container">
        {hampersList.length > 1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginBottom: '18px',
              flexWrap: 'wrap',
            }}
          >
            {hampersList.map((h, i) => {
              const isSelected = i === selectedIndex;
              return (
                <button
                  key={h.id || i}
                  type="button"
                  onClick={() => setSelectedIndex(i)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    border: isSelected ? '1px solid #C5892F' : '1px solid #EAE0D0',
                    backgroundColor: isSelected ? '#C5892F' : '#FFFDF9',
                    color: isSelected ? '#FFFFFF' : '#4A423B',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Gift size={12} />
                  <span>{h.heading?.slice(0, 26) || `Hamper #${i + 1}`}</span>
                  <span style={{ opacity: 0.85, fontSize: '0.72rem' }}>({h.price || '₹999'})</span>
                </button>
              );
            })}
          </div>
        )}

        <div
          style={{
            maxWidth: `${Number(activeHamper.posterMaxWidth) || 1080}px`,
            margin: '0 auto',
            backgroundColor: '#1B1815',
            borderRadius: `${activeHamper.borderRadius ?? 18}px`,
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
            color: '#FBF9F5',
            boxShadow: '0 10px 30px rgba(30, 25, 21, 0.14)',
            border: '1px solid rgba(197, 137, 47, 0.25)',
            alignItems: 'stretch',
          }}
        >
          {/* Editorial Copy Side */}
          <div
            style={{
              padding: 'clamp(24px, 3.5vw, 40px)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                color: '#E0B46E',
                fontSize: '0.72rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.14em',
                marginBottom: '8px',
              }}
            >
              {activeHamper.badge || 'Curated Festive Gift Box'}
            </div>

            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 'clamp(1.5rem, 2.4vw, 2rem)',
                lineHeight: 1.2,
                margin: '0 0 10px',
                color: '#FFFFFF',
                fontWeight: 600,
              }}
            >
              {activeHamper.heading || 'The Sampoorna Vedic Puja Hamper'}
            </h2>

            <p
              style={{
                color: '#D5CCB9',
                fontSize: '0.88rem',
                lineHeight: 1.6,
                margin: '0 0 16px',
                maxWidth: '460px',
              }}
            >
              {activeHamper.subheading ||
                'A curated assortment of Pure Mysore Sandalwood Agarbatti, Gir Cow Ghee Havan Cups, Kashmiri Kesar Chandan Dhoop, and a Handcrafted Solid Brass Diya.'}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
              {features.map((feat, fIdx) => (
                <div
                  key={fIdx}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.74rem',
                    color: '#EDE6DA',
                    backgroundColor: 'rgba(255, 255, 255, 0.06)',
                    padding: '4px 10px',
                    borderRadius: '9999px',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                  }}
                >
                  <CheckCircle2 size={12} color="#E0B46E" /> {feat}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                <span style={{ fontSize: '1.5rem', fontWeight: 700, color: '#E0B46E' }}>
                  {activeHamper.price || '₹999'}
                </span>
                {activeHamper.comparePrice && (
                  <span style={{ fontSize: '0.92rem', color: '#9E9489', textDecoration: 'line-through' }}>
                    {activeHamper.comparePrice}
                  </span>
                )}
              </div>

              <Link
                href={activeHamper.ctaLink || '/products/sampoorna-vedic-daily-puja-combo-box'}
                className="btn-primary"
                style={{
                  fontSize: '0.86rem',
                  padding: '10px 22px',
                }}
              >
                <span>{activeHamper.ctaText || 'Shop Gift Hamper'}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          {/* Unobstructed Product Media Side */}
          <div
            style={{
              position: 'relative',
              minHeight: `${Number(activeHamper.mediaHeight) || 260}px`,
              aspectRatio: activeHamper.aspectRatio && activeHamper.aspectRatio !== 'auto' ? activeHamper.aspectRatio : undefined,
              backgroundColor: '#12100E',
              overflow: 'hidden',
            }}
          >
            {activeHamper.mediaType === 'video' || activeHamper.videoUrl ? (
              <video
                src={activeHamper.videoUrl}
                poster={activeHamper.imageUrl || activeHamper.image}
                autoPlay
                loop
                muted
                playsInline
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: activeHamper.objectFit === 'contain' ? 'contain' : 'cover',
                  objectPosition: activeHamper.objectPosition || 'center',
                  display: 'block',
                }}
              />
            ) : (
              <img
                src={
                  activeHamper.imageUrl ||
                  activeHamper.image ||
                  'https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=1200&q=80'
                }
                alt={activeHamper.heading || 'Sampoorna Vedic Puja Hamper'}
                onError={(e) => {
                  e.currentTarget.src =
                    'https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=1200&q=80';
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: activeHamper.objectFit === 'contain' ? 'contain' : 'cover',
                  objectPosition: activeHamper.objectPosition || 'center',
                  display: 'block',
                }}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
