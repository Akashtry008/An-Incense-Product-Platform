import React, { useState, useEffect, useMemo } from 'react';
import Link from '@/components/common/Link';
import {
  Search,
  Plus,
  Check,
  X,
  Box,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Edit2,
  Layers,
  PackageCheck,
  TrendingDown,
  Film,
  PlusCircle,
  Minus,
  Percent,
  MessageCircle,
  Bell,
} from 'lucide-react';
import { formatPrice, getAdminAuthHeaders } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { db } from '@/lib/db';
import ImageUploadField from '@/components/admin/ImageUploadField';
import VideoUploadField from '@/components/admin/VideoUploadField';

const FALLBACK_CATEGORIES = [
  { id: 'cat-incense', slug: 'bambooless-incense-sticks', name: 'Bambooless Incense Sticks' },
  { id: 'cat-havan', slug: 'organic-havan-cups', name: 'Organic Havan Cups' },
  { id: 'cat-dhoop', slug: 'charcoal-free-dhoop-cones', name: 'Charcoal-Free Dhoop Cones' },
  { id: 'cat-attar', slug: 'alcohol-free-attar-sprays', name: 'Alcohol-Free Attar Sprays' },
  { id: 'cat-combos', slug: 'curated-puja-combos', name: 'Curated Combos & Gift Sets' },
];

const DEFAULT_IMG =
  'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80';

const createEmptyVariant = (idx = 1) => ({
  id: `var-${Date.now()}-${idx}`,
  title: idx === 1 ? 'Pack of 40 Sticks' : `Pack Variant ${idx}`,
  price: 299,
  compareAtPrice: 399,
  stockQuantity: 100,
  sku: '',
  isDefault: idx === 1,
});

