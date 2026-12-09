import React, { useState, useEffect, useCallback } from 'react';
import Link from '@/components/common/Link';
import { db } from '@/lib/db';
import { formatPrice, formatDate } from '@/lib/utils';
import {
  TrendingUp,
  ShoppingBag,
  Users,
  AlertTriangle,
  ArrowRight,
  Package,
  RefreshCw,
  Boxes,
  Layers,
  Sparkles,
  Repeat,
} from 'lucide-react';
import {
  RevenueTrendChart,
  OrderStatusDonutChart,
  CategoryInventoryChart,
  PaymentAndTopProductsCard,
} from '@/components/admin/DashboardCharts';

export const metadata = {
  title: 'Executive Store Overview | VedaPavitra Admin',
};

function buildFallbackAnalytics() {
  const metrics = db.getAdminMetrics();
  const orders = db.getOrders();
  const products = db.getAllProductsAdmin();

  const lowStockItems = products
    .flatMap((p) =>
      (p.variants || []).map((v) => ({
        productId: p.id,
        productTitle: p.title,
        variantTitle: v.title,
        sku: v.sku,
        stockQuantity: v.stockQuantity,
      }))
    )
    .filter((v) => v.stockQuantity <= 25)
    .slice(0, 6);

  const totalUnits = products.reduce(
    (sum, p) => sum + (p.variants || []).reduce((vs, v) => vs + Number(v.stockQuantity || 0), 0),
    0
  );

  return {
    kpis: {
      grossRevenue: metrics.totalRevenue || 0,
      totalOrders: metrics.totalOrders || 0,
      averageOrderValue: metrics.averageOrderValue || 0,
      totalCustomers: 0,
      totalProducts: products.length,
      totalStockUnits: totalUnits,
      lowStockCount: lowStockItems.length,
      outOfStockCount: 0,
    },
    revenueTrend: [],
    categoryInventory: [],
    orderStatusBreakdown: [],
    paymentMethods: [],
    topProducts: [],
    lowStockItems,
    recentOrders: orders.slice(0, 8),
    packSizeAnalytics: [],
    bundleAnalytics: { offer1099Count: 0, offer1099Revenue: 0, offer999Count: 0, offer999Revenue: 0, totalBundleOrders: 0, topCombinations: [] },
    refillAnalytics: { activeCount: 0, pausedCount: 0, cancelledCount: 0, totalCount: 0, monthlyRecurringRevenue: 0, projectedAnnualRevenue: 0, historicalRefillRevenue: 0, refillOrderCount: 0, cadenceBreakdown: [] },
  };
}

