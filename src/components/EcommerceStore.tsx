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
  ZoomIn,
  ClipboardList,
  CheckSquare,
  XCircle,
  Mail,
  Store,
  MessageSquareText,
  FileText,
  Download
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Product } from '../types';
import { db } from '../db';
import { printElement } from '../utils/print';
import {
  firebaseAuth,
  publishPublicStoreCatalog,
  getSavedPublicStoreId,
  computePublicStoreId,
  fetchPublicStoreOrders,
  subscribeToPublicStoreOrders,
  updatePublicStoreOrderStatus,
  generatePublicOrderNumber,
  PublicStoreOrder,
  PublicOrderStatus
} from '../utils/firebaseSync';
import {
  downloadOrderA4Pdf,
  downloadQrCounterPosterPdf,
  getOrderStatusMeta,
  printOrderThermalSlip
} from '../utils/orderDocumentPrint';
import OwnerPinModal from './OwnerPinModal';

interface EcommerceStoreProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  onRequestCloudAuth?: () => void;
  onOpenPos?: () => void;
}

export default function EcommerceStore({
  language,
  currentBranch,
  onRequestCloudAuth,
  onOpenPos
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

  // Storefront tabs (Catalog vs Customer Orders Inbox)
  const [storeView, setStoreView] = useState<'catalog' | 'orders'>('catalog');
  const [qrTargetBranch, setQrTargetBranch] = useState<string>(() => currentBranch);

  // Incoming customer orders (Cloud QR + Local Tablet Kiosk)
  const [cloudOrders, setCloudOrders] = useState<PublicStoreOrder[]>([]);
  const [localKioskOrders, setLocalKioskOrders] = useState<PublicStoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'All' | PublicOrderStatus>('All');
  const [copiedOrderNum, setCopiedOrderNum] = useState<string | null>(null);
  const [orderCommentDrafts, setOrderCommentDrafts] = useState<Record<string, string>>({});
  const [lastKioskOrderRecord, setLastKioskOrderRecord] = useState<PublicStoreOrder | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [downloadingPosterPdf, setDownloadingPosterPdf] = useState(false);

  // Public QR Storefront Modal & Publish state
  const [showQrModal, setShowQrModal] = useState(false);
  const [savedStoreId, setSavedStoreId] = useState(() => getSavedPublicStoreId(currentBranch));
  const [isPublishingQr, setIsPublishingQr] = useState(false);
  const [qrPublishMsg, setQrPublishMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewGallery, setPreviewGallery] = useState<{
    name: string;
    images: string[];
    idx: number;
  } | null>(null);

  const getLocalKioskOrdersKey = (branchKey: string) =>
    `DukaOS_LocalKioskOrders_${branchKey || 'branch-main'}`;

  const readLocalKioskOrders = (branchKey: string): PublicStoreOrder[] => {
    try {
      const raw = localStorage.getItem(getLocalKioskOrdersKey(branchKey));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PublicStoreOrder[]) : [];
    } catch {
      return [];
    }
  };

  const writeLocalKioskOrders = (branchKey: string, orders: PublicStoreOrder[]) => {
    try {
      localStorage.setItem(getLocalKioskOrdersKey(branchKey), JSON.stringify(orders.slice(0, 120)));
    } catch {
      // ignore storage quota
    }
  };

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

  const loadIncomingOrders = async (branchKey = currentBranch) => {
    setLocalKioskOrders(readLocalKioskOrders(branchKey));
    const storeIdForBranch = firebaseAuth.currentUser?.uid
      ? computePublicStoreId(firebaseAuth.currentUser.uid, branchKey)
      : getSavedPublicStoreId(branchKey);

    if (!storeIdForBranch || !firebaseAuth.currentUser?.emailVerified) {
      setCloudOrders([]);
      setOrdersError('');
      return;
    }

    setOrdersLoading(true);
    setOrdersError('');
    try {
      const list = await fetchPublicStoreOrders(storeIdForBranch);
      setCloudOrders(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setOrdersError(
        sw
          ? `Imeshindikana kupakua oda za mtandaoni.${msg ? ` (${msg.slice(0, 70)})` : ''}`
          : `Could not load cloud storefront orders.${msg ? ` (${msg.slice(0, 70)})` : ''}`
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  const loadProductsAndProfile = () => {
    setProducts(
      db.getProducts().filter(p => (p.branchStock?.[currentBranch] ?? p.quantity ?? 0) > 0)
    );
    setProfile(db.getProfile());
    setBranches(db.getBranches());
    const id = getSavedPublicStoreId(currentBranch);
    if (id) setSavedStoreId(id);
    setLocalKioskOrders(readLocalKioskOrders(currentBranch));
  };

  useEffect(() => {
    setQrTargetBranch(currentBranch);
    setSavedStoreId(getSavedPublicStoreId(currentBranch));
    loadProductsAndProfile();
    void loadIncomingOrders(currentBranch);

    const storeIdForBranch = firebaseAuth.currentUser?.uid
      ? computePublicStoreId(firebaseAuth.currentUser.uid, currentBranch)
      : getSavedPublicStoreId(currentBranch);
    const unsubOrders =
      storeIdForBranch && firebaseAuth.currentUser?.emailVerified
        ? subscribeToPublicStoreOrders(storeIdForBranch, list => {
            setCloudOrders(list);
          })
        : () => {};

    const handleLiveUpdate = () => loadProductsAndProfile();
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      unsubOrders();
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [currentBranch]);

  useEffect(() => {
    if (!showQrModal) return;
    if (firebaseAuth.currentUser?.emailVerified && navigator.onLine) {
      void handlePublishQrStore(qrTargetBranch);
    }
  }, [showQrModal, qrTargetBranch]);

  const activeBranchObj = branches.find(b => b.id === currentBranch) || branches[0];
  const qrBranchObj = branches.find(b => b.id === qrTargetBranch) || activeBranchObj;
  const activeBranchAddress = activeBranchObj?.location?.trim() || profile.address?.trim() || '';
  const activeBranchPhone = activeBranchObj?.phone?.trim() || profile.phone?.trim() || '';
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
    const branchStockQty = product.branchStock?.[currentBranch] ?? product.quantity ?? 0;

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
    const branchStockQty = matchedProd.branchStock?.[currentBranch] ?? matchedProd.quantity ?? 0;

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

    const orderNumber = generatePublicOrderNumber();
    const deliveryNote =
      fulfillmentMode === 'pickup'
        ? sw
          ? 'Kuchukulia Kaunta ya Duka'
          : 'Shop Counter Pickup'
        : clientAddr.trim() || activeBranchAddress || 'Local Delivery';

    const orderId = `kiosk-${Date.now()}`;
    db.completeOnlineOrder(
      {
        id: orderId,
        orderId: orderNumber,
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

    const kioskRecord: PublicStoreOrder = {
      id: orderId,
      orderNumber,
      storeId:
        (firebaseAuth.currentUser?.uid
          ? computePublicStoreId(firebaseAuth.currentUser.uid, currentBranch)
          : getSavedPublicStoreId(currentBranch)) || currentBranch,
      ownerUid: firebaseAuth.currentUser?.uid || 'local',
      shopName: profile.name || 'Duka OS Shop',
      branchId: currentBranch,
      branchName: activeBranchObj?.name || 'Main Branch',
      customerName: clientName.trim(),
      customerPhone: clientPhone.trim(),
      fulfillmentMode,
      deliveryAddress: deliveryNote,
      note: isTabletKiosk ? 'Tablet Kiosk Order' : 'Direct Shopfront Order',
      items: cart.map(i => ({
        id: i.product.id,
        name: i.product.name,
        sku: i.product.sku,
        unit: i.product.unit || 'pcs',
        quantity: i.qty,
        sellingPrice: i.product.sellingPrice
      })),
      totalAmount: cartSubtotal,
      status: 'Completed',
      sellerComment: '',
      createdAtClient: new Date().toISOString()
    };

    const nextLocal = [kioskRecord, ...readLocalKioskOrders(currentBranch)];
    writeLocalKioskOrders(currentBranch, nextLocal);
    setLocalKioskOrders(nextLocal);
    setLastKioskOrderRecord(kioskRecord);

    setLastOrderRef(orderNumber);
    setCart([]);
    setClientName('');
    setClientPhone('');
    setClientAddr('');
    setShowCartDrawer(false);
    setCheckedOutSuccess(true);
    loadProductsAndProfile();
  };

  const handleOrderAction = async (
    ord: PublicStoreOrder,
    nextStatus: PublicOrderStatus,
    commentOverride?: string
  ) => {
    setUpdatingOrderId(ord.id);
    const finalComment = (
      commentOverride !== undefined
        ? commentOverride
        : orderCommentDrafts[ord.id] ?? ord.sellerComment ?? ''
    )
      .trim()
      .slice(0, 300);

    try {
      const isCloudOrder = cloudOrders.some(c => c.id === ord.id);
      if (nextStatus === 'Completed' && ord.status !== 'Completed') {
        const actor = db.getCurrentUser()?.email || 'owner@dukaos.local';
        db.completeOnlineOrder(
          {
            id: ord.id,
            orderId: ord.orderNumber,
            customerName: ord.customerName,
            customerPhone: ord.customerPhone,
            deliveryAddress:
              ord.deliveryAddress ||
              (ord.fulfillmentMode === 'pickup' ? 'Shop Counter Pickup' : 'Delivery'),
            items: ord.items.map(it => ({
              id: it.id,
              productName: it.name,
              quantity: it.quantity,
              sellingPrice: it.sellingPrice,
              taxAmount: 18
            })),
            totalAmount: ord.totalAmount,
            status: 'Paid',
            branchId: ord.branchId || currentBranch
          },
          actor
        );
      }

      if (isCloudOrder) {
        await updatePublicStoreOrderStatus(
          ord.storeId,
          ord.id,
          nextStatus,
          finalComment,
          ord.orderNumber
        );
        setCloudOrders(prev =>
          prev.map(item =>
            item.id === ord.id ? { ...item, status: nextStatus, sellerComment: finalComment } : item
          )
        );
      } else {
        const updated = localKioskOrders.map(item =>
          item.id === ord.id ? { ...item, status: nextStatus, sellerComment: finalComment } : item
        );
        writeLocalKioskOrders(currentBranch, updated);
        setLocalKioskOrders(updated);
      }
      loadProductsAndProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(
        sw
          ? `Imeshindikana kusasisha oda #${ord.orderNumber}: ${msg}`
          : `Failed to update order #${ord.orderNumber}: ${msg}`
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSendOrderToPOS = (ord: PublicStoreOrder) => {
    try {
      localStorage.setItem('SmartERP_PendingOrderToPOS', JSON.stringify(ord));
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent('load-online-order-to-pos', { detail: ord }));
    if (onOpenPos) {
      onOpenPos();
    }
  };

  const handlePublishQrStore = async (targetBranch = qrTargetBranch) => {
    setQrPublishMsg(null);
    setIsPublishingQr(true);
    try {
      const publishedDoc = await publishPublicStoreCatalog(targetBranch, true);
      setSavedStoreId(publishedDoc.storeId);
      setQrPublishMsg({
        type: 'ok',
        text: sw
          ? `Imesawazishwa mtandaoni kwa "${publishedDoc.branchName}"! Bidhaa ${publishedDoc.items.length} na taarifa za duka zinapatikana kwa link na QR Code hii.`
          : `Published live for "${publishedDoc.branchName}"! ${publishedDoc.items.length} products and shop details are now accessible via this QR Code.`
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
  const effectiveStoreId = firebaseAuth.currentUser?.uid
    ? computePublicStoreId(firebaseAuth.currentUser.uid, qrTargetBranch)
    : getSavedPublicStoreId(qrTargetBranch) || savedStoreId;
  const publicQrUrl = effectiveStoreId
    ? `${origin}/?store=${encodeURIComponent(effectiveStoreId)}`
    : origin;

  const cleanWhatsappDigits = (profile.whatsapp || activeBranchPhone || '').replace(/\D/g, '');
  const buildWhatsappOrderHref = () => {
    if (!cleanWhatsappDigits) return '#';
    const draftRef = generatePublicOrderNumber();
    const itemsLines = cart
      .map(
        (c, i) =>
          `${i + 1}. ${c.product.name} x${c.qty} = TZS ${(c.product.sellingPrice * c.qty).toLocaleString()}`
      )
      .join('\n');
    const text = sw
      ? `*ODA MPYA #${draftRef} - ${profile.name}*\nDuka/Tawi: ${activeBranchObj?.name || 'Kuu'}\n\n*Bidhaa:*\n${itemsLines}\n\n*Jumla:* TZS ${cartSubtotal.toLocaleString()}\n\n*Mteja:* ${clientName || 'Mteja wa Duka'}\n*Simu:* ${clientPhone || '-'}\n*Eneo:* ${fulfillmentMode === 'pickup' ? 'Kuchukulia Dukani' : clientAddr || '-'}`
      : `*NEW STORE ORDER #${draftRef} - ${profile.name}*\nBranch: ${activeBranchObj?.name || 'Main'}\n\n*Items:*\n${itemsLines}\n\n*Total:* TZS ${cartSubtotal.toLocaleString()}\n\n*Customer:* ${clientName || 'Shop Customer'}\n*Phone:* ${clientPhone || '-'}\n*Fulfillment:* ${fulfillmentMode === 'pickup' ? 'In-Shop Pickup' : clientAddr || '-'}`;
    return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(text)}`;
  };

  const mergedOrders: PublicStoreOrder[] = (() => {
    const byKey = new Map<string, PublicStoreOrder>();
    for (const o of [...cloudOrders, ...localKioskOrders]) {
      const k = o.orderNumber || o.id;
      if (!byKey.has(k)) {
        byKey.set(k, o);
      }
    }
    return Array.from(byKey.values()).sort((a, b) =>
      (b.createdAtClient || '').localeCompare(a.createdAtClient || '')
    );
  })();
  const pendingOrdersCount = mergedOrders.filter(o => o.status === 'Pending').length;
  const filteredOrders = mergedOrders.filter(o => {
    const matchStatus = orderStatusFilter === 'All' || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      (o.orderNumber || '').toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.customerPhone || '').toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div
      className={
        isTabletKiosk
          ? 'fixed inset-0 z-[9990] bg-[#f4f6f9] overflow-y-auto p-4 sm:p-6 text-xs text-slate-900'
          : 'space-y-4 text-xs relative text-slate-800'
      }
    >
      <div className={isTabletKiosk ? 'max-w-7xl mx-auto space-y-4' : 'space-y-4'}>
        {/* Shop Identity, Contact Info & Storefront Mode Controls */}
        <div className="duka-page-header p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            {profile.logoUrl ? (
              <img
                src={profile.logoUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 bg-emerald-50 border border-emerald-200/80 text-emerald-700 rounded-xl flex items-center justify-center shrink-0">
                <ShoppingBag className="h-6 w-6" />
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                  {profile.name || 'Duka OS Store'}
                </h2>
                {isTabletKiosk && (
                  <span className="text-[11px] font-semibold text-slate-700">
                    · {sw ? 'Hali ya Tablet ya Mteja' : 'Customer Tablet Kiosk'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>{activeBranchObj?.name || (sw ? 'Tawi Kuu' : 'Main Branch')}</span>
                </span>
                {(activeBranchAddress || profile.region) && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{[activeBranchAddress, profile.region].filter(Boolean).join(', ')}</span>
                  </span>
                )}
                {activeBranchPhone && (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{activeBranchPhone}</span>
                  </span>
                )}
                {profile.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{profile.email}</span>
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
                    const nextView = storeView === 'catalog' ? 'orders' : 'catalog';
                    setStoreView(nextView);
                    if (nextView === 'orders') {
                      void loadIncomingOrders(currentBranch);
                    }
                  }}
                  className={`px-3.5 py-2.5 rounded-xl border font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    storeView === 'orders'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800'
                  }`}
                >
                  <ClipboardList className={`h-4 w-4 ${storeView === 'orders' ? 'text-emerald-100' : 'text-emerald-600'}`} />
                  <span>{sw ? 'Oda za Wateja' : 'Customer Orders'}</span>
                  {pendingOrdersCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] leading-none font-bold ${
                        storeView === 'orders' ? 'bg-white text-emerald-700' : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {pendingOrdersCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQrTargetBranch(currentBranch);
                    setQrPublishMsg(null);
                    setShowQrModal(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <QrCode className="h-4 w-4 text-emerald-600" />
                  <span>{sw ? 'QR Code ya Duka' : 'Shop QR Catalog'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStoreView('catalog');
                    setIsTabletKiosk(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <MonitorSmartphone className="h-4 w-4 text-slate-600" />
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
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 px-4 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer whitespace-nowrap shadow-xs"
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
                className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 hover:text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                title={sw ? 'Toka kwenye hali ya Tablet (Inahitaji PIN ya Mmiliki)' : 'Exit Tablet Kiosk (Requires Owner PIN)'}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{sw ? 'Toka Tablet Mode' : 'Exit Kiosk'}</span>
              </button>
            )}
          </div>
        </div>

        {checkedOutSuccess && (
          <div className="bg-slate-50 border border-slate-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-slate-900 shrink-0" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-slate-900 font-bold text-xs">
                    {sw ? 'Oda Imepokelewa Kikamilifu!' : 'Order Placed Successfully!'}
                  </strong>
                  <span className="font-mono font-extrabold text-xs px-2 py-0.5 rounded bg-slate-900 text-white">
                    #{lastOrderRef}
                  </span>
                </div>
                <span className="text-slate-700 text-[11px] block mt-0.5">
                  {sw
                    ? 'Oda imerekodiwa kwa namba yake na stoki ya tawi hili imesasishwa moja kwa moja.'
                    : 'Your order number is recorded and branch stock has been updated automatically.'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {lastKioskOrderRecord && (
                <>
                  <button
                    type="button"
                    disabled={downloadingPdfId === lastKioskOrderRecord.id}
                    onClick={async () => {
                      setDownloadingPdfId(lastKioskOrderRecord.id);
                      try {
                        await downloadOrderA4Pdf(
                          lastKioskOrderRecord,
                          {
                            shopName: profile.name,
                            branchName: activeBranchObj?.name,
                            address: activeBranchAddress,
                            region: profile.region,
                            phone: activeBranchPhone,
                            whatsapp: profile.whatsapp,
                            email: profile.email,
                            website: profile.website,
                            tinNumber: profile.tinNumber,
                            lipaNamba: profile.lipaNamba,
                            lipaNetwork: profile.lipaNetwork,
                            lipaAccountName: profile.lipaAccountName
                          },
                          sw
                        );
                      } finally {
                        setDownloadingPdfId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-300" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      printOrderThermalSlip(
                        lastKioskOrderRecord,
                        {
                          shopName: profile.name,
                          branchName: activeBranchObj?.name,
                          address: activeBranchAddress,
                          region: profile.region,
                          phone: activeBranchPhone,
                          whatsapp: profile.whatsapp,
                          email: profile.email,
                          website: profile.website,
                          tinNumber: profile.tinNumber,
                          lipaNamba: profile.lipaNamba,
                          lipaNetwork: profile.lipaNetwork,
                          lipaAccountName: profile.lipaAccountName
                        },
                        sw,
                        80
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-900 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Thermal</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setCheckedOutSuccess(false)}
                className="text-slate-600 hover:text-slate-900 font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Customer Orders Inbox View */}
        {storeView === 'orders' && !isTabletKiosk ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-slate-900" />
                  <span>
                    {sw
                      ? `Oda za Wateja — ${activeBranchObj?.name || 'Duka Hili'}`
                      : `Customer Orders — ${activeBranchObj?.name || 'This Shop'}`}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {sw
                    ? 'Fuatilia oda zote zenye namba (#ORD-...) kutoka QR Code ya duka au Tablet ya wateja.'
                    : 'Track all incoming QR catalog and kiosk orders by Order Number (#ORD-...).'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={ordersLoading}
                  onClick={() => void loadIncomingOrders(currentBranch)}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  <span>{sw ? 'Onyesha Oda Mpya' : 'Refresh Orders'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStoreView('catalog')}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
                >
                  {sw ? 'Rudi Kwenye Bidhaa' : 'Back to Catalog'}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={e => setOrderSearch(e.target.value)}
                  placeholder={
                    sw
                      ? 'Tafuta kwa Namba ya Oda (#ORD-...), jina, au simu...'
                      : 'Search by Order Number (#ORD-...), customer name, or phone...'
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['All', 'Pending', 'Received', 'Confirmed', 'Completed', 'Rejected', 'Cancelled'] as const).map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                      orderStatusFilter === st
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {st === 'All'
                      ? sw
                        ? `Zote (${mergedOrders.length})`
                        : `All (${mergedOrders.length})`
                      : st === 'Pending'
                      ? sw
                        ? 'Inasubiri'
                        : 'Pending'
                      : st === 'Received'
                      ? sw
                        ? 'Imepokelewa'
                        : 'Received'
                      : st === 'Confirmed'
                      ? sw
                        ? 'Imethibitishwa'
                        : 'Confirmed'
                      : st === 'Completed'
                      ? sw
                        ? 'Imekamilika'
                        : 'Completed'
                      : st === 'Rejected'
                      ? sw
                        ? 'Imekataliwa'
                        : 'Rejected'
                      : sw
                      ? 'Imeghairiwa'
                      : 'Cancelled'}
                  </button>
                ))}
              </div>
            </div>

            {ordersError && (
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 text-[11px] font-semibold">
                {ordersError}
              </div>
            )}

            {!firebaseAuth.currentUser?.emailVerified && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-[11px] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {sw
                    ? 'Unganisha Cloud Backup (Email iliyothibitishwa) ili upokee oda mpya zinazotumwa na wateja kwa QR Code kwenye simu zao.'
                    : 'Sign into verified Cloud Backup to receive live customer orders sent from QR Code storefronts.'}
                </span>
                {onRequestCloudAuth && (
                  <button
                    type="button"
                    onClick={onRequestCloudAuth}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    {sw ? 'Unganisha Cloud' : 'Connect Cloud'}
                  </button>
                )}
              </div>
            )}

            {filteredOrders.length === 0 ? (
              <div className="py-16 text-center text-slate-500 border border-dashed border-slate-200 rounded-2xl">
                <ClipboardList className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-700">
                  {sw ? 'Hakuna oda bado kwa duka/tawi hili.' : 'No orders found for this shop yet.'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {sw
                    ? 'Mteja akirequest oda kupitia QR Code au Tablet, namba yake (#ORD-...) itaonekana hapa.'
                    : 'When a customer places an order via QR Code or Tablet, its Order Number (#ORD-...) appears here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map(ord => {
                  const statusMeta = getOrderStatusMeta(ord.status, sw);
                  const draftComment = orderCommentDrafts[ord.id] ?? ord.sellerComment ?? '';
                  const cleanCustPhone = (ord.customerPhone || '').replace(/\D/g, '');
                  const custWaMsg = sw
                    ? `Habari ${ord.customerName}, oda yako #${ord.orderNumber} katika ${ord.shopName} (${ord.branchName}): Hali - ${statusMeta.label}.${draftComment ? ` Maoni: ${draftComment}` : ''} Jumla: TZS ${ord.totalAmount.toLocaleString()}.`
                    : `Hello ${ord.customerName}, update on order #${ord.orderNumber} at ${ord.shopName} (${ord.branchName}): Status - ${statusMeta.label}.${draftComment ? ` Note: ${draftComment}` : ''} Total: TZS ${ord.totalAmount.toLocaleString()}.`;

                  const shopMetaForDoc = {
                    shopName: ord.shopName || profile.name,
                    branchName: ord.branchName || activeBranchObj?.name,
                    address: activeBranchAddress,
                    region: profile.region,
                    phone: activeBranchPhone,
                    whatsapp: profile.whatsapp,
                    email: profile.email,
                    website: profile.website,
                    tinNumber: profile.tinNumber,
                    lipaNamba: profile.lipaNamba,
                    lipaNetwork: profile.lipaNetwork,
                    lipaAccountName: profile.lipaAccountName
                  };

                  return (
                    <div
                      key={ord.id}
                      className="border border-slate-200 rounded-2xl p-4 space-y-3 hover:border-slate-300 transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-extrabold text-xs px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                              #{ord.orderNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(ord.orderNumber);
                                setCopiedOrderNum(ord.orderNumber);
                                setTimeout(() => setCopiedOrderNum(null), 1800);
                              }}
                              className="px-2 py-1 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              {copiedOrderNum === ord.orderNumber ? (
                                <Check className="h-3 w-3 text-slate-900" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedOrderNum === ord.orderNumber ? (sw ? 'Imenakiliwa' : 'Copied') : 'Copy'}</span>
                            </button>
                            <span className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${statusMeta.badgeClasses}`}>
                              {statusMeta.label}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {ord.createdAtClient
                                ? new Date(ord.createdAtClient).toLocaleString()
                                : ''}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 pt-1">
                            <span className="font-bold text-slate-900 inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5 text-slate-400" />
                              {ord.customerName}
                            </span>
                            <a
                              href={`tel:${ord.customerPhone.replace(/\s+/g, '')}`}
                              className="font-mono text-slate-900 hover:underline inline-flex items-center gap-1"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              {ord.customerPhone}
                            </a>
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {ord.fulfillmentMode === 'pickup'
                                ? sw
                                  ? 'Kuchukulia Dukani'
                                  : 'Shop Pickup'
                                : ord.deliveryAddress || '-'}
                            </span>
                          </div>
                          {(ord.paymentNetwork || ord.paymentReference) && (
                            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 text-[11px] font-mono font-bold mt-1">
                              <span>
                                {sw ? 'Malipo:' : 'Payment:'} {ord.paymentNetwork || 'Mobile Money'}
                              </span>
                              {ord.paymentReference && (
                                <span>· Ref: {ord.paymentReference}</span>
                              )}
                            </div>
                          )}
                          {ord.note && (
                            <p className="text-[11px] text-slate-500 italic">"{ord.note}"</p>
                          )}
                        </div>

                        <div className="text-right space-y-1.5">
                          <div>
                            <span className="text-[11px] text-slate-500 block">
                              {sw ? 'Jumla ya Oda' : 'Order Total'}
                            </span>
                            <strong className="font-mono font-extrabold text-sm text-slate-900 tabular-nums">
                              TZS {Number(ord.totalAmount || 0).toLocaleString()}
                            </strong>
                          </div>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={downloadingPdfId === ord.id}
                              onClick={async () => {
                                setDownloadingPdfId(ord.id);
                                try {
                                  await downloadOrderA4Pdf(ord, shopMetaForDoc, sw);
                                } finally {
                                  setDownloadingPdfId(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              <FileText className="h-3 w-3 text-slate-300" />
                              <span>{downloadingPdfId === ord.id ? '...' : 'PDF (A4)'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => printOrderThermalSlip(ord, shopMetaForDoc, sw, 80)}
                              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="h-3 w-3 text-slate-900" />
                              <span>Thermal</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-1.5">
                        {ord.items.map((it, idx) => (
                          <div
                            key={`${ord.id}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-slate-800 font-medium truncate">
                              {idx + 1}. {it.name}{' '}
                              <span className="font-mono text-slate-500">
                                ({it.quantity} {it.unit || 'pcs'} × TZS {it.sellingPrice.toLocaleString()})
                              </span>
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                              TZS {(it.quantity * it.sellingPrice).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Seller Comment Box (live notification to customer) */}
                      <div className="bg-slate-50 border border-slate-300 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                        <div className="relative flex-1">
                          <MessageSquareText className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-700" />
                          <input
                            type="text"
                            maxLength={300}
                            value={draftComment}
                            onChange={e =>
                              setOrderCommentDrafts(prev => ({
                                ...prev,
                                [ord.id]: e.target.value
                              }))
                            }
                            placeholder={
                              sw
                                ? 'Andika maoni kwa mteja (mf. "Oda ipo tayari kuchukuliwa saa 10" au sababu ya kukataa)...'
                                : 'Write a live comment to customer (e.g. pickup time, stock note, or rejection reason)...'
                            }
                            className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 text-[11px] text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={updatingOrderId === ord.id}
                          onClick={() => void handleOrderAction(ord, ord.status, draftComment)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer disabled:opacity-60 shrink-0"
                        >
                          {sw ? 'Tuma Maoni' : 'Save Note'}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {ord.status === 'Pending' && (
                            <button
                              type="button"
                              disabled={updatingOrderId === ord.id}
                              onClick={() => void handleOrderAction(ord, 'Received')}
                              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{sw ? 'Pokea Oda (Received)' : 'Mark Received'}</span>
                            </button>
                          )}
                          {(ord.status === 'Pending' || ord.status === 'Received') && (
                            <button
                              type="button"
                              disabled={updatingOrderId === ord.id}
                              onClick={() => void handleOrderAction(ord, 'Confirmed')}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{sw ? 'Thibitisha Oda' : 'Confirm Order'}</span>
                            </button>
                          )}
                          {(ord.status === 'Pending' || ord.status === 'Received' || ord.status === 'Confirmed') && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSendOrderToPOS(ord)}
                                className="px-3 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-xs bg-slate-900 hover:bg-slate-800 text-white"
                              >
                                <ShoppingCart className="h-3.5 w-3.5" />
                                <span>{sw ? 'Peleka POS Lipia' : 'Send to POS Checkout'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={updatingOrderId === ord.id}
                                onClick={() => void handleOrderAction(ord, 'Completed')}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                <CheckSquare className="h-3.5 w-3.5" />
                                <span>{sw ? 'Kamilisha & Kata Stoki' : 'Complete & Deduct Stock'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={updatingOrderId === ord.id}
                                onClick={() => void handleOrderAction(ord, 'Rejected')}
                                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>{sw ? 'Kataa Oda (Rejected)' : 'Reject Order'}</span>
                              </button>
                            </>
                          )}
                        </div>

                        {cleanCustPhone && (
                          <a
                            href={`https://wa.me/${cleanCustPhone}?text=${encodeURIComponent(custWaMsg)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 font-semibold text-[11px] flex items-center gap-1.5"
                          >
                            <Send className="h-3 w-3" />
                            <span>{sw ? 'Mtaarifu Mteja WhatsApp' : 'WhatsApp Customer'}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        /* Catalog Grid */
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
                <Info className="h-4 w-4 text-slate-900 shrink-0" />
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
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-900 hover:text-slate-700"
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
                className="bg-white border border-slate-200 w-full rounded-xl pl-10 pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 font-medium text-xs text-slate-900"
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
                          <span className="font-mono tabular-nums text-slate-700 font-semibold shrink-0">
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
                          <p className="text-[11px] text-slate-700 font-semibold mt-1.5 font-mono tabular-nums">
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
        )}
      </div>

      {/* Cart Drawer */}
      {showCartDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 z-[9995] flex justify-end animate-fade-in text-xs select-none">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-slate-900" />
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
                      <span className="font-mono tabular-nums text-slate-900">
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
                          className="w-full bg-slate-800 hover:bg-slate-700 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs"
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
                <QrCode className="h-5 w-5 text-slate-300" />
                <div>
                  <h3 className="font-bold text-sm">
                    {sw ? 'QR Code ya Duka la Mtandaoni' : 'Public Shop QR Catalog'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {sw
                      ? 'Kila duka/tawi lina link na QR Code yake pamoja na taarifa zake kamili'
                      : 'Each shop/branch gets its own dedicated online store link, QR code, and details'}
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
              {/* Per-Shop / Branch Selector */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="font-bold text-slate-800 text-[11px] flex items-center gap-1.5">
                  <Store className="h-3.5 w-3.5 text-slate-900" />
                  <span>
                    {sw ? 'Chagua Duka / Tawi la Kuchapisha Mtandaoni' : 'Select Shop / Branch Storefront'}
                  </span>
                </label>
                <select
                  value={qrTargetBranch}
                  onChange={e => {
                    setQrTargetBranch(e.target.value);
                    setQrPublishMsg(null);
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-xs text-slate-900"
                >
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} {b.location ? `— ${b.location}` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  {sw
                    ? `Bidhaa zenye bei zitakazoonekana kwenye "${qrBranchObj?.name || 'Duka hili'}": ${db.getProducts().filter(p => (p.branchStock?.[qrTargetBranch] ?? p.quantity ?? 0) > 0 || Number(p.sellingPrice || 0) > 0).length}`
                    : `Priced items published for "${qrBranchObj?.name || 'This Shop'}": ${db.getProducts().filter(p => (p.branchStock?.[qrTargetBranch] ?? p.quantity ?? 0) > 0 || Number(p.sellingPrice || 0) > 0).length}`}
                </p>
              </div>

              {/* Publish / Cloud Sync Bar */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-slate-900 shrink-0" />
                    <span className="font-bold text-slate-900">
                      {sw ? 'Chapisha Duka Hili Mtandaoni' : 'Publish This Storefront Live'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isPublishingQr}
                    onClick={() => void handlePublishQrStore(qrTargetBranch)}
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
                    ? 'Bonyeza Sasisha / Chapisha ili bidhaa, logo, mahali, simu na maelezo ya tawi hili yaonekane moja kwa moja kwa wateja.'
                    : 'Click Publish / Update so products, logo, address, phone, and details for this branch appear live to customers.'}
                </p>

                {qrPublishMsg && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] font-semibold flex flex-col gap-2 ${
                      qrPublishMsg.type === 'ok'
                        ? 'bg-slate-100 border-slate-300 text-slate-900'
                        : 'bg-slate-50 border-slate-300 text-slate-800'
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

              {/* Executive Printable Counter QR Poster */}
              <div
                id="public-store-qr-poster"
                className="bg-white border-2 border-slate-900 rounded-2xl overflow-hidden text-center shadow-sm"
              >
                {/* Top Navy Executive Header Band */}
                <div className="bg-slate-900 text-white px-5 py-5 space-y-2 flex flex-col items-center">
                  {profile.logoUrl && (
                    <img
                      src={profile.logoUrl}
                      alt={profile.name}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 rounded-2xl object-contain bg-white p-1 border-2 border-slate-300"
                    />
                  )}
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-300">
                    {sw ? 'DUKA LA MTANDAONI · SKANI HAPA' : 'DIGITAL STOREFRONT · SCAN TO SHOP'}
                  </span>
                  <h4 className="text-xl font-black tracking-tight text-white">
                    {profile.name || 'Duka OS Shop'}
                  </h4>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="px-3 py-0.5 rounded-full bg-slate-700 text-white font-bold text-[11px]">
                      {qrBranchObj?.name || (sw ? 'Tawi Kuu' : 'Main Branch')}
                    </span>
                    {qrBranchObj?.manager && (
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-200 font-semibold text-[10px]">
                        {sw ? 'Msimamizi:' : 'Manager:'} {qrBranchObj.manager}
                      </span>
                    )}
                  </div>
                  {((qrBranchObj?.location || profile.address) || profile.region) && (
                    <p className="text-[11px] text-slate-300">
                      {[qrBranchObj?.location || profile.address, profile.region].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>

                {/* Center QR Stage with Executive Corner Frame */}
                <div className="p-5 bg-white space-y-4">
                  <div className="relative inline-block p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                    <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-[3px] border-l-[3px] border-slate-900 rounded-tl-md" />
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-[3px] border-r-[3px] border-slate-900 rounded-tr-md" />
                    <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-[3px] border-l-[3px] border-slate-900 rounded-bl-md" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-[3px] border-r-[3px] border-slate-900 rounded-br-md" />
                    <QRCodeSVG
                      value={publicQrUrl}
                      size={200}
                      level="M"
                      fgColor="#0f172a"
                      bgColor="#ffffff"
                      includeMargin={true}
                    />
                  </div>

                  <p className="text-xs font-extrabold text-slate-900 tracking-wide uppercase">
                    {sw ? 'Elekeza Kamera ya Simu Hapa' : 'Point Your Phone Camera Here'}
                  </p>

                  {/* 3-Step Visual Customer Guide */}
                  <div className="grid grid-cols-3 gap-2 text-left">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-mono font-black text-[10px] text-slate-900 block">
                        {sw ? '1. SKANI QR' : '1. SCAN QR'}
                      </span>
                      <span className="text-[10px] text-slate-600 leading-tight block mt-0.5">
                        {sw ? 'Fungua orodha kwa simu' : 'Open catalog on phone'}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-mono font-black text-[10px] text-slate-900 block">
                        {sw ? '2. CHAGUA' : '2. SELECT'}
                      </span>
                      <span className="text-[10px] text-slate-600 leading-tight block mt-0.5">
                        {sw ? 'Ona bei, picha & stoki' : 'Check prices & stock'}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-mono font-black text-[10px] text-slate-900 block">
                        {sw ? '3. FUATILIA' : '3. TRACK'}
                      </span>
                      <span className="text-[10px] text-slate-600 leading-tight block mt-0.5">
                        {sw ? 'Pata #ORD & taarifa' : 'Get #ORD & live updates'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dark Footer Contact Strip */}
                <div className="bg-slate-900 text-white px-4 py-3 text-[11px] font-mono space-y-0.5">
                  <div className="font-bold text-slate-200">
                    {[
                      qrBranchObj?.phone || profile.phone,
                      profile.whatsapp && profile.whatsapp !== (qrBranchObj?.phone || profile.phone)
                        ? `WhatsApp: ${profile.whatsapp}`
                        : ''
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                    {(profile.email || profile.website || profile.tinNumber || profile.lipaNamba) && (
                    <div className="text-[10px] text-slate-300">
                      {[
                        profile.lipaNamba
                          ? `${profile.lipaNetwork || 'Lipa Namba'}: ${profile.lipaNamba}`
                          : '',
                        profile.email,
                        profile.website,
                        profile.tinNumber ? `TIN: ${profile.tinNumber}` : ''
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              </div>

              {/* Link, PDF Poster & Print Controls */}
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
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-slate-900" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedLink ? (sw ? 'Imenakiliwa' : 'Copied') : sw ? 'Nakili Link' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={downloadingPosterPdf}
                      onClick={async () => {
                        setDownloadingPosterPdf(true);
                        try {
                          await downloadQrCounterPosterPdf({
                            shopName: profile.name || 'Duka OS Shop',
                            branchName: qrBranchObj?.name || (sw ? 'Tawi Kuu' : 'Main Branch'),
                            address: qrBranchObj?.location || profile.address,
                            region: profile.region,
                            manager: qrBranchObj?.manager,
                            phone: qrBranchObj?.phone || profile.phone,
                            whatsapp: profile.whatsapp,
                            email: profile.email,
                            website: profile.website,
                            tinNumber: profile.tinNumber,
                            lipaNamba: profile.lipaNamba,
                            lipaNetwork: profile.lipaNetwork,
                            lipaAccountName: profile.lipaAccountName,
                            qrUrl: publicQrUrl,
                            sw
                          });
                        } finally {
                          setDownloadingPosterPdf(false);
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      <span>{downloadingPosterPdf ? '...' : sw ? 'Pakua Poster PDF' : 'Download Poster PDF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        printElement(
                          'public-store-qr-poster',
                          `QR_Store_${profile.name || 'Shop'}_${qrBranchObj?.name || 'Branch'}`
                        )
                      }
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="h-4 w-4" />
                      <span>{sw ? 'Chapisha Bango' : 'Print Poster'}</span>
                    </button>
                    <a
                      href={publicQrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{sw ? 'Jaribu Link' : 'Preview'}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 text-[11px] leading-relaxed">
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
