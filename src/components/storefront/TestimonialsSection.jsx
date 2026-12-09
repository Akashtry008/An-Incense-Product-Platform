import React, { useState, useEffect } from 'react';
import { Star, ShieldCheck, Maximize2, X, ChevronLeft, ChevronRight } from 'lucide-react';

const DEFAULT_REVIEWS = [
  {
    id: 'rev-1',
    author: 'Pandit Radheshyam Shastri',
    city: 'Varanasi, UP',
    rating: 5,
    verified: true,
    title: 'Authentic temple fragrance without harsh smoke',
    comment:
      'In our Mandir daily puja, ordinary black agarbatti caused severe eye stinging and black soot on the deities. VedaPavitra Mysore Sandalwood burns cleanly with sweet, divine aroma. Truly compliant with Gandhashastra scriptures.',
    productTitle: 'Royal Mysore Sandalwood Agarbatti',
    imageUrl: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=80',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'rev-2',
    author: 'Meenakshi Iyer',
    city: 'Bengaluru, KA',
    rating: 5,
    verified: true,
    title: 'The easiest way to do daily havan in a high-rise flat',
    comment:
      'Living in an apartment in Bengaluru, a traditional havan is hard to conduct daily. These organic cups burn for 15 minutes and produce sacred, soothing aroma without triggering false smoke alarms. Highly recommended!',
    productTitle: 'Desi Cow Ghee Havan Cups',
    imageUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'rev-3',
    author: 'Sunita Mehra',
    city: 'New Delhi',
    rating: 5,
    verified: true,
    title: 'No synthetic perfume headache',
    comment:
      'I am asthmatic and had stopped lighting incense completely for 3 years. A friend gifted me VedaPavitra and for the first time in years, our evening prayers smell sacred and pure without a single cough or headache.',
    productTitle: 'Sampoorna Vedic Puja Hamper',
    imageUrl: 'https://images.unsplash.com/photo-1609840114035-3c981b782dfe?auto=format&fit=crop&w=900&q=80',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'rev-4',
    author: 'Col. Vikramaditya Rathore',
    city: 'Jaipur, RJ',
    rating: 5,
    verified: true,
    title: 'Exceptional gifting quality for Griha Pravesh',
    comment:
      'Ordered 5 boxes for family during Diwali and housewarming. The packaging, brass stand, and purity of products reflect supreme care and Vedic heritage. Every guest inquired where we procured it.',
    productTitle: 'Kashmiri Kesar Chandan Incense',
    imageUrl: 'https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=900&q=80',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
  },
];

