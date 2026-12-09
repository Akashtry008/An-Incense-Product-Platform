import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Link from '@/components/common/Link';
import { Menu, Search, User, Heart, ShoppingBag, X, ChevronDown, Mail, MessageCircle, Truck, HelpCircle } from 'lucide-react';
import MegaMenu from './MegaMenu';
import MobileMenuDrawer from './MobileMenuDrawer';
import PredictiveSearchDropdown from './PredictiveSearchDropdown';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';
import { useAuth } from '@/context/AuthContext';

const DEFAULT_HEADER_MENUS = [
  { id: 'menu-attar', label: 'Alcohol-Free Attar', href: '/collections/alcohol-free-attar-sprays', isNew: true, hasMegaMenu: false, isVisible: true, openInNewTab: false },
  { id: 'menu-shop', label: 'Pooja Shop', href: '/collections', isNew: false, hasMegaMenu: true, isVisible: true, openInNewTab: false },
  { id: 'menu-bestsellers', label: 'Bestsellers', href: '/collections/bestsellers', isNew: false, hasMegaMenu: false, isVisible: true, openInNewTab: false },
  { id: 'menu-combos', label: 'Best Seller Combo', href: '/collections/curated-puja-combos', isNew: false, hasMegaMenu: false, isVisible: true, openInNewTab: false },
  { id: 'menu-mission', label: 'Our Mission', href: '/pages/about-us', isNew: false, hasMegaMenu: false, isVisible: true, openInNewTab: false },
  { id: 'menu-journal', label: 'Journal', href: '/blogs', isNew: false, hasMegaMenu: false, isVisible: true, openInNewTab: false },
];