export default function AdminProductsPage() {
  const { showToast, showAlert } = useToast();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [collections, setCollections] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [stockFilter, setStockFilter] = useState('all'); // all | in_stock | low_stock | out_of_stock
  const [searchQuery, setSearchQuery] = useState('');

  // Inline Stock Editing
  const [editingVariant, setEditingVariant] = useState(null);
  const [newStock, setNewStock] = useState('');
  const [isSavingStock, setIsSavingStock] = useState(false);

  // Create Product Modal
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [newProd, setNewProd] = useState({
    title: '',
    subtitle: '',
    badgeText: '',
    fragrance: 'Mysore Sandalwood',
    category: 'cat-incense',
    collectionIds: [],
    imageUrl: DEFAULT_IMG,
    videoUrl: '',
    shortDesc: '',
    description: '',
    usageGuide: '',
    ingredients: '',
    benefits: '',
    shippingInfo: '',
    isBestseller: false,
    variants: [createEmptyVariant(1)],
  });

  // Edit Product Modal
  const [editingProduct, setEditingProduct] = useState(null);
  const [isUpdatingProduct, setIsUpdatingProduct] = useState(false);

  // Discount Quick Manager Modal
  const [discountProduct, setDiscountProduct] = useState(null);
  const [discountForm, setDiscountForm] = useState({
    action: 'APPLY',
    discountType: 'PERCENTAGE',
    value: '15',
    badgeText: '',
    syncBadgeText: true,
    clearBadgeText: true,
  });
  const [isSavingDiscount, setIsSavingDiscount] = useState(false);

  // Back-in-Stock Alerts Drawer
  const [stockAlerts, setStockAlerts] = useState([]);
  const [isStockAlertsOpen, setIsStockAlertsOpen] = useState(false);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      const [prodRes, catRes, colRes, alertRes] = await Promise.all([
        fetch('/api/admin/products?limit=200').catch(() => null),
        fetch('/api/admin/categories').catch(() => null),
        fetch('/api/admin/collections').catch(() => null),
        fetch('/api/admin/stock-alerts', { headers: getAdminAuthHeaders() }).catch(() => null),
      ]);

      if (prodRes && prodRes.ok) {
        const pData = await prodRes.json();
        setProducts(pData.products || []);
      } else {
        setProducts(db.getAllProductsAdmin ? db.getAllProductsAdmin() : []);
      }

      if (catRes && catRes.ok) {
        const cData = await catRes.json();
        if (cData.categories?.length) setCategories(cData.categories);
      }

      if (colRes && colRes.ok) {
        const colData = await colRes.json();
        if (colData.collections) setCollections(colData.collections);
      }
      if (alertRes && alertRes.ok) {
        const aData = await alertRes.json();
        if (Array.isArray(aData.alerts)) setStockAlerts(aData.alerts);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Compute Category-Wise Inventory Metrics Live from Products State
  const categoryStats = useMemo(() => {
    const map = {};
    categories.forEach((c) => {
      map[c.id] = {
        ...c,
        productCount: 0,
        variantCount: 0,
        totalUnits: 0,
        lowStockCount: 0,
        outOfStockCount: 0,
        inventoryValue: 0,
      };
    });

    let totalUnitsAll = 0;
    let totalLowAll = 0;
    let totalOosAll = 0;

    products.forEach((p) => {
      const catIds = p.categoryIds?.length
        ? p.categoryIds
        : p.category
        ? [p.category]
        : [];
      const variants = p.variants || [];
      const units = variants.reduce((sum, v) => sum + Number(v.stockQuantity || 0), 0);
      const low = variants.filter((v) => {
        const s = Number(v.stockQuantity || 0);
        return s > 0 && s <= 15;
      }).length;
      const oos = variants.filter((v) => Number(v.stockQuantity || 0) <= 0).length;
      const val = variants.reduce(
        (sum, v) => sum + Number(v.price || 0) * Math.max(0, Number(v.stockQuantity || 0)),
        0
      );

      totalUnitsAll += units;
      totalLowAll += low;
      totalOosAll += oos;

      catIds.forEach((cid) => {
        const target =
          map[cid] || Object.values(map).find((item) => item.slug === cid);
        if (target) {
          target.productCount += 1;
          target.variantCount += variants.length;
          target.totalUnits += units;
          target.lowStockCount += low;
          target.outOfStockCount += oos;
          target.inventoryValue += val;
        }
      });
    });

    return {
      list: Object.values(map),
      totalProducts: products.length,
      totalUnits: totalUnitsAll,
      totalLow: totalLowAll,
      totalOos: totalOosAll,
    };
  }, [products, categories]);

  const getProductPrimaryCategoryId = (prod) => {
    const cid = prod.categoryIds?.[0] || prod.category || '';
    if (!cid) return '';
    const match = categories.find((c) => c.id === cid || c.slug === cid);
    return match ? match.id : cid;
  };

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // Category filter
      if (selectedCategory !== 'all') {
        const catObj = categories.find((c) => c.id === selectedCategory);
        const catIds = [
          ...(p.categoryIds || []),
          ...(p.collectionIds || []),
          p.category,
        ].filter(Boolean);
        const matchesCat =
          catIds.includes(selectedCategory) ||
          (catObj && catIds.includes(catObj.slug));
        if (!matchesCat) return false;
      }

      // Stock status filter
      const variants = p.variants || [];
      if (stockFilter === 'out_of_stock') {
        if (!variants.some((v) => Number(v.stockQuantity || 0) <= 0)) return false;
      } else if (stockFilter === 'low_stock') {
        if (!variants.some((v) => {
          const s = Number(v.stockQuantity || 0);
          return s > 0 && s <= 15;
        })) return false;
      } else if (stockFilter === 'in_stock') {
        if (!variants.every((v) => Number(v.stockQuantity || 0) > 15)) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const inTitle = (p.title || '').toLowerCase().includes(q);
        const inSlug = (p.slug || '').toLowerCase().includes(q);
        const inFrag = (p.fragrance || '').toLowerCase().includes(q);
        const inSku = variants.some((v) => (v.sku || '').toLowerCase().includes(q));
        if (!inTitle && !inSlug && !inFrag && !inSku) return false;
      }

      return true;
    });
  }, [products, selectedCategory, stockFilter, searchQuery, categories]);

  // Quick inline category change
  const handleQuickCategoryChange = async (product, newCatId) => {
    const prevCats = product.categoryIds || [];
    const oldPrimary = getProductPrimaryCategoryId(product);
    const remaining = prevCats.filter((id) => id !== oldPrimary && id !== newCatId);
    const updatedCategoryIds = [newCatId, ...remaining];

    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: newCatId,
          categoryIds: updatedCategoryIds,
        }),
      });
      if (!res.ok) throw new Error('Category update failed');
      const data = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? data.product || { ...p, category: newCatId, categoryIds: updatedCategoryIds } : p))
      );
      const catName = categories.find((c) => c.id === newCatId)?.name || newCatId;
      showToast?.(`Moved "${product.title}" to ${catName}`, 'success');
    } catch {
      showToast?.('Failed to update product category', 'error');
    }
  };

  // Inline Stock Save (exact or delta)
  const handleSaveStock = async (productId, variantId, stockValue) => {
    const sanitized = Math.max(0, Number(stockValue) || 0);
    setIsSavingStock(true);
    try {
      const res = await fetch(`/api/admin/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId,
          stockQuantity: sanitized,
        }),
      });

      if (!res.ok) throw new Error('Stock update failed');
      const data = await res.json();
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? data.product : p))
      );
      showToast?.(`Inventory updated to ${sanitized} units`, 'success');
      setEditingVariant(null);
    } catch {
      showToast?.('Failed to save stock', 'error');
    } finally {
      setIsSavingStock(false);
    }
  };

  const handleToggleBestseller = async (productId, currentVal) => {
    try {
      const res = await fetch(`/api/admin/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBestseller: !currentVal }),
      });
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? { ...p, isBestseller: !currentVal } : p))
        );
        showToast?.('Bestseller status updated', 'success');
      }
    } catch {
      showToast?.('Failed to update product', 'error');
    }
  };

  const handleDeleteProduct = (productId, title) => {
    showAlert({
      title: 'Delete Catalog Product',
      message: `Are you sure you want to delete "${title}" from your storefront catalog?`,
      type: 'danger',
      confirmText: 'Delete Product',
      cancelText: 'Cancel',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/admin/products/${productId}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            setProducts((prev) => prev.filter((p) => p.id !== productId));
            showToast?.(`"${title}" deleted from catalog`, 'success');
          }
        } catch {
          showToast?.('Failed to delete product', 'error');
        }
      },
    });
  };

  // Create Product
  const handleCreateProduct = async (e) => {
    e.preventDefault();
    setIsCreatingProduct(true);
    try {
      const payload = {
        title: newProd.title,
        subtitle: newProd.subtitle,
        badgeText: newProd.badgeText,
        fragrance: newProd.fragrance,
        shortDesc: newProd.shortDesc,
        description: newProd.description || newProd.shortDesc,
        usageGuide: newProd.usageGuide,
        ingredients: newProd.ingredients,
        benefits: newProd.benefits,
        shippingInfo: newProd.shippingInfo,
        category: newProd.category,
        categoryIds: [newProd.category],
        collectionIds: newProd.collectionIds,
        images: [{ url: newProd.imageUrl || DEFAULT_IMG, altText: newProd.title }],
        videoUrl: newProd.videoUrl || '',
        isBestseller: newProd.isBestseller,
        variants: newProd.variants.map((v, idx) => ({
          ...v,
          price: Number(v.price) || 0,
          compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
          stockQuantity: Math.max(0, Number(v.stockQuantity) || 0),
          isDefault: idx === 0,
        })),
      };

      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || 'Failed to create product');

      showToast?.(`"${newProd.title}" added to catalog!`, 'success');
      setProducts((prev) => [data.product, ...prev]);
      setIsAddingProduct(false);
      setNewProd({
        title: '',
        subtitle: '',
        badgeText: '',
        fragrance: 'Mysore Sandalwood',
        category: selectedCategory !== 'all' ? selectedCategory : categories[0]?.id || 'cat-incense',
        collectionIds: [],
        imageUrl: DEFAULT_IMG,
        videoUrl: '',
        shortDesc: '',
        description: '',
        usageGuide: '',
        ingredients: '',
        benefits: '',
        shippingInfo: '',
        isBestseller: false,
        variants: [createEmptyVariant(1)],
      });
    } catch (err) {
      showToast?.(err.message || 'Error creating product', 'error');
    } finally {
      setIsCreatingProduct(false);
    }
  };

  // Discount Modal Handlers
  const handleOpenDiscountModal = (prod) => {
    setDiscountProduct(prod);
    const v0 = prod.variants?.[0] || {};
    const hasExistingDiscount = v0.compareAtPrice && v0.compareAtPrice > v0.price;
    const approxPct = hasExistingDiscount
      ? Math.round(((v0.compareAtPrice - v0.price) / v0.compareAtPrice) * 100)
      : 15;
    setDiscountForm({
      action: 'APPLY',
      discountType: 'PERCENTAGE',
      value: String(approxPct),
      badgeText: prod.badgeText || '',
      syncBadgeText: true,
      clearBadgeText: true,
    });
  };

  const handleSaveProductDiscount = async (e, forcedAction = null) => {
    if (e) e.preventDefault();
    if (!discountProduct) return;
    const action = forcedAction || discountForm.action;
    setIsSavingDiscount(true);
    try {
      const headers = getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(`/api/admin/products/${discountProduct.id}/discount`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          action,
          discountType: discountForm.discountType,
          value: Number(discountForm.value) || 0,
          badgeText: discountForm.badgeText.trim() || undefined,
          syncBadgeText: discountForm.syncBadgeText,
          clearBadgeText: discountForm.clearBadgeText,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.detail || 'Could not update discount');
      }
      setProducts((prev) => prev.map((p) => (p.id === discountProduct.id ? data.product : p)));
      showToast?.(
        action === 'REMOVE'
          ? `Discount removed from "${discountProduct.title}" (original prices restored)`
          : `Discount updated for "${discountProduct.title}"`,
        'success'
      );
      setDiscountProduct(null);
    } catch (err) {
      showToast?.(err.message || 'Failed to update discount', 'error');
    } finally {
      setIsSavingDiscount(false);
    }
  };

  // Open Edit Modal (preserving ALL variants & extra images)
  const handleOpenEditProduct = (prod) => {
    const existingVariants =
      prod.variants && prod.variants.length > 0
        ? prod.variants.map((v, i) => ({
            id: v.id || `var-${prod.id}-${i + 1}`,
            title: v.title || 'Standard Pack',
            price: v.price ?? 299,
            compareAtPrice: v.compareAtPrice ?? '',
            stockQuantity: v.stockQuantity ?? 0,
            sku: v.sku || '',
            isDefault: v.isDefault ?? i === 0,
          }))
        : [createEmptyVariant(1)];

    setEditingProduct({
      id: prod.id,
      title: prod.title || '',
      subtitle: prod.subtitle || '',
      badgeText: prod.badgeText || '',
      shortDesc: prod.shortDesc || '',
      description: prod.description || prod.shortDesc || '',
      usageGuide: prod.usageGuide || '',
      ingredients: prod.ingredients || '',
      benefits: prod.benefits || '',
      shippingInfo: prod.shippingInfo || '',
      fragrance: prod.fragrance || 'Mysore Sandalwood',
      category: getProductPrimaryCategoryId(prod) || categories[0]?.id || 'cat-incense',
      collectionIds: prod.collectionIds || [],
      imageUrl: prod.images?.[0]?.url || DEFAULT_IMG,
      extraImages: prod.images?.slice(1) || [],
      videoUrl: prod.videoUrl || prod.video || '',
      isBestseller: prod.isBestseller || false,
      variants: existingVariants,
    });
  };

  const handleSaveEditProduct = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    setIsUpdatingProduct(true);

    try {
      const payload = {
        title: editingProduct.title,
        subtitle: editingProduct.subtitle,
        badgeText: editingProduct.badgeText,
        shortDesc: editingProduct.shortDesc,
        description: editingProduct.description,
        usageGuide: editingProduct.usageGuide,
        ingredients: editingProduct.ingredients,
        benefits: editingProduct.benefits,
        shippingInfo: editingProduct.shippingInfo,
        fragrance: editingProduct.fragrance,
        category: editingProduct.category,
        categoryIds: [editingProduct.category],
        collectionIds: editingProduct.collectionIds || [],
        isBestseller: editingProduct.isBestseller,
        images: [
          { url: editingProduct.imageUrl || DEFAULT_IMG, altText: editingProduct.title },
          ...(editingProduct.extraImages || []),
        ],
        videoUrl: editingProduct.videoUrl || '',
        variants: editingProduct.variants.map((v, idx) => ({
          ...v,
          productId: editingProduct.id,
          price: Number(v.price) || 0,
          compareAtPrice: v.compareAtPrice !== '' && v.compareAtPrice !== null ? Number(v.compareAtPrice) : null,
          stockQuantity: Math.max(0, Number(v.stockQuantity) || 0),
          sku: v.sku || `VP-${editingProduct.id.slice(-4).toUpperCase()}-${idx + 1}`,
          isDefault: idx === 0,
        })),
      };

      const res = await fetch(`/api/admin/products/${editingProduct.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Failed to update product');
      const data = await res.json();

      setProducts((prev) =>
        prev.map((p) => (p.id === editingProduct.id ? data.product || { ...p, ...payload } : p))
      );
      showToast?.(`"${editingProduct.title}" updated successfully!`, 'success');
      setEditingProduct(null);
    } catch (err) {
      showToast?.(err.message || 'Error updating product', 'error');
    } finally {
      setIsUpdatingProduct(false);
    }
  };

  // Helper to edit variant rows inside Create/Edit modal
  const renderVariantsEditor = (variants, setVariants) => (
    <div style={{ border: '1px solid #EAE3D6', borderRadius: '10px', padding: '14px', backgroundColor: '#FAF8F5' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1C1917' }}>
          Pack Variants & Inventory Stock ({variants.length})
        </label>
        <button
          type="button"
          onClick={() => setVariants([...variants, createEmptyVariant(variants.length + 1)])}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: '#C8822A',
            background: '#FFF',
            border: '1px solid #E8D5BF',
            borderRadius: '6px',
            padding: '4px 10px',
            cursor: 'pointer',
          }}
        >
          <PlusCircle size={13} /> Add Variant
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {variants.map((v, idx) => (
          <div
            key={v.id || idx}
            className="admin-variant-row"
            style={{
              backgroundColor: '#FFF',
              padding: '10px',
              borderRadius: '8px',
              border: '1px solid #EAE3D6',
            }}
          >
            <div>
              <span style={{ display: 'block', fontSize: '0.68rem', color: '#78716C', marginBottom: '3px' }}>Pack Name *</span>
              <input
                type="text"
                required
                value={v.title}
                onChange={(e) => {
                  const next = [...variants];
                  next[idx] = { ...next[idx], title: e.target.value };
                  setVariants(next);
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '5px', border: '1px solid #D6D3D1', fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.68rem', color: '#78716C', marginBottom: '3px' }}>Price (₹) *</span>
              <input
                type="number"
                required
                min="0"
                value={v.price}
                onChange={(e) => {
                  const next = [...variants];
                  next[idx] = { ...next[idx], price: e.target.value };
                  setVariants(next);
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '5px', border: '1px solid #D6D3D1', fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.68rem', color: '#78716C', marginBottom: '3px' }}>MRP (₹)</span>
              <input
                type="number"
                min="0"
                value={v.compareAtPrice ?? ''}
                onChange={(e) => {
                  const next = [...variants];
                  next[idx] = { ...next[idx], compareAtPrice: e.target.value };
                  setVariants(next);
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '5px', border: '1px solid #D6D3D1', fontSize: '0.8rem' }}
              />
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.68rem', color: '#78716C', marginBottom: '3px' }}>Stock *</span>
              <input
                type="number"
                required
                min="0"
                value={v.stockQuantity}
                onChange={(e) => {
                  const next = [...variants];
                  next[idx] = { ...next[idx], stockQuantity: e.target.value };
                  setVariants(next);
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '5px', border: '1px solid #D6D3D1', fontSize: '0.8rem', fontWeight: 600 }}
              />
            </div>
            <div>
              <span style={{ display: 'block', fontSize: '0.68rem', color: '#78716C', marginBottom: '3px' }}>SKU</span>
              <input
                type="text"
                placeholder="Auto"
                value={v.sku || ''}
                onChange={(e) => {
                  const next = [...variants];
                  next[idx] = { ...next[idx], sku: e.target.value };
                  setVariants(next);
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '5px', border: '1px solid #D6D3D1', fontSize: '0.8rem' }}
              />
            </div>
            {variants.length > 1 && (
              <button
                type="button"
                onClick={() => setVariants(variants.filter((_, i) => i !== idx))}
                title="Remove variant"
                style={{
                  padding: '7px',
                  borderRadius: '5px',
                  backgroundColor: '#FEF2F2',
                  color: '#DC2626',
                  border: '1px solid #FECACA',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h1 className="heading-display" style={{ fontSize: '1.9rem', margin: '0 0 4px', color: '#1C1917', fontWeight: 600 }}>
            Products & Category Inventory
          </h1>
          <p style={{ color: '#6B635B', fontSize: '0.88rem', margin: 0 }}>
            Manage catalog products, assign categories & collections, upload hover videos, and control live variant stock by category.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setIsStockAlertsOpen(true)}
            className="btn btn-secondary"
            style={{ fontSize: '0.82rem', padding: '9px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Bell size={15} color="#C8822A" /> Restock Alerts ({stockAlerts.filter((a) => a.status === 'WAITING').length})
          </button>
          <Link
            href="/admin/faqs?tab=questions"
            className="btn btn-secondary"
            style={{ fontSize: '0.82rem', padding: '9px 16px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <MessageCircle size={15} /> Product Q&amp;As
          </Link>
          <Link
            href="/admin/collections"
            className="btn btn-secondary"
            style={{ fontSize: '0.82rem', padding: '9px 16px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Layers size={15} /> Manage Categories
          </Link>
          <button
            type="button"
            onClick={() => {
              setNewProd((prev) => ({
                ...prev,
                category: selectedCategory !== 'all' ? selectedCategory : categories[0]?.id || 'cat-incense',
              }));
              setIsAddingProduct(true);
            }}
            className="btn btn-primary"
            style={{ fontSize: '0.84rem', padding: '9px 18px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      {/* Category-Wise Inventory Overview Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '12px',
          marginBottom: '22px',
        }}
      >
        {/* All Categories Card */}
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          style={{
            textAlign: 'left',
            padding: '14px 16px',
            borderRadius: '12px',
            backgroundColor: selectedCategory === 'all' ? '#1E1915' : '#FFFFFF',
            color: selectedCategory === 'all' ? '#FFFFFF' : '#1C1917',
            border: selectedCategory === 'all' ? '1.5px solid #1E1915' : '1px solid #EAE3D6',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: selectedCategory === 'all' ? '#E0B46E' : '#C5892F' }}>
              All Categories
            </span>
            <Box size={15} color={selectedCategory === 'all' ? '#E0B46E' : '#9A9087'} />
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '4px' }}>
            {categoryStats.totalProducts} <span style={{ fontSize: '0.78rem', fontWeight: 500, opacity: 0.8 }}>products</span>
          </div>
          <div style={{ fontSize: '0.75rem', opacity: 0.85, display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span>{categoryStats.totalUnits} units</span>
            {categoryStats.totalLow > 0 && (
              <span style={{ color: selectedCategory === 'all' ? '#FBBF24' : '#B45309', fontWeight: 600 }}>
                • {categoryStats.totalLow} low
              </span>
            )}
            {categoryStats.totalOos > 0 && (
              <span style={{ color: selectedCategory === 'all' ? '#FCA5A5' : '#DC2626', fontWeight: 600 }}>
                • {categoryStats.totalOos} out
              </span>
            )}
          </div>
        </button>

        {/* Per-Category Cards */}
        {categoryStats.list.map((cat) => {
          const isSelected = selectedCategory === cat.categoryId || selectedCategory === cat.id;
          const cardId = cat.id;
          return (
            <button
              key={cardId}
              type="button"
              onClick={() => setSelectedCategory(isSelected ? 'all' : cardId)}
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: '12px',
                backgroundColor: isSelected ? '#FCF7EE' : '#FFFFFF',
                color: '#1C1917',
                border: isSelected ? '1.5px solid #C5892F' : '1px solid #EAE3D6',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: isSelected ? '#AE741F' : '#44403C', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {cat.name}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '4px' }}>
                {cat.productCount} <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#78716C' }}>items</span>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#6B635B', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span>{cat.totalUnits} stock</span>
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
              </div>
            </button>
          );
        })}
      </div>

      {/* Search, Category Filter & Stock Status Bar */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          marginBottom: '20px',
          alignItems: 'center',
          flexWrap: 'wrap',
          backgroundColor: '#FFFFFF',
          padding: '12px 14px',
          borderRadius: '12px',
          border: '1px solid #EAE3D6',
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '11px', color: '#A8A29E' }} />
          <input
            type="text"
            placeholder="Search by product title, fragrance, SKU, or slug..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px 8px 36px',
              borderRadius: '8px',
              border: '1px solid #D6D3D1',
              fontSize: '0.85rem',
            }}
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          aria-label="Filter by category"
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #D6D3D1',
            fontSize: '0.84rem',
            backgroundColor: '#FFF',
            color: '#1C1917',
          }}
        >
          <option value="all">All Categories ({products.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value)}
          aria-label="Filter by stock status"
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #D6D3D1',
            fontSize: '0.84rem',
            backgroundColor: '#FFF',
            color: '#1C1917',
          }}
        >
          <option value="all">All Stock Levels</option>
          <option value="in_stock">Healthy Stock (&gt; 15 units)</option>
          <option value="low_stock">Low Stock (1 – 15 units)</option>
          <option value="out_of_stock">Out of Stock (0 units)</option>
        </select>

        <button
          type="button"
          onClick={loadAllData}
          className="btn btn-secondary"
          style={{ padding: '8px 14px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Products & Category Inventory Table */}
      <div
        style={{
          backgroundColor: '#FFF',
          border: '1px solid #EAE3D6',
          borderRadius: '14px',
          overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#FAF7F2', textAlign: 'left', borderBottom: '1px solid #EAE3D6' }}>
                <th style={{ padding: '13px 16px' }}>Product & Media</th>
                <th style={{ padding: '13px 14px' }}>Category</th>
                <th style={{ padding: '13px 14px' }}>Variants & Live Stock</th>
                <th style={{ padding: '13px 14px' }}>Price</th>
                <th style={{ padding: '13px 14px' }}>Bestseller</th>
                <th style={{ padding: '13px 16px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#78716C' }}>
                    Loading products and category inventory...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '48px 20px', textAlign: 'center', color: '#78716C' }}>
                    No products match the selected category or stock filter.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((prod) => {
                  const primaryCatId = getProductPrimaryCategoryId(prod);
                  return (
                    <tr key={prod.id} style={{ borderBottom: '1px solid #F3ECE0' }}>
                      <td style={{ padding: '13px 16px', minWidth: '250px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <img
                            src={prod.images?.[0]?.url || DEFAULT_IMG}
                            alt=""
                            style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #EAE3D6', flexShrink: 0 }}
                          />
                          <div>
                            <div style={{ fontWeight: 600, color: '#1C1917', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span>{prod.title}</span>
                              {prod.badgeText && (
                                <span style={{ fontSize: '0.65rem', backgroundColor: '#FCF7EE', color: '#9D6616', padding: '1px 6px', borderRadius: '999px', border: '1px solid #E8D5BF', fontWeight: 700 }}>
                                  {prod.badgeText}
                                </span>
                              )}
                              {(prod.videoUrl || prod.video) && (
                                <span style={{ fontSize: '0.65rem', backgroundColor: '#FEF3C7', color: '#92400E', padding: '1px 6px', borderRadius: '4px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Film size={10} /> Video
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: '#78716C', marginTop: '2px' }}>
                              {prod.subtitle || `/${prod.slug}`}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Quick Inline Category Assignment */}
                      <td style={{ padding: '13px 14px', minWidth: '185px' }}>
                        <select
                          value={primaryCatId}
                          onChange={(e) => handleQuickCategoryChange(prod, e.target.value)}
                          aria-label={`Category for ${prod.title}`}
                          style={{
                            width: '100%',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            border: '1px solid #E4D5BE',
                            backgroundColor: '#FFFDF9',
                            fontSize: '0.78rem',
                            fontWeight: 500,
                            color: '#1C1917',
                            cursor: 'pointer',
                          }}
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Variants & Quick Stock Controls */}
                      <td style={{ padding: '13px 14px', minWidth: '280px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {(prod.variants || []).map((v) => {
                            const isEditingThis =
                              editingVariant?.productId === prod.id && editingVariant?.variantId === v.id;
                            const qty = Number(v.stockQuantity || 0);
                            const isOut = qty <= 0;
                            const isLow = qty > 0 && qty <= 15;

                            return (
                              <div key={v.id} style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', backgroundColor: '#FAF8F5', padding: '5px 8px', borderRadius: '6px' }}>
                                <span style={{ color: '#44403C', fontWeight: 500 }}>
                                  {v.title}
                                  {v.sku && <span style={{ color: '#9A9087', fontSize: '0.7rem', marginLeft: '5px' }}>({v.sku})</span>}
                                </span>

                                {isEditingThis ? (
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <input
                                      type="number"
                                      min="0"
                                      value={newStock}
                                      onChange={(e) => setNewStock(e.target.value)}
                                      style={{
                                        width: '62px',
                                        padding: '3px 6px',
                                        fontSize: '0.78rem',
                                        border: '1px solid #C8822A',
                                        borderRadius: '4px',
                                      }}
                                      autoFocus
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSaveStock(prod.id, v.id, newStock)}
                                      disabled={isSavingStock}
                                      style={{ color: '#16A34A', padding: '2px', cursor: 'pointer' }}
                                      title="Save stock"
                                    >
                                      <Check size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingVariant(null)}
                                      style={{ color: '#DC2626', padding: '2px', cursor: 'pointer' }}
                                      title="Cancel"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                ) : (
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveStock(prod.id, v.id, Math.max(0, qty - 1))}
                                      disabled={isSavingStock || qty <= 0}
                                      title="Decrease stock by 1"
                                      style={{ width: '20px', height: '20px', borderRadius: '4px', border: '1px solid #E4D5BE', backgroundColor: '#FFF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#57534E' }}
                                    >
                                      <Minus size={10} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingVariant({ productId: prod.id, variantId: v.id });
                                        setNewStock(String(qty));
                                      }}
                                      title="Click to edit stock quantity"
                                      style={{
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                        fontWeight: 700,
                                        fontSize: '0.73rem',
                                        backgroundColor: isOut ? '#FEE2E2' : isLow ? '#FEF3C7' : '#EAF4EE',
                                        color: isOut ? '#DC2626' : isLow ? '#B45309' : '#1E5E3A',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {isOut ? 'Out of stock' : `${qty} units`}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveStock(prod.id, v.id, qty + 10)}
                                      disabled={isSavingStock}
                                      title="Restock +10 units"
                                      style={{ padding: '2px 5px', borderRadius: '4px', border: '1px solid #E4D5BE', backgroundColor: '#FFF', fontSize: '0.68rem', fontWeight: 600, color: '#AE741F' }}
                                    >
                                      +10
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>

                      <td style={{ padding: '13px 14px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 700, color: '#1C1917' }}>
                          {formatPrice(prod.variants?.[0]?.price || 0)}
                        </div>
                        {prod.variants?.[0]?.compareAtPrice > prod.variants?.[0]?.price && (
                          <div style={{ fontSize: '0.74rem', color: '#9A9087', textDecoration: 'line-through' }}>
                            {formatPrice(prod.variants[0].compareAtPrice)}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '13px 14px' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleBestseller(prod.id, prod.isBestseller)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            border: '1px solid',
                            borderColor: prod.isBestseller ? '#C5892F' : '#E5E7EB',
                            backgroundColor: prod.isBestseller ? '#FCF7EE' : '#F9FAFB',
                            color: prod.isBestseller ? '#9D6616' : '#6B7280',
                            cursor: 'pointer',
                          }}
                        >
                          {prod.isBestseller ? 'Bestseller' : 'Standard'}
                        </button>
                      </td>

                      <td style={{ padding: '13px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenDiscountModal(prod)}
                            title="Add, update, or remove discount on all packs"
                            style={{
                              padding: '5px 9px',
                              borderRadius: '6px',
                              border: '1px solid #E4D5BE',
                              backgroundColor: '#FCF7EE',
                              color: '#9D6616',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Percent size={12} /> Discount
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditProduct(prod)}
                            className="btn btn-secondary"
                            style={{ padding: '5px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Edit2 size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(prod.id, prod.title)}
                            style={{
                              padding: '5px 8px',
                              borderRadius: '6px',
                              border: '1px solid #FCA5A5',
                              backgroundColor: '#FEF2F2',
                              color: '#DC2626',
                              cursor: 'pointer',
                            }}
                            title="Delete product"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE PRODUCT MODAL */}
      {isAddingProduct && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            backgroundColor: 'rgba(28, 25, 23, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddingProduct(false);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '16px',
              border: '1px solid #E4D5BE',
              boxShadow: '0 24px 48px rgba(0,0,0,0.25)',
              width: '100%',
              maxWidth: '760px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '28px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', margin: 0, color: '#1C1917', fontWeight: 600 }}>
                  Add New Product
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#78716C' }}>Assign category, variants, stock, image, and hover video</span>
              </div>
              <button type="button" onClick={() => setIsAddingProduct(false)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="admin-form-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={newProd.title}
                    onChange={(e) => setNewProd({ ...newProd, title: e.target.value })}
                    placeholder="e.g. Royal Mysore Sandalwood"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Category *
                  </label>
                  <select
                    value={newProd.category}
                    onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem', backgroundColor: '#FFF' }}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="admin-form-grid-3">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Subtitle / Pack Summary
                  </label>
                  <input
                    type="text"
                    value={newProd.subtitle}
                    onChange={(e) => setNewProd({ ...newProd, subtitle: e.target.value })}
                    placeholder="e.g. Refill Pack · 100 Sticks"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Top Card Badge
                  </label>
                  <input
                    type="text"
                    value={newProd.badgeText}
                    onChange={(e) => setNewProd({ ...newProd, badgeText: e.target.value })}
                    placeholder="e.g. Top Picks"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Fragrance Note
                  </label>
                  <input
                    type="text"
                    value={newProd.fragrance}
                    onChange={(e) => setNewProd({ ...newProd, fragrance: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              {renderVariantsEditor(newProd.variants, (next) => setNewProd({ ...newProd, variants: next }))}

              {collections.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '6px' }}>
                    Assign to Storefront Collections
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {collections.map((col) => {
                      const checked = newProd.collectionIds.includes(col.id);
                      return (
                        <label key={col.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px', borderRadius: '999px', border: '1px solid #E4D5BE', backgroundColor: checked ? '#FCF7EE' : '#FFF', fontSize: '0.78rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const nextCols = e.target.checked
                                ? [...newProd.collectionIds, col.id]
                                : newProd.collectionIds.filter((id) => id !== col.id);
                              setNewProd({ ...newProd, collectionIds: nextCols });
                            }}
                          />
                          <span>{col.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <ImageUploadField
                label="Product Image (Primary Thumbnail)"
                recommendedWidth={800}
                recommendedHeight={800}
                aspectRatioText="1:1 Square"
                responsiveSpecs={{
                  desktop: '4-col card (1:1) & 500×500 PDP',
                  tablet: '3-col card (1:1)',
                  mobile: '2-col card (1:1)',
                }}
                value={newProd.imageUrl}
                onChange={(url) => setNewProd({ ...newProd, imageUrl: url })}
                required
              />

              <VideoUploadField
                label="Product Hover & Modal Video (Optional)"
                recommendedWidth={1080}
                recommendedHeight={1080}
                aspectRatioText="1:1 Square / 9:16 Vertical"
                responsiveSpecs={{
                  desktop: '1:1 card hover + 720p modal',
                  tablet: '1:1 card hover',
                  mobile: '2-col modal preview',
                }}
                value={newProd.videoUrl}
                onChange={(url) => setNewProd({ ...newProd, videoUrl: url })}
                maxSizeMB={35}
                helperText="Plays automatically on card hover and opens in the video modal when clicked."
              />

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Short Highlight Summary
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Concise highlight shown under product title..."
                    value={newProd.shortDesc}
                    onChange={(e) => setNewProd({ ...newProd, shortDesc: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Full Sacred Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detailed story, sacred craft & usage..."
                    value={newProd.description}
                    onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Vidhi / Usage Instructions
                  </label>
                  <textarea
                    rows={2}
                    placeholder="How to light or perform pooja..."
                    value={newProd.usageGuide}
                    onChange={(e) => setNewProd({ ...newProd, usageGuide: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Pure Ingredients
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Sandalwood heartwood, cow ghee, natural resins..."
                    value={newProd.ingredients}
                    onChange={(e) => setNewProd({ ...newProd, ingredients: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Prana &amp; Ritual Benefits
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Promotes calm dhyana, clears negativity..."
                    value={newProd.benefits}
                    onChange={(e) => setNewProd({ ...newProd, benefits: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Shipping &amp; Replacement Details
                  </label>
                  <textarea
                    rows={2}
                    placeholder="24-hr dispatch, damage replacement guarantee..."
                    value={newProd.shippingInfo}
                    onChange={(e) => setNewProd({ ...newProd, shippingInfo: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#292524', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={newProd.isBestseller}
                  onChange={(e) => setNewProd({ ...newProd, isBestseller: e.target.checked })}
                />
                <span>Highlight as Storefront Bestseller</span>
              </label>

              <div style={{ display: 'flex', gap: '12px', marginTop: '6px' }}>
                <button type="submit" disabled={isCreatingProduct} className="btn btn-primary" style={{ fontSize: '0.85rem' }}>
                  {isCreatingProduct ? 'Creating...' : 'Create Product'}
                </button>
                <button type="button" onClick={() => setIsAddingProduct(false)} className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT EXISTING PRODUCT MODAL */}
      {editingProduct && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            backgroundColor: 'rgba(28, 25, 23, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingProduct(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '16px',
              border: '1px solid #E4D5BE',
              boxShadow: '0 24px 48px rgba(0,0,0,0.25)',
              width: '100%',
              maxWidth: '760px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '28px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.5rem', margin: 0, color: '#1C1917', fontWeight: 600 }}>
                  Edit Product: {editingProduct.title}
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#78716C' }}>Update category, variants, stock, media, and card badge</span>
              </div>
              <button type="button" onClick={() => setEditingProduct(null)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEditProduct} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="admin-form-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingProduct.title}
                    onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem', fontWeight: 600 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Category *
                  </label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem', backgroundColor: '#FFF' }}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="admin-form-grid-3">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Subtitle / Pack Summary
                  </label>
                  <input
                    type="text"
                    value={editingProduct.subtitle}
                    onChange={(e) => setEditingProduct({ ...editingProduct, subtitle: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Top Card Badge
                  </label>
                  <input
                    type="text"
                    value={editingProduct.badgeText}
                    onChange={(e) => setEditingProduct({ ...editingProduct, badgeText: e.target.value })}
                    placeholder="e.g. Festive"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Fragrance Note
                  </label>
                  <input
                    type="text"
                    value={editingProduct.fragrance}
                    onChange={(e) => setEditingProduct({ ...editingProduct, fragrance: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              {renderVariantsEditor(editingProduct.variants, (next) =>
                setEditingProduct({ ...editingProduct, variants: next })
              )}

              {collections.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '6px' }}>
                    Storefront Collections
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {collections.map((col) => {
                      const checked = (editingProduct.collectionIds || []).includes(col.id);
                      return (
                        <label key={col.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px', borderRadius: '999px', border: '1px solid #E4D5BE', backgroundColor: checked ? '#FCF7EE' : '#FFF', fontSize: '0.78rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const current = editingProduct.collectionIds || [];
                              const nextCols = e.target.checked
                                ? [...current, col.id]
                                : current.filter((id) => id !== col.id);
                              setEditingProduct({ ...editingProduct, collectionIds: nextCols });
                            }}
                          />
                          <span>{col.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <ImageUploadField
                label="Product Image (Primary Thumbnail)"
                recommendedWidth={800}
                recommendedHeight={800}
                aspectRatioText="1:1 Square"
                responsiveSpecs={{
                  desktop: '4-col card (1:1) & 500×500 PDP',
                  tablet: '3-col card (1:1)',
                  mobile: '2-col card (1:1)',
                }}
                value={editingProduct.imageUrl}
                onChange={(url) => setEditingProduct({ ...editingProduct, imageUrl: url })}
                required
              />

              <VideoUploadField
                label="Product Hover & Modal Video (Optional)"
                recommendedWidth={1080}
                recommendedHeight={1080}
                aspectRatioText="1:1 Square / 9:16 Vertical"
                responsiveSpecs={{
                  desktop: '1:1 card hover + 720p modal',
                  tablet: '1:1 card hover',
                  mobile: '2-col modal preview',
                }}
                value={editingProduct.videoUrl}
                onChange={(url) => setEditingProduct({ ...editingProduct, videoUrl: url })}
                maxSizeMB={35}
                helperText="Plays automatically on card hover and opens in the video modal when clicked."
              />

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Short Highlight Summary
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.shortDesc}
                    onChange={(e) => setEditingProduct({ ...editingProduct, shortDesc: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Full Sacred Description
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.description}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Vidhi / Usage Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.usageGuide}
                    onChange={(e) => setEditingProduct({ ...editingProduct, usageGuide: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Pure Ingredients
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.ingredients}
                    onChange={(e) => setEditingProduct({ ...editingProduct, ingredients: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div className="vp-admin-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Prana &amp; Ritual Benefits
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.benefits}
                    onChange={(e) => setEditingProduct({ ...editingProduct, benefits: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Shipping &amp; Replacement Details
                  </label>
                  <textarea
                    rows={2}
                    value={editingProduct.shippingInfo}
                    onChange={(e) => setEditingProduct({ ...editingProduct, shippingInfo: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#292524', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={editingProduct.isBestseller}
                  onChange={(e) => setEditingProduct({ ...editingProduct, isBestseller: e.target.checked })}
                />
                <span>Highlight as Storefront Bestseller</span>
              </label>

              <div style={{ display: 'flex', gap: '12px', marginTop: '6px' }}>
                <button type="submit" disabled={isUpdatingProduct} className="btn btn-primary" style={{ fontSize: '0.85rem' }}>
                  {isUpdatingProduct ? 'Saving Changes...' : 'Save Changes'}
                </button>
                <button type="button" onClick={() => setEditingProduct(null)} className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRODUCT DISCOUNT QUICK MANAGER MODAL */}
      {discountProduct && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1020,
            backgroundColor: 'rgba(28, 25, 23, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDiscountProduct(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '500px',
              padding: '26px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.22)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h2 className="heading-display" style={{ fontSize: '1.35rem', margin: '0 0 2px', color: '#1C1917' }}>
                  Manage Product Discount
                </h2>
                <p style={{ fontSize: '0.82rem', color: '#6B635B', margin: 0 }}>{discountProduct.title}</p>
              </div>
              <button type="button" onClick={() => setDiscountProduct(null)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ backgroundColor: '#FAF8F5', border: '1px solid #EAE3D6', borderRadius: '8px', padding: '10px 12px', marginBottom: '16px' }}>
              <span style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: '#78716C', marginBottom: '6px' }}>
                CURRENT PACK PRICING
              </span>
              {(discountProduct.variants || []).map((v) => (
                <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '3px' }}>
                  <span style={{ color: '#292524', fontWeight: 500 }}>{v.title}</span>
                  <span>
                    <strong style={{ color: '#1C1917' }}>{formatPrice(v.price)}</strong>
                    {v.compareAtPrice > v.price && (
                      <span style={{ marginLeft: '6px', color: '#9A9087', textDecoration: 'line-through', fontSize: '0.76rem' }}>
                        {formatPrice(v.compareAtPrice)}
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>

            <form onSubmit={(e) => handleSaveProductDiscount(e, 'APPLY')} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="vp-admin-grid-2" style={{ gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    Discount Mode
                  </label>
                  <select
                    value={discountForm.discountType}
                    onChange={(e) => setDiscountForm({ ...discountForm, discountType: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                  >
                    <option value="PERCENTAGE">Percentage Off (%)</option>
                    <option value="FLAT_AMOUNT">Flat Rupees Off (₹)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                    {discountForm.discountType === 'PERCENTAGE' ? 'Discount % (1-90)' : 'Flat Off (₹)'}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={discountForm.discountType === 'PERCENTAGE' ? 90 : 10000}
                    value={discountForm.value}
                    onChange={(e) => setDiscountForm({ ...discountForm, value: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem', fontWeight: 600 }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
                  Custom Product Badge (Optional, e.g. SAVE 20%)
                </label>
                <input
                  type="text"
                  placeholder="Auto from % if left blank"
                  value={discountForm.badgeText}
                  onChange={(e) => setDiscountForm({ ...discountForm, badgeText: e.target.value })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', fontSize: '0.84rem' }}
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#44403C', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={discountForm.syncBadgeText}
                  onChange={(e) => setDiscountForm({ ...discountForm, syncBadgeText: e.target.checked })}
                />
                <span>Show discount badge on storefront product card</span>
              </label>

              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button type="submit" disabled={isSavingDiscount} className="btn btn-primary" style={{ flex: 1, fontSize: '0.84rem' }}>
                  {isSavingDiscount ? 'Updating...' : 'Apply / Update Discount'}
                </button>
                <button
                  type="button"
                  disabled={isSavingDiscount}
                  onClick={() => handleSaveProductDiscount(null, 'REMOVE')}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '8px',
                    border: '1px solid #FCA5A5',
                    backgroundColor: '#FEF2F2',
                    color: '#DC2626',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Remove Discount
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BACK-IN-STOCK ALERTS DRAWER MODAL */}
      {isStockAlertsOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1030,
            backgroundColor: 'rgba(28, 25, 23, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsStockAlertsOpen(false);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '580px',
              maxHeight: '85vh',
              overflowY: 'auto',
              padding: '24px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.22)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 className="heading-display" style={{ fontSize: '1.35rem', margin: '0 0 2px', color: '#1C1917' }}>
                  Back-in-Stock Customer Alerts
                </h2>
                <p style={{ fontSize: '0.8rem', color: '#6B635B', margin: 0 }}>
                  Automatically updates to RESTOCK_READY when you increase pack inventory above 0.
                </p>
              </div>
              <button type="button" onClick={() => setIsStockAlertsOpen(false)} style={{ color: '#78716C', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {stockAlerts.length === 0 ? (
              <div style={{ padding: '32px 16px', textAlign: 'center', color: '#78716C', fontSize: '0.88rem' }}>
                No back-in-stock requests waiting right now.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {stockAlerts.map((al) => (
                  <div
                    key={al.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: '1px solid #EAE3D6',
                      backgroundColor: '#FAF8F5',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#1C1917' }}>
                        {al.productTitle} <span style={{ color: '#78716C', fontWeight: 500 }}>({al.variantTitle})</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#57534E', marginTop: '2px' }}>
                        {al.email || al.phone} • Channel: {al.channel}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: '999px',
                        backgroundColor: al.status === 'WAITING' ? '#FFEDD5' : '#DCFCE7',
                        color: al.status === 'WAITING' ? '#C2410C' : '#166534',
                      }}
                    >
                      {al.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
