import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from '@/components/common/Link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ProductCard from './ProductCard';
import ProductVideoModal from './ProductVideoModal';

export default function BestsellersSection({ products, title, subtitle }) {
  const trackRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [activeVideoProduct, setActiveVideoProduct] = useState(null);

  const safeProducts = Array.isArray(products) ? products : [];

  const updatePagination = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    if (maxScroll <= 8) {
      setTotalPages(1);
      setCurrentPage(1);
      return;
    }
    const pages = Math.max(2, Math.ceil(scrollWidth / Math.max(clientWidth, 1)));
    const ratio = scrollLeft / maxScroll;
    const page = Math.min(pages, Math.max(1, Math.round(ratio * (pages - 1)) + 1));
    setTotalPages(pages);
    setCurrentPage(page);
  }, []);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(updatePagination);
    window.addEventListener('resize', updatePagination);

    let observer;
    if (typeof ResizeObserver !== 'undefined' && trackRef.current) {
      observer = new ResizeObserver(() => updatePagination());
      observer.observe(trackRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePagination);
      if (observer) observer.disconnect();
    };
  }, [safeProducts.length, updatePagination]);

  if (safeProducts.length === 0) return null;

  const videoProducts = safeProducts.filter((p) => Boolean(p?.videoUrl || p?.video));

  const scrollByPage = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const step = Math.max(260, el.clientWidth * 0.85);
    const targetLeft = Math.max(0, Math.min(maxScroll, el.scrollLeft + direction * step));
    el.scrollTo({
      left: targetLeft,
      behavior: 'smooth',
    });
  };

  return (
    <section
      style={{
        padding: '64px 0',
        backgroundColor: 'var(--bg-sand)',
      }}
      aria-labelledby="bestsellers-heading"
    >
      <div className="container">
        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 28px' }}>
          <h2
            id="bestsellers-heading"
            className="heading-display"
            style={{
              fontSize: 'clamp(1.85rem, 3vw, 2.4rem)',
              color: '#1E1915',
              fontWeight: 600,
              marginBottom: '6px',
            }}
          >
            {title || 'VedaPavitra Bestsellers'}
          </h2>
          {subtitle && (
            <p style={{ color: '#6E655E', fontSize: '0.9375rem', lineHeight: 1.55, margin: 0 }}>
              {subtitle}
            </p>
          )}
        </div>

        <div
          ref={trackRef}
          onScroll={updatePagination}
          className="sadhna-carousel-track"
          role="region"
          aria-label="Featured products carousel"
        >
          {safeProducts.map((product, idx) => (
            <div key={product.id || product._id || product.slug || idx} className="sadhna-carousel-item">
              <ProductCard
                product={product}
                onPlayVideo={(prod) => setActiveVideoProduct(prod)}
              />
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {totalPages > 1 && (
            <div className="sadhna-pagination-row">
              <button
                type="button"
                className="sadhna-page-arrow"
                onClick={() => scrollByPage(-1)}
                disabled={currentPage <= 1}
                aria-label="Previous products"
              >
                <ChevronLeft size={16} />
              </button>
              <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: '36px', textAlign: 'center' }}>
                {currentPage}/{totalPages}
              </span>
              <button
                type="button"
                className="sadhna-page-arrow"
                onClick={() => scrollByPage(1)}
                disabled={currentPage >= totalPages}
                aria-label="Next products"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}

          <Link href="/collections/bestsellers" className="sadhna-view-all-btn">
            View all
          </Link>
        </div>
      </div>

      <ProductVideoModal
        isOpen={Boolean(activeVideoProduct)}
        onClose={() => setActiveVideoProduct(null)}
        product={activeVideoProduct}
        videoProducts={videoProducts}
        onSelectProduct={(prod) => setActiveVideoProduct(prod)}
      />
    </section>
  );
}
