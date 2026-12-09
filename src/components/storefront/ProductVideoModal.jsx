import React, { useState, useRef, useEffect } from 'react';
import Link from '@/components/common/Link';
import {
  X,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Star,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { formatPrice } from '@/lib/utils';

export default function ProductVideoModal({
  isOpen,
  onClose,
  product,
  videoProducts = [],
  onSelectProduct,
}) {
  const { addToCart, isLoading } = useCart();
  const videoRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState(null);

  useEffect(() => {
    if (!product) return;
    const def = product.variants?.find((v) => v.isDefault) || product.variants?.[0] || {};
    setSelectedVariant(def);
    setProgress(0);
    setIsPlaying(true);
  }, [product]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowRight' && videoProducts.length > 1 && onSelectProduct) {
        const idx = videoProducts.findIndex((p) => p.id === product?.id);
        if (idx >= 0) onSelectProduct(videoProducts[(idx + 1) % videoProducts.length]);
      }
      if (e.key === 'ArrowLeft' && videoProducts.length > 1 && onSelectProduct) {
        const idx = videoProducts.findIndex((p) => p.id === product?.id);
        if (idx >= 0) onSelectProduct(videoProducts[(idx - 1 + videoProducts.length) % videoProducts.length]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose, product, videoProducts, onSelectProduct]);

  useEffect(() => {
    if (!isOpen || !videoRef.current) return;
    const vid = videoRef.current;
    vid.muted = isMuted;
    const p = vid.play();
    if (p !== undefined) {
      p.catch(() => {
        // Fallback to muted autoplay if browser blocks unmuted playback
        vid.muted = true;
        setIsMuted(true);
        vid.play().catch(() => {});
      });
    }
  }, [isOpen, product]);

  if (!isOpen || !product) return null;

  const videoUrl = product.videoUrl || product.video;
  const primaryImage =
    product.images?.[0]?.url ||
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80';
  const activeVariant = selectedVariant || product.variants?.[0] || {};
  const currentIdx = videoProducts.findIndex((p) => p.id === product.id);
  const hasMultiple = videoProducts.length > 1 && currentIdx >= 0 && typeof onSelectProduct === 'function';

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const next = !isMuted;
    videoRef.current.muted = next;
    setIsMuted(next);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current || !videoRef.current.duration) return;
    setProgress((videoRef.current.currentTime / videoRef.current.duration) * 100);
  };

  const handleSeek = (e) => {
    if (!videoRef.current || !videoRef.current.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = ratio * videoRef.current.duration;
    setProgress(ratio * 100);
  };

  const handleAdd = async () => {
    if (!activeVariant.id) return;
    await addToCart(product.id, activeVariant.id, 1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${product.title} Video Preview`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        backgroundColor: 'rgba(18, 15, 13, 0.84)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      {/* Prev Video Button */}
      {hasMultiple && (
        <button
          type="button"
          onClick={() => onSelectProduct(videoProducts[(currentIdx - 1 + videoProducts.length) % videoProducts.length])}
          aria-label="Previous product video"
          className="modal-nav-arrow prev"
        >
          <ChevronLeft size={20} />
        </button>
      )}

      {/* Next Video Button */}
      {hasMultiple && (
        <button
          type="button"
          onClick={() => onSelectProduct(videoProducts[(currentIdx + 1) % videoProducts.length])}
          aria-label="Next product video"
          className="modal-nav-arrow next"
        >
          <ChevronRight size={20} />
        </button>
      )}

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '860px',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: '#FFFDF9',
          borderRadius: '20px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
          border: '1px solid rgba(234, 224, 208, 0.5)',
        }}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close video modal"
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            zIndex: 20,
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            backgroundColor: 'rgba(30, 25, 21, 0.08)',
            color: '#1E1915',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={18} />
        </button>

        {/* Video Player Column */}
        <div
          style={{
            position: 'relative',
            backgroundColor: '#12100E',
            minHeight: '380px',
            maxHeight: '82vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
          onClick={togglePlay}
        >
          <video
            ref={videoRef}
            key={videoUrl}
            src={videoUrl}
            poster={primaryImage}
            loop
            playsInline
            onTimeUpdate={handleTimeUpdate}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            style={{
              width: '100%',
              height: '100%',
              maxHeight: '82vh',
              objectFit: 'cover',
              display: 'block',
            }}
          />

          {/* Center Play Indicator when paused */}
          {!isPlaying && (
            <div
              style={{
                position: 'absolute',
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                backgroundColor: 'rgba(30, 25, 21, 0.72)',
                border: '1px solid rgba(255, 255, 255, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFF',
                pointerEvents: 'none',
              }}
            >
              <Play size={26} fill="#FFF" style={{ marginLeft: '3px' }} />
            </div>
          )}

          {/* Bottom Video Controls Overlay */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              padding: '28px 16px 14px',
              background: 'linear-gradient(to top, rgba(14, 12, 10, 0.85), transparent)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            {/* Interactive Progress Bar */}
            <div
              onClick={handleSeek}
              style={{
                width: '100%',
                height: '4px',
                backgroundColor: 'rgba(255, 255, 255, 0.25)',
                borderRadius: '999px',
                cursor: 'pointer',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${progress}%`,
                  height: '100%',
                  backgroundColor: '#C5892F',
                  transition: 'width 0.1s linear',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={togglePlay}
                style={{
                  color: '#FFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 500,
                }}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={toggleMute}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(255, 255, 255, 0.16)',
                  color: '#FFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>
          </div>
        </div>

        {/* Shoppable Product Details Column */}
        <div
          style={{
            padding: '28px 26px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '18px',
            overflowY: 'auto',
            maxHeight: '82vh',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', paddingRight: '32px' }}>
              <img
                src={primaryImage}
                alt={product.title}
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '10px',
                  objectFit: 'cover',
                  border: '1px solid #EAE0D0',
                  flexShrink: 0,
                }}
              />
              <div>
                {product.badgeText && (
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: '#C5892F',
                      marginBottom: '2px',
                    }}
                  >
                    {product.badgeText}
                  </span>
                )}
                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '1.45rem',
                    fontWeight: 700,
                    color: '#1E1915',
                    lineHeight: 1.2,
                    margin: 0,
                  }}
                >
                  {product.title}
                </h3>
              </div>
            </div>

            {product.subtitle && (
              <p style={{ fontSize: '0.86rem', color: '#6E655E', marginBottom: '10px' }}>
                {product.subtitle}
              </p>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', gap: '2px' }}>
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={13} fill="#D69A32" color="#D69A32" />
                ))}
              </div>
              <span style={{ fontSize: '0.78rem', color: '#6E655E' }}>
                ({product.ratingCount || 100} reviews)
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', marginBottom: '16px' }}>
              {activeVariant.compareAtPrice && (
                <span style={{ fontSize: '0.95rem', color: '#9A9087', textDecoration: 'line-through' }}>
                  {formatPrice(activeVariant.compareAtPrice, true)}
                </span>
              )}
              <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#C5892F' }}>
                {formatPrice(activeVariant.price, true)}
              </span>
            </div>

            {product.shortDesc && (
              <p style={{ fontSize: '0.875rem', color: '#4A423B', lineHeight: 1.6, marginBottom: '18px' }}>
                {product.shortDesc}
              </p>
            )}

            {/* Variant Pills */}
            {product.variants && product.variants.length > 1 && (
              <div style={{ marginBottom: '18px' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6E655E', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
                  Select Pack
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {product.variants.map((v) => {
                    const isSelected = activeVariant.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '9999px',
                          border: isSelected ? '1.5px solid #C5892F' : '1px solid #E4D5BE',
                          backgroundColor: isSelected ? '#FCF7EE' : '#FFFFFF',
                          color: isSelected ? '#9D6616' : '#4A423B',
                          fontSize: '0.78rem',
                          fontWeight: isSelected ? 600 : 500,
                        }}
                      >
                        {v.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '12px', borderTop: '1px solid #EFE7DA' }}>
            <button
              type="button"
              onClick={handleAdd}
              disabled={isLoading || activeVariant.stockQuantity <= 0}
              className="product-add-pill-btn"
              style={{ height: '42px', fontSize: '0.9rem' }}
            >
              {activeVariant.stockQuantity <= 0 ? 'Out of Stock' : 'Add to cart'}
            </button>

            <Link
              href={`/products/${product.slug}`}
              onClick={onClose}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '9999px',
                border: '1px solid #E4D5BE',
                color: '#1E1915',
                fontSize: '0.84rem',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <span>View Product Details</span>
              <ExternalLink size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
