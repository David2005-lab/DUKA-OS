/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Public Customer QR Storefront View (?store=<storeId>)
 * Displays live published shop details, catalog products, prices, and direct WhatsApp ordering.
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
  ZoomIn
} from 'lucide-react';
import {
  fetchPublicStoreCatalog,
  PublicStoreCatalog,
  PublicStoreItem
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
  const [fulfillmentMode, setFulfillmentMode] = useState<'pickup' | 'delivery'>('pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderSentMsg, setOrderSentMsg] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<PublicStoreItem | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    fetchPublicStoreCatalog(storeId)
      .then(data => {
        if (!active) return;
        if (!data) {
          setLoadError(
            sw
              ? 'Duka hili halijawekwa mtandaoni bado au kiungo si sahihi.'
              : 'This storefront is not published yet or the link is invalid.'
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
  }, [storeId, sw]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <div className="h-12 w-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto animate-pulse">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            {sw ? 'Inapakia Duka la Mtandaoni...' : 'Loading Shop Catalog...'}
          </p>
          <p className="text-xs text-slate-500">
            {sw ? 'Tafadhali subiri sekunde chache' : 'Fetching latest items and prices'}
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !catalog) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-7 text-center space-y-4">
          <div className="h-12 w-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            {sw ? 'Duka Halipatikani' : 'Storefront Unavailable'}
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">{loadError}</p>
          {onExitPublicStore && (
            <button
              type="button"
              onClick={onExitPublicStore}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{sw ? 'Fungua Mfumo wa Duka OS' : 'Open Duka OS'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const categories = ['All', ...Array.from(new Set(catalog.items.map(i => i.category).filter(Boolean)))];
  const filteredItems = catalog.items.filter(item => {
    const q = searchQuery.toLowerCase();
    const matchesQ =
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    return matchesQ && matchesCat;
  });

  const addToCart = (item: PublicStoreItem) => {
    setOrderSentMsg(false);
    const existing = cart.find(c => c.item.id === item.id);
    if (existing) {
      const nextQty = Math.min(item.stockQty || 999, existing.qty + 1);
      setCart(cart.map(c => (c.item.id === item.id ? { ...c, qty: nextQty } : c)));
    } else {
      setCart([...cart, { item, qty: 1 }]);
    }
  };

  const updateQty = (itemId: string, delta: number) => {
    const existing = cart.find(c => c.item.id === itemId);
    if (!existing) return;
    const nextQty = existing.qty + delta;
    if (nextQty <= 0) {
      setCart(cart.filter(c => c.item.id !== itemId));
    } else {
      setCart(
        cart.map(c =>
          c.item.id === itemId ? { ...c, qty: Math.min(c.item.stockQty || 999, nextQty) } : c
        )
      );
    }
  };

  const cartCount = cart.reduce((sum, c) => sum + c.qty, 0);
  const cartSubtotal = cart.reduce((sum, c) => sum + c.item.sellingPrice * c.qty, 0);

  const cleanWhatsappDigits = (catalog.whatsappNumber || catalog.contactPhone || '').replace(/\D/g, '');
  const cleanPhoneTel = (catalog.contactPhone || catalog.whatsappNumber || '').replace(/\s+/g, '');

  const handleSendWhatsAppOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    const lines = cart
      .map(
        (c, idx) =>
          `${idx + 1}. ${c.item.name} x${c.qty} = TZS ${(c.item.sellingPrice * c.qty).toLocaleString()}`
      )
      .join('\n');

    const msg = sw
      ? `*ODA MPYA KUTOKA QR CATALOG - ${catalog.shopName}*\n\n*Bidhaa Nilizochagua:*\n${lines}\n\n*Jumla:* TZS ${cartSubtotal.toLocaleString()}\n\n*Jina Langu:* ${customerName.trim() || 'Mteja'}\n*Simu:* ${customerPhone.trim() || '-'}\n*Njia:* ${fulfillmentMode === 'pickup' ? 'Nitakuja Kuchukua Dukani' : `Niletewe: ${deliveryAddress.trim() || '-'}`}`
      : `*NEW QR CATALOG ORDER - ${catalog.shopName}*\n\n*Selected Items:*\n${lines}\n\n*Total:* TZS ${cartSubtotal.toLocaleString()}\n\n*Customer:* ${customerName.trim() || 'Customer'}\n*Phone:* ${customerPhone.trim() || '-'}\n*Fulfillment:* ${fulfillmentMode === 'pickup' ? 'In-Shop Pickup' : `Delivery: ${deliveryAddress.trim() || '-'}`}`;

    if (cleanWhatsappDigits) {
      const url = `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    setOrderSentMsg(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 text-xs">
      <div className="max-w-6xl mx-auto px-4 py-5 space-y-5">
        {/* Shop Identity Header */}
        <header className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900 leading-tight">
                {catalog.shopName}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                {catalog.branchName && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>{catalog.branchName}</span>
                  </span>
                )}
                {(catalog.shopAddress || catalog.shopRegion) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{[catalog.shopAddress, catalog.shopRegion].filter(Boolean).join(', ')}</span>
                  </span>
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
              onClick={() => setShowCartDrawer(true)}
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
                  ? 'Tafuta bidhaa kwa jina au kundi...'
                  : 'Search available products or categories...'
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
                      <span className="font-mono text-emerald-700 font-semibold tabular-nums">
                        {item.stockQty} {item.unit || 'pcs'}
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
          {catalog.shopName} · {catalog.contactPhone || catalog.whatsappNumber} · Powered by Duka OS
        </footer>
      </div>

      {/* Customer Bag Drawer */}
      {showCartDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                  <span>{sw ? 'Oda Yako' : 'Your Order'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCartDrawer(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {orderSentMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    {sw
                      ? 'Ukurasa wa WhatsApp umefunguliwa ukiwa na oda yako tayari. Tuma ujumbe huo kwa duka!'
                      : 'WhatsApp opened with your itemized order ready to send to the shop.'}
                  </span>
                </div>
              )}

              {cart.length === 0 ? (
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

                  <form onSubmit={handleSendWhatsAppOrder} className="space-y-3 border-t border-slate-100 pt-3">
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

                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                      <span>
                        {cleanWhatsappDigits
                          ? sw
                            ? 'Tuma Oda WhatsApp Kwa Duka'
                            : 'Send Order via WhatsApp'
                          : sw
                          ? 'Hifadhi Oda'
                          : 'Confirm Order'}
                      </span>
                    </button>
                  </form>
                </>
              )}
            </div>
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
