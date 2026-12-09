import React from 'react';
import Link from '@/components/common/Link';
import { ArrowRight } from 'lucide-react';

export default function SeasonalBannerStrip({ banners }) {
  if (!banners || banners.length === 0) return null;

  const activeBanner = banners.find((b) => b.isActive !== false) || banners[0];
  if (!activeBanner) return null;

  const fallbackImage =
    'https://images.unsplash.com/photo-1582738411706-bfc8e691d1c2?auto=format&fit=crop&w=1920&q=80';
  const bannerImg = activeBanner.imageUrl || activeBanner.image || fallbackImage;
  const stripHeight = Number(activeBanner.stripHeight) || 320;
  const isFullBleed = activeBanner.containerMode === 'full';
  const maxWidth = Number(activeBanner.maxWidth) || 1320;
  const borderRadius = activeBanner.borderRadius ?? (isFullBleed ? 0 : 18);
  const objectFit = activeBanner.objectFit === 'contain' ? 'contain' : 'cover';
  const objectPosition = activeBanner.objectPosition || 'center';

  return (
    <section
      className="seasonal-banner-strip-section"
      style={{ padding: isFullBleed ? '24px 0' : '48px 0', backgroundColor: '#FBF9F5' }}
      aria-label="Seasonal Offer & Festival Banner"
    >
      <div
        className={isFullBleed ? undefined : 'container'}
        style={isFullBleed ? { width: '100%' } : { maxWidth: `${maxWidth}px` }}
      >
        <div
          style={{
            position: 'relative',
            borderRadius: `${borderRadius}px`,
            overflow: 'hidden',
            minHeight: `${stripHeight}px`,
            boxShadow: '0 8px 28px rgba(30, 25, 21, 0.12)',
            border: isFullBleed ? 'none' : '1px solid #E4D5BE',
            backgroundColor: '#191614',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {activeBanner.mediaType === 'video' || activeBanner.videoUrl ? (
            <video
              src={activeBanner.videoUrl}
              poster={bannerImg}
              autoPlay
              loop
              muted
              playsInline
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit,
                objectPosition,
                display: 'block',
                opacity: 0.78,
              }}
            />
          ) : (
            <img
              src={bannerImg}
              alt={activeBanner.heading || 'Seasonal Festive Samagri'}
              onError={(e) => {
                e.currentTarget.src = fallbackImage;
              }}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit,
                objectPosition,
                display: 'block',
                opacity: 0.78,
              }}
            />
          )}

          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(90deg, rgba(22, 18, 15, 0.92) 0%, rgba(22, 18, 15, 0.76) 48%, rgba(22, 18, 15, 0.25) 100%)',
              pointerEvents: 'none',
            }}
          />

          <div
            style={{
              position: 'relative',
              zIndex: 2,
              padding: 'clamp(28px, 5vw, 52px)',
              maxWidth: '640px',
              color: '#FBF9F5',
            }}
          >
            {activeBanner.badge && (
              <div
                style={{
                  color: '#E0B46E',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  marginBottom: '10px',
                }}
              >
                {activeBanner.badge}
              </div>
            )}

            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 'clamp(1.8rem, 3.2vw, 2.45rem)',
                lineHeight: 1.2,
                margin: '0 0 12px',
                color: '#FFFFFF',
                fontWeight: 600,
              }}
            >
              {activeBanner.heading || 'Auspicious Sacred Offer'}
            </h2>

            {activeBanner.subheading && (
              <p
                style={{
                  fontSize: 'clamp(0.92rem, 1.4vw, 1.02rem)',
                  lineHeight: 1.6,
                  color: '#DDD5C8',
                  margin: '0 0 20px',
                }}
              >
                {activeBanner.subheading}
              </p>
            )}

            {(activeBanner.offerPrice || activeBanner.validUntil) && (
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '22px' }}>
                {activeBanner.offerPrice && (
                  <span
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: '#1E1915',
                      backgroundColor: '#F5E7CE',
                      padding: '4px 12px',
                      borderRadius: '9999px',
                    }}
                  >
                    {activeBanner.offerPrice}
                  </span>
                )}
                {activeBanner.validUntil && (
                  <span style={{ fontSize: '0.8rem', color: '#E0B46E', fontWeight: 500 }}>
                    {activeBanner.validUntil}
                  </span>
                )}
              </div>
            )}

            <Link
              href={activeBanner.ctaLink || '/collections/bestsellers'}
              className="btn-primary"
              style={{
                padding: '11px 28px',
                fontSize: '0.9rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span>{activeBanner.ctaText || 'Explore Sacred Offer'}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
