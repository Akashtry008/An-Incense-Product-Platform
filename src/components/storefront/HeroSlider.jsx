import React, { useState, useEffect } from 'react';
import Link from '@/components/common/Link';

export default function HeroSlider({ slides }) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!slides || slides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [slides]);

  if (!slides || slides.length === 0) return null;

  const slide = slides[current];
  const heroBgImage = slide.desktopImage || slide.imageUrl || slide.image || '';
  const desktopHeight = Number(slide.desktopHeight) || 520;
  const mobileHeight = Number(slide.mobileHeight) || 360;
  const isBoxed = slide.containerMode === 'boxed';
  const boxMaxWidth = Number(slide.maxWidth) || 1240;
  const radius = Number(slide.borderRadius) || 0;
  const objectFit = slide.objectFit === 'contain' ? 'contain' : 'cover';
  const objectPosition = slide.objectPosition || 'center';

  return (
    <section
      className="hero-section-responsive"
      style={{
        '--hero-desktop-height': `${desktopHeight}px`,
        '--hero-mobile-height': `${mobileHeight}px`,
        position: 'relative',
        backgroundColor: '#191614',
        color: '#FBF9F5',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        maxWidth: isBoxed ? `${boxMaxWidth}px` : '100%',
        margin: isBoxed ? '16px auto' : '0',
        borderRadius: isBoxed ? `${radius || 20}px` : `${radius}px`,
      }}
      aria-label="Featured Collections"
    >
      {/* Background Media (Image or Video) */}
      {slide.mediaType === 'video' || slide.videoUrl ? (
        <video
          key={slide.videoUrl || current}
          src={slide.videoUrl}
          poster={heroBgImage}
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
            opacity: 0.5,
            transition: 'opacity 0.8s ease-in-out',
          }}
        />
      ) : (
        <div
          key={heroBgImage || current}
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: heroBgImage ? `url(${heroBgImage})` : 'none',
            backgroundSize: objectFit,
            backgroundPosition: objectPosition,
            backgroundRepeat: 'no-repeat',
            opacity: 0.45,
            transition: 'opacity 0.8s ease-in-out',
            animation: 'fadeIn 0.8s ease-in-out',
          }}
        />
      )}

      {/* Editorial Gradient Scrim */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(90deg, rgba(22, 18, 15, 0.90) 0%, rgba(22, 18, 15, 0.62) 55%, rgba(22, 18, 15, 0.25) 100%)',
        }}
      />

      {/* Editorial Content */}
      <div
        className="container"
        style={{
          position: 'relative',
          zIndex: 10,
          padding: '72px 24px',
        }}
      >
        <div style={{ maxWidth: '620px' }}>
          {slide.badge && (
            <p
              style={{
                fontSize: '0.75rem',
                textTransform: 'uppercase',
                letterSpacing: '0.16em',
                color: '#E0B46E',
                fontWeight: 600,
                marginBottom: '14px',
              }}
            >
              {slide.badge}
            </p>
          )}

          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: 'clamp(2.2rem, 4.2vw, 3.5rem)',
              lineHeight: 1.12,
              fontWeight: 600,
              letterSpacing: '-0.015em',
              marginBottom: '18px',
              color: '#FFFFFF',
            }}
          >
            {slide.heading}
          </h2>

          <p
            style={{
              fontSize: 'clamp(0.98rem, 1.4vw, 1.1rem)',
              color: '#DDD5C8',
              lineHeight: 1.65,
              marginBottom: '32px',
              maxWidth: '520px',
            }}
          >
            {slide.subheading}
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '14px',
            }}
          >
            <Link
              href={slide.ctaLink}
              className="btn-primary"
              style={{ fontSize: '0.94rem', padding: '13px 30px' }}
            >
              {slide.ctaText}
            </Link>

            {slide.secondaryCtaText && (
              <Link
                href={slide.secondaryCtaLink}
                className="btn-secondary"
                style={{
                  fontSize: '0.94rem',
                  padding: '13px 28px',
                  borderColor: 'rgba(255, 255, 255, 0.45)',
                  color: '#FFFFFF',
                }}
              >
                {slide.secondaryCtaText}
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Minimal Dots Indicator */}
      {slides.length > 1 && (
        <div
          style={{
            position: 'absolute',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            display: 'flex',
            gap: '8px',
          }}
        >
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrent(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              style={{
                width: current === idx ? '26px' : '8px',
                height: '8px',
                borderRadius: '9999px',
                backgroundColor: current === idx ? '#C5892F' : 'rgba(255, 255, 255, 0.4)',
                border: 'none',
                transition: 'all 0.3s ease',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
