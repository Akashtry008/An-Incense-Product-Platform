import React from 'react';

const MARQUEE_ITEMS = [
  '100% Bambooless Agarbatti',
  'Charcoal-Free & Non-Toxic',
  'Pure Mysore Sandalwood',
  'Certified Desi Cow Ghee',
  'Hydro-Distilled Attar Sprays',
  'Gandhashastra Formulated',
  'Zero Chemical Fixatives',
  'Pan-India Express Dispatch',
  'Eco-Friendly Vedic Packaging',
  'Empowering Indigenous Gaushalas',
];

export default function InfiniteMarquee() {
  return (
    <div
      className="infinite-marquee-wrapper"
      role="region"
      aria-label="VedaPavitra Purity Benchmarks"
      style={{
        backgroundColor: '#1E1915',
        color: '#EDE5D8',
        padding: '12px 0',
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        position: 'relative',
        borderTop: '1px solid rgba(197, 137, 47, 0.25)',
        borderBottom: '1px solid rgba(197, 137, 47, 0.25)',
        width: '100%',
      }}
    >
      <div
        className="infinite-marquee-track"
        style={{
          display: 'inline-flex',
          width: 'max-content',
        }}
      >
        {[0, 1].map((stripIdx) => (
          <div
            key={stripIdx}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '28px', paddingRight: '28px' }}
          >
            {MARQUEE_ITEMS.map((text, idx) => (
              <div
                key={`s${stripIdx}-${idx}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '12px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: idx % 2 === 0 ? '#F4EFE6' : '#E0B46E',
                }}
              >
                <span style={{ color: '#C5892F', fontSize: '0.9rem', lineHeight: 1 }}>•</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
