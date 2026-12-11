/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Search,
  ShoppingCart,
  X,
  Plus,
  Minus,
  Info,
  CheckCircle2,
  MapPin,
  Phone,
  User,
  PackageCheck,
  QrCode,
  MonitorSmartphone,
  Lock,
  Copy,
  Check,
  Printer,
  Globe,
  ExternalLink,
  RefreshCw,
  Building2,
  Send,
  ChevronLeft,
  ChevronRight,
  ZoomIn
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Product } from '../types';
import { db } from '../db';
import { printElement } from '../utils/print';
import {
  firebaseAuth,
  publishPublicStoreCatalog,
  getSavedPublicStoreId
} from '../utils/firebaseSync';
import OwnerPinModal from './OwnerPinModal';

interface EcommerceStoreProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  onRequestCloudAuth?: () => void;
}

export default function EcommerceStore({
  language,
  currentBranch,
  onRequestCloudAuth
}: EcommerceStoreProps) {
  const sw = language === 'SW';

  // Catalog & profile state
  const [products, setProducts] = useState<Product[]>([]);
  const [profile, setProfile] = useState(() => db.getProfile());
  const [branches, setBranches] = useState(() => db.getBranches());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Cart & order state
  const [cart, setCart] = useState<{ product: Product; qty: number }[]>([]);
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [checkedOutSuccess, setCheckedOutSuccess] = useState(false);
  const [lastOrderRef, setLastOrderRef] = useState('');

  // Delivery / pickup form
  const [fulfillmentMode, setFulfillmentMode] = useState<'pickup' | 'delivery'>('pickup');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddr, setClientAddr] = useState('');

  // Tablet Kiosk Mode (locked with Owner 4-digit PIN to exit)
  const [isTabletKiosk, setIsTabletKiosk] = useState(false);
  const [exitPinModalOpen, setExitPinModalOpen] = useState(false);

  // Public QR Storefront Modal & Publish state
  const [showQrModal, setShowQrModal] = useState(false);
  const [savedStoreId, setSavedStoreId] = useState(() => getSavedPublicStoreId());
  const [isPublishingQr, setIsPublishingQr] = useState(false);
  const [qrPublishMsg, setQrPublishMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewGallery, setPreviewGallery] = useState<{
    name: string;
    images: string[];
    idx: number;
  } | null>(null);

  const getProductImages = (p: Product): string[] => {
    const out: string[] = [];
    if (Array.isArray(p.images)) {
      for (const img of p.images) {
        if (typeof img === 'string' && img.trim().length > 0) {
          out.push(img.trim());
        }
      }
    }
    const extra = p as Product & { imageUrl?: string; photoUrl?: string; image?: string };
    for (const cand of [extra.imageUrl, extra.photoUrl, extra.image]) {
      if (typeof cand === 'string' && cand.trim().length > 0 && !out.includes(cand.trim())) {
        out.push(cand.trim());
      }
    }
    return out;
  };

  const loadProductsAndProfile = () => {
    setProducts(db.getProducts().filter(p => (p.branchStock[currentBranch] ?? 0) > 0));
    setProfile(db.getProfile());
    setBranches(db.getBranches());
    const id = getSavedPublicStoreId();
    if (id) setSavedStoreId(id);
  };

  useEffect(() => {
    loadProductsAndProfile();
    const handleLiveUpdate = () => loadProductsAndProfile();
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [currentBranch]);

  const activeBranchObj = branches.find(b => b.id === currentBranch) || branches[0];
  const categories = ['All', ...Array.from(new Set(products.map(p => p.category)))];
  const filteredProducts = products.filter(p => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.category && p.category.toLowerCase().includes(q));
    const matchCat = selectedCategory === 'All' || p.category === selectedCategory;
    return matchSearch && matchCat;
  });

  const addToCart = (product: Product) => {
    setCheckedOutSuccess(false);
    const existing = cart.find(item => item.product.id === product.id);
    const branchStockQty = product.branchStock[currentBranch] ?? 0;

    if (existing) {
      if (existing.qty + 1 > branchStockQty) {
        alert(
          sw
            ? 'Samahani! Stoki iliyopo haitoshi kuongeza zaidi kwa oda hii.'
            : 'Not enough branch stock reserves to add more.'
        );
        return;
      }
      setCart(cart.map(item => (item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item)));
    } else {
      setCart([...cart, { product, qty: 1 }]);
    }
  };

  const updateCartQty = (pId: string, delta: number) => {
    const existing = cart.find(i => i.product.id === pId);
    if (!existing) return;

    const matchedProd = products.find(p => p.id === pId);
    if (!matchedProd) return;
    const branchStockQty = matchedProd.branchStock[currentBranch] ?? 0;

    const newQty = existing.qty + delta;
    if (newQty <= 0) {
      setCart(cart.filter(item => item.product.id !== pId));
    } else {
      if (newQty > branchStockQty) {
        alert(
          sw
            ? 'Samahani, umefikia kiwango cha juu kilichopo ghalani.'
            : 'Requested quantity exceeds available branch stock.'
        );
        return;
      }
      setCart(cart.map(item => (item.product.id === pId ? { ...item, qty: newQty } : item)));
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.product.sellingPrice * item.qty, 0);

  const handleOnlineCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || !clientName.trim() || !clientPhone.trim()) {
      alert(
        sw
          ? 'Tafadhali jaza jina, namba ya simu na bidhaa kwenye kikapu kwanza.'
          : 'Please add items and enter your name and phone number.'
      );
      return;
    }

    const invoiceNum = `ORD-${Date.now().toString().substring(6)}`;
    const deliveryNote =
      fulfillmentMode === 'pickup'
        ? sw
          ? 'Kuchukulia Kaunta ya Duka'
          : 'Shop Counter Pickup'
        : clientAddr.trim() || profile.address || 'Local Delivery';

    db.completeOnlineOrder(
      {
        id: `online-${Date.now()}`,
        orderId: invoiceNum,
        customerName: clientName.trim(),
        customerPhone: clientPhone.trim(),
        deliveryAddress: deliveryNote,
        items: cart.map(i => ({
          id: i.product.id,
          productName: i.product.name,
          quantity: i.qty,
          sellingPrice: i.product.sellingPrice,
          taxAmount: i.product.taxRate
        })),
        totalAmount: cartSubtotal,
        status: 'Paid',
        branchId: currentBranch
      },
      isTabletKiosk ? 'tablet-kiosk@dukaos.local' : 'storefront-order@dukaos.local'
    );

    setLastOrderRef(invoiceNum);
    setCart([]);
    setClientName('');
    setClientPhone('');
    setClientAddr('');
    setShowCartDrawer(false);
    setCheckedOutSuccess(true);
    loadProductsAndProfile();
  };

  const handlePublishQrStore = async () => {
    setQrPublishMsg(null);
    setIsPublishingQr(true);
    try {
      const publishedDoc = await publishPublicStoreCatalog(currentBranch, true);
      setSavedStoreId(publishedDoc.storeId);
      setQrPublishMsg({
        type: 'ok',
        text: sw
          ? `Imesawazishwa mtandaoni! Bidhaa ${publishedDoc.items.length} zinapatikana kupitia QR Code ya duka.`
          : `Published live! ${publishedDoc.items.length} products are now accessible via your shop QR Code.`
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === 'SIGN_IN_REQUIRED') {
        setQrPublishMsg({
          type: 'err',
          text: sw
            ? 'Ingia kwanza kwenye Cloud Backup (Email) ili mteja aweze kufungua orodha ya duka kwenye simu yake kwa QR Code.'
            : 'Please sign in to Cloud Backup first so customers can scan and open your catalog from their phones.'
        });
      } else if (code === 'EMAIL_VERIFICATION_REQUIRED') {
        setQrPublishMsg({
          type: 'err',
          text: sw
            ? 'Thibitisha kwanza Email yako ya Cloud Backup (fungua link iliyotumwa kwenye email yako), kisha jaribu tena.'
            : 'Please verify your Cloud Backup email address first, then click Publish again.'
        });
      } else {
        console.error('Public storefront publish error:', err);
        const detail = err instanceof Error ? err.message : '';
        setQrPublishMsg({
          type: 'err',
          text: sw
            ? `Imeshindikana kupakia orodha mtandaoni. Hakikisha intaneti inafanya kazi kisha jaribu tena.${detail ? ` (${detail.slice(0, 80)})` : ''}`
            : `Could not publish storefront online. Check your internet connection and try again.${detail ? ` (${detail.slice(0, 80)})` : ''}`
        });
      }
    } finally {
      setIsPublishingQr(false);
    }
  };

  const PUBLIC_RENDER_ORIGIN = 'https://duka-os-v6bh.onrender.com';
  const getPublicStoreOrigin = () => {
    if (typeof window === 'undefined') return PUBLIC_RENDER_ORIGIN;
    const host = window.location.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('ais-dev-') ||
      host.startsWith('ais-pre-')
    ) {
      return PUBLIC_RENDER_ORIGIN;
    }
    return window.location.origin;
  };

  const origin = getPublicStoreOrigin();
  const effectiveStoreId = firebaseAuth.currentUser?.uid || savedStoreId;
  const publicQrUrl = effectiveStoreId
    ? `${origin}/?store=${encodeURIComponent(effectiveStoreId)}`
    : origin;

  const cleanWhatsappDigits = (profile.whatsapp || profile.phone || '').replace(/\D/g, '');
  const buildWhatsappOrderHref = () => {
    if (!cleanWhatsappDigits) return '#';
    const itemsLines = cart
      .map(
        (c, i) =>
          `${i + 1}. ${c.product.name} x${c.qty} = TZS ${(c.product.sellingPrice * c.qty).toLocaleString()}`
      )
      .join('\n');
    const text = sw
      ? `*ODA MPYA - ${profile.name}*\nTawi: ${activeBranchObj?.name || 'Kuu'}\n\n*Bidhaa:*\n${itemsLines}\n\n*Jumla:* TZS ${cartSubtotal.toLocaleString()}\n\n*Mteja:* ${clientName || 'Mteja wa Duka'}\n*Simu:* ${clientPhone || '-'}\n*Eneo:* ${fulfillmentMode === 'pickup' ? 'Kuchukulia Dukani' : clientAddr || '-'}`
      : `*NEW STORE ORDER - ${profile.name}*\nBranch: ${activeBranchObj?.name || 'Main'}\n\n*Items:*\n${itemsLines}\n\n*Total:* TZS ${cartSubtotal.toLocaleString()}\n\n*Customer:* ${clientName || 'Shop Customer'}\n*Phone:* ${clientPhone || '-'}\n*Fulfillment:* ${fulfillmentMode === 'pickup' ? 'In-Shop Pickup' : clientAddr || '-'}`;
    return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div
      className={
        isTabletKiosk
          ? 'fixed inset-0 z-[9990] bg-slate-50 overflow-y-auto p-4 sm:p-6 text-xs text-slate-900'
          : 'space-y-5 text-xs relative animate-fade-in text-slate-800'
      }
    >
      <div className={isTabletKiosk ? 'max-w-7xl mx-auto space-y-5' : 'space-y-5'}>
        {/* Shop Identity, Contact Info & Storefront Mode Controls */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            {profile.logoUrl ? (
              <img
                src={profile.logoUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 bg-slate-900 text-white rounded-xl flex items-center justify-center shrink-0">
                <ShoppingBag className="h-6 w-6" />
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                  {profile.name || 'Duka OS Store'}
                </h2>
                {isTabletKiosk && (
                  <span className="text-[11px] font-semibold text-emerald-700">
                    · {sw ? 'Hali ya Tablet ya Mteja' : 'Customer Tablet Kiosk'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>{activeBranchObj?.name || (sw ? 'Tawi Kuu' : 'Main Branch')}</span>
                </span>
                {(profile.address || profile.region) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{[profile.address, profile.region].filter(Boolean).join(', ')}</span>
                  </span>
                )}
                {profile.phone && (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{profile.phone}</span>
                  </span>
                )}
                {profile.tinNumber && (
                  <span className="font-mono text-slate-500">TIN: {profile.tinNumber}</span>
                )}
              </div>

              {profile.description && (
                <p className="text-[11px] text-slate-500 line-clamp-1">{profile.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isTabletKiosk && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setQrPublishMsg(null);
                    setShowQrModal(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <QrCode className="h-4 w-4 text-blue-600" />
                  <span>{sw ? 'QR Code ya Duka' : 'Shop QR Catalog'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsTabletKiosk(true)}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <MonitorSmartphone className="h-4 w-4 text-emerald-400" />
                  <span>{sw ? 'Weka Kwenye Tablet' : 'Open Tablet Kiosk'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setCheckedOutSuccess(false);
                setShowCartDrawer(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
              id="digital-shop-cart-header"
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="tabular-nums">
                {sw ? 'Kikapu' : 'Bag'} ({cartCount})
              </span>
            </button>

            {isTabletKiosk && (
              <button
                type="button"
                onClick={() => setExitPinModalOpen(true)}
                className="px-3 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-300 text-slate-700 hover:text-rose-700 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                title={sw ? 'Toka kwenye hali ya Tablet (Inahitaji PIN ya Mmiliki)' : 'Exit Tablet Kiosk (Requires Owner PIN)'}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{sw ? 'Toka Tablet Mode' : 'Exit Kiosk'}</span>
              </button>
            )}
          </div>
        </div>

        {checkedOutSuccess && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              <div>
                <strong className="text-emerald-900 block font-bold text-xs">
                  {sw
                    ? `Oda Imepokelewa Kikamilifu! (${lastOrderRef})`
                    : `Order Completed Successfully! (${lastOrderRef})`}
                </strong>
                <span className="text-emerald-800 text-[11px] block mt-0.5">
                  {sw
                    ? 'Oda imerekodiwa dukani na stoki ya tawi hili imesasishwa moja kwa moja.'
                    : 'Your order is recorded and branch stock has been updated automatically.'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCheckedOutSuccess(false)}
              className="text-emerald-700 hover:text-emerald-900 font-bold px-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Catalog Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
          {/* Categories Sidebar */}
          <div className="space-y-4">
            <div className="bg-white p-4 border border-slate-200 rounded-2xl space-y-3">
              <span className="font-bold text-[11px] text-slate-500 uppercase tracking-wider block border-b border-slate-100 pb-2">
                {sw ? 'Makundi ya Bidhaa' : 'Categories'}
              </span>
              <div className="flex flex-row md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {categories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`text-left px-3 py-2 rounded-lg font-semibold text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    {cat === 'All' ? (sw ? 'Bidhaa Zote Zilizopo' : 'All In-Stock Items') : cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-xs">
                <Info className="h-4 w-4 text-blue-600 shrink-0" />
                <span>{sw ? 'Mawasiliano ya Duka' : 'Shop Help & Support'}</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {sw
                  ? 'Bei zinazoonekana hapa ni sahihi kwa sasa. Chagua bidhaa zako kisha thibitisha oda yako.'
                  : 'All prices and quantities shown reflect live shop stock. Add items to your bag to place an order.'}
              </p>
              {profile.phone && (
                <a
                  href={`tel:${profile.phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-600 hover:text-blue-800"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{profile.phone}</span>
                </a>
              )}
            </div>
          </div>

          {/* Right Product Feed */}
          <div className="md:col-span-3 space-y-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={
                  sw
                    ? 'Tafuta bidhaa kwa jina, kundi, au SKU...'
                    : 'Search products by name, category, or SKU...'
                }
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="bg-white border border-slate-200 w-full rounded-xl pl-10 pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium text-xs text-slate-900"
              />
            </div>

            {filteredProducts.length === 0 ? (
              <div className="p-16 text-center border bg-white rounded-2xl border-slate-200 text-slate-500">
                {sw
                  ? 'Hakuna bidhaa iliyopo stoki inayolingana na utafutaji wako.'
                  : 'No matching in-stock products found.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProducts.map(p => {
                  const stockLeft = p.branchStock[currentBranch] ?? 0;
                  const hasWholesale = p.wholesalePrice > 0 && p.wholesalePrice < p.sellingPrice;
                  return (
                    <div
                      key={p.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-300 transition-colors"
                    >
                      <div>
                        {(() => {
                          const imgs = getProductImages(p);
                          const primaryImg = imgs[0];
                          const showRealPhoto = Boolean(primaryImg && !failedImages[p.id]);
                          return (
                            <div
                              onClick={() => {
                                if (showRealPhoto) {
                                  setPreviewGallery({ name: p.name, images: imgs, idx: 0 });
                                }
                              }}
                              className={`bg-slate-50 rounded-xl h-40 mb-3 flex flex-col items-center justify-center p-2 text-center border border-slate-100 relative overflow-hidden ${
                                showRealPhoto ? 'cursor-pointer group' : ''
                              }`}
                            >
                              {showRealPhoto ? (
                                <>
                                  <img
                                    src={primaryImg}
                                    alt={p.name}
                                    referrerPolicy="no-referrer"
                                    onError={() => setFailedImages(prev => ({ ...prev, [p.id]: true }))}
                                    className="h-full w-full object-contain rounded-lg group-hover:scale-105 transition-transform duration-200"
                                  />
                                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-semibold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ZoomIn className="h-3 w-3" />
                                    {imgs.length > 1 ? <span>{imgs.length}</span> : null}
                                  </span>
                                  {imgs.length > 1 && (
                                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-900/70 text-white text-[10px] font-mono font-bold">
                                      1/{imgs.length}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <>
                                  <ShoppingBag className="h-8 w-8 text-slate-300" />
                                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 mt-1.5 font-bold">
                                    {p.sku}
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })()}

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                          <span className="truncate">{p.category}</span>
                          <span className="font-mono tabular-nums text-emerald-700 font-semibold shrink-0">
                            {stockLeft} {p.unit || 'pcs'}
                          </span>
                        </div>
                        <strong className="text-slate-900 font-bold text-sm leading-snug block">
                          {p.name}
                        </strong>
                        {p.description && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{p.description}</p>
                        )}
                        {hasWholesale && (
                          <p className="text-[11px] text-blue-700 font-semibold mt-1.5 font-mono tabular-nums">
                            {sw
                              ? `Jumla: TZS ${p.wholesalePrice.toLocaleString()} (${p.minWholesaleQty || 5}+)`
                              : `Wholesale: TZS ${p.wholesalePrice.toLocaleString()} (${p.minWholesaleQty || 5}+)`}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-slate-900 text-sm tabular-nums">
                          TZS {p.sellingPrice.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-2 rounded-lg flex items-center gap-1 text-xs cursor-pointer transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{sw ? 'Weka' : 'Add'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cart Drawer */}
      {showCartDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 z-[9995] flex justify-end animate-fade-in text-xs select-none">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                  <span>{sw ? 'Kikapu Chako cha Oda' : 'Customer Order Bag'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCartDrawer(false)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {cart.length === 0 ? (
                <div className="text-center py-20 text-slate-500">
                  {sw
                    ? 'Kikapu hakina bidhaa bado. Chagua bidhaa kuendelea.'
                    : 'Your bag is empty. Add products to place an order.'}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                    {cart.map(item => {
                      const thumb = getProductImages(item.product)[0];
                      return (
                        <div
                          key={item.product.id}
                          className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center gap-3"
                        >
                          <div className="h-10 w-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                            {thumb && !failedImages[item.product.id] ? (
                              <img
                                src={thumb}
                                alt={item.product.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <ShoppingBag className="h-4 w-4 text-slate-300" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <strong className="text-slate-900 block font-bold truncate">
                              {item.product.name}
                            </strong>
                            <span className="font-mono text-[11px] text-slate-500 mt-0.5 block tabular-nums">
                              TZS {item.product.sellingPrice.toLocaleString()} × {item.qty}
                            </span>
                          </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, -1)}
                            className="p-1.5 border border-slate-300 rounded-lg bg-white hover:bg-slate-100 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="font-mono font-bold text-xs w-6 text-center tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, 1)}
                            className="p-1.5 border border-slate-300 rounded-lg bg-white hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  <div className="bg-slate-50 rounded-xl p-4 space-y-2 border border-slate-200">
                    <div className="flex justify-between text-slate-600">
                      <span>{sw ? 'Jumla Ndogo:' : 'Subtotal:'}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        TZS {cartSubtotal.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>{sw ? 'Kodi (VAT 18% Ndani):' : 'VAT (18% Inclusive):'}</span>
                      <span className="font-mono tabular-nums">
                        TZS {Math.round(cartSubtotal - cartSubtotal / 1.18).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 font-extrabold text-slate-900 text-sm pt-2.5">
                      <span>{sw ? 'Jumla ya Kulipa:' : 'Order Total:'}</span>
                      <span className="font-mono tabular-nums text-blue-700">
                        TZS {cartSubtotal.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleOnlineCheckout} className="space-y-3 border-t border-slate-100 pt-4">
                    <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setFulfillmentMode('pickup')}
                        className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                          fulfillmentMode === 'pickup' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {sw ? 'Chukulia Dukani' : 'Shop Pickup'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFulfillmentMode('delivery')}
                        className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                          fulfillmentMode === 'delivery' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                        }`}
                      >
                        {sw ? 'Niletewe (Delivery)' : 'Delivery'}
                      </button>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        {sw ? 'Jina Lako *' : 'Customer Name *'}
                      </label>
                      <div className="relative">
                        <User className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={clientName}
                          onChange={e => setClientName(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 pl-8 pr-3 py-2 rounded-lg font-medium text-slate-900"
                          placeholder={sw ? 'Mf. Amina Juma' : 'e.g. Amina Juma'}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        {sw ? 'Namba ya Simu / WhatsApp *' : 'Phone / WhatsApp *'}
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={clientPhone}
                          onChange={e => setClientPhone(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 pl-8 pr-3 py-2 rounded-lg font-mono font-medium text-slate-900"
                          placeholder="07XX XXX XXX"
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
                            value={clientAddr}
                            onChange={e => setClientAddr(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-300 pl-8 pr-3 py-2 rounded-lg text-slate-900"
                            placeholder={sw ? 'Mtaa, Jengo, au Karibu na...' : 'Street or landmark'}
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      <button
                        type="submit"
                        className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer text-xs"
                      >
                        <PackageCheck className="h-4 w-4" />
                        <span>{sw ? 'Thibitisha Oda Dukani' : 'Confirm Order'}</span>
                      </button>

                      {cleanWhatsappDigits && (
                        <a
                          href={buildWhatsappOrderHref()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{sw ? 'Tuma Oda WhatsApp Pia' : 'Also Send Order on WhatsApp'}</span>
                        </a>
                      )}
                    </div>
                  </form>
                </div>
              )}
            </div>

            <div className="text-center text-[10px] text-slate-400 mt-5 pt-3 border-t border-slate-100">
              {profile.name} · {sw ? 'Stoki & Bei za Moja kwa Moja' : 'Live Store Catalog'}
            </div>
          </div>
        </div>
      )}

      {/* Shop Public QR Code & Printable Counter Poster Modal */}
      {showQrModal && (
        <div className="fixed inset-0 bg-slate-950/70 z-[9996] flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden text-xs">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <QrCode className="h-5 w-5 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-sm">
                    {sw ? 'QR Code ya Duka la Mtandaoni' : 'Public Shop QR Catalog'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {sw
                      ? 'Mteja akiscan ataona bidhaa, bei, na taarifa za duka lako'
                      : 'Customers scan to browse products, prices, and shop contacts'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Publish / Cloud Sync Bar */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-blue-600 shrink-0" />
                    <span className="font-bold text-slate-900">
                      {sw ? 'Chapisha Orodha Mtandaoni' : 'Publish Live QR Catalog'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isPublishingQr}
                    onClick={() => void handlePublishQrStore()}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${isPublishingQr ? 'animate-spin' : ''}`} />
                    <span>
                      {isPublishingQr
                        ? sw
                          ? 'Inachapisha...'
                          : 'Publishing...'
                        : sw
                        ? 'Sasisha / Chapisha'
                        : 'Publish / Update'}
                    </span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {sw
                    ? 'Bonyeza Sasisha / Chapisha kila ukiongeza bidhaa mpya au kubadili taarifa za duka ili wateja waone bei za sasa.'
                    : 'Click Publish / Update whenever you add products or update shop details so QR scanners see the latest prices.'}
                </p>

                {qrPublishMsg && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] font-semibold flex flex-col gap-2 ${
                      qrPublishMsg.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <span>{qrPublishMsg.text}</span>
                    {qrPublishMsg.type === 'err' && onRequestCloudAuth && !firebaseAuth.currentUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowQrModal(false);
                          onRequestCloudAuth();
                        }}
                        className="self-start px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold text-[11px] cursor-pointer"
                      >
                        {sw ? 'Ingia / Unganisha Cloud Backup' : 'Connect Cloud Account Now'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Printable Counter QR Stand */}
              <div
                id="public-store-qr-poster"
                className="bg-white border-2 border-slate-900 rounded-2xl p-6 text-center space-y-3"
              >
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-blue-600 block">
                    {sw ? 'SKANI HAPA KUONA DUKA LETU' : 'SCAN TO VIEW OUR ONLINE STORE'}
                  </span>
                  <h4 className="text-lg font-extrabold text-slate-900">
                    {profile.name || 'Duka OS Shop'}
                  </h4>
                  {(profile.address || profile.region) && (
                    <p className="text-[11px] text-slate-600">
                      {[profile.address, profile.region].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>

                <div className="inline-block p-3 bg-white border border-slate-200 rounded-xl">
                  <QRCodeSVG
                    value={publicQrUrl}
                    size={190}
                    level="M"
                    fgColor="#0f172a"
                    bgColor="#ffffff"
                    includeMargin={true}
                  />
                </div>

                <p className="text-xs font-semibold text-slate-700 max-w-xs mx-auto leading-relaxed">
                  {sw
                    ? 'Elekeza kamera ya simu yako hapa kuona bidhaa zilizopo, bei zake, na kutuma oda kupitia WhatsApp.'
                    : 'Point your phone camera here to browse available items, view prices, and place orders directly.'}
                </p>

                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600 font-mono">
                  {[profile.phone, profile.whatsapp && profile.whatsapp !== profile.phone ? `WhatsApp: ${profile.whatsapp}` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>

              {/* Link & Print Controls */}
              {effectiveStoreId ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    <span className="font-mono text-[11px] text-slate-700 truncate flex-1 select-all">
                      {publicQrUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(publicQrUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedLink ? (sw ? 'Imenakiliwa' : 'Copied') : sw ? 'Nakili Link' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        printElement('public-store-qr-poster', `QR_Store_${profile.name || 'Shop'}`)
                      }
                      className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Printer className="h-4 w-4" />
                      <span>{sw ? 'Chapisha Bango la QR (Counter)' : 'Print QR Counter Poster'}</span>
                    </button>
                    <a
                      href={publicQrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2.5 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{sw ? 'Jaribu Link' : 'Preview'}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                  {sw
                    ? 'Ili QR Code hii ifunguke kwenye simu za wateja wengine, bonyeza "Sasisha / Chapisha" hapo juu ukiwa umeunganishwa na Email ya Cloud Backup.'
                    : 'Click "Publish / Update" above while signed into Cloud Backup so external customer phones can load your shop catalog.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Owner PIN Lock to Exit Tablet Kiosk Mode */}
      <OwnerPinModal
        isOpen={exitPinModalOpen}
        onClose={() => setExitPinModalOpen(false)}
        onSuccess={() => {
          setIsTabletKiosk(false);
          setExitPinModalOpen(false);
        }}
        language={language}
        actionTitle={sw ? 'Toka Kwenye Tablet Mode' : 'Exit Customer Tablet Kiosk'}
        actionDescription={
          sw
            ? 'Ingiza PIN ya tarakimu 4 ya Mmiliki kurudi kwenye mfumo wa ndani wa duka.'
            : 'Enter the 4-digit Owner PIN to return to the private business dashboard.'
        }
      />

      {/* Enlarged Product Photo Gallery Lightbox */}
      {previewGallery && (
        <div
          onClick={() => setPreviewGallery(null)}
          className="fixed inset-0 bg-slate-950/80 z-[10015] flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <strong className="text-xs font-bold truncate">{previewGallery.name}</strong>
              <button
                type="button"
                onClick={() => setPreviewGallery(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-50 relative h-72 sm:h-80 flex items-center justify-center p-4">
              <img
                src={previewGallery.images[previewGallery.idx]}
                alt={previewGallery.name}
                className="max-h-full max-w-full object-contain rounded-lg"
              />
              {previewGallery.images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewGallery(prev =>
                        prev
                          ? {
                              ...prev,
                              idx: (prev.idx - 1 + prev.images.length) % prev.images.length
                            }
                          : null
                      )
                    }
                    className="absolute left-3 p-2 rounded-full bg-white/90 hover:bg-white border border-slate-200 text-slate-800 shadow cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewGallery(prev =>
                        prev
                          ? {
                              ...prev,
                              idx: (prev.idx + 1) % prev.images.length
                            }
                          : null
                      )
                    }
                    className="absolute right-3 p-2 rounded-full bg-white/90 hover:bg-white border border-slate-200 text-slate-800 shadow cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