export default function TestimonialsSection({ reviews, title, subtitle }) {
  const [lightboxState, setLightboxState] = useState(null); // { index, imageSrc }
  const [profileZoom, setProfileZoom] = useState(null); // { avatar, author, city }
  const [isPaused, setIsPaused] = useState(false);

  const displayReviews =
    reviews && reviews.length >= 1
      ? reviews.slice(0, 8).map((r, i) => {
          const fallback = DEFAULT_REVIEWS[i % DEFAULT_REVIEWS.length];
          return {
            id: r.id || r._id || `rev-${i}`,
            author: r.reviewerName || r.author || fallback.author,
            comment: r.body || r.comment || r.content || fallback.comment,
            title: r.title || fallback.title,
            city: r.city || r.location || fallback.city,
            productTitle: r.productTitle || r.productName || fallback.productTitle,
            rating: r.rating || 5,
            verified: r.isVerified ?? r.verified ?? r.verifiedBuyer ?? true,
            imageUrl:
              r.imageUrl ||
              r.photoUrl ||
              r.image ||
              (Array.isArray(r.unboxingImages) && r.unboxingImages[0]) ||
              fallback.imageUrl,
            avatar: r.reviewerAvatar || r.avatar || fallback.avatar,
          };
        })
      : DEFAULT_REVIEWS;

  const marqueeReviews = [...displayReviews, ...displayReviews];

  useEffect(() => {
    if (!lightboxState && !profileZoom) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
        setProfileZoom(null);
      }
      if (lightboxState && e.key === 'ArrowRight') {
        setLightboxState((prev) => {
          if (!prev) return null;
          const nextIdx = (prev.index + 1) % displayReviews.length;
          return { index: nextIdx, imageSrc: displayReviews[nextIdx].imageUrl || displayReviews[nextIdx].avatar };
        });
      }
      if (lightboxState && e.key === 'ArrowLeft') {
        setLightboxState((prev) => {
          if (!prev) return null;
          const prevIdx = (prev.index - 1 + displayReviews.length) % displayReviews.length;
          return { index: prevIdx, imageSrc: displayReviews[prevIdx].imageUrl || displayReviews[prevIdx].avatar };
        });
      }
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [lightboxState, profileZoom, displayReviews]);

  const activeLightboxReview = lightboxState !== null ? displayReviews[lightboxState.index] : null;

  return (
    <section
      style={{
        padding: '76px 0',
        backgroundColor: 'var(--bg-sand)',
      }}
      aria-label="Devotee Testimonials & Reflections"
    >
      <div className="container">
        {/* Clean Editorial Section Header */}
        <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 42px' }}>
          <p
            style={{
              fontSize: '0.75rem',
              textTransform: 'uppercase',
              letterSpacing: '0.12em',
              color: '#C5892F',
              fontWeight: 700,
              marginBottom: '8px',
            }}
          >
            Customer Reflections
          </p>
          <h2
            className="heading-display"
            style={{
              fontSize: 'clamp(1.85rem, 3vw, 2.45rem)',
              color: '#1E1915',
              lineHeight: 1.2,
              marginBottom: '10px',
              fontWeight: 600,
            }}
          >
            {title || 'Over 10,000+ Sacred Households Sanctified'}
          </h2>
          <p style={{ color: '#6E655E', fontSize: '0.95rem', lineHeight: 1.6, margin: 0 }}>
            {subtitle ||
              'Hear from temple priests, families, and yoga practitioners who elevated their daily puja with our charcoal-free Vedic formulations.'}
          </p>
        </div>

        {/* Auto-Moving Smooth Testimonial Marquee Deck (Pauses on Hover or Modal) */}
        <div
          className="testimonials-marquee-viewport"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocus={() => setIsPaused(true)}
          onBlur={() => setIsPaused(false)}
        >
          <div
            className={`testimonials-marquee-track ${isPaused || lightboxState || profileZoom ? 'paused' : ''}`}
          >
            {marqueeReviews.map((review, idx) => {
              const sourceIdx = idx % displayReviews.length;
              return (
                <article
                  key={`${review.id || 'rev'}-${idx}`}
                  className="storefront-testimonial-card testimonials-marquee-card"
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #EAE0D0',
                    padding: '14px',
                    boxShadow: '0 2px 10px rgba(30, 25, 21, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    transition: 'box-shadow 0.25s ease, border-color 0.25s ease, transform 0.25s ease',
                  }}
                >
                  <div>
                    {/* Clickable Review Image */}
                    {review.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxState({ index: sourceIdx, imageSrc: review.imageUrl })}
                        aria-label={`View image from ${review.author}`}
                        style={{
                          position: 'relative',
                          width: '100%',
                          aspectRatio: '16 / 10',
                          borderRadius: '11px',
                          overflow: 'hidden',
                          marginBottom: '14px',
                          cursor: 'zoom-in',
                          display: 'block',
                          padding: 0,
                          border: 'none',
                          backgroundColor: '#F5F0E7',
                        }}
                      >
                        <img
                          src={review.imageUrl}
                          alt={`${review.productTitle} review by ${review.author}`}
                          loading="lazy"
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            display: 'block',
                            transition: 'transform 0.4s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'scale(1.04)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'scale(1)';
                          }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            bottom: '8px',
                            right: '8px',
                            width: '28px',
                            height: '28px',
                            borderRadius: '50%',
                            backgroundColor: 'rgba(30, 25, 21, 0.65)',
                            color: '#FFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            pointerEvents: 'none',
                          }}
                        >
                          <Maximize2 size={13} />
                        </span>
                      </button>
                    )}

                    <div style={{ padding: '0 4px' }}>
                      <div style={{ display: 'flex', gap: '2px', marginBottom: '8px' }}>
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            size={13}
                            fill={i < (review.rating || 5) ? '#D69A32' : '#E5DDD0'}
                            color={i < (review.rating || 5) ? '#D69A32' : '#E5DDD0'}
                          />
                        ))}
                      </div>

                      <h4
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontSize: '1.08rem',
                          color: '#1E1915',
                          marginBottom: '8px',
                          lineHeight: 1.3,
                          fontWeight: 700,
                        }}
                      >
                        {review.title}
                      </h4>

                      <p
                        style={{
                          color: '#5C534B',
                          fontSize: '0.845rem',
                          lineHeight: 1.55,
                          marginBottom: '14px',
                        }}
                      >
                        “{review.comment}”
                      </p>
                    </div>
                  </div>

                  {/* Author Footer with Profile-Only Clickable Avatar */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      borderTop: '1px solid #F3ECE0',
                      padding: '12px 4px 2px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setProfileZoom({
                          avatar: review.avatar,
                          author: review.author,
                          city: review.city,
                        });
                      }}
                      aria-label={`Zoom profile photo of ${review.author}`}
                      title="View profile photo"
                      style={{
                        padding: 0,
                        border: 'none',
                        background: 'none',
                        cursor: 'zoom-in',
                        borderRadius: '50%',
                        flexShrink: 0,
                      }}
                    >
                      <img
                        src={review.avatar}
                        alt={review.author}
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '2px solid #E4D5BE',
                          display: 'block',
                          transition: 'transform 0.25s ease',
                        }}
                      />
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <h5
                          style={{
                            fontSize: '0.86rem',
                            fontWeight: 600,
                            color: '#1E1915',
                            margin: 0,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {review.author}
                        </h5>
                        {review.verified && <ShieldCheck size={14} color="#1E5E3A" style={{ flexShrink: 0 }} />}
                      </div>
                      <p
                        style={{
                          fontSize: '0.74rem',
                          color: '#7D736B',
                          margin: '1px 0 0',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {review.city} · <span style={{ color: '#AE741F', fontWeight: 500 }}>{review.productTitle}</span>
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>

      {/* Testimonial Image Lightbox Modal */}
      {lightboxState && activeLightboxReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Testimonial photo by ${activeLightboxReview.author}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxState(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            backgroundColor: 'rgba(18, 15, 13, 0.86)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          {displayReviews.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => {
                  const prevIdx = (lightboxState.index - 1 + displayReviews.length) % displayReviews.length;
                  setLightboxState({
                    index: prevIdx,
                    imageSrc: displayReviews[prevIdx].imageUrl || displayReviews[prevIdx].avatar,
                  });
                }}
                aria-label="Previous testimonial"
                className="modal-nav-arrow prev"
              >
                <ChevronLeft size={20} />
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextIdx = (lightboxState.index + 1) % displayReviews.length;
                  setLightboxState({
                    index: nextIdx,
                    imageSrc: displayReviews[nextIdx].imageUrl || displayReviews[nextIdx].avatar,
                  });
                }}
                aria-label="Next testimonial"
                className="modal-nav-arrow next"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}

          <div
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '840px',
              maxHeight: '90vh',
              overflowY: 'auto',
              backgroundColor: '#FFFDF9',
              borderRadius: '18px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
            }}
          >
            <button
              type="button"
              onClick={() => setLightboxState(null)}
              aria-label="Close image preview"
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                zIndex: 10,
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                backgroundColor: 'rgba(30, 25, 21, 0.08)',
                color: '#1E1915',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} />
            </button>

            <div
              style={{
                backgroundColor: '#14110F',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '320px',
                maxHeight: '80vh',
              }}
            >
              <img
                src={lightboxState.imageSrc}
                alt={activeLightboxReview.title || activeLightboxReview.author}
                style={{
                  width: '100%',
                  height: '100%',
                  maxHeight: '80vh',
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            </div>

            <div
              style={{
                padding: '32px 28px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '20px',
              }}
            >
              <div>
                <div style={{ display: 'flex', gap: '3px', marginBottom: '12px' }}>
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      size={15}
                      fill={i < (activeLightboxReview.rating || 5) ? '#D69A32' : '#E5DDD0'}
                      color={i < (activeLightboxReview.rating || 5) ? '#D69A32' : '#E5DDD0'}
                    />
                  ))}
                </div>

                <h3
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: '1.5rem',
                    color: '#1E1915',
                    lineHeight: 1.25,
                    marginBottom: '14px',
                    fontWeight: 700,
                    paddingRight: '28px',
                  }}
                >
                  {activeLightboxReview.title}
                </h3>

                <p style={{ color: '#4A423B', fontSize: '0.95rem', lineHeight: 1.7 }}>
                  “{activeLightboxReview.comment}”
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  borderTop: '1px solid #EFE7DA',
                  paddingTop: '16px',
                }}
              >
                <img
                  src={activeLightboxReview.avatar}
                  alt={activeLightboxReview.author}
                  style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '1.5px solid #E4D5BE',
                  }}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <strong style={{ fontSize: '0.95rem', color: '#1E1915' }}>
                      {activeLightboxReview.author}
                    </strong>
                    {activeLightboxReview.verified && <ShieldCheck size={15} color="#1E5E3A" />}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#7D736B', marginTop: '2px' }}>
                    {activeLightboxReview.city} ·{' '}
                    <span style={{ color: '#AE741F', fontWeight: 600 }}>
                      {activeLightboxReview.productTitle}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile-Only Portrait Zoom Modal (Opens only the profile image cleanly beyond the testimonial) */}
      {profileZoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Profile photo of ${profileZoom.author}`}
          onClick={() => setProfileZoom(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10050,
            backgroundColor: 'rgba(18, 15, 13, 0.84)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <button
            type="button"
            onClick={() => setProfileZoom(null)}
            aria-label="Close profile portrait"
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
              color: '#FFFFFF',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={20} />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="vp-pop-in"
            style={{
              textAlign: 'center',
              maxWidth: '340px',
            }}
          >
            <img
              src={profileZoom.avatar}
              alt={profileZoom.author}
              style={{
                width: 'min(260px, 72vw)',
                height: 'min(260px, 72vw)',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '4px solid #E8D5B7',
                boxShadow: '0 20px 60px rgba(0, 0, 0, 0.45)',
                display: 'block',
                margin: '0 auto',
              }}
            />
            <p style={{ color: '#FFFDF9', fontSize: '1.05rem', fontWeight: 600, marginTop: '14px', marginBottom: '2px' }}>
              {profileZoom.author}
            </p>
            {profileZoom.city && (
              <p style={{ color: '#D4C9B8', fontSize: '0.82rem', margin: 0 }}>{profileZoom.city}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
