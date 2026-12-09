import React, { useState } from 'react';
import Link from '@/components/common/Link';
import { ArrowRight } from 'lucide-react';
import { computeBalancedGridSpans } from '@/lib/gridUtils';

function CategoryBox({ cat, spanStyle }) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <Link
      href={`/collections/${cat.slug}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="category-box-card"
      style={{
        ...spanStyle,
        position: 'relative',
        borderRadius: '16px',
        overflow: 'hidden',
        display: 'block',
        textDecoration: 'none',
        border: isHovered ? '1px solid #C5892F' : '1px solid #EAE0D0',
        boxShadow: isHovered
          ? '0 10px 24px rgba(30, 25, 21, 0.1)'
          : '0 1px 4px rgba(30, 25, 21, 0.04)',
        transition: 'border-color 0.25s ease, box-shadow 0.25s ease, transform 0.25s ease',
        transform: isHovered ? 'translateY(-3px)' : 'translateY(0)',
      }}
    >
      <img
        src={cat.imageUrl || 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80'}
        alt={cat.name || cat.title}
        loading="lazy"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: isHovered ? 'scale(1.05)' : 'scale(1)',
          transition: 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      <div
        className="category-box-overlay"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to top, rgba(24, 20, 17, 0.85) 0%, rgba(24, 20, 17, 0.25) 55%, transparent 100%)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '20px',
          color: '#FFFFFF',
        }}
      >
        <h3
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize: '1.25rem',
            margin: '0 0 4px',
            color: '#FFFFFF',
            fontWeight: 600,
            lineHeight: 1.25,
          }}
        >
          {cat.name || cat.title}
        </h3>
        <p
          style={{
            fontSize: '0.78rem',
            color: '#E6C285',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontWeight: 500,
            margin: 0,
            transform: isHovered ? 'translateX(3px)' : 'translateX(0)',
            transition: 'transform 0.2s ease',
          }}
        >
          Explore Collection <ArrowRight size={13} />
        </p>
      </div>
    </Link>
  );
}

export default function CategoryGrid({ categories, title, subtitle }) {
  if (!categories || categories.length === 0) return null;

  const gridSpans = computeBalancedGridSpans(categories.length, {
    desktopMax: 5,
    tabletMax: 3,
    mobileMax: 2,
  });

  return (
    <section style={{ padding: '64px 0', backgroundColor: '#FBF9F5' }} aria-labelledby="cat-heading">
      <div className="container">
        <div style={{ textAlign: 'center', maxWidth: '620px', margin: '0 auto 36px' }}>
          <h2
            id="cat-heading"
            className="heading-display"
            style={{
              fontSize: 'clamp(1.85rem, 3vw, 2.4rem)',
              color: '#1E1915',
              fontWeight: 600,
              marginBottom: '8px',
            }}
          >
            {title || 'Explore By Sacred Ritual'}
          </h2>
          <p style={{ color: '#6E655E', fontSize: '0.95rem', lineHeight: 1.55, margin: 0 }}>
            {subtitle || 'Pure formulations created for every devotional moment of your day'}
          </p>
        </div>

        <div className="storefront-category-grid">
          {categories.map((cat, idx) => (
            <CategoryBox key={cat.id || cat.slug} cat={cat} spanStyle={gridSpans[idx]} />
          ))}
        </div>
      </div>
    </section>
  );
}
