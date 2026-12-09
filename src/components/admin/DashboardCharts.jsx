import React, { useState } from 'react';
import Link from '@/components/common/Link';
import { formatPrice } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';

const STATUS_COLORS = {
  DELIVERED: '#1E5E3A',
  SHIPPED: '#2563EB',
  PROCESSING: '#C5892F',
  CONFIRMED: '#C5892F',
  ACCEPTED: '#C5892F',
  PAID: '#0D9488',
  PENDING: '#D97706',
  CANCELLED: '#9B3828',
};

const PAYMENT_COLORS = ['#C5892F', '#1E1915', '#1E5E3A', '#4F46E5', '#9B3828'];

const formatCompactINR = (val) => {
  const num = Number(val || 0);
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
  return `₹${Math.round(num)}`;
};

export function RevenueTrendChart({ data = [], range = 365, onRangeChange }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const width = 680;
  const height = 240;
  const pad = { top: 20, right: 20, bottom: 34, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const safeData = data.length > 0 ? data : [{ label: 'Today', revenue: 0, orders: 0 }];
  const maxRev = Math.max(100, ...safeData.map((d) => Number(d.revenue || 0)));
  const maxOrd = Math.max(1, ...safeData.map((d) => Number(d.orders || 0)));
  const yMax = Math.ceil((maxRev * 1.15) / 100) * 100;

  const getX = (idx) => {
    if (safeData.length === 1) return pad.left + plotW / 2;
    return pad.left + (idx / (safeData.length - 1)) * plotW;
  };
  const getY = (rev) => pad.top + plotH - (Number(rev || 0) / yMax) * plotH;

  const points = safeData.map((d, i) => ({ x: getX(i), y: getY(d.revenue), ...d }));
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelStep = Math.max(1, Math.ceil(safeData.length / 7));
  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  const ranges = [
    { label: '7D', value: 7 },
    { label: '14D', value: 14 },
    { label: '30D', value: 30 },
    { label: 'All Time', value: 365 },
  ];

  const totalPeriodRevenue = safeData.reduce((s, d) => s + Number(d.revenue || 0), 0);
  const totalPeriodOrders = safeData.reduce((s, d) => s + Number(d.orders || 0), 0);

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '1px solid #EAE3D6',
        borderRadius: '16px',
        padding: '22px 24px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', color: '#1C1917', margin: '0 0 4px', fontWeight: 600 }}>
            Revenue & Order Velocity
          </h3>
          <div style={{ fontSize: '0.8rem', color: '#6B635B', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <span>
              Period Revenue: <strong style={{ color: '#1C1917' }}>{formatPrice(totalPeriodRevenue)}</strong>
            </span>
            <span>
              Orders: <strong style={{ color: '#C5892F' }}>{totalPeriodOrders}</strong>
            </span>
          </div>
        </div>

        <div style={{ display: 'inline-flex', backgroundColor: '#FAF7F2', border: '1px solid #EAE3D6', borderRadius: '9999px', padding: '3px' }}>
          {ranges.map((r) => {
            const active = range === r.value;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => onRangeChange?.(r.value)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: active ? '#1E1915' : 'transparent',
                  color: active ? '#FFFFFF' : '#6B635B',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}>
          <defs>
            <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C5892F" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#C5892F" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y-Axis Labels */}
          {yTicks.map((t, i) => {
            const y = pad.top + plotH - t * plotH;
            return (
              <g key={i}>
                <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#F0E9DC" strokeDasharray="3 3" />
                <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#8C8277">
                  {formatCompactINR(t * yMax)}
                </text>
              </g>
            );
          })}

          {/* Order Volume Background Bars */}
          {points.map((p, i) => {
            const barH = (Number(p.orders || 0) / maxOrd) * (plotH * 0.45);
            const barW = Math.max(6, Math.min(22, plotW / safeData.length - 4));
            return (
              <rect
                key={`bar-${i}`}
                x={p.x - barW / 2}
                y={pad.top + plotH - barH}
                width={barW}
                height={Math.max(0, barH)}
                rx="3"
                fill={hoveredIdx === i ? 'rgba(30, 25, 21, 0.25)' : 'rgba(30, 25, 21, 0.08)'}
              />
            );
          })}

          {/* Revenue Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#revAreaGrad)" />}
          {linePath && <path d={linePath} fill="none" stroke="#C5892F" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}

          {/* Data Points & X-Axis Labels */}
          {points.map((p, i) => (
            <g key={`pt-${i}`}>
              {(p.revenue > 0 || p.orders > 0 || hoveredIdx === i) && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredIdx === i ? 5.5 : 3.5}
                  fill={hoveredIdx === i ? '#1E1915' : '#C5892F'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              )}
              {i % labelStep === 0 && (
                <text x={p.x} y={height - 10} textAnchor="middle" fontSize="10" fill="#8C8277">
                  {p.label}
                </text>
              )}
            </g>
          ))}

          {/* Interactive Hover Hit Targets */}
          {points.map((p, i) => {
            const sliceW = plotW / Math.max(1, safeData.length);
            return (
              <rect
                key={`hit-${i}`}
                x={p.x - sliceW / 2}
                y={pad.top}
                width={Math.max(12, sliceW)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: 'crosshair' }}
              />
            );
          })}
        </svg>

        {/* Floating Tooltip */}
        {hoveredPoint && (
          <div
            style={{
              position: 'absolute',
              top: '8px',
              right: '12px',
              backgroundColor: '#1E1915',
              color: '#FFFFFF',
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '0.76rem',
              boxShadow: '0 6px 16px rgba(0,0,0,0.2)',
              pointerEvents: 'none',
            }}
          >
            <div style={{ color: '#E0B46E', fontWeight: 600, marginBottom: '2px' }}>{hoveredPoint.label}</div>
            <div>Revenue: <strong>{formatPrice(hoveredPoint.revenue)}</strong></div>
            <div>Orders: <strong>{hoveredPoint.orders}</strong></div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: '18px', fontSize: '0.74rem', color: '#78716C', marginTop: '6px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '12px', height: '3px', backgroundColor: '#C5892F', borderRadius: '2px' }} />
          Gross Revenue (₹)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '10px', height: '10px', backgroundColor: 'rgba(30, 25, 21, 0.16)', borderRadius: '2px' }} />
          Order Count
        </span>
      </div>
    </div>
  );
}

