/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Public Customer QR Storefront View (?store=<storeId>)
 * Displays each shop/branch's published details, logo, products with photos,
 * and saves customer orders directly with a unique Order Number (#ORD-...).
 */

import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Search,
  ShoppingCart,
  X,
  Plus,
  Minus,
  MapPin,
  Phone,
  User,
  Send,
  Building2,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ZoomIn,
  Mail,
  Globe,
  Copy,
  Check,
  Receipt,
  ClipboardList,
  RefreshCw
} from 'lucide-react';
import {
  fetchPublicStoreCatalog,
  submitPublicStoreOrder,
  generatePublicOrderNumber,
  PublicStoreCatalog,
  PublicStoreItem,
  PublicStoreOrder
} from '../utils/firebaseSync';
import { LanguageCode } from '../types';

interface PublicStorefrontProps {
  storeId: string;
  language: LanguageCode;
  onExitPublicStore?: () => void;
}

export default function PublicStorefront({
  storeId,
  language,
  onExitPublicStore
}: PublicStorefrontProps) {
  const sw = language === 'SW';
  const [catalog, setCatalog] = useState<PublicStoreCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [cart, setCart] = useState<{ item: PublicStoreItem; qty: number }[]>([]);
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [showMyOrdersDrawer, setShowMyOrdersDrawer] = useState(false);

  const [fulfillmentMode, setFulfillmentMode] = useState<'pickup' | 'delivery'>('pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<PublicStoreOrder | null>(null);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [logoFailed, setLogoFailed] = useState(false);
  const [previewItem, setPreviewItem] = useState<PublicStoreItem | null>(null);

  const storageKeyOrders = `DukaOS_CustomerOrders_${storeId}`;
  const [savedOrders, setSavedOrders] = useState<PublicStoreOrder[]>(() => {
    try {
      const raw = localStorage.getItem(storageKeyOrders);
      return raw ? (JSON.parse(raw) as PublicStoreOrder[]) : [];
    } catch {
      return [];
    }
  });

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setLogoFailed(false);

    fetchPublicStoreCatalog(storeId)
      .then(data => {
        if (!active) return;
        if (!data) {
          setLoadError(
            sw
              ? 'Duka hili halijawekwa mtandaoni bado au kiungo si sahihi. Mmiliki afungue "QR Code ya Duka" kisha abonyeze "Sasisha / Chapisha".'
              : 'This storefront is not published yet or the link is invalid. The shop owner should click "Publish / Update" in Shop QR Catalog.'
          );
        } else {
          setCatalog(data);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadError(
          sw
            ? 'Imeshindikana kupakia orodha ya duka. Angalia intaneti yako kisha jaribu tena.'
            : 'Unable to load store catalog right now. Please check your internet connection.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [storeId, sw, reloadTick]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <div className="h-12 w-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto animate-pulse">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            {sw ? 'Inapakia Duka la Mtandaoni...' : 'Loading Online Storefront...'}
          </p>
          <p className="text-xs text-slate-500">
            {sw ? 'Subiri sekunde chache tunavuta bei na bidhaa.' : 'Fetching live shop details and catalog.'}
          </p>
        </div>
      </div>
    );
  }

  if (!catalog || loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            {sw ? 'Duka Halijapatikana' : 'Storefront Unavailable'}
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">{loadError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setReloadTick(t => t + 1)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{sw ? 'Jaribu Tena' : 'Retry'}</span>
            </button>
            {onExitPublicStore && (
              <button
                type="button"
                onClick={onExitPublicStore}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{sw ? 'Rudi Kwenye Mfumo' : 'Back to App'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const items = Array.isArray(catalog.items) ? catalog.items : [];
  const categories = ['All', ...Array.from(new Set(items.map(i => i.category || 'General')))];

  const filteredItems = items.filter(i => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      i.name.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      (i.sku && i.sku.toLowerCase().includes(q));
    const matchesCategory = selectedCategory === 'All' || i.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const addToCart = (item: PublicStoreItem) => {
    setConfirmedOrder(null);
    setCart(prev => {
      const existing = prev.find(c => c.item.id === item.id);
      if (existing) {
        if (item.stockQty > 0 && existing.qty + 1 > item.stockQty) return prev;
        return prev.map(c => (c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { item, qty: 1 }];
    });
  };

  const updateQty = (itemId: string, delta: number) => {
    setCart(prev =>
      prev
        .map(c => {
          if (c.item.id !== itemId) return c;
          const next = c.qty + delta;
          if (c.item.stockQty > 0 && next > c.item.stockQty) return c;
          return { ...c, qty: next };
        })
        .filter(c => c.qty > 0)
    );
  };

  const cartCount = cart.reduce((sum, c) => sum + c.qty, 0);
  const cartSubtotal = cart.reduce((sum, c) => sum + c.item.sellingPrice * c.qty, 0);

  const cleanWhatsappDigits = (catalog.whatsappNumber || catalog.contactPhone || '').replace(/\D/g, '');
  const cleanPhoneTel = (catalog.contactPhone || catalog.branchPhone || catalog.whatsappNumber || '').replace(/\s+/g, '');

  const buildOrderWhatsappUrl = (ord: PublicStoreOrder) => {
    const lines = ord.items
      .map(
        (it, idx) =>
          `${idx + 1}. ${it.name} x${it.quantity} = TZS ${(it.sellingPrice * it.quantity).toLocaleString()}`
      )
      .join('\n');

    const msg = sw
      ? `*ODA MPYA #${ord.orderNumber}*\nDuka: ${ord.shopName}${ord.branchName ? ` (${ord.branchName})` : ''}\n\n*Bidhaa:*\n${lines}\n\n*Jumla:* TZS ${ord.totalAmount.toLocaleString()}\n\n*Mteja:* ${ord.customerName}\n*Simu:* ${ord.customerPhone}\n*Njia:* ${ord.fulfillmentMode === 'pickup' ? 'Nitakuja Kuchukua Dukani' : `Niletewe: ${ord.deliveryAddress || '-'}`}${ord.note ? `\n*Maelezo:* ${ord.note}` : ''}`
      : `*NEW ORDER #${ord.orderNumber}*\nShop: ${ord.shopName}${ord.branchName ? ` (${ord.branchName})` : ''}\n\n*Items:*\n${lines}\n\n*Total:* TZS ${ord.totalAmount.toLocaleString()}\n\n*Customer:* ${ord.customerName}\n*Phone:* ${ord.customerPhone}\n*Fulfillment:* ${ord.fulfillmentMode === 'pickup' ? 'In-Shop Pickup' : `Delivery: ${ord.deliveryAddress || '-'}`}${ord.note ? `\n*Note:* ${ord.note}` : ''}`;

    return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(msg)}`;
  };

  const persistLocalCustomerOrder = (ord: PublicStoreOrder) => {
    setSavedOrders(prev => {
      const next = [ord, ...prev.filter(x => x.id !== ord.id)].slice(0, 30);
      try {
        localStorage.setItem(storageKeyOrders, JSON.stringify(next));
      } catch {
        // ignore storage limits
      }
      return next;
    });
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || !customerName.trim() || !customerPhone.trim()) return;

    setSubmittingOrder(true);
    const orderItems = cart.map(c => ({
      id: c.item.id,
      name: c.item.name,
      sku: c.item.sku || '',
      unit: c.item.unit || 'pcs',
      quantity: c.qty,
      sellingPrice: c.item.sellingPrice,
      ...(c.item.imageUrl ? { imageUrl: c.item.imageUrl } : {})
    }));

    let createdOrder: PublicStoreOrder;
    try {
      createdOrder = await submitPublicStoreOrder(catalog, {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        fulfillmentMode,
        deliveryAddress: fulfillmentMode === 'pickup' ? '' : deliveryAddress.trim(),
        note: orderNote.trim(),
        items: orderItems,
        totalAmount: cartSubtotal
      });
    } catch {
      // Fallback local Order Number so customer still receives their receipt & can send via WhatsApp
      createdOrder = {
        id: `ord-${Date.now()}`,
        orderNumber: generatePublicOrderNumber(),
        storeId: catalog.storeId,
        ownerUid: catalog.ownerUid,
        shopName: catalog.shopName,
        branchId: catalog.branchId || 'branch-main',
        branchName: catalog.branchName || 'Main Branch',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        fulfillmentMode,
        deliveryAddress: fulfillmentMode === 'pickup' ? '' : deliveryAddress.trim(),
        note: orderNote.trim(),
        items: orderItems,
        totalAmount: cartSubtotal,
        status: 'Pending',
        createdAtClient: new Date().toISOString()
      };
    } finally {
      setSubmittingOrder(false);
    }

    persistLocalCustomerOrder(createdOrder);
    setConfirmedOrder(createdOrder);
    setCart([]);
    setOrderNote('');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 text-xs">
      <div className="max-w-6xl mx-auto px-4 py-5 space-y-5">
        {/* Shop Identity Header (Full Shop & Branch Details) */}
        <header className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-14 w-14 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 overflow-hidden border border-slate-200">
              {catalog.shopLogoUrl && !logoFailed ? (
                <img
                  src={catalog.shopLogoUrl}
                  alt={catalog.shopName}
                  onError={() => setLogoFailed(true)}
                  className="h-full w-full object-contain bg-white"
                />
              ) : (
                <ShoppingBag className="h-6 w-6" />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold text-slate-900 leading-tight">
                  {catalog.shopName}
                </h1>
                {catalog.shopCategory && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-semibold">
                    {catalog.shopCategory}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                {catalog.branchName && (
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                    <Building2 className="h-3.5 w-3.5 text-blue-600" />
                    <span>{catalog.branchName}</span>
                  </span>
                )}
                {(catalog.shopAddress || catalog.shopRegion) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{[catalog.shopAddress, catalog.shopRegion].filter(Boolean).join(', ')}</span>
                  </span>
                )}
                {cleanPhoneTel && (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{catalog.contactPhone || catalog.branchPhone || catalog.whatsappNumber}</span>
                  </span>
                )}
                {catalog.shopEmail && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{catalog.shopEmail}</span>
                  </span>
                )}
                {catalog.shopWebsite && (
                  <a
                    href={catalog.shopWebsite.startsWith('http') ? catalog.shopWebsite : `https://${catalog.shopWebsite}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>{catalog.shopWebsite}</span>
                  </a>
                )}
                {catalog.tinNumber && (
                  <span className="font-mono text-slate-500">TIN: {catalog.tinNumber}</span>
                )}
              </div>

              {catalog.shopDescription && (
                <p className="text-[11px] text-slate-500 max-w-2xl">{catalog.shopDescription}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {cleanPhoneTel && (
              <a
                href={`tel:${cleanPhoneTel}`}
                className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Phone className="h-3.5 w-3.5 text-blue-600" />
                <span>{sw ? 'Piga Simu' : 'Call Shop'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setReloadTick(t => t + 1)}
              className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 cursor-pointer"
              title={sw ? 'Onyesha bei za sasa' : 'Refresh prices'}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowMyOrdersDrawer(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                {sw ? 'Oda Zangu' : 'My Orders'} ({savedOrders.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                setShowCartDrawer(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="tabular-nums">
                {sw ? 'Kikapu' : 'Bag'} ({cartCount})
              </span>
            </button>
          </div>
        </header>

        {/* Search & Categories */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={
                sw
                  ? 'Tafuta bidhaa kwa jina, kundi au SKU...'
                  : 'Search available products, categories, or SKU...'
              }
              className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat === 'All' ? (sw ? 'Zote' : 'All Items') : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        {filteredItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500">
            {sw ? 'Hakuna bidhaa iliyopatikana kwa utafutaji huo.' : 'No matching items available.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map(item => {
              const hasWholesale =
                item.wholesalePrice > 0 && item.wholesalePrice < item.sellingPrice;
              const showPhoto = Boolean(item.imageUrl && !failedImages[item.id]);
              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div
                      onClick={() => {
                        if (showPhoto) setPreviewItem(item);
                      }}
                      className={`bg-slate-50 rounded-xl h-40 mb-2 flex flex-col items-center justify-center p-2 border border-slate-100 relative overflow-hidden ${
                        showPhoto ? 'cursor-pointer group' : ''
                      }`}
                    >
                      {showPhoto ? (
                        <>
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages(prev => ({ ...prev, [item.id]: true }))
                            }
                            className="h-full w-full object-contain rounded-lg group-hover:scale-105 transition-transform duration-200"
                          />
                          <span className="absolute bottom-2 right-2 p-1 rounded bg-slate-900/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            <ZoomIn className="h-3 w-3" />
                          </span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="h-8 w-8 text-slate-300" />
                          {item.sku && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 mt-1.5 font-bold">
                              {item.sku}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{item.category}</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          item.stockQty > 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {item.stockQty > 0
                          ? `${item.stockQty} ${item.unit || 'pcs'}`
                          : sw
                          ? 'Uliza Dukani'
                          : 'Ask Shop'}
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-900">{item.name}</h2>
                    {item.description && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">{item.description}</p>
                    )}
                    {hasWholesale && (
                      <p className="text-[11px] text-blue-700 font-semibold font-mono tabular-nums">
                        {sw
                          ? `Jumla: TZS ${item.wholesalePrice.toLocaleString()} (${item.minWholesaleQty}+)`
                          : `Wholesale: TZS ${item.wholesalePrice.toLocaleString()} (${item.minWholesaleQty}+)`}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <strong className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                      TZS {item.sellingPrice.toLocaleString()}
                    </strong>
                    <button
                      type="button"
                      onClick={() => addToCart(item)}
                      className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{sw ? 'Chagua' : 'Add'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <footer className="pt-4 pb-8 text-center text-[11px] text-slate-500">
          {catalog.shopName} {catalog.branchName ? `· ${catalog.branchName}` : ''} ·{' '}
          {catalog.contactPhone || catalog.whatsappNumber}
        </footer>
      </div>

      {/* Customer Bag Drawer with Real Order Number Confirmation */}
      {showCartDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                  <span>{confirmedOrder ? (sw ? 'Risiti ya Oda Yako' : 'Order Confirmation') : sw ? 'Oda Yako' : 'Your Order'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCartDrawer(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {confirmedOrder ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                    <h3 className="font-extrabold text-sm text-emerald-950">
                      {sw ? 'Oda Yako Imesajiliwa Kikamilifu!' : 'Order Submitted Successfully!'}
                    </h3>
                    <p className="text-[11px] text-emerald-800">
                      {sw
                        ? 'Tunza namba hii ya oda kwa ufuatiliaji au kuonyesha dukani.'
                        : 'Keep this Order Number for tracking or pickup at the shop.'}
                    </p>
                    <div className="bg-white border border-emerald-300 rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="text-left">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                          {sw ? 'Namba ya Oda' : 'Order Number'}
                        </span>
                        <strong className="font-mono text-base font-extrabold text-slate-900 select-all">
                          #{confirmedOrder.orderNumber}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(confirmedOrder.orderNumber);
                          setCopiedOrderNo(true);
                          setTimeout(() => setCopiedOrderNo(false), 2000);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedOrderNo ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedOrderNo ? (sw ? 'Imenakiliwa' : 'Copied') : sw ? 'Nakili' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{sw ? 'Duka:' : 'Shop:'}</span>
                      <strong className="text-slate-900">
                        {confirmedOrder.shopName} ({confirmedOrder.branchName})
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{sw ? 'Mteja:' : 'Customer:'}</span>
                      <strong className="text-slate-900">
                        {confirmedOrder.customerName} · {confirmedOrder.customerPhone}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{sw ? 'Njia:' : 'Method:'}</span>
                      <strong className="text-slate-900">
                        {confirmedOrder.fulfillmentMode === 'pickup'
                          ? sw
                            ? 'Kuchukulia Dukani'
                            : 'Shop Pickup'
                          : confirmedOrder.deliveryAddress || 'Delivery'}
                      </strong>
                    </div>
                    <div className="border-t border-slate-200 pt-2 space-y-1">
                      {confirmedOrder.items.map(it => (
                        <div key={it.id} className="flex justify-between">
                          <span className="text-slate-700">
                            {it.quantity}× {it.name}
                          </span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            TZS {(it.sellingPrice * it.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between font-extrabold text-xs text-slate-900">
                      <span>{sw ? 'Jumla:' : 'Total:'}</span>
                      <span className="font-mono tabular-nums">
                        TZS {confirmedOrder.totalAmount.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {cleanWhatsappDigits && (
                    <a
                      href={buildOrderWhatsappUrl(confirmedOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2"
                    >
                      <Send className="h-4 w-4" />
                      <span>
                        {sw
                          ? `Tuma Oda #${confirmedOrder.orderNumber} WhatsApp`
                          : `Send #${confirmedOrder.orderNumber} via WhatsApp`}
                      </span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmedOrder(null);
                      setShowCartDrawer(false);
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    {sw ? 'Endelea Kuangalia Bidhaa' : 'Continue Shopping'}
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center text-slate-500">
                  {sw
                    ? 'Bado hujachagua bidhaa yoyote.'
                    : 'No items selected yet.'}
                </div>
              ) : (
                <>
                  <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                    {cart.map(c => (
                      <div
                        key={c.item.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2"
                      >
                        <div className="h-10 w-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                          {c.item.imageUrl && !failedImages[c.item.id] ? (
                            <img
                              src={c.item.imageUrl}
                              alt={c.item.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ShoppingBag className="h-4 w-4 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <strong className="text-slate-900 block truncate">{c.item.name}</strong>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            TZS {c.item.sellingPrice.toLocaleString()} × {c.qty}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQty(c.item.id, -1)}
                            className="p-1.5 border border-slate-300 rounded-lg bg-white cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="font-mono font-bold w-6 text-center tabular-nums">
                            {c.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(c.item.id, 1)}
                            className="p-1.5 border border-slate-300 rounded-lg bg-white cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between font-extrabold text-sm">
                    <span>{sw ? 'Jumla ya Oda:' : 'Estimated Total:'}</span>
                    <span className="font-mono text-blue-700 tabular-nums">
                      TZS {cartSubtotal.toLocaleString()}
                    </span>
                  </div>

                  <form onSubmit={e => void handleSubmitOrder(e)} className="space-y-3 border-t border-slate-100 pt-3">
                    <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setFulfillmentMode('pickup')}
                        className={`py-1.5 rounded-lg cursor-pointer ${
                          fulfillmentMode === 'pickup' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {sw ? 'Chukulia Dukani' : 'Shop Pickup'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFulfillmentMode('delivery')}
                        className={`py-1.5 rounded-lg cursor-pointer ${
                          fulfillmentMode === 'delivery' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {sw ? 'Niletewe (Delivery)' : 'Delivery'}
                      </button>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        {sw ? 'Jina Lako *' : 'Your Name *'}
                      </label>
                      <div className="relative">
                        <User className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={e => setCustomerName(e.target.value)}
                          placeholder={sw ? 'Mf. Juma Hassan' : 'e.g. Juma Hassan'}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        {sw ? 'Namba Yako ya Simu *' : 'Your Phone Number *'}
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={customerPhone}
                          onChange={e => setCustomerPhone(e.target.value)}
                          placeholder="07XX XXX XXX"
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-2 text-xs font-mono text-slate-900"
                        />
                      </div>
                    </div>

                    {fulfillmentMode === 'delivery' && (
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">
                          {sw ? 'Mahali pa Kupelekea *' : 'Delivery Location *'}
                        </label>
                        <div className="relative">
                          <MapPin className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={deliveryAddress}
                            onChange={e => setDeliveryAddress(e.target.value)}
                            placeholder={sw ? 'Mtaa au alama ya karibu' : 'Street or landmark'}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-900"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        {sw ? 'Maelezo ya Ziada (Hiari)' : 'Order Note (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={orderNote}
                        onChange={e => setOrderNote(e.target.value)}
                        placeholder={sw ? 'Mf. Rangi au muda wa kuchukua' : 'e.g. Color preference or pickup time'}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Receipt className="h-4 w-4" />
                      <span>
                        {submittingOrder
                          ? sw
                            ? 'Inatengeneza Namba ya Oda...'
                            : 'Creating Order Number...'
                          : sw
                          ? 'Tuma Oda & Pata Namba ya Oda'
                          : 'Place Order & Get Order No.'}
                      </span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer's Saved Orders History Drawer */}
      {showMyOrdersDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-emerald-600" />
                <span>{sw ? 'Oda Zangu Dukani Hapa' : 'My Shop Orders'}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowMyOrdersDrawer(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {savedOrders.length === 0 ? (
              <div className="py-16 text-center text-slate-500">
                {sw
                  ? 'Bado hujatuma oda kwenye duka hili kutoka simu hii.'
                  : 'You have not submitted an order at this store on this device yet.'}
              </div>
            ) : (
              <div className="space-y-3">
                {savedOrders.map(ord => (
                  <div
                    key={ord.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-mono text-xs font-extrabold text-slate-900">
                        #{ord.orderNumber}
                      </strong>
                      <span className="text-[10px] text-slate-500">
                        {new Date(ord.createdAtClient).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700 space-y-0.5">
                      {ord.items.map(it => (
                        <div key={it.id} className="flex justify-between">
                          <span>
                            {it.quantity}× {it.name}
                          </span>
                          <span className="font-mono tabular-nums">
                            TZS {(it.sellingPrice * it.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex items-center justify-between">
                      <strong className="font-mono text-xs text-slate-900 tabular-nums">
                        TZS {ord.totalAmount.toLocaleString()}
                      </strong>
                      {cleanWhatsappDigits && (
                        <a
                          href={buildOrderWhatsappUrl(ord)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Send className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Enlarged Product Image Lightbox */}
      {previewItem && previewItem.imageUrl && (
        <div
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 bg-slate-950/80 z-[60] flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <strong className="text-xs font-bold truncate">{previewItem.name}</strong>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-50 h-72 flex items-center justify-center p-4">
              <img
                src={previewItem.imageUrl}
                alt={previewItem.name}
                className="max-h-full max-w-full object-contain rounded-lg"
              />
            </div>
            <div className="px-4 py-3 bg-white border-t border-slate-100 flex items-center justify-between">
              <strong className="font-mono text-sm text-slate-900">
                TZS {previewItem.sellingPrice.toLocaleString()}
              </strong>
              <button
                type="button"
                onClick={() => {
                  addToCart(previewItem);
                  setPreviewItem(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{sw ? 'Chagua Bidhaa' : 'Add to Bag'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
