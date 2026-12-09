import React, { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

const getFaqKey = (faq, idx) => faq?.id || faq?._id || faq?.question || `faq-${idx}`;

export default function FAQSection({ faqs, title, subtitle }) {
  const safeFaqs = Array.isArray(faqs) ? faqs : [];
  const [openKey, setOpenKey] = useState(() => (safeFaqs.length > 0 ? getFaqKey(safeFaqs[0], 0) : null));
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    if (!hasInteracted && safeFaqs.length > 0) {
      setOpenKey(getFaqKey(safeFaqs[0], 0));
    }
  }, [safeFaqs, hasInteracted]);

  if (safeFaqs.length === 0) return null;

  const toggle = (key) => {
    setHasInteracted(true);
    setOpenKey((prev) => (prev === key ? null : key));
  };

  return (
    <section style={{ padding: '72px 0', backgroundColor: 'var(--bg-sand)' }} aria-labelledby="faq-heading">
      <div className="container" style={{ maxWidth: '820px' }}>
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <p
            style={{
              fontSize: '0.75rem',
              textTransform: 'uppercase',
              letterSpacing: '0.14em',
              color: '#C5892F',
              fontWeight: 600,
              marginBottom: '8px',
            }}
          >
            Questions &amp; Answers
          </p>
          <h2
            id="faq-heading"
            className="heading-display"
            style={{ fontSize: 'clamp(1.85rem, 3vw, 2.4rem)', fontWeight: 600 }}
          >
            {title || 'Frequently Asked Questions'}
          </h2>
          <p style={{ color: '#6E655E', fontSize: '0.94rem', marginTop: '6px' }}>
            {subtitle || 'Learn about our Vedic formulations, ingredients, and delivery'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {safeFaqs.map((faq, idx) => {
            const faqKey = getFaqKey(faq, idx);
            const isOpen = openKey === faqKey;
            const panelId = `faq-panel-${idx}`;

            return (
              <div
                key={faqKey}
                style={{
                  backgroundColor: '#FFFDF9',
                  border: isOpen ? '1px solid #D7C3A3' : '1px solid #EAE0D0',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  transition: 'border-color 0.2s ease',
                }}
              >
                <button
                  type="button"
                  onClick={() => toggle(faqKey)}
                  style={{
                    width: '100%',
                    padding: '20px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                    fontWeight: 600,
                    fontSize: '1.05rem',
                    color: '#1E1915',
                  }}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    size={20}
                    color="#C5892F"
                    style={{
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.25s ease',
                      flexShrink: 0,
                      marginLeft: '12px',
                    }}
                  />
                </button>

                {isOpen && (
                  <div
                    id={panelId}
                    style={{
                      padding: '12px 24px 20px',
                      color: '#6E655E',
                      fontSize: '0.95rem',
                      lineHeight: 1.7,
                      borderTop: '1px solid #F4EDE2',
                    }}
                  >
                    <p style={{ margin: 0 }}>{faq.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
