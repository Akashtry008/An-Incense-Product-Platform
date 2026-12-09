import React from 'react';
import { ShieldCheck, Heart } from 'lucide-react';

export default function PhilosophySection({ title, content }) {
  return (
    <section style={{ padding: '72px 0', backgroundColor: 'var(--bg-sand)' }} aria-labelledby="philosophy-heading">
      <div className="container">
        <div style={{ textAlign: 'center', maxWidth: '620px', margin: '0 auto 44px' }}>
          <p style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.14em', color: '#C5892F', fontWeight: 600, marginBottom: '8px' }}>
            Our Sacred Ethos
          </p>
          <h2 id="philosophy-heading" className="heading-display" style={{ fontSize: 'clamp(1.85rem, 3vw, 2.4rem)', fontWeight: 600 }}>
            {title || 'Our Sacred Commitment to Purity & Gau Seva'}
          </h2>
        </div>

        <div className="storefront-philosophy-grid">
          {/* Card 1: Purity */}
          <div
            className="storefront-philosophy-card"
            style={{
              backgroundColor: '#FFFDF9',
              padding: '34px',
              borderRadius: '16px',
              border: '1px solid #EAE0D0',
              boxShadow: '0 1px 4px rgba(30, 25, 21, 0.03)',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: 'rgba(200, 130, 42, 0.12)',
                color: '#C8822A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '20px',
              }}
            >
              <ShieldCheck size={26} />
            </div>

            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', marginBottom: '12px' }}>
              {content?.purityHeading || 'The Shuddhi Standard'}
            </h3>

            <p style={{ color: '#6B635B', lineHeight: 1.7, fontSize: '0.95rem' }}>
              {content?.purityText ||
                'We never use sawdust, scrap charcoal, synthetic chemical fixatives, or bamboo core sticks. Every stick is molded with pure botanical oils and resins by traditional women artisans.'}
            </p>
          </div>

          {/* Card 2: Gau Seva */}
          <div
            className="storefront-philosophy-card"
            style={{
              backgroundColor: '#FFFDF9',
              padding: '34px',
              borderRadius: '16px',
              border: '1px solid #EAE0D0',
              boxShadow: '0 1px 4px rgba(30, 25, 21, 0.03)',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: 'rgba(155, 56, 40, 0.12)',
                color: '#9B3828',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '20px',
              }}
            >
              <Heart size={26} />
            </div>

            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', marginBottom: '12px' }}>
              {content?.sevaHeading || 'A Commitment to Gau Mata'}
            </h3>

            <p style={{ color: '#6B635B', lineHeight: 1.7, fontSize: '0.95rem' }}>
              {content?.sevaText ||
                'A designated portion of every single purchase directly sponsors organic fodder, shelter, and medical care for rescued indigenous cows at Gaushalas in Delhi NCR and Haryana.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
