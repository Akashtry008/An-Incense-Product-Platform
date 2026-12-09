import React, { useState, useRef, useEffect } from 'react';
import Link from '@/components/common/Link';
import { Heart, Star, Play } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { formatPrice } from '@/lib/utils';
import { flyToDestination } from '@/lib/flyAnimation';
import ProductVideoModal from './ProductVideoModal';

export default function ProductCard({ product, onPlayVideo }) {
  const { addToCart, isLoading } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const videoRef = useRef(null);

  const defaultVariant = product.variants?.find((v) => v.isDefault) || product.variants?.[0] || {};
  const [selectedVariant] = useState(defaultVariant);

  const primaryImage =
    product.images?.[0]?.url ||
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80';
  const secondaryImage = product.images?.[1]?.url || primaryImage;
  const videoUrl = product.videoUrl || product.video || null;

  const [hovered, setHovered] = useState(false);
  const [isLocalModalOpen, setIsLocalModalOpen] = useState(false);
  const isSaved = isWishlisted(product.id);

  // Smooth infinite video playback on hover (Video Mode)
  useEffect(() => {
    if (!videoRef.current || !videoUrl) return;

    if (hovered) {
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {});
      }
    } else {
      videoRef.current.pause();
      try {
        videoRef.current.currentTime = 0;
      } catch (e) {}
    }
  }, [hovered, videoUrl]);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedVariant.id) return;
    flyToDestination(e, 'cart');
    await addToCart(product.id, selectedVariant.id, 1);
  };

  const handleOpenVideo = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!videoUrl) return;
    if (typeof onPlayVideo === 'function') {
      onPlayVideo(product);
    } else {
      setIsLocalModalOpen(true);
    }
  };

  const ratingValue = Math.round(product.ratingAverage || 5);
  const reviewCount = product.ratingCount || 100;

  return (
    <>
      <article
        className="product-card"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Top Centered Pill Badge (Sadhna-style straddling top border) */}
        {product.badgeText && (
          <span className="product-card-top-badge">{product.badgeText}</span>
        )}

        {/* Curved Media Container */}
        <div className="product-card-media">
          <Link
            href={`/products/${product.slug}`}
            style={{ display: 'block', width: '100%', height: '100%', position: 'relative' }}
          >
            {/* Base Poster / Product Image */}
            <img
              src={hovered && !videoUrl ? secondaryImage : primaryImage}
              alt={product.title}
              loading="lazy"
            />

            {/* Hover Video Mode Layer */}
            {videoUrl && (
              <video
                ref={videoRef}
                src={videoUrl}
                poster={primaryImage}
                muted
                loop
                playsInline
                preload="metadata"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: hovered ? 1 : 0,
                  transition: 'opacity 0.25s ease',
                  pointerEvents: 'none',
                }}
              />
            )}
          </Link>

          {/* Subtle Wishlist Heart (appears cleanly on hover or when saved) */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isSaved) {
                flyToDestination(e, 'wishlist');
              }
              toggleWishlist(product.id, product.title);
            }}
            className={`wishlist-toggle-btn ${isSaved ? 'active' : ''}`}
            aria-label={isSaved ? 'Remove from wishlist' : 'Add to wishlist'}
          >
            <Heart size={14} fill={isSaved ? '#9B3828' : 'none'} color={isSaved ? '#9B3828' : '#1E1915'} />
          </button>

          {/* Clickable Video Play Button (Opens Shoppable Video Modal) */}
          {videoUrl && (
            <button
              type="button"
              onClick={handleOpenVideo}
              className="product-video-play-btn"
              aria-label={`Play video for ${product.title}`}
              title="Watch product video"
            >
              <Play size={14} fill="#FFFFFF" color="#FFFFFF" style={{ marginLeft: '2px' }} />
            </button>
          )}
        </div>

        {/* Clean Editorial Card Body */}
        <div className="product-card-body">
          <h3 className="product-card-title">
            <Link href={`/products/${product.slug}`} style={{ textDecoration: 'none', color: 'inherit' }}>
              <span>{product.title}</span>
              {product.subtitle && (
                <span className="product-card-subtitle">{product.subtitle}</span>
              )}
            </Link>
          </h3>

          {/* 5-Star Rating + Review Count */}
          <div className="product-card-rating">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
              {[...Array(5)].map((_, idx) => (
                <Star
                  key={idx}
                  size={12}
                  fill={idx < ratingValue ? '#D69A32' : '#E5DDD0'}
                  color={idx < ratingValue ? '#D69A32' : '#E5DDD0'}
                />
              ))}
            </div>
            <span>({reviewCount} reviews)</span>
          </div>

          {/* Price Row */}
          <div className="product-card-price-row">
            {selectedVariant.compareAtPrice && selectedVariant.compareAtPrice > selectedVariant.price && (
              <span className="compare-price">
                {formatPrice(selectedVariant.compareAtPrice, true)}
              </span>
            )}
            <span className="current-price">
              {formatPrice(selectedVariant.price, true)}
            </span>
          </div>

          {/* Full-Width Pill Add to Cart Button */}
          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={isLoading || selectedVariant.stockQuantity <= 0}
            className="product-add-pill-btn"
          >
            {selectedVariant.stockQuantity <= 0 ? 'Out of Stock' : 'Add to cart'}
          </button>
        </div>
      </article>

      {/* Fallback Standalone Video Modal (when rendered outside BestsellersSection) */}
      {!onPlayVideo && videoUrl && (
        <ProductVideoModal
          isOpen={isLocalModalOpen}
          onClose={() => setIsLocalModalOpen(false)}
          product={product}
        />
      )}
    </>
  );
}
