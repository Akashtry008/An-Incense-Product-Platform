import React, { useState, useEffect } from 'react';
import Link from '@/components/common/Link';
import { db } from '@/lib/db';
import { computeBalancedGridSpans } from '@/lib/gridUtils';
import { ArrowRight } from 'lucide-react';
import PermanentBundleBarModal from '@/components/storefront/PermanentBundleBarModal';

export const metadata = {
  title: 'All Sacred Collections | VedaPavitra',
  description: 'Explore our complete range of authentic Vedic incense, havan cups, and samagri collections.',
};

export default function CollectionsIndexPage() {
  const [categories, setCategories] = useState(() => db.getCategories() || []);
  const [collections, setCollections] = useState(() => db.getCollections() || []);

  useEffect(() => {
    Promise.all([
      fetch('/api/categories').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/collections').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([catData, colData]) => {
      if (catData?.categories?.length > 0) {
        setCategories(catData.categories);
      }
      if (colData?.collections?.length > 0) {
        setCollections(colData.collections);
      }
    });
  }, []);

  const categorySpans = computeBalancedGridSpans(categories.length, {
    desktopMax: 3,
    tabletMax: 2,
    mobileMax: 2,
  });
  const collectionSpans = computeBalancedGridSpans(collections.length, {
    desktopMax: 3,
    tabletMax: 2,
    mobileMax: 2,
  });

  return (
    <div style={{ padding: '48px 0 80px' }}>
      <div className="container">
        {/* Breadcrumb */}
        <div style={{ fontSize: '0.8125rem', color: '#6B635B', marginBottom: '16px' }}>
          <Link href="/" style={{ color: '#1C1917' }}>Home</Link> &gt; <span>Collections</span>
        </div>

        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 48px' }}>
          <h1 className="heading-display" style={{ fontSize: '2.5rem', marginBottom: '12px' }}>
            Sacred Collections
          </h1>
          <p style={{ color: '#6B635B', fontSize: '1.05rem', lineHeight: 1.6 }}>
            Crafted strictly in accordance with Gandhashastra scriptures. Discover authentic bambooless agarbatti and organic havan essentials.
          </p>
        </div>

        {/* Categories Grid */}
        <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.5rem', marginBottom: '24px' }}>
          Browse By Product Category
        </h2>
        <div className="storefront-category-grid" style={{ marginBottom: '64px' }}>
          {categories.map((cat, idx) => (
            <Link
              key={cat.id}
              href={`/collections/${cat.slug}`}
              className="category-card balanced-grid-item collections-balanced-card"
              style={categorySpans[idx]}
            >
              <img src={cat.imageUrl || 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80'} alt={cat.name || cat.title} loading="lazy" />
              <div className="category-card-overlay">
                <h3>{cat.name || cat.title}</h3>
                <p style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  View Products <ArrowRight size={14} />
                </p>
              </div>
            </Link>
          ))}
        </div>

        {/* Curated Merchandising Collections */}
        <h2 style={{ fontFamily: 'Georgia, serif', fontSize: '1.5rem', marginBottom: '24px' }}>
          Featured Curations
        </h2>
        <div className="storefront-category-grid">
          {collections.map((col, idx) => (
            <Link
              key={col.id}
              href={`/collections/${col.slug}`}
              className="balanced-grid-item"
              style={{
                ...collectionSpans[idx],
                backgroundColor: '#FFF',
                border: '1px solid #EAE3D6',
                borderRadius: '12px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: 'var(--shadow-card-classic)',
                transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.25rem', marginBottom: '8px', color: '#1C1917' }}>
                {col.title}
              </h3>
              <p style={{ color: '#6B635B', fontSize: '0.875rem', lineHeight: 1.6, flex: 1, marginBottom: '16px' }}>
                {col.description}
              </p>
              <span style={{ color: '#C8822A', fontWeight: 600, fontSize: '0.875rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                Explore Collection <ArrowRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Permanent Bundle Offers Bar + Interactive Builder */}
      <PermanentBundleBarModal />
    </div>
  );
}