export default function SiteHeader() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [brandName, setBrandName] = useState('VedaPavitra');
  const [brandTagline, setBrandTagline] = useState('Pure Vedic Samagri');
  const [logoWidth, setLogoWidth] = useState(180);
  const [logoHeight, setLogoHeight] = useState(44);
  const [headerMenus, setHeaderMenus] = useState(DEFAULT_HEADER_MENUS);
  const [contactEmail, setContactEmail] = useState('care@vedapavitra.com');
  const [contactPhone, setContactPhone] = useState('919205809634');
  const [isContactOpen, setIsContactOpen] = useState(false);
  const contactRef = useRef(null);

  const navigate = useNavigate();
  const { itemCount, openDrawer } = useCart();
  const { wishlistIds } = useWishlist();
  const { isAuthenticated, openAuthModal } = useAuth();

  useEffect(() => {
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          if (data.brandLogo) setBrandLogo(data.brandLogo);
          if (data.brandName) setBrandName(data.brandName);
          if (data.brandTagline) setBrandTagline(data.brandTagline);
          if (data.logoWidth) setLogoWidth(Number(data.logoWidth) || 180);
          if (data.logoHeight) setLogoHeight(Number(data.logoHeight) || 44);
          if (Array.isArray(data.headerMenus)) setHeaderMenus(data.headerMenus);
          if (data.contactEmail) setContactEmail(data.contactEmail);
          if (data.contactPhone) {
            const digits = String(data.contactPhone).replace(/\D/g, '');
            if (digits.length >= 10) setContactPhone(digits);
          }
        }
      })
      .catch(() => {});
  }, []);

  // Keyboard shortcuts: Escape closes overlays; Ctrl/Cmd+K or '/' opens search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isSearchOpen) setIsSearchOpen(false);
        if (isContactOpen) setIsContactOpen(false);
        return;
      }
      const tag = (e.target?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !isTyping)) {
        e.preventDefault();
        setIsContactOpen(false);
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, isContactOpen]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (contactRef.current && !contactRef.current.contains(e.target)) {
        setIsContactOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setIsSearchOpen(false);
      window.location.href = `/search?q=${encodeURIComponent(searchQuery.trim())}`;
    }
  };

  return (
    <>
      <header className="site-header" style={{ position: 'sticky', top: 0, zIndex: 100 }}>
        <div className="container header-inner">
          {/* Mobile Hamburger & Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0, minWidth: 0 }}>
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open mobile menu"
              className="action-btn mobile-menu-trigger"
            >
              <Menu size={24} />
            </button>

            <Link href="/" className="site-logo" style={{ textDecoration: 'none' }}>
              {brandLogo ? (
                <img
                  src={brandLogo}
                  alt={brandName}
                  style={{
                    maxHeight: `${Math.min(logoHeight, 48)}px`,
                    width: 'auto',
                    maxWidth: `${Math.min(logoWidth, 210)}px`,
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
              ) : (
                <>
                  <div className="logo-symbol">{brandName ? brandName.charAt(0) : 'V'}</div>
                  <div className="logo-text">
                    <h1>{brandName}</h1>
                    <p title={brandTagline}>{brandTagline}</p>
                  </div>
                </>
              )}
            </Link>
          </div>

          {/* Desktop Primary Navigation (Admin-Configurable) */}
          <nav className="header-nav">
            {headerMenus
              .filter((m) => m.isVisible !== false)
              .map((menu) => {
                const isExternal = Boolean(menu.openInNewTab || /^https?:\/\//i.test(menu.href || ''));
                const labelContent = (
                  <>
                    <span>{menu.label}</span>
                    {menu.isNew && <span className="nav-new-badge">● NEW</span>}
                  </>
                );

                if (menu.hasMegaMenu) {
                  return (
                    <div key={menu.id || menu.label} className="nav-item-dropdown">
                      <Link href={menu.href || '/collections'} className="nav-link has-dropdown">
                        {labelContent}
                      </Link>
                      <MegaMenu />
                    </div>
                  );
                }

                if (isExternal) {
                  return (
                    <a
                      key={menu.id || menu.label}
                      href={menu.href || '#'}
                      target={menu.openInNewTab ? '_blank' : undefined}
                      rel={menu.openInNewTab ? 'noopener noreferrer' : undefined}
                      className="nav-link"
                      style={{ fontWeight: menu.isNew ? 600 : 500 }}
                    >
                      {labelContent}
                    </a>
                  );
                }

                return (
                  <Link
                    key={menu.id || menu.label}
                    href={menu.href || '/'}
                    className="nav-link"
                    style={{ fontWeight: menu.isNew ? 600 : 500 }}
                  >
                    {labelContent}
                  </Link>
                );
              })}
          </nav>

          {/* Header Action Icons */}
          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Sadhna-style Gold Pill Contact Us Dropdown */}
            <div ref={contactRef} className="header-contact-wrapper" style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setIsContactOpen((v) => !v)}
                className="header-contact-pill"
                aria-expanded={isContactOpen}
                aria-haspopup="menu"
              >
                <span>Contact Us</span>
                <ChevronDown
                  size={14}
                  style={{
                    transform: isContactOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {isContactOpen && (
                <div className="header-contact-dropdown" role="menu">
                  <a
                    href={`mailto:${contactEmail}`}
                    className="header-contact-item"
                    onClick={() => setIsContactOpen(false)}
                  >
                    <Mail size={15} color="#C5892F" />
                    <div>
                      <strong>Email Support</strong>
                      <span>{contactEmail}</span>
                    </div>
                  </a>
                  <a
                    href={`https://api.whatsapp.com/send?phone=+${contactPhone}&text=Namaste%20ji`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="header-contact-item"
                    onClick={() => setIsContactOpen(false)}
                  >
                    <MessageCircle size={15} color="#1E5E3A" />
                    <div>
                      <strong>WhatsApp Support</strong>
                      <span>10:00 AM to 6:00 PM IST</span>
                    </div>
                  </a>
                  <Link
                    href="/track-order"
                    className="header-contact-item"
                    onClick={() => setIsContactOpen(false)}
                  >
                    <Truck size={15} color="#C5892F" />
                    <div>
                      <strong>Track Your Order</strong>
                      <span>Live dispatch &amp; status</span>
                    </div>
                  </Link>
                  <Link
                    href="/pages/contact"
                    className="header-contact-item"
                    onClick={() => setIsContactOpen(false)}
                  >
                    <HelpCircle size={15} color="#C5892F" />
                    <div>
                      <strong>Help &amp; Wholesale</strong>
                      <span>Temple &amp; bulk enquiries</span>
                    </div>
                  </Link>
                </div>
              )}
            </div>
            {/* Search Trigger */}
            <button
              onClick={() => setIsSearchOpen(!isSearchOpen)}
              className="action-btn"
              aria-label="Search products"
              style={{
                backgroundColor: isSearchOpen ? '#FAF0E4' : 'transparent',
                color: isSearchOpen ? '#C8822A' : 'inherit',
                borderRadius: '50%',
              }}
            >
              <Search size={20} />
            </button>

            {/* Account Icon — Opens in-site AuthModal when signed out */}
            <button
              type="button"
              onClick={() => {
                if (isAuthenticated) {
                  navigate('/account');
                } else {
                  openAuthModal({ mode: 'phone', redirectTo: '/account' });
                }
              }}
              className="action-btn"
              aria-label="Customer Account"
            >
              <User size={20} />
            </button>

            {/* Wishlist Icon */}
            <Link
              href="/account/wishlist"
              id="header-wishlist-btn"
              className="action-btn"
              aria-label="Wishlist"
            >
              <Heart size={20} />
              {wishlistIds.length > 0 && (
                <span className="badge-counter">{wishlistIds.length}</span>
              )}
            </Link>

            {/* Cart Drawer Trigger */}
            <button
              id="header-cart-btn"
              onClick={openDrawer}
              className="action-btn"
              aria-label="Shopping Cart"
              style={{ position: 'relative' }}
            >
              <ShoppingBag size={20} />
              {itemCount > 0 && (
                <span className="badge-counter">{itemCount}</span>
              )}
            </button>
          </div>
        </div>

        {/* Predictive Search Overlay Bar */}
        {isSearchOpen && (
          <div
            style={{
              position: 'relative',
              borderTop: '1px solid var(--border-color)',
              backgroundColor: '#FFF',
              padding: '16px 0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
            }}
          >
            <div className="container">
              <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <Search size={20} color="#C8822A" />
                <input
                  id="header-search-input"
                  type="text"
                  placeholder="Search for Chandan Incense, Cow Ghee Havan Cups, Pure Attar, Shastras..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  style={{
                    flex: 1,
                    border: 'none',
                    outline: 'none',
                    fontSize: '1rem',
                    backgroundColor: 'transparent',
                    fontFamily: 'inherit',
                    color: '#1C1917',
                  }}
                />

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      color: '#78716C',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                    title="Clear search"
                  >
                    <X size={16} />
                  </button>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '8px 20px', fontSize: '0.875rem' }}
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  style={{ color: '#78716C', padding: '8px', fontSize: '0.875rem', background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  Close
                </button>
              </form>
            </div>

            {/* Live Predictive Floating Dropdown */}
            <PredictiveSearchDropdown
              query={searchQuery}
              isOpen={isSearchOpen}
              onClose={() => setIsSearchOpen(false)}
              onSelectSearch={(term) => setSearchQuery(term)}
            />
          </div>
        )}
      </header>

      {/* Mobile Menu Drawer */}
      <MobileMenuDrawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />
    </>
  );
}
