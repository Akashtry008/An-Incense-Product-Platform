import React, { useState, useEffect } from 'react';
import Link from '@/components/common/Link';
import { useNavigate } from 'react-router-dom';
import { X, ChevronDown, ChevronRight, MessageSquare, Mail, Truck, Heart, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useWishlist } from '@/context/WishlistContext';

const DEFAULT_MOBILE_CATEGORIES = [
  { title: 'Bambooless Incense Sticks', href: '/collections/bambooless-incense-sticks' },
  { title: 'Organic Havan Cups', href: '/collections/organic-havan-cups' },
  { title: 'Charcoal-Free Dhoop Cones', href: '/collections/charcoal-free-dhoop-cones' },
  { title: 'Alcohol-Free Attar Sprays', href: '/collections/alcohol-free-attar-sprays', isNew: true },
  { title: 'Curated Combos & Gift Sets', href: '/collections/curated-puja-combos' },
];

export default function MobileMenuDrawer({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const { wishlistIds } = useWishlist();
  const [isShopExpanded, setIsShopExpanded] = useState(true);
  const [categories, setCategories] = useState(DEFAULT_MOBILE_CATEGORIES);
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSettings(data);
      })
      .catch(() => {});

    fetch('/api/categories')
      .then((r) => r.json())
      .then((data) => {
        if (data.categories && data.categories.length > 0) {
          setCategories(
            data.categories.map((c) => {
              const title = c.name || c.title;
              return {
                title,
                href: `/collections/${c.slug}`,
                isNew: /attar|perfume/i.test(title) || /attar|perfume/i.test(c.slug || ''),
              };
            })
          );
        }
      })
      .catch(() => {});
  }, []);

  if (!isOpen) return null;

  const brandName = settings?.brandName || 'VedaPavitra';
  const contactEmail = settings?.contactEmail || 'care@vedapavitra.com';
  const rawPhone = String(settings?.contactPhone || '919205809634').replace(/\D/g, '');
  const waPhone = rawPhone.length >= 10 ? rawPhone : '919205809634';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(3px)',
        zIndex: 100,
        display: 'flex',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '85%',
          maxWidth: '340px',
          height: '100%',
          backgroundColor: '#FAF7F2',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '4px 0 24px rgba(0,0,0,0.2)',
          animation: 'slideInLeft 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 20px',
            borderBottom: '1px solid #EAE3D6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {settings?.brandLogo ? (
              <img
                src={settings.brandLogo}
                alt={brandName}
                style={{ maxHeight: '34px', width: 'auto', maxWidth: '170px', objectFit: 'contain' }}
              />
            ) : (
              <>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #C8822A, #9B3828)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#FFF',
                    fontFamily: 'Georgia, serif',
                    fontWeight: 'bold',
                  }}
                >
                  {brandName.charAt(0)}
                </div>
                <span style={{ fontFamily: 'Georgia, serif', fontSize: '1.2rem', fontWeight: 600 }}>
                  {brandName}
                </span>
              </>
            )}
          </div>

          <button onClick={onClose} style={{ padding: '4px', color: '#6B635B' }} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        {/* Links */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
          {/* Pooja Shop with Accordion */}
          <div>
            <button
              onClick={() => setIsShopExpanded(!isShopExpanded)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 0',
                fontSize: '1rem',
                fontWeight: 600,
                color: '#1C1917',
              }}
            >
              <span>Pooja Shop</span>
              {isShopExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </button>

            {isShopExpanded && (
              <div
                style={{
                  paddingLeft: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  borderLeft: '2px solid #EAE3D6',
                  marginLeft: '4px',
                  marginBottom: '12px',
                }}
              >
                {categories.map((c) => (
                  <Link
                    key={c.href}
                    href={c.href}
                    onClick={onClose}
                    style={{ fontSize: '0.875rem', color: '#44403C', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                  >
                    <span>{c.title}</span>
                    {c.isNew && <span className="nav-new-badge">● NEW</span>}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {(Array.isArray(settings?.headerMenus) ? settings.headerMenus : [
            { id: 'm-bestsellers', label: 'Bestsellers', href: '/collections/bestsellers', isVisible: true },
            { id: 'm-combos', label: 'Best Seller Combos', href: '/collections/curated-puja-combos', isVisible: true },
            { id: 'm-mission', label: 'Our Mission', href: '/pages/about-us', isVisible: true },
            { id: 'm-journal', label: 'Vedic Blogs & Vidhi', href: '/blogs', isVisible: true },
          ])
            .filter((m) => m.isVisible !== false && !m.hasMegaMenu)
            .map((menu) => (
              /^https?:\/\//i.test(menu.href || '') || menu.openInNewTab ? (
                <a
                  key={menu.id || menu.label}
                  href={menu.href || '#'}
                  target={menu.openInNewTab ? '_blank' : undefined}
                  rel={menu.openInNewTab ? 'noopener noreferrer' : undefined}
                  onClick={onClose}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', fontSize: '0.95rem', fontWeight: 600, color: '#1C1917' }}
                >
                  <span>{menu.label}</span>
                  {menu.isNew && <span className="nav-new-badge">● NEW</span>}
                </a>
              ) : (
                <Link
                  key={menu.id || menu.label}
                  href={menu.href || '/'}
                  onClick={onClose}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', fontSize: '0.95rem', fontWeight: 600, color: '#1C1917' }}
                >
                  <span>{menu.label}</span>
                  {menu.isNew && <span className="nav-new-badge">● NEW</span>}
                </Link>
              )
            ))}

          <Link
            href="/track-order"
            onClick={onClose}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', fontSize: '0.95rem', fontWeight: 500, color: '#44403C' }}
          >
            <Truck size={16} color="#C8822A" /> Track Your Order
          </Link>

          <Link
            href="/account/wishlist"
            onClick={onClose}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', fontSize: '0.95rem', fontWeight: 500, color: '#44403C' }}
          >
            <Heart size={16} color="#C8822A" /> Sacred Wishlist {wishlistIds.length > 0 ? `(${wishlistIds.length})` : ''}
          </Link>

          <button
            type="button"
            onClick={() => {
              onClose();
              if (isAuthenticated) navigate('/account');
              else openAuthModal({ mode: 'phone', redirectTo: '/account' });
            }}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', fontSize: '0.95rem', fontWeight: 500, color: '#44403C', textAlign: 'left' }}
          >
            <User size={16} color="#C8822A" />
            {isAuthenticated ? `My Account (${user?.firstName || 'Devotee'})` : 'Sign In / Join With Mobile'}
          </button>

          <Link
            href="/pages/wholesale"
            onClick={onClose}
            style={{ display: 'block', padding: '12px 0', fontSize: '0.95rem', fontWeight: 500, color: '#44403C' }}
          >
            Wholesale / Bulk Orders
          </Link>

          <Link
            href="/pages/contact"
            onClick={onClose}
            style={{ display: 'block', padding: '12px 0', fontSize: '0.95rem', fontWeight: 500, color: '#44403C' }}
          >
            Help &amp; Contact
          </Link>
        </div>

        {/* Sadhna-style Drawer Marquee Offer Ribbon */}
        <div className="drawer-marquee-offer">
          <div className="drawer-marquee-track">
            <span>Free Sacred Gift on orders above ₹999 • Free Shipping above ₹499 • 100% Bambooless &amp; Support Gau Seva •&nbsp;</span>
            <span>Free Sacred Gift on orders above ₹999 • Free Shipping above ₹499 • 100% Bambooless &amp; Support Gau Seva •&nbsp;</span>
          </div>
        </div>

        {/* Footer Support CTAs */}
        <div style={{ padding: '16px 20px', borderTop: '1px solid #EAE3D6', backgroundColor: '#F5EFEB' }}>
          <p style={{ fontSize: '0.72rem', color: '#6B635B', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px', fontWeight: 600 }}>
            Devotee Seva Support (10 AM – 6 PM)
          </p>
          <a
            href={`https://api.whatsapp.com/send?phone=+${waPhone}&text=Namaste%20ji`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.85rem',
              color: '#1E5E3A',
              fontWeight: 600,
              marginBottom: '6px',
            }}
          >
            <MessageSquare size={15} /> WhatsApp Support
          </a>
          <a
            href={`mailto:${contactEmail}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.82rem',
              color: '#44403C',
            }}
          >
            <Mail size={14} color="#C8822A" /> {contactEmail}
          </a>
        </div>
      </div>
    </div>
  );
}