export default function AdminOverviewPage() {
  const [rangeDays, setRangeDays] = useState(365);
  const [analytics, setAnalytics] = useState(() => buildFallbackAnalytics());
  const [isLoading, setIsLoading] = useState(true);

  const loadAnalytics = useCallback(async (daysVal) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/dashboard/analytics?days=${daysVal}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.kpis) {
          setAnalytics(data);
          return;
        }
      }
      setAnalytics(buildFallbackAnalytics());
    } catch {
      setAnalytics(buildFallbackAnalytics());
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(rangeDays);
  }, [rangeDays, loadAnalytics]);

  const {
    kpis,
    revenueTrend,
    categoryInventory,
    orderStatusBreakdown,
    paymentMethods,
    topProducts,
    lowStockItems,
    recentOrders,
    packSizeAnalytics = [],
    bundleAnalytics = {},
    refillAnalytics = {},
  } = analytics;

  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <h1 className="heading-display" style={{ fontSize: '2rem', margin: '0 0 4px', color: '#1C1917', fontWeight: 600 }}>
            Store Performance Overview
          </h1>
          <p style={{ color: '#6B635B', fontSize: '0.9rem', margin: 0 }}>
            Live revenue analytics, fulfillment breakdown, category inventory health, and recent orders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAnalytics(rangeDays)}
          disabled={isLoading}
          className="btn btn-secondary"
          style={{ padding: '8px 16px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <RefreshCw size={14} /> {isLoading ? 'Refreshing...' : 'Refresh Data'}
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        {/* Gross Revenue */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '14px',
            padding: '20px 22px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.76rem', color: '#78716C', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Gross Revenue
            </span>
            <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: '#DCFCE7', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#1C1917', marginBottom: '3px' }}>
            {formatPrice(kpis.grossRevenue)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#16A34A', fontWeight: 500 }}>
            Live from MongoDB orders
          </div>
        </div>

        {/* Total Orders */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '14px',
            padding: '20px 22px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.76rem', color: '#78716C', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Total Orders
            </span>
            <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: '#FAF0E4', color: '#C5892F', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShoppingBag size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#1C1917', marginBottom: '3px' }}>
            {kpis.totalOrders}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6B635B' }}>
            Avg. Order Value: <strong>{formatPrice(kpis.averageOrderValue)}</strong>
          </div>
        </div>

        {/* Customers & Catalog */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '14px',
            padding: '20px 22px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.76rem', color: '#78716C', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Catalog & Stock
            </span>
            <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: '#E0E7FF', color: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Boxes size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: '#1C1917', marginBottom: '3px' }}>
            {kpis.totalStockUnits?.toLocaleString('en-IN')} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: '#78716C' }}>units</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6B635B' }}>
            Across {kpis.totalProducts} products · {kpis.totalCustomers} users
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '14px',
            padding: '20px 22px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.76rem', color: '#78716C', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Low Stock Alerts
            </span>
            <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: '#FEF3C7', color: '#D97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: kpis.lowStockCount > 0 ? '#B45309' : '#1E5E3A', marginBottom: '3px' }}>
            {kpis.lowStockCount}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6B635B' }}>
            Variants &le; 25 units ({kpis.outOfStockCount || 0} out of stock)
          </div>
        </div>
      </div>

      {/* Dynamic Charts Row 1: Revenue Trend + Order Fulfillment Donut */}
      <div className="admin-dashboard-charts-top">
        <RevenueTrendChart
          data={revenueTrend}
          range={rangeDays}
          onRangeChange={(daysVal) => setRangeDays(daysVal)}
        />
        <OrderStatusDonutChart data={orderStatusBreakdown} />
      </div>

      {/* Dynamic Charts Row 2: Category Inventory Bar Chart + Payment Mix & Top Products */}
      <div className="admin-dashboard-charts-bottom">
        <CategoryInventoryChart data={categoryInventory} />
        <PaymentAndTopProductsCard paymentMethods={paymentMethods} topProducts={topProducts} />
      </div>

      {/* Multi-Variant Conversion, ₹1,099 vs ₹999 Bundles & Repeat Refill Revenue */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: '20px',
          marginBottom: '26px',
        }}
      >
        {/* Card 1: Conversion Rate by Pack Size */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '16px',
            padding: '22px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={18} color="#C5892F" />
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#1C1917' }}>
                Pack Size Conversion
              </h3>
            </div>
            <Link href="/admin/products" style={{ fontSize: '0.75rem', color: '#C5892F', fontWeight: 600 }}>
              Variants
            </Link>
          </div>
          <p style={{ fontSize: '0.77rem', color: '#78716C', margin: '0 0 14px' }}>
            Order share &amp; revenue across Trial Packs, 40 Sticks &amp; 100 Sticks.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {packSizeAnalytics.map((pk) => (
              <div key={pk.bucket}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 600, color: '#1C1917' }}>
                    {pk.bucket} <span style={{ color: '#8C827A', fontWeight: 500 }}>({pk.catalogVariants} SKUs)</span>
                  </span>
                  <span style={{ fontWeight: 700, color: '#A3681C' }}>
                    {pk.conversionRatePct}% conv · {formatPrice(pk.revenue)}
                  </span>
                </div>
                <div style={{ height: '7px', backgroundColor: '#F3ECE0', borderRadius: '999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, Math.max(pk.conversionRatePct > 0 ? 6 : 0, pk.conversionRatePct))}%`,
                      backgroundColor: pk.bucket.includes('40') ? '#C8822A' : pk.bucket.includes('100') ? '#1E5E3A' : '#7C4F29',
                      borderRadius: '999px',
                    }}
                  />
                </div>
                <div style={{ fontSize: '0.71rem', color: '#78716C', marginTop: '3px' }}>
                  {pk.unitsSold} packs sold across {pk.ordersCount} orders ({pk.unitSharePct}% unit share)
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 2: Top ₹1,099 vs ₹999 Bundle Combinations */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '16px',
            padding: '22px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={18} color="#C5892F" />
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#1C1917' }}>
                ₹1,099 vs ₹999 Bundles
              </h3>
            </div>
            <Link href="/admin/promotions" style={{ fontSize: '0.75rem', color: '#C5892F', fontWeight: 600 }}>
              Configure
            </Link>
          </div>

          <div className="vp-admin-grid-2" style={{ marginBottom: '14px' }}>
            <div style={{ backgroundColor: '#FAF3E7', border: '1px solid #E4CEAE', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#9D6616', textTransform: 'uppercase' }}>
                ₹1,099 (+2 Free)
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#1C1917', marginTop: '2px' }}>
                {formatPrice(bundleAnalytics.offer1099Revenue || 0)}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#6B635B' }}>
                {bundleAnalytics.offer1099Count || 0} bundles ordered
              </div>
            </div>

            <div style={{ backgroundColor: '#F3FAF6', border: '1px solid #BBF7D0', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                ₹999 (Any 3)
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#1C1917', marginTop: '2px' }}>
                {formatPrice(bundleAnalytics.offer999Revenue || 0)}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#6B635B' }}>
                {bundleAnalytics.offer999Count || 0} bundles ordered
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#57534E', marginBottom: '8px', textTransform: 'uppercase' }}>
            Top Bundle Combinations
          </div>
          {!bundleAnalytics.topCombinations || bundleAnalytics.topCombinations.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: '#78716C', backgroundColor: '#FAF8F5', padding: '12px', borderRadius: '8px' }}>
              No permanent bundle combinations purchased yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {bundleAnalytics.topCombinations.map((combo, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: '0.78rem',
                    backgroundColor: '#FAF7F2',
                    border: '1px solid #EAE3D6',
                    borderRadius: '8px',
                    padding: '8px 10px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {combo.combination}
                    </div>
                    <div style={{ fontSize: '0.69rem', color: '#9D6616', fontWeight: 600 }}>{combo.offerType}</div>
                  </div>
                  <span style={{ fontWeight: 700, color: '#1C1917', whiteSpace: 'nowrap' }}>
                    {combo.count}× · {formatPrice(combo.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 3: Repeat Refill Revenue (Subscribe & Save 15%) */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '16px',
            padding: '22px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.02)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Repeat size={18} color="#1E5E3A" />
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#1C1917' }}>
                  Repeat Refill Revenue
                </h3>
              </div>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  backgroundColor: '#DCFCE7',
                  color: '#166534',
                }}
              >
                {refillAnalytics.activeCount || 0} Active Plans
              </span>
            </div>

            <div style={{ backgroundColor: '#F3FAF6', border: '1px solid #BBF7D0', borderRadius: '12px', padding: '12px 14px', marginBottom: '14px' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                Monthly Recurring Refill Revenue (MRR)
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#1C1917', margin: '2px 0' }}>
                {formatPrice(refillAnalytics.monthlyRecurringRevenue || 0)}
                <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#57534E' }}> / mo</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#4B5563' }}>
                Est. Annual Run Rate: <strong>{formatPrice(refillAnalytics.projectedAnnualRevenue || 0)}</strong> · Historical Orders:{' '}
                <strong>{formatPrice(refillAnalytics.historicalRefillRevenue || 0)}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(refillAnalytics.cadenceBreakdown || []).map((cad) => (
                <div
                  key={cad.cadenceDays}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.8rem',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#FAF8F5',
                    border: '1px solid #EAE3D6',
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#1C1917' }}>Every {cad.cadenceDays} Days Plan</span>
                  <span style={{ color: '#166534', fontWeight: 700 }}>
                    {cad.count} active · {formatPrice(cad.mrr)}/mo
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #F3ECE0', fontSize: '0.74rem', color: '#78716C', display: 'flex', justifyContent: 'space-between' }}>
            <span>Paused: {refillAnalytics.pausedCount || 0}</span>
            <span>Cancelled: {refillAnalytics.cancelledCount || 0}</span>
            <span>Refill Orders: {refillAnalytics.refillOrderCount || 0}</span>
          </div>
        </div>
      </div>

      {/* Operational Split: Recent Orders & Inventory Alerts */}
      <div className="admin-dashboard-split">
        {/* Recent Orders Section */}
        <div
          style={{
            backgroundColor: '#FFF',
            border: '1px solid #EAE3D6',
            borderRadius: '16px',
            padding: '24px',
            boxShadow: '0 2px 12px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', color: '#1C1917', margin: 0, fontWeight: 600 }}>
              Recent Customer Orders
            </h2>
            <Link
              href="/admin/orders"
              style={{
                fontSize: '0.8125rem',
                color: '#C5892F',
                textDecoration: 'none',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              View All Orders <ArrowRight size={14} />
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 0', color: '#78716C', fontSize: '0.875rem' }}>
              No orders placed yet. Place an order from the storefront to see it here!
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#FAF7F2', textAlign: 'left', borderBottom: '1px solid #EAE3D6' }}>
                    <th style={{ padding: '10px 12px' }}>Order #</th>
                    <th style={{ padding: '10px 12px' }}>Customer</th>
                    <th style={{ padding: '10px 12px' }}>Amount</th>
                    <th style={{ padding: '10px 12px' }}>Status</th>
                    <th style={{ padding: '10px 12px' }}>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.slice(0, 6).map((order) => (
                    <tr key={order.id || order.orderNumber} style={{ borderBottom: '1px solid #F5F1EB' }}>
                      <td style={{ padding: '12px', fontWeight: 600 }}>
                        <Link href={`/admin/orders?search=${order.orderNumber}`} style={{ color: '#C5892F', textDecoration: 'none' }}>
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div>{order.shippingAddress?.fullName || 'Guest Customer'}</div>
                        <div style={{ fontSize: '0.74rem', color: '#78716C' }}>
                          {order.customerEmail || order.guestEmail || order.shippingAddress?.email || '—'}
                        </div>
                      </td>
                      <td style={{ padding: '12px', fontWeight: 600 }}>
                        {formatPrice(order.grandTotal ?? order.total ?? 0)}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            padding: '3px 8px',
                            borderRadius: '12px',
                            fontWeight: 600,
                            backgroundColor:
                              order.status === 'DELIVERED'
                                ? '#DCFCE7'
                                : order.status === 'SHIPPED'
                                ? '#E0E7FF'
                                : '#FEF3C7',
                            color:
                              order.status === 'DELIVERED'
                                ? '#166534'
                                : order.status === 'SHIPPED'
                                ? '#3730A3'
                                : '#92400E',
                          }}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px', color: '#78716C', fontSize: '0.75rem' }}>
                        {formatDate(order.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Low Stock & Quick Links Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '16px',
              padding: '22px',
              boxShadow: '0 2px 12px rgba(0,0,0,0.02)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1C1917', margin: 0 }}>
                Inventory Needing Attention
              </h3>
              <Link href="/admin/products" style={{ fontSize: '0.78rem', color: '#C5892F', textDecoration: 'none', fontWeight: 600 }}>
                Manage All
              </Link>
            </div>

            {lowStockItems.length === 0 ? (
              <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#EAF4EE', color: '#1E5E3A', fontSize: '0.82rem', fontWeight: 500 }}>
                All product variants are well stocked (&gt; 25 units).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {lowStockItems.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: '#FAF7F2',
                      border: '1px solid #EAE3D6',
                    }}
                  >
                    <div style={{ minWidth: 0, paddingRight: '8px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.productTitle}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#78716C' }}>
                        {item.variantTitle} {item.sku ? `(${item.sku})` : ''}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: item.stockQuantity <= 10 ? '#DC2626' : '#D97706',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.stockQuantity} left
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            style={{
              backgroundColor: '#FFF',
              border: '1px solid #EAE3D6',
              borderRadius: '16px',
              padding: '22px',
            }}
          >
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1C1917', marginBottom: '14px' }}>
              Quick Operations
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {[
                { href: '/admin/orders', label: 'Fulfill & Ship Orders' },
                { href: '/admin/products', label: 'Manage Category Inventory' },
                { href: '/admin/promotions', label: 'Coupons & Festive Offers' },
              ].map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#FAF7F2',
                    color: '#1C1917',
                    textDecoration: 'none',
                    fontSize: '0.84rem',
                    fontWeight: 500,
                  }}
                >
                  <span>{lnk.label}</span>
                  <ArrowRight size={14} color="#C5892F" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Storefront Media Dimensions Guidelines */}
      <div
        style={{
          marginTop: '28px',
          backgroundColor: '#FFF',
          border: '1px solid #EAE3D6',
          borderRadius: '16px',
          padding: '22px 24px',
          boxShadow: '0 2px 12px rgba(0,0,0,0.02)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#1C1917' }}>
              Storefront Media Dimensions Guidelines
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#6B635B' }}>
              Recommended upload sizes across banners, hampers, products, and collections.
            </p>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #EAE3D6', textAlign: 'left', color: '#78716C', fontSize: '0.76rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '10px 12px' }}>Asset Category</th>
                <th style={{ padding: '10px 12px' }}>Dimensions</th>
                <th style={{ padding: '10px 12px' }}>Aspect Ratio</th>
                <th style={{ padding: '10px 12px' }}>Placement</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Manage</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: 'Homepage Hero Slider', dims: '1920 × 800 px', ratio: '16:9 / 12:5', place: 'Main Header Carousel', link: '/admin/banners' },
                { label: 'Festive Hamper Feature', dims: '1000 × 1000 px', ratio: '1:1 Square', place: 'Mid-Page Hamper Banner', link: '/admin/banners' },
                { label: 'Seasonal Strip Banner', dims: '1920 × 450 px', ratio: '4.2:1 Strip', place: 'Festival Offer Strip', link: '/admin/banners' },
                { label: 'Product Catalog Photos', dims: '800 × 800 px', ratio: '1:1 Square', place: 'Product Cards & Gallery', link: '/admin/products' },
                { label: 'Collection Thumbnails', dims: '600 × 750 px', ratio: '4:5 Portrait', place: 'Category Grids & Menus', link: '/admin/collections' },
              ].map((row, idx) => (
                <tr key={row.label} style={{ borderBottom: '1px solid #F5F1EB', backgroundColor: idx % 2 === 1 ? '#FAF8F5' : 'transparent' }}>
                  <td style={{ padding: '12px', fontWeight: 600, color: '#1C1917' }}>{row.label}</td>
                  <td style={{ padding: '12px', fontWeight: 700, color: '#C5892F' }}>{row.dims}</td>
                  <td style={{ padding: '12px', color: '#6B635B' }}>{row.ratio}</td>
                  <td style={{ padding: '12px', color: '#78716C' }}>{row.place}</td>
                  <td style={{ padding: '12px', textAlign: 'right' }}>
                    <Link href={row.link} style={{ color: '#C5892F', fontWeight: 600, textDecoration: 'none' }}>
                      Manage →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
