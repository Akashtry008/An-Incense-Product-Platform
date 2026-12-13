import React, { useState, useEffect, useRef } from 'react';
import Link from '@/components/common/Link';
import { useNavigate } from 'react-router-dom';
import {
  Star,
  Heart,
  ShoppingBag,
  Truck,
  ShieldCheck,
  Award,
  CheckCircle2,
  MapPin,
  Share2,
  Play,
  Clock,
  MessageCircleQuestion,
  Camera,
  Video,
  X,
  RefreshCw,
  Sparkles,
  Bell,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { formatPrice, calculateDiscount } from '@/lib/utils';
import { verifyIndianPincodeLive } from '@/lib/validation';
import { flyToDestination } from '@/lib/flyAnimation';
import ProductCard from './ProductCard';
import PermanentBundleBarModal from './PermanentBundleBarModal';

function getDispatchCountdownText() {
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setHours(16, 0, 0, 0);
  if (now >= cutoff) {
    return 'Dispatches tomorrow morning from our NCR warehouse';
  }
  const diffMs = cutoff.getTime() - now.getTime();
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `Order within ${hrs}h ${mins}m for Same-Day Dispatch`;
}

const DEFAULT_PRODUCT_QA = [
  {
    id: 'qa-1',
    author: 'Meera Iyer',
    question: 'Does this contain any black charcoal or synthetic bamboo dust?',
    answer: 'No. Every VedaPavitra incense, cone, and havan cup is crafted strictly without bamboo or black charcoal, using only pure wood resins, temple flower petals, and sacred herbs.',
    answeredBy: 'VedaPavitra Seva Team',
    date: 'Verified Guide',
  },
  {
    id: 'qa-2',
    author: 'Rajeshwar Tiwari',
    question: 'Is the smoke safe for children, elders, and indoor home mandirs?',
    answer: 'Yes, our low-smoke botanical blend releases subtle natural aroma without harsh soot or chemical Irritation.',
    answeredBy: 'VedaPavitra Seva Team',
    date: 'Verified Guide',
  },
];

export default function ProductDetailView({
  product,
  relatedProducts,
  reviews: initialReviews,
  questions: initialQuestions,
  reviewSummary: initialReviewSummary = null,
}) {
  const navigate = useNavigate();
  const { addToCart, isLoading } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { showToast } = useToast();
  const { user, openAuthModal } = useAuth();
  const ctaRef = useRef(null);

  // Active Variant & Subscribe & Save State
  const defaultVariant = product.variants?.find((v) => v.isDefault) || product.variants?.[0] || {};
  const [selectedVariant, setSelectedVariant] = useState(defaultVariant);
  const [quantity, setQuantity] = useState(1);
  const [purchaseType, setPurchaseType] = useState('ONE_TIME');
  const [cadenceDays, setCadenceDays] = useState(30);

  // Back-in-stock alert form
  const [stockAlertContact, setStockAlertContact] = useState('');
  const [stockAlertSent, setStockAlertSent] = useState(false);
  const [isSendingStockAlert, setIsSendingStockAlert] = useState(false);

  // Active Gallery Image & Video state
  const images = product.images || [];
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isVideoActive, setIsVideoActive] = useState(false);

  // Sticky Add-to-Cart visibility & Live Dispatch Timer
  const [showStickyAtc, setShowStickyAtc] = useState(false);
  const [countdownText, setCountdownText] = useState(getDispatchCountdownText);
  const [recentlyViewed, setRecentlyViewed] = useState([]);

  // PIN code checker state
  const [pinCode, setPinCode] = useState('');
  const [pinStatus, setPinStatus] = useState(null);

  // Accordion Tab state
  const [openTab, setOpenTab] = useState('description');

  // Reviews, Filtering, Sorting & Customer Q&A state
  const [reviews, setReviews] = useState(initialReviews || []);
  const [reviewSubTab, setReviewSubTab] = useState('reviews');
  const [ratingFilter, setRatingFilter] = useState('ALL');
  const [reviewSort, setReviewSort] = useState('RECENT');
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    name: '',
    reviewerAvatar: '',
    rating: 5,
    title: '',
    body: '',
    unboxingImages: [],
    unboxingVideo: '',
  });
  const [mediaUploading, setMediaUploading] = useState({ avatar: false, photos: false, video: false });
  const [reviewMediaLightbox, setReviewMediaLightbox] = useState(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [qaList, setQaList] = useState(
    Array.isArray(initialQuestions) && initialQuestions.length > 0 ? initialQuestions : DEFAULT_PRODUCT_QA
  );
  const [isAskOpen, setIsAskOpen] = useState(false);
  const [qaForm, setQaForm] = useState({ name: '', question: '' });
  const [isSubmittingQa, setIsSubmittingQa] = useState(false);

  // Frequently bought together bundle state
  const [bundleIncluded, setBundleIncluded] = useState(true);
  const bundleAddon = relatedProducts?.[0];

  // Reset variant when switching product & track Recently Viewed
  useEffect(() => {
    const defVar = product.variants?.find((v) => v.isDefault) || product.variants?.[0] || {};
    setSelectedVariant(defVar);
    setQuantity(1);
    setActiveImageIndex(0);
    setIsVideoActive(false);

    try {
      const stored = JSON.parse(localStorage.getItem('vp_recently_viewed') || '[]');
      const compact = {
        id: product.id,
        slug: product.slug,
        title: product.title,
        subtitle: product.subtitle,
        badgeText: product.badgeText,
        ratingAverage: product.ratingAverage,
        ratingCount: product.ratingCount,
        images: product.images?.slice(0, 2) || [],
        variants: product.variants?.slice(0, 1) || [],
      };
      const updated = [compact, ...stored.filter((p) => p.id !== product.id && p.slug !== product.slug)].slice(0, 6);
      localStorage.setItem('vp_recently_viewed', JSON.stringify(updated));
      setRecentlyViewed(updated.filter((p) => p.id !== product.id && p.slug !== product.slug).slice(0, 4));
    } catch {}

    setReviews(initialReviews || []);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/products/${encodeURIComponent(product.slug || product.id)}/questions`);
        const data = await res.json();
        if (!cancelled && data.success && Array.isArray(data.questions)) {
          setQaList(data.questions.length > 0 ? data.questions : DEFAULT_PRODUCT_QA);
        }
      } catch {
        if (!cancelled) {
          setQaList(Array.isArray(initialQuestions) && initialQuestions.length > 0 ? initialQuestions : DEFAULT_PRODUCT_QA);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [product, initialReviews, initialQuestions]);

  // Prefill reviewer identity cleanly from logged-in account
  const loggedInName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email?.split('@')[0] || user.phone || 'Verified Devotee'
    : '';
  const loggedInAvatar = user?.avatar || user?.profilePhoto || '';

  useEffect(() => {
    if (isReviewModalOpen && user) {
      setReviewForm((prev) => ({
        ...prev,
        name: loggedInName,
        reviewerAvatar: loggedInAvatar,
      }));
    }
  }, [isReviewModalOpen, user, loggedInName, loggedInAvatar]);

  // Live Same-Day Dispatch timer
  useEffect(() => {
    const id = setInterval(() => setCountdownText(getDispatchCountdownText()), 60000);
    return () => clearInterval(id);
  }, []);

  // Sticky Add-to-Cart Observer (matches Sadhna.co sticky-atc)
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyAtc(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [product?.id]);

  const discount = calculateDiscount(selectedVariant.price, selectedVariant.compareAtPrice);
  const isSaved = isWishlisted(product.id);

  const isOutOfStock = selectedVariant?.stockQuantity !== undefined && Number(selectedVariant.stockQuantity) <= 0;
  const subscriptionUnitPrice = Math.max(1, Math.round(Number(selectedVariant?.price || 0) * 0.85));

  const handleAddToCart = async (e) => {
    if (e) flyToDestination(e, 'cart');
    if (!selectedVariant.id || isOutOfStock) return;
    await addToCart(product.id, selectedVariant.id, quantity, {
      purchaseType,
      cadenceDays,
    });
  };

  const handleSubscribeStockAlert = async (e) => {
    e.preventDefault();
    const val = stockAlertContact.trim();
    if (!val) {
      showToast('Please enter your email or WhatsApp mobile number', 'error');
      return;
    }
    const isEmail = val.includes('@');
    setIsSendingStockAlert(true);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(product.slug || product.id)}/stock-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId: selectedVariant.id,
          email: isEmail ? val : undefined,
          phone: !isEmail ? val : undefined,
          channel: isEmail ? 'EMAIL' : 'WHATSAPP',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStockAlertSent(true);
        showToast(data.message || 'Restock alert saved!', 'success');
      } else {
        showToast(data.detail || 'Could not register restock alert', 'error');
      }
    } catch {
      showToast('Network error saving restock alert', 'error');
    } finally {
      setIsSendingStockAlert(false);
    }
  };

  const handleBuyNow = async () => {
    if (!selectedVariant.id || isOutOfStock) return;
    await addToCart(product.id, selectedVariant.id, quantity, {
      purchaseType,
      cadenceDays,
    });
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          navigate('/checkout');
          return;
        }
      }
    } catch (e) {}
    openAuthModal({ mode: 'phone', redirectTo: '/checkout' });
  };

  const checkPinCode = async (e) => {
    e.preventDefault();
    const cleaned = String(pinCode || '').replace(/\D/g, '').slice(0, 6);
    setPinCode(cleaned);
    setPinStatus({ success: true, message: 'Checking Indian PIN code availability...' });
    const check = await verifyIndianPincodeLive(cleaned);
    if (!check.valid) {
      setPinStatus({ success: false, message: check.error || 'Please enter a valid 6-digit Indian PIN code' });
      return;
    }
    const locLabel = [check.area, check.city || check.suggestedCity, check.state || check.suggestedState]
      .filter(Boolean)
      .join(', ');
    setPinStatus({
      success: true,
      message: `Delivery available for PIN ${check.pin}${locLabel ? ` (${locLabel})` : ''}! Dispatches within 24 hrs (Transit: 2-4 business days).`,
    });
  };

  const handleUploadReviewMedia = async (files, kind) => {
    if (!files || files.length === 0) return;
    setMediaUploading((prev) => ({ ...prev, [kind]: true }));
    try {
      if (kind === 'avatar') {
        const fd = new FormData();
        fd.append('file', files[0]);
        const res = await fetch('/api/reviews/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success && data.url) {
          setReviewForm((prev) => ({ ...prev, reviewerAvatar: data.url }));
          showToast('Profile photo uploaded!', 'success');
        } else {
          showToast(data.detail || 'Could not upload profile photo', 'error');
        }
      } else if (kind === 'photos') {
        const uploadedUrls = [];
        for (const file of Array.from(files)) {
          const fd = new FormData();
          fd.append('file', file);
          const res = await fetch('/api/reviews/upload', { method: 'POST', body: fd });
          const data = await res.json();
          if (data.success && data.url) uploadedUrls.push(data.url);
        }
        if (uploadedUrls.length > 0) {
          setReviewForm((prev) => ({
            ...prev,
            unboxingImages: [...prev.unboxingImages, ...uploadedUrls],
          }));
          showToast(`${uploadedUrls.length} unboxing photo(s) attached!`, 'success');
        } else {
          showToast('Upload failed for selected photos', 'error');
        }
      } else if (kind === 'video') {
        const fd = new FormData();
        fd.append('file', files[0]);
        const res = await fetch('/api/reviews/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success && data.url) {
          setReviewForm((prev) => ({ ...prev, unboxingVideo: data.url }));
          showToast('Unboxing video uploaded!', 'success');
        } else {
          showToast(data.detail || 'Video upload failed (max 35 MB MP4/WebM/MOV)', 'error');
        }
      }
    } catch {
      showToast('Upload failed. Please check your connection.', 'error');
    } finally {
      setMediaUploading((prev) => ({ ...prev, [kind]: false }));
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      showToast('Please sign in first to submit a review', 'info');
      setIsReviewModalOpen(false);
      openAuthModal({ mode: 'phone' });
      return;
    }
    if (!reviewForm.body.trim()) {
      showToast('Please write your review details', 'error');
      return;
    }
    setIsSubmittingReview(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('vedapavitra_token') : null;
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          productId: product.id,
          productSlug: product.slug,
          reviewerName: loggedInName,
          reviewerAvatar: loggedInAvatar || undefined,
          rating: Number(reviewForm.rating),
          title: reviewForm.title.trim(),
          body: reviewForm.body.trim(),
          unboxingImages: reviewForm.unboxingImages,
          unboxingVideo: reviewForm.unboxingVideo || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setReviews([data.data || data.review, ...reviews]);
        showToast('Review & unboxing media published!', 'success');
        setIsReviewModalOpen(false);
        setReviewForm({
          name: '',
          reviewerAvatar: '',
          rating: 5,
          title: '',
          body: '',
          unboxingImages: [],
          unboxingVideo: '',
        });
      } else {
        showToast(data.detail || data.error?.message || 'Submission failed', 'error');
      }
    } catch {
      showToast('Could not submit review right now.', 'error');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: product.title,
        url: window.location.href,
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      showToast('Product link copied to clipboard', 'info');
    }
  };

  return (
    <div style={{ padding: '24px 0 80px' }}>
      <div className="container">
        {/* Breadcrumbs */}
        <div style={{ fontSize: '0.8125rem', color: '#6B635B', marginBottom: '24px' }}>
          <Link href="/" style={{ color: '#1C1917' }}>Home</Link> &gt;{' '}
          <Link href="/collections" style={{ color: '#1C1917' }}>Collections</Link> &gt;{' '}
          <span style={{ color: '#C8822A', fontWeight: 500 }}>{product.title}</span>
        </div>

        {/* Top Split Section: Gallery & Buying Box */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
            gap: 'clamp(24px, 4vw, 48px)',
            marginBottom: '64px',
          }}
        >
          {/* Gallery Side */}
          <div>
            {/* Main Stage Image / Video */}
            <div
              style={{
                position: 'relative',
                aspectRatio: '1 / 1',
                backgroundColor: '#F6F1EA',
                borderRadius: '16px',
                overflow: 'hidden',
                border: '1px solid #EAE3D6',
                marginBottom: '16px',
              }}
            >
              {product.videoUrl && isVideoActive ? (
                <video
                  src={product.videoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <img
                  src={images[activeImageIndex]?.url || 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=1000&q=80'}
                  alt={product.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}

              {/* Video Toggle Button if product has video */}
              {product.videoUrl && (
                <button
                  type="button"
                  onClick={() => setIsVideoActive(!isVideoActive)}
                  style={{
                    position: 'absolute',
                    bottom: '16px',
                    left: '16px',
                    backgroundColor: isVideoActive ? '#C8822A' : 'rgba(28, 25, 23, 0.85)',
                    backdropFilter: 'blur(6px)',
                    color: '#FFF',
                    padding: '8px 14px',
                    borderRadius: '24px',
                    border: 'none',
                    fontSize: '0.785rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                    zIndex: 2,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Play size={14} fill="#FFF" />
                  {isVideoActive ? 'View Photo' : 'Watch Product Video'}
                </button>
              )}

              {product.badgeText && (
                <span className="product-badge" style={{ top: '16px', left: '16px', fontSize: '0.75rem', padding: '6px 12px', zIndex: 2 }}>
                  {product.badgeText}
                </span>
              )}

              <button
                onClick={handleShare}
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(255, 255, 255, 0.9)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#1C1917',
                  cursor: 'pointer',
                }}
                aria-label="Share product"
              >
                <Share2 size={18} />
              </button>
            </div>

            {/* Thumbnail Strip */}
            {images.length > 1 && (
              <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '8px' }}>
                {images.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    onClick={() => setActiveImageIndex(idx)}
                    style={{
                      width: '76px',
                      height: '76px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      border: activeImageIndex === idx ? '2px solid #C8822A' : '1px solid #EAE3D6',
                      padding: '2px',
                      backgroundColor: '#FFF',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <img src={img.url} alt="Thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details & Action Column */}
          <div>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#C8822A', fontWeight: 600 }}>
              {product.brand || 'VedaPavitra'}
            </span>

            <h1 className="heading-display" style={{ fontSize: 'clamp(1.75rem, 3vw, 2.5rem)', margin: '6px 0 10px', lineHeight: 1.2 }}>
              {product.title}
            </h1>

            {product.subtitle && (
              <p style={{ color: '#6B635B', fontSize: '1rem', marginBottom: '16px' }}>
                {product.subtitle}
              </p>
            )}

            {/* Rating Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', gap: '2px', color: '#D48B28' }}>
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={16} fill="#D48B28" />
                ))}
              </div>
              <span style={{ fontWeight: 600, fontSize: '0.9375rem' }}>{product.ratingAverage || 4.9}</span>
              <span style={{ color: '#6B635B', fontSize: '0.875rem' }}>
                ({reviews.length || product.ratingCount || 100} verified reviews)
              </span>
            </div>

            {/* Pricing Section */}
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: '12px',
                padding: '16px 0',
                borderTop: '1px solid #EAE3D6',
                borderBottom: '1px solid #EAE3D6',
                marginBottom: '24px',
              }}
            >
              <span style={{ fontSize: '1.75rem', fontWeight: 700, color: '#1C1917' }}>
                {formatPrice(selectedVariant.price)}
              </span>

              {selectedVariant.compareAtPrice && (
                <span style={{ fontSize: '1.1rem', color: '#948A7F', textDecoration: 'line-through' }}>
                  {formatPrice(selectedVariant.compareAtPrice)}
                </span>
              )}

              {discount > 0 && (
                <span className="discount-badge" style={{ fontSize: '0.8125rem', padding: '4px 8px' }}>
                  SAVE {discount}%
                </span>
              )}

              <span style={{ fontSize: '0.75rem', color: '#6B635B', marginLeft: 'auto' }}>
                Inclusive of all taxes
              </span>
            </div>

            {/* Variant Selector */}
            {product.variants && product.variants.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '8px', color: '#1C1917' }}>
                  Select Pack Size: <span style={{ color: '#C8822A' }}>{selectedVariant.title}</span>
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  {product.variants.map((v) => {
                    const isSelected = selectedVariant.id === v.id;
                    return (
                      <button
                        key={v.id}
                        onClick={() => setSelectedVariant(v)}
                        style={{
                          padding: '10px 16px',
                          borderRadius: '8px',
                          border: isSelected ? '2px solid #C8822A' : '1px solid #D4C9B8',
                          backgroundColor: isSelected ? '#FDF6EC' : '#FFF',
                          color: isSelected ? '#C8822A' : '#1C1917',
                          fontWeight: isSelected ? 600 : 400,
                          fontSize: '0.875rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        {isSelected && <CheckCircle2 size={14} color="#C8822A" />}
                        {v.title} — {formatPrice(v.price)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stock & Live Same-Day Dispatch Countdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '18px' }}>
              {isOutOfStock ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', color: '#DC2626', fontWeight: 600 }}>
                  <Bell size={16} />
                  <span>Currently Out of Stock — Fresh Temple Batch Preparing</span>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', color: '#1E5E3A', fontWeight: 500 }}>
                  <CheckCircle2 size={16} />
                  <span>In Stock — Ready for sacred dispatch from our NCR warehouse</span>
                </div>
              )}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#9B3828', fontWeight: 600 }}>
                <Clock size={14} />
                <span>{countdownText}</span>
              </div>
            </div>

            {/* Smart Purchase Mode: One-Time vs Subscribe & Save 15% */}
            {!isOutOfStock && (
              <div
                style={{
                  border: '1px solid #E5D7C3',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  marginBottom: '18px',
                  backgroundColor: '#FFFDF9',
                }}
              >
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 14px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #EFE5D5',
                    backgroundColor: purchaseType === 'ONE_TIME' ? '#FAF4EA' : '#FFF',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '0.86rem', fontWeight: 600, color: '#1C1917' }}>
                    <input
                      type="radio"
                      name="vp-purchase-type"
                      checked={purchaseType === 'ONE_TIME'}
                      onChange={() => setPurchaseType('ONE_TIME')}
                      style={{ accentColor: '#C8822A' }}
                    />
                    One-Time Purchase
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1C1917' }}>
                    {formatPrice(selectedVariant.price)}
                  </span>
                </label>

                <div
                  style={{
                    padding: '11px 14px',
                    backgroundColor: purchaseType === 'SUBSCRIPTION' ? '#F3FAF6' : '#FFF',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      gap: '10px',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '0.86rem', fontWeight: 700, color: '#166534' }}>
                      <input
                        type="radio"
                        name="vp-purchase-type"
                        checked={purchaseType === 'SUBSCRIPTION'}
                        onChange={() => setPurchaseType('SUBSCRIPTION')}
                        style={{ accentColor: '#1E5E3A' }}
                      />
                      <RefreshCw size={14} /> Subscribe &amp; Save 15% (Auto-Refill)
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1E5E3A' }}>
                      {formatPrice(subscriptionUnitPrice)}
                    </span>
                  </label>

                  {purchaseType === 'SUBSCRIPTION' && (
                    <div style={{ marginTop: '10px', paddingLeft: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.76rem', color: '#4B5563' }}>
                        Deliver fresh pack automatically • Pause or cancel anytime
                      </span>
                      <select
                        value={cadenceDays}
                        onChange={(e) => setCadenceDays(Number(e.target.value))}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #86EFAC',
                          backgroundColor: '#FFF',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: '#166534',
                        }}
                      >
                        <option value={15}>Every 15 Days</option>
                        <option value={30}>Every 30 Days (Recommended)</option>
                        <option value={60}>Every 60 Days</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Out-of-Stock Notify Me Inline Card OR Quantity Stepper & CTAs */}
            {isOutOfStock ? (
              <div
                ref={ctaRef}
                style={{
                  backgroundColor: '#FFF7ED',
                  border: '1.5px solid #FDBA74',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', color: '#9A3412', fontWeight: 700, fontSize: '0.92rem' }}>
                  <Bell size={16} /> Notify Me When Back in Stock
                </div>
                <p style={{ fontSize: '0.8rem', color: '#7C2D12', margin: '0 0 12px', lineHeight: 1.45 }}>
                  Leave your Email or WhatsApp number and get notified the moment this fresh batch returns.
                </p>
                {stockAlertSent ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#166534', fontWeight: 600, fontSize: '0.84rem' }}>
                    <CheckCircle2 size={16} /> Priority alert registered! We will notify you first.
                  </div>
                ) : (
                  <form onSubmit={handleSubscribeStockAlert} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      required
                      placeholder="Email or 10-digit WhatsApp number"
                      value={stockAlertContact}
                      onChange={(e) => setStockAlertContact(e.target.value)}
                      style={{
                        flex: '1 1 200px',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #FDBA74',
                        backgroundColor: '#FFF',
                        fontSize: '0.85rem',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={isSendingStockAlert}
                      className="btn-primary"
                      style={{ padding: '9px 16px', fontSize: '0.84rem', whiteSpace: 'nowrap' }}
                    >
                      {isSendingStockAlert ? 'Saving...' : 'Notify Me'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div ref={ctaRef} style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <div className="cart-stepper" style={{ height: '48px', padding: '0 8px' }}>
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    style={{ width: '32px', height: '100%', fontSize: '1.1rem' }}
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <span style={{ fontSize: '1rem', minWidth: '32px', textAlign: 'center' }}>{quantity}</span>
                  <button
                    onClick={() => setQuantity(quantity + 1)}
                    style={{ width: '32px', height: '100%', fontSize: '1.1rem' }}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <button
                  onClick={(e) => handleAddToCart(e)}
                  disabled={isLoading}
                  className="btn-primary"
                  style={{ flex: 1, minWidth: '160px', height: '48px', fontSize: '0.96rem' }}
                >
                  <ShoppingBag size={18} />{' '}
                  {purchaseType === 'SUBSCRIPTION'
                    ? `Subscribe — ${formatPrice(subscriptionUnitPrice * quantity)}`
                    : 'Add to Cart'}
                </button>

                <button
                  onClick={handleBuyNow}
                  className="btn-secondary"
                  style={{
                    flex: 1,
                    minWidth: '150px',
                    height: '48px',
                    fontSize: '0.96rem',
                    backgroundColor: '#1C1917',
                    color: '#FFF',
                    borderColor: '#1C1917',
                  }}
                >
                  Buy Now
                </button>

                <button
                  onClick={(e) => {
                    if (!isSaved) {
                      flyToDestination(e, 'wishlist');
                    }
                    toggleWishlist(product.id, product.title);
                  }}
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '8px',
                    border: '1px solid #D4C9B8',
                    backgroundColor: '#FFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                  aria-label={isSaved ? 'Remove from wishlist' : 'Add to wishlist'}
                >
                  <Heart size={20} fill={isSaved ? '#9B3828' : 'none'} color={isSaved ? '#9B3828' : '#1C1917'} />
                </button>
              </div>
            )}

            {/* Indian PIN Code Delivery Transit Checker */}
            <div
              style={{
                backgroundColor: '#FAF8F5',
                border: '1px solid #EAE3D6',
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '28px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', fontWeight: 600, marginBottom: '8px' }}>
                <MapPin size={16} color="#C8822A" /> Check Delivery Estimate
              </div>

              <form onSubmit={checkPinCode} style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="Enter 6-digit PIN code"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D4C9B8',
                    backgroundColor: '#FFF',
                    fontSize: '0.875rem',
                  }}
                />
                <button type="submit" className="btn-secondary" style={{ padding: '8px 14px', fontSize: '0.8125rem' }}>
                  Check
                </button>
              </form>

              {pinStatus && (
                <p
                  style={{
                    fontSize: '0.8125rem',
                    marginTop: '8px',
                    color: pinStatus.success ? '#1E5E3A' : '#9B3828',
                    fontWeight: 500,
                  }}
                >
                  {pinStatus.message}
                </p>
              )}
            </div>

            {/* Purity Highlights Box */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8125rem', color: '#44403C' }}>
                <ShieldCheck size={16} color="#C8822A" /> 100% Bambooless Core
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8125rem', color: '#44403C' }}>
                <ShieldCheck size={16} color="#C8822A" /> Zero Black Charcoal
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8125rem', color: '#44403C' }}>
                <Truck size={16} color="#C8822A" /> Free Shipping &gt; ₹499
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8125rem', color: '#44403C' }}>
                <Award size={16} color="#C8822A" /> Pure Sacred Resins
              </div>
            </div>
          </div>
        </div>

        {/* Tabbed / Accordion Product Details */}
        <div style={{ backgroundColor: '#FFF', border: '1px solid #EAE3D6', borderRadius: '12px', overflow: 'hidden', marginBottom: '64px' }}>
          {/* Tab Navigation */}
          <div style={{ display: 'flex', borderBottom: '1px solid #EAE3D6', backgroundColor: '#FAF8F5', overflowX: 'auto' }}>
            {[
              { id: 'description', label: 'Description & Vidhi' },
              { id: 'ingredients', label: 'Sacred Ingredients' },
              { id: 'benefits', label: 'Spiritual Benefits' },
              { id: 'shipping', label: 'Shipping & Replacement' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setOpenTab(tab.id)}
                style={{
                  padding: '16px 24px',
                  fontWeight: 600,
                  fontSize: '0.9375rem',
                  borderBottom: openTab === tab.id ? '2px solid #C8822A' : 'none',
                  color: openTab === tab.id ? '#C8822A' : '#6B635B',
                  backgroundColor: openTab === tab.id ? '#FFF' : 'transparent',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ padding: '32px', lineHeight: 1.8, color: '#44403C', fontSize: '0.95rem' }}>
            {openTab === 'description' && (
              <div>
                <p style={{ marginBottom: '16px' }}>{product.description}</p>
                {product.usageGuide && (
                  <div style={{ marginTop: '20px', padding: '16px', backgroundColor: '#FDF6EC', borderRadius: '8px' }}>
                    <h4 style={{ fontWeight: 600, color: '#C8822A', marginBottom: '6px' }}>Vidhi / Burning Instructions:</h4>
                    <p>{product.usageGuide}</p>
                  </div>
                )}
              </div>
            )}

            {openTab === 'ingredients' && (
              <div>
                <h4 style={{ fontWeight: 600, marginBottom: '8px', color: '#1C1917' }}>Pure Botanical Composition:</h4>
                <p>{product.ingredients || 'Hand-blended natural resins, dried flower extracts, botanical joss powder, and essential oils.'}</p>
              </div>
            )}

            {openTab === 'benefits' && (
              <div>
                <h4 style={{ fontWeight: 600, marginBottom: '8px', color: '#1C1917' }}>Prana & Spiritual Elevation:</h4>
                <p>{product.benefits || 'Promotes deep mental tranquility, clears room static, and sanctifies prayer spaces without respiratory distress.'}</p>
              </div>
            )}

            {openTab === 'shipping' && (
              <div>
                <h4 style={{ fontWeight: 600, marginBottom: '8px', color: '#1C1917' }}>Pan-India Fulfillment Guarantee:</h4>
                <p>
                  {product.shippingInfo ||
                    'All orders are dispatched in eco-friendly protective packaging within 24 hours. Because pooja samagri is sacred, opened packs cannot be returned, but if any item reaches you damaged, we dispatch a 100% free courier replacement within 24 hours of receiving your photo on care@vedapavitra.com.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Frequently Bought Together Bundle */}
        {bundleAddon && (
          <div
            style={{
              backgroundColor: '#FAF8F5',
              border: '1px solid #EAE3D6',
              borderRadius: '12px',
              padding: '28px',
              marginBottom: '64px',
            }}
          >
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.35rem', marginBottom: '16px' }}>
              Frequently Bought Together
            </h3>

            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <img
                  src={images[0]?.url}
                  alt={product.title}
                  style={{ width: '64px', height: '64px', borderRadius: '8px', objectFit: 'cover' }}
                />
                <span style={{ fontSize: '1.2rem', color: '#6B635B' }}>+</span>
                <img
                  src={bundleAddon.images?.[0]?.url}
                  alt={bundleAddon.title}
                  style={{ width: '64px', height: '64px', borderRadius: '8px', objectFit: 'cover' }}
                />
              </div>

              <div style={{ flex: 1, minWidth: '220px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={bundleIncluded}
                    onChange={(e) => setBundleIncluded(e.target.checked)}
                    style={{ accentColor: '#C8822A', width: '16px', height: '16px' }}
                  />
                  <span>
                    Include <strong>{bundleAddon.title}</strong> ({formatPrice(bundleAddon.variants?.[0]?.price)})
                  </span>
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div>
                  <span style={{ fontSize: '0.8125rem', color: '#6B635B', display: 'block' }}>Bundle Total:</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 700, color: '#C8822A' }}>
                    {formatPrice(selectedVariant.price + (bundleIncluded ? bundleAddon.variants?.[0]?.price || 0 : 0))}
                  </span>
                </div>

                <button
                  onClick={async (e) => {
                    flyToDestination(e, 'cart');
                    await addToCart(product.id, selectedVariant.id, 1);
                    if (bundleIncluded && bundleAddon.variants?.[0]?.id) {
                      await addToCart(bundleAddon.id, bundleAddon.variants[0].id, 1);
                    }
                  }}
                  className="btn-primary"
                  style={{ padding: '10px 20px', fontSize: '0.875rem' }}
                >
                  Add Both to Cart
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Customer Reviews & Q&A Section (Sadhna-style Widget) */}
        <div style={{ marginBottom: '64px' }} id="reviews-section">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <h3 className="heading-display" style={{ fontSize: '2rem' }}>
                Customer Reflections &amp; Q&amp;A
              </h3>
              <p style={{ color: '#6B635B', fontSize: '0.9rem' }}>
                {product.ratingAverage || 4.9} / 5.0 average across {reviews.length || product.ratingCount || 100} authentic devotee evaluations
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setReviewSubTab('qa');
                  setIsAskOpen(true);
                }}
                className="btn-secondary"
                style={{ padding: '10px 18px', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <MessageCircleQuestion size={15} /> Ask a Question
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    showToast('Please sign in to share a verified review', 'info');
                    openAuthModal({ mode: 'phone' });
                    return;
                  }
                  setIsReviewModalOpen(true);
                }}
                className="btn-primary"
                style={{ padding: '10px 18px', fontSize: '0.85rem' }}
              >
                Write a Review
              </button>
            </div>
          </div>

          {/* AI Review Summarizer: "What Devotees Loved" */}
          {(initialReviewSummary || reviews.length > 0) && (
            <div
              style={{
                background: 'linear-gradient(135deg, #FFFDF9 0%, #FDF4E6 100%)',
                border: '1px solid #E6D3B3',
                borderRadius: '14px',
                padding: '18px 22px',
                marginBottom: '20px',
                boxShadow: '0 2px 12px rgba(200, 130, 42, 0.06)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, color: '#9D6616', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Sparkles size={15} color="#C8822A" /> What Devotees Loved
                </span>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#1E5E3A' }}>
                  {initialReviewSummary?.verifiedPct ?? 100}% Verified Buyers
                  {(initialReviewSummary?.mediaCount || 0) > 0 ? ` • ${initialReviewSummary.mediaCount} with Unboxing Media` : ''}
                </span>
              </div>
              <p style={{ fontSize: '0.9rem', color: '#3E362E', lineHeight: 1.55, margin: '0 0 12px' }}>
                {initialReviewSummary?.summarySentence ||
                  `Devotees consistently praise ${product.title} for its pure botanical aroma, calm low-smoke burn, and plastic-free sacred packaging.`}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {(
                  initialReviewSummary?.highlightTags || [
                    { label: 'Low & Clean Smoke', mentions: 1 },
                    { label: 'Pure Botanical Aroma', mentions: 1 },
                    { label: 'Safe for Daily Puja', mentions: 1 },
                  ]
                ).map((tag, idx) => (
                  <span
                    key={idx}
                    style={{
                      padding: '4px 11px',
                      borderRadius: '999px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2CEAF',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      color: '#4A3828',
                    }}
                  >
                    ✓ {tag.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Sub-Tabs: Reviews vs Questions & Answers */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid #EAE3D6', paddingBottom: '12px', marginBottom: '20px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setReviewSubTab('reviews')}
                style={{
                  padding: '7px 16px',
                  borderRadius: '999px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  backgroundColor: reviewSubTab === 'reviews' ? '#1E1915' : '#FAF7F2',
                  color: reviewSubTab === 'reviews' ? '#FFF' : '#6B635B',
                  border: '1px solid #EAE3D6',
                }}
              >
                Reviews ({reviews.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewSubTab('qa')}
                style={{
                  padding: '7px 16px',
                  borderRadius: '999px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  backgroundColor: reviewSubTab === 'qa' ? '#1E1915' : '#FAF7F2',
                  color: reviewSubTab === 'qa' ? '#FFF' : '#6B635B',
                  border: '1px solid #EAE3D6',
                }}
              >
                Questions ({qaList.length})
              </button>
            </div>

            {reviewSubTab === 'reviews' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {['ALL', 'MEDIA', '5', '4'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRatingFilter(f)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '999px',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      border: ratingFilter === f ? '1px solid #C8822A' : '1px solid #EAE3D6',
                      backgroundColor: ratingFilter === f ? '#FDF6EC' : '#FFF',
                      color: ratingFilter === f ? '#C8822A' : '#6B635B',
                      cursor: 'pointer',
                    }}
                  >
                    {f === 'ALL' ? 'See All' : f === 'MEDIA' ? 'With Media' : `${f} ★`}
                  </button>
                ))}
                <select
                  value={reviewSort}
                  onChange={(e) => setReviewSort(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid #EAE3D6',
                    backgroundColor: '#FFF',
                    fontSize: '0.8rem',
                    color: '#1C1917',
                  }}
                >
                  <option value="RECENT">Most Recent</option>
                  <option value="HIGHEST">Highest Rating</option>
                  <option value="LOWEST">Lowest Rating</option>
                </select>
              </div>
            )}
          </div>

          {reviewSubTab === 'reviews' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {[...reviews]
                .filter((rev) => {
                  if (ratingFilter === 'ALL') return true;
                  if (ratingFilter === 'MEDIA') {
                    return (Array.isArray(rev.unboxingImages) && rev.unboxingImages.length > 0) || Boolean(rev.unboxingVideo);
                  }
                  return Number(rev.rating || 5) === Number(ratingFilter);
                })
                .sort((a, b) => {
                  if (reviewSort === 'HIGHEST') return (b.rating || 5) - (a.rating || 5);
                  if (reviewSort === 'LOWEST') return (a.rating || 5) - (b.rating || 5);
                  return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
                })
                .map((rev) => {
                  const initials = (rev.reviewerName || 'D').trim().charAt(0).toUpperCase();
                  const photos = Array.isArray(rev.unboxingImages) ? rev.unboxingImages : [];
                  return (
                    <div
                      key={rev.id}
                      style={{
                        backgroundColor: '#FFF',
                        border: '1px solid #EAE3D6',
                        borderRadius: '12px',
                        padding: '22px',
                        boxShadow: '0 2px 10px rgba(28, 25, 23, 0.03)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {rev.reviewerAvatar ? (
                            <button
                              type="button"
                              onClick={() =>
                                setReviewMediaLightbox({
                                  type: 'avatar',
                                  url: rev.reviewerAvatar,
                                  title: rev.reviewerName || 'Devotee',
                                })
                              }
                              title="View profile photo"
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '50%',
                                overflow: 'hidden',
                                padding: 0,
                                border: '2px solid #E8D5B7',
                                cursor: 'zoom-in',
                                backgroundColor: '#FAF5EC',
                                flexShrink: 0,
                              }}
                            >
                              <img
                                src={rev.reviewerAvatar}
                                alt={rev.reviewerName || 'Reviewer'}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            </button>
                          ) : (
                            <div
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '50%',
                                backgroundColor: '#FDF4E6',
                                border: '1.5px solid #E8D5B7',
                                color: '#A3681C',
                                fontWeight: 700,
                                fontSize: '0.95rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {initials}
                            </div>
                          )}
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#1C1917' }}>
                                {rev.reviewerName || 'Verified Devotee'}
                              </span>
                              {rev.isVerified !== false && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.73rem', color: '#1E5E3A', fontWeight: 600 }}>
                                  <CheckCircle2 size={13} /> Verified Buyer
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: '2px', color: '#D48B28', marginTop: '2px' }}>
                              {[...Array(rev.rating || 5)].map((_, i) => (
                                <Star key={i} size={14} fill="#D48B28" />
                              ))}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: '#948A7F' }}>
                          {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('en-IN') : 'Recently'}
                        </span>
                      </div>

                      {rev.title && (
                        <h4 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '6px', color: '#1C1917' }}>
                          {rev.title}
                        </h4>
                      )}

                      <p style={{ color: '#575049', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: photos.length > 0 || rev.unboxingVideo ? '14px' : '0' }}>
                        {rev.body}
                      </p>

                      {(photos.length > 0 || rev.unboxingVideo) && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-start', paddingTop: '10px', borderTop: '1px dashed #EFE8DC' }}>
                          {photos.map((imgUrl, idx) => (
                            <button
                              key={`${rev.id}-img-${idx}`}
                              type="button"
                              onClick={() =>
                                setReviewMediaLightbox({
                                  type: 'image',
                                  url: imgUrl,
                                  title: `${rev.reviewerName || 'Customer'} Unboxing Photo`,
                                })
                              }
                              style={{
                                width: '88px',
                                height: '88px',
                                borderRadius: '8px',
                                overflow: 'hidden',
                                border: '1px solid #E5DCCB',
                                padding: 0,
                                cursor: 'zoom-in',
                                backgroundColor: '#FAF7F2',
                              }}
                            >
                              <img
                                src={imgUrl}
                                alt={`Unboxing photo ${idx + 1}`}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                            </button>
                          ))}

                          {rev.unboxingVideo && (
                            <div
                              className="vp-review-video-card"
                              style={{
                                width: 'min(220px, 100%)',
                                borderRadius: '8px',
                                overflow: 'hidden',
                                border: '1px solid #E5DCCB',
                                backgroundColor: '#141210',
                                position: 'relative',
                              }}
                            >
                              <video
                                src={rev.unboxingVideo}
                                controls
                                playsInline
                                preload="metadata"
                                style={{ width: '100%', height: '120px', objectFit: 'cover', display: 'block' }}
                              />
                              <span
                                style={{
                                  display: 'block',
                                  fontSize: '0.68rem',
                                  fontWeight: 600,
                                  color: '#E8D5B7',
                                  padding: '4px 8px',
                                  backgroundColor: '#1C1917',
                                }}
                              >
                                Unboxing Video
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {isAskOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!qaForm.question.trim() || isSubmittingQa) return;
                    setIsSubmittingQa(true);
                    try {
                      const res = await fetch(`/api/products/${encodeURIComponent(product.slug || product.id)}/questions`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          authorName: qaForm.name.trim() || 'Devotee',
                          question: qaForm.question.trim(),
                        }),
                      });
                      const data = await res.json();
                      if (data.success && data.question) {
                        const existingReal = qaList.filter((item) => !DEFAULT_PRODUCT_QA.some((d) => d.id === item.id));
                        setQaList([data.question, ...existingReal]);
                        setQaForm({ name: '', question: '' });
                        setIsAskOpen(false);
                        showToast('Question posted! Our VedaPavitra team will answer shortly.', 'success');
                      } else {
                        showToast(data.detail || 'Could not submit question', 'error');
                      }
                    } catch {
                      showToast('Could not submit question right now.', 'error');
                    } finally {
                      setIsSubmittingQa(false);
                    }
                  }}
                  style={{
                    backgroundColor: '#FAF7F2',
                    border: '1px solid #E8DAC5',
                    borderRadius: '10px',
                    padding: '18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <input
                    type="text"
                    placeholder="Your Name (optional)"
                    value={qaForm.name}
                    onChange={(e) => setQaForm({ ...qaForm, name: e.target.value })}
                    style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #D4C9B8', backgroundColor: '#FFF' }}
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="Write your question about ingredients, burn time, or ritual usage..."
                    value={qaForm.question}
                    onChange={(e) => setQaForm({ ...qaForm, question: e.target.value })}
                    style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #D4C9B8', backgroundColor: '#FFF' }}
                  />
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button type="button" onClick={() => setIsAskOpen(false)} className="btn-secondary" style={{ padding: '7px 14px', fontSize: '0.82rem' }}>
                      Cancel
                    </button>
                    <button type="submit" disabled={isSubmittingQa} className="btn-primary" style={{ padding: '7px 16px', fontSize: '0.82rem' }}>
                      {isSubmittingQa ? 'Posting...' : 'Post Question'}
                    </button>
                  </div>
                </form>
              )}

              {qaList.map((item) => (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: '#FFF',
                    border: '1px solid #EAE3D6',
                    borderRadius: '10px',
                    padding: '20px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <p style={{ fontWeight: 600, fontSize: '0.95rem', color: '#1C1917', margin: 0 }}>
                      Q: {item.question}
                    </p>
                    {!item.answer && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '3px 9px',
                          borderRadius: '999px',
                          backgroundColor: '#FFF7ED',
                          color: '#C2410C',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Awaiting Answer
                      </span>
                    )}
                  </div>
                  {item.answer ? (
                    <p style={{ fontSize: '0.88rem', color: '#44403C', lineHeight: 1.6, paddingLeft: '12px', borderLeft: '2px solid #C8822A', marginBottom: '6px' }}>
                      {item.answer}
                    </p>
                  ) : (
                    <p style={{ fontSize: '0.84rem', color: '#78716C', fontStyle: 'italic', marginBottom: '6px' }}>
                      Submitted to VedaPavitra Seva Team — our specialists will reply here shortly.
                    </p>
                  )}
                  <span style={{ fontSize: '0.75rem', color: '#78716C' }}>
                    Asked by {item.authorName || item.author || 'Devotee'}
                    {item.answer ? ` • Answered by ${item.answeredBy || 'VedaPavitra Seva Team'}` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related Products Carousel */}
        {relatedProducts && relatedProducts.length > 0 && (
          <div style={{ marginBottom: recentlyViewed.length > 0 ? '64px' : '0' }}>
            <h3 className="heading-display" style={{ fontSize: '2rem', marginBottom: '24px' }}>
              Frequently Paired Sacred Samagri
            </h3>
            <div className="grid-3">
              {relatedProducts.slice(0, 3).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}

        {/* Recently Viewed Products Shelf */}
        {recentlyViewed.length > 0 && (
          <div>
            <h3 className="heading-display" style={{ fontSize: '1.85rem', marginBottom: '24px' }}>
              Recently Viewed Sacred Essentials
            </h3>
            <div className="grid-4">
              {recentlyViewed.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sadhna-style Sticky Bottom Add-to-Cart Bar (#sticky-atc) */}
      {showStickyAtc && (
        <div id="sticky-atc" className="sticky-atc-bar">
          <div className="container sticky-atc-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <img
                src={images[0]?.url}
                alt={product.title}
                style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #EAE1D3', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0 }}>
                <p style={{ fontWeight: 600, fontSize: '0.9rem', color: '#1E1915', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: 0 }}>
                  {product.title}
                </p>
                <span style={{ fontSize: '0.78rem', color: '#C8822A', fontWeight: 700 }}>
                  {selectedVariant.title ? `${selectedVariant.title} • ` : ''}{formatPrice(selectedVariant.price)}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
              {product.variants && product.variants.length > 1 && (
                <select
                  value={selectedVariant.id}
                  onChange={(e) => {
                    const found = product.variants.find((v) => v.id === e.target.value);
                    if (found) setSelectedVariant(found);
                  }}
                  aria-label="Select pack size"
                  className="sticky-atc-select"
                >
                  {product.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} — {formatPrice(v.price)}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={(e) => handleAddToCart(e)}
                disabled={isLoading || selectedVariant.stockQuantity <= 0}
                className="sticky-atc-btn"
              >
                <ShoppingBag size={15} />
                <span>{selectedVariant.stockQuantity <= 0 ? 'Out of Stock' : 'Add to Cart'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review Submission Modal */}
      {isReviewModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => setIsReviewModalOpen(false)}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '14px',
              padding: '28px',
              maxWidth: '540px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 16px 44px rgba(0,0,0,0.24)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.4rem', marginBottom: '8px' }}>
              Share Your Experience
            </h3>
            <p style={{ color: '#6B635B', fontSize: '0.875rem', marginBottom: '18px' }}>
              Reviewing: <strong>{product.title}</strong>
            </p>

            <form onSubmit={submitReview} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Auto-Recognized Logged-in Devotee Identity */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  backgroundColor: '#FAF5EC',
                  border: '1px solid #E8D5BF',
                  borderRadius: '10px',
                  padding: '10px 14px',
                }}
              >
                {user ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      {loggedInAvatar ? (
                        <img
                          src={loggedInAvatar}
                          alt={loggedInName}
                          style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid #C8822A', flexShrink: 0 }}
                        />
                      ) : (
                        <div
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '50%',
                            backgroundColor: '#C8822A',
                            color: '#FFF',
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {loggedInName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {loggedInName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#1E5E3A', fontWeight: 600 }}>
                          Recognized from your logged-in account
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '10px' }}>
                    <span style={{ fontSize: '0.82rem', color: '#6B635B' }}>Sign in to publish with your profile</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsReviewModalOpen(false);
                        openAuthModal({ mode: 'phone' });
                      }}
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '6px' }}>
                  Rating
                </label>
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                  style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #D4C9B8' }}
                >
                  <option value={5}>5 Stars — Divine & Exceeded Expectations</option>
                  <option value={4}>4 Stars — Very Good & Pure</option>
                  <option value={3}>3 Stars — Average</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '6px' }}>
                  Review Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. True Chandan fragrance without choking smoke"
                  value={reviewForm.title}
                  onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #D4C9B8' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '6px' }}>
                  Review Details
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe burning time, aroma notes, packaging, and pooja experience..."
                  value={reviewForm.body}
                  onChange={(e) => setReviewForm({ ...reviewForm, body: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #D4C9B8' }}
                />
              </div>

              {/* Unboxing Photos & Video Upload */}
              <div style={{ backgroundColor: '#FAF7F2', border: '1px dashed #D4C9B8', borderRadius: '10px', padding: '14px' }}>
                <p style={{ fontSize: '0.8rem', fontWeight: 600, color: '#1C1917', marginBottom: '10px' }}>
                  Add Unboxing Photos & Video (Optional)
                </p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #D9C4A3',
                      backgroundColor: '#FFF',
                      cursor: 'pointer',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      color: '#A3681C',
                    }}
                  >
                    <Camera size={15} />
                    <span>
                      {mediaUploading.photos
                        ? 'Uploading...'
                        : reviewForm.unboxingImages.length > 0
                        ? `Add More Photos (${reviewForm.unboxingImages.length} added)`
                        : 'Add Unboxing Photos'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => handleUploadReviewMedia(e.target.files, 'photos')}
                    />
                  </label>

                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #D9C4A3',
                      backgroundColor: '#FFF',
                      cursor: 'pointer',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      color: '#A3681C',
                    }}
                  >
                    <Video size={15} />
                    <span>{mediaUploading.video ? 'Uploading...' : reviewForm.unboxingVideo ? 'Replace Video' : 'Add Unboxing Video'}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      style={{ display: 'none' }}
                      onChange={(e) => handleUploadReviewMedia(e.target.files, 'video')}
                    />
                  </label>
                </div>

                {(reviewForm.unboxingImages.length > 0 || reviewForm.unboxingVideo) && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                    {reviewForm.unboxingImages.map((imgUrl, idx) => (
                      <div key={idx} style={{ position: 'relative', width: '58px', height: '58px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #DDD' }}>
                        <img src={imgUrl} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() =>
                            setReviewForm((prev) => ({
                              ...prev,
                              unboxingImages: prev.unboxingImages.filter((_, i) => i !== idx),
                            }))
                          }
                          style={{
                            position: 'absolute',
                            top: '2px',
                            right: '2px',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            backgroundColor: 'rgba(0,0,0,0.7)',
                            color: '#FFF',
                            border: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                    {reviewForm.unboxingVideo && (
                      <div style={{ position: 'relative', width: '110px', height: '58px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #DDD', backgroundColor: '#111' }}>
                        <video src={reviewForm.unboxingVideo} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => setReviewForm((prev) => ({ ...prev, unboxingVideo: '' }))}
                          style={{
                            position: 'absolute',
                            top: '2px',
                            right: '2px',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            backgroundColor: 'rgba(0,0,0,0.7)',
                            color: '#FFF',
                            border: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(false)}
                  className="btn-secondary"
                  style={{ flex: 1, padding: '10px' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview || mediaUploading.avatar || mediaUploading.photos || mediaUploading.video}
                  className="btn-primary"
                  style={{ flex: 1, padding: '10px' }}
                >
                  {isSubmittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unboxing Photo / Profile Avatar Lightbox */}
      {reviewMediaLightbox && (
        <div
          onClick={() => setReviewMediaLightbox(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 11, 8, 0.86)',
            zIndex: 140,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <button
            type="button"
            onClick={() => setReviewMediaLightbox(null)}
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255,255,255,0.16)',
              color: '#FFF',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={20} />
          </button>
          <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: '90vw', maxHeight: '85vh', textAlign: 'center' }}>
            <img
              src={reviewMediaLightbox.url}
              alt={reviewMediaLightbox.title}
              style={
                reviewMediaLightbox.type === 'avatar'
                  ? {
                      width: '280px',
                      height: '280px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '4px solid #E8D5B7',
                      boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                    }
                  : {
                      maxWidth: '90vw',
                      maxHeight: '78vh',
                      borderRadius: '12px',
                      objectFit: 'contain',
                      boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                    }
              }
            />
            <p style={{ color: '#F5EFE6', marginTop: '12px', fontSize: '0.9rem', fontWeight: 500 }}>
              {reviewMediaLightbox.title}
            </p>
          </div>
        </div>
      )}

      {/* Permanent Bundle Offers Bottom Bar + Builder Modal */}
      <PermanentBundleBarModal
        categorySlug={product.category || ''}
        extraBottomOffset={showStickyAtc ? 68 : 0}
      />
    </div>
  );
}