export function OrderStatusDonutChart({ data = [] }) {
  const total = data.reduce((s, d) => s + Number(d.count || 0), 0);
  const size = 160;
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '1px solid #EAE3D6',
        borderRadius: '16px',
        padding: '22px 24px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ marginBottom: '14px' }}>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', color: '#1C1917', margin: '0 0 3px', fontWeight: 600 }}>
          Fulfillment Status Mix
        </h3>
        <p style={{ fontSize: '0.78rem', color: '#78716C', margin: 0 }}>
          Live distribution across all customer orders
        </p>
      </div>

      {total === 0 ? (
        <div style={{ padding: '40px 0', textAlign: 'center', color: '#8C8277', fontSize: '0.85rem' }}>
          No orders recorded yet.
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <div style={{ position: 'relative', width: `${size}px`, height: `${size}px`, flexShrink: 0 }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="#F3ECE0"
                strokeWidth={stroke}
              />
              {data.map((seg, idx) => {
                const frac = seg.count / total;
                const dashLen = frac * circumference;
                const offset = -cumulativeOffset;
                cumulativeOffset += dashLen;
                const color = STATUS_COLORS[seg.status] || '#78716C';
                return (
                  <circle
                    key={seg.status || idx}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth={stroke}
                    strokeDasharray={`${dashLen} ${circumference - dashLen}`}
                    strokeDashoffset={offset}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  />
                );
              })}
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1C1917', lineHeight: 1 }}>{total}</span>
              <span style={{ fontSize: '0.7rem', color: '#78716C', marginTop: '3px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Orders
              </span>
            </div>
          </div>

          <div style={{ flex: '1 1 160px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {data.map((seg) => {
              const pct = Math.round((seg.count / total) * 100);
              const color = STATUS_COLORS[seg.status] || '#78716C';
              return (
                <div key={seg.status} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#44403C', fontWeight: 500 }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: color }} />
                    {seg.status}
                  </span>
                  <span style={{ color: '#1C1917', fontWeight: 700 }}>
                    {seg.count} <span style={{ color: '#8C8277', fontWeight: 400 }}>({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function CategoryInventoryChart({ data = [] }) {
  const maxUnits = Math.max(1, ...data.map((d) => Number(d.totalUnits || 0)));

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '1px solid #EAE3D6',
        borderRadius: '16px',
        padding: '22px 24px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', color: '#1C1917', margin: '0 0 3px', fontWeight: 600 }}>
            Inventory & Stock by Category
          </h3>
          <p style={{ fontSize: '0.78rem', color: '#78716C', margin: 0 }}>
            Live stock units & retail valuation across product categories
          </p>
        </div>
        <Link
          href="/admin/products"
          style={{ fontSize: '0.78rem', fontWeight: 600, color: '#C5892F', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        >
          Manage Inventory <ArrowRight size={13} />
        </Link>
      </div>

      {data.length === 0 ? (
        <div style={{ padding: '28px 0', textAlign: 'center', color: '#8C8277', fontSize: '0.85rem' }}>
          No category inventory data available.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
          {data.map((cat) => {
            const pct = Math.max(4, Math.round((Number(cat.totalUnits || 0) / maxUnits) * 100));
            return (
              <div key={cat.categoryId || cat.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '0.81rem', marginBottom: '5px', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, color: '#1C1917' }}>
                    {cat.name}{' '}
                    <span style={{ color: '#8C8277', fontWeight: 400, fontSize: '0.74rem' }}>
                      ({cat.productCount} {cat.productCount === 1 ? 'item' : 'items'})
                    </span>
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.77rem' }}>
                    {cat.lowStockCount > 0 && (
                      <span style={{ color: '#B45309', backgroundColor: '#FEF3C7', padding: '1px 6px', borderRadius: '999px', fontWeight: 600 }}>
                        {cat.lowStockCount} low
                      </span>
                    )}
                    {cat.outOfStockCount > 0 && (
                      <span style={{ color: '#DC2626', backgroundColor: '#FEE2E2', padding: '1px 6px', borderRadius: '999px', fontWeight: 600 }}>
                        {cat.outOfStockCount} out
                      </span>
                    )}
                    <span style={{ fontWeight: 700, color: '#1C1917' }}>{cat.totalUnits} units</span>
                    <span style={{ color: '#78716C' }}>· {formatCompactINR(cat.inventoryValue)}</span>
                  </div>
                </div>
                <div style={{ width: '100%', height: '9px', backgroundColor: '#F4EFE6', borderRadius: '999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${cat.totalUnits > 0 ? pct : 0}%`,
                      height: '100%',
                      backgroundColor: cat.outOfStockCount > 0 ? '#DC2626' : '#C5892F',
                      borderRadius: '999px',
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PaymentAndTopProductsCard({ paymentMethods = [], topProducts = [] }) {
  const totalPaid = paymentMethods.reduce((s, m) => s + Number(m.amount || 0), 0);
  const maxProdRev = Math.max(1, ...topProducts.map((p) => Number(p.revenue || 0)));

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '1px solid #EAE3D6',
        borderRadius: '16px',
        padding: '22px 24px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
        display: 'flex',
        flexDirection: 'column',
        gap: '22px',
      }}
    >
      {/* Payment Methods Mix */}
      <div>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.3rem', color: '#1C1917', margin: '0 0 4px', fontWeight: 600 }}>
          Payment Channels
        </h3>
        <p style={{ fontSize: '0.78rem', color: '#78716C', margin: '0 0 12px' }}>
          Revenue split by payment method
        </p>

        {totalPaid === 0 ? (
          <div style={{ fontSize: '0.82rem', color: '#8C8277' }}>No payment transactions yet.</div>
        ) : (
          <>
            <div style={{ display: 'flex', height: '10px', borderRadius: '999px', overflow: 'hidden', gap: '2px', marginBottom: '12px', backgroundColor: '#F4EFE6' }}>
              {paymentMethods.map((m, idx) => {
                const pct = Math.max(4, (Number(m.amount || 0) / totalPaid) * 100);
                return (
                  <div
                    key={m.method}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: PAYMENT_COLORS[idx % PAYMENT_COLORS.length],
                    }}
                    title={`${m.method}: ${formatPrice(m.amount)}`}
                  />
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {paymentMethods.map((m, idx) => {
                const pct = Math.round((Number(m.amount || 0) / totalPaid) * 100);
                return (
                  <div key={m.method} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: '#44403C', fontWeight: 500 }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: PAYMENT_COLORS[idx % PAYMENT_COLORS.length] }} />
                      {m.method} ({m.count})
                    </span>
                    <span style={{ fontWeight: 700, color: '#1C1917' }}>
                      {formatPrice(m.amount)} <span style={{ color: '#8C8277', fontWeight: 400 }}>({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Top Selling Products */}
      <div style={{ borderTop: '1px solid #F2EBE0', paddingTop: '16px' }}>
        <h4 style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#78716C', margin: '0 0 12px', fontWeight: 700 }}>
          Top Products by Order Revenue
        </h4>

        {topProducts.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: '#8C8277' }}>Order item revenue will appear here as orders are placed.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {topProducts.map((tp) => {
              const pct = Math.max(8, Math.round((Number(tp.revenue || 0) / maxProdRev) * 100));
              return (
                <div key={tp.title}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px', gap: '8px' }}>
                    <span style={{ fontWeight: 600, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {tp.title}
                    </span>
                    <span style={{ fontWeight: 700, color: '#C5892F', whiteSpace: 'nowrap' }}>
                      {formatPrice(tp.revenue)} · {tp.unitsSold} sold
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '6px', backgroundColor: '#F4EFE6', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${tp.revenue > 0 ? pct : 6}%`, height: '100%', backgroundColor: '#1E1915', borderRadius: '999px' }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
