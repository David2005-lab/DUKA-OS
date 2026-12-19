/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Public Customer QR Storefront View (?store=<storeId>)
 * Fast cache-first loading, rock-solid item/stock selection,
 * real-time order notifications (Pending / Received / Confirmed / Completed / Rejected / Cancelled),
 * live seller comments, embedded QR code, and A4 PDF & Thermal receipt printing.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  RefreshCw,
  Bell,
  MessageSquareText,
  FileText,
  Printer,
  ChevronRight,
  Languages,
  Smartphone
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  fetchPublicStoreCatalog,
  fetchPublicOrderTracker,
  submitPublicStoreOrder,
  subscribeToPublicOrderTracker,
  generatePublicOrderNumber,
  normalizeOrderTrackerLookupId,
  PublicStoreCatalog,
  PublicStoreItem,
  PublicStoreOrder,
  PublicOrderTracker
} from '../utils/firebaseSync';
import {
  buildOrderQrVerificationUrl,
  downloadOrderA4Pdf,
  getOrderStatusMeta,
  printOrderThermalSlip
} from '../utils/orderDocumentPrint';
import { createDemoPublicStoreCatalog, DEMO_STORE_ID } from '../utils/demoMode';
import { LanguageCode } from '../types';

interface PublicStorefrontProps {
  storeId: string;
  language: LanguageCode;
  onLanguageChange?: (lang: LanguageCode) => void;
  onExitPublicStore?: () => void;
}

function getCatalogCacheKey(storeId: string): string {
  return `DukaOS_PublicCatalogCache_${storeId}`;
}

function readCachedCatalog(storeId: string): PublicStoreCatalog | null {
  try {
    const raw = localStorage.getItem(getCatalogCacheKey(storeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublicStoreCatalog;
    if (parsed && parsed.storeId === storeId && Array.isArray(parsed.items)) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedCatalog(storeId: string, data: PublicStoreCatalog): void {
  try {
    localStorage.setItem(getCatalogCacheKey(storeId), JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function getCookieOrderRefsKey(storeId: string): string {
  const safeStore = storeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `DukaOS_OrdRefs_${safeStore}`;
}

function readOrderRefsCookie(storeId: string): string[] {
  if (typeof document === 'undefined') return [];
  try {
    const name = `${getCookieOrderRefsKey(storeId)}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(name)) {
        const val = decodeURIComponent(trimmed.slice(name.length));
        return val
          .split(',')
          .map(s => s.trim())
          .filter(s => /^[a-zA-Z0-9_-]{3,128}$/.test(s))
          .slice(0, 12);
      }
    }
  } catch {
    // ignore cookie errors
  }
  return [];
}

function writeOrderRefsCookie(storeId: string, refs: string[]): void {
  if (typeof document === 'undefined') return;
  try {
    const unique = Array.from(
      new Set(refs.filter(s => /^[a-zA-Z0-9_-]{3,128}$/.test(s)))
    ).slice(0, 12);
    const maxAge = 60 * 60 * 24 * 30; // 30 days
    document.cookie = `${getCookieOrderRefsKey(storeId)}=${encodeURIComponent(
      unique.join(',')
    )}; path=/; max-age=${maxAge}; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

const PUBLIC_ORDER_IDB_NAME = 'DukaOS_PublicOrdersDB';
const PUBLIC_ORDER_IDB_STORE = 'orders_by_store';

function openPublicOrderIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(PUBLIC_ORDER_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const dbInst = req.result;
        if (!dbInst.objectStoreNames.contains(PUBLIC_ORDER_IDB_STORE)) {
          dbInst.createObjectStore(PUBLIC_ORDER_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readOrdersFromPublicIdb(storeId: string): Promise<PublicStoreOrder[]> {
  const dbInst = await openPublicOrderIdb();
  if (!dbInst) return [];
  return new Promise(resolve => {
    try {
      const tx = dbInst.transaction(PUBLIC_ORDER_IDB_STORE, 'readonly');
      const req = tx.objectStore(PUBLIC_ORDER_IDB_STORE).get(storeId);
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? (req.result as PublicStoreOrder[]) : []);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function writeOrdersToPublicIdb(storeId: string, orders: PublicStoreOrder[]): Promise<void> {
  const dbInst = await openPublicOrderIdb();
  if (!dbInst) return;
  try {
    const tx = dbInst.transaction(PUBLIC_ORDER_IDB_STORE, 'readwrite');
    tx.objectStore(PUBLIC_ORDER_IDB_STORE).put(orders.slice(0, 30), storeId);
  } catch {
    // ignore IDB write failures
  }
}

function trackerToPublicOrder(
  tracker: PublicOrderTracker,
  existing?: Partial<PublicStoreOrder>,
  sw = true
): PublicStoreOrder {
  const fallbackItems =
    Array.isArray(tracker.items) && tracker.items.length > 0
      ? tracker.items
      : Array.isArray(existing?.items) && existing.items.length > 0
      ? existing.items
      : [
          {
            id: `summary-${tracker.orderNumber}`,
            name: sw
              ? `Oda #${tracker.orderNumber} (${tracker.itemsCount} bidhaa)`
              : `Order #${tracker.orderNumber} (${tracker.itemsCount} items)`,
            sku: tracker.orderNumber,
            unit: 'order',
            quantity: 1,
            sellingPrice: Math.max(0, Number(tracker.totalAmount) || 0)
          }
        ];

  return {
    id: existing?.id || tracker.id,
    orderNumber: tracker.orderNumber || existing?.orderNumber || tracker.id,
    storeId: tracker.storeId || existing?.storeId || '',
    ownerUid: tracker.ownerUid || existing?.ownerUid || '',
    shopName: tracker.shopName || existing?.shopName || 'Duka OS Shop',
    branchId: existing?.branchId || 'branch-main',
    branchName: tracker.branchName || existing?.branchName || 'Main Branch',
    customerName: existing?.customerName || (sw ? 'Mteja wa QR' : 'QR Customer'),
    customerPhone: existing?.customerPhone || '-',
    fulfillmentMode: existing?.fulfillmentMode || 'pickup',
    deliveryAddress: existing?.deliveryAddress || '',
    paymentNetwork: tracker.paymentNetwork || existing?.paymentNetwork || '',
    paymentReference: tracker.paymentReference || existing?.paymentReference || '',
    note: existing?.note || '',
    items: fallbackItems,
    totalAmount: Number(tracker.totalAmount ?? existing?.totalAmount ?? 0),
    status: tracker.status,
    sellerComment: tracker.sellerComment || '',
    createdAtClient:
      existing?.createdAtClient || tracker.createdAtClient || tracker.updatedAtClient || new Date().toISOString()
  };
}

function normalizeCatalogItems(rawItems: PublicStoreItem[] | undefined): PublicStoreItem[] {
  if (!Array.isArray(rawItems)) return [];
  const seen = new Set<string>();
  return rawItems.map((it, idx) => {
    const base = String(it.id || it.sku || `item-${idx}`).trim() || `item-${idx}`;
    let safeId = base;
    if (seen.has(safeId)) {
      safeId = `${base}-${idx}`;
    }
    seen.add(safeId);
    return {
      ...it,
      id: safeId,
      name: String(it.name || 'Product'),
      category: String(it.category || 'General'),
      unit: String(it.unit || 'pcs'),
      sellingPrice: Math.max(0, Number(it.sellingPrice) || 0),
      wholesalePrice: Math.max(0, Number(it.wholesalePrice || it.sellingPrice) || 0),
      minWholesaleQty: Math.max(1, Number(it.minWholesaleQty) || 5),
      stockQty: Math.max(0, Number(it.stockQty) || 0)
    };
  });
}

export default function PublicStorefront({
  storeId,
  language,
  onLanguageChange,
  onExitPublicStore
}: PublicStorefrontProps) {
  const sw = language === 'SW';
  const [catalog, setCatalog] = useState<PublicStoreCatalog | null>(() => readCachedCatalog(storeId));
  const [loading, setLoading] = useState<boolean>(() => !readCachedCatalog(storeId));
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [cart, setCart] = useState<{ item: PublicStoreItem; qty: number }[]>([]);
  const [addedToast, setAddedToast] = useState<string>('');
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [showMyOrdersDrawer, setShowMyOrdersDrawer] = useState(false);

  const [fulfillmentMode, setFulfillmentMode] = useState<'pickup' | 'delivery'>('pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentNetwork, setPaymentNetwork] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [copiedLipa, setCopiedLipa] = useState(false);
  const [orderNote, setOrderNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<PublicStoreOrder | null>(null);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [logoFailed, setLogoFailed] = useState(false);
  const [previewItem, setPreviewItem] = useState<PublicStoreItem | null>(null);

  const storageKeyOrders = `DukaOS_CustomerOrders_${storeId}`;
  const [savedOrders, setSavedOrders] = useState<PublicStoreOrder[]>(() => {
    try {
      const raw = localStorage.getItem(storageKeyOrders);
      const parsed = raw ? (JSON.parse(raw) as PublicStoreOrder[]) : [];
      return Array.isArray(parsed)
        ? parsed.map(o => ({ ...o, sellerComment: o.sellerComment || '' }))
        : [];
    } catch {
      return [];
    }
  });
  const [unsyncedOrderIds, setUnsyncedOrderIds] = useState<Record<string, boolean>>({});
  const [orderLookupInput, setOrderLookupInput] = useState('');
  const [orderLookupLoading, setOrderLookupLoading] = useState(false);
  const [orderLookupError, setOrderLookupError] = useState('');

  // Live scanned order tracker from URL (&order=<orderId>) if opened from printed receipt QR
  const [deepLinkedTracker, setDeepLinkedTracker] = useState<PublicOrderTracker | null>(null);
  // Real-time live notification alert banner when seller changes order status or adds comment
  const [liveUpdateBanner, setLiveUpdateBanner] = useState<{
    orderNumber: string;
    status: PublicStoreOrder['status'];
    sellerComment: string;
    itemsCount: number;
    totalAmount: number;
  } | null>(null);

  const prevStatusSnapshotRef = useRef<Record<string, string>>({});
  const [reloadTick, setReloadTick] = useState(0);

  // Sync savedOrders into ref baseline on initial load
  useEffect(() => {
    const baseline: Record<string, string> = {};
    for (const o of savedOrders) {
      baseline[o.id] = `${o.status}::${o.sellerComment || ''}`;
    }
    prevStatusSnapshotRef.current = baseline;
  }, [storeId]);

  // Recover previously saved orders across QR re-scans via IndexedDB & Cookies -> Firestore trackers
  useEffect(() => {
    let active = true;
    const recoverOrders = async () => {
      const idbOrders = await readOrdersFromPublicIdb(storeId);
      if (!active) return;

      if (idbOrders.length > 0) {
        setSavedOrders(prev => {
          const map = new Map<string, PublicStoreOrder>();
          [...prev, ...idbOrders].forEach(o => {
            if (!map.has(o.orderNumber) && !map.has(o.id)) {
              map.set(o.id, { ...o, sellerComment: o.sellerComment || '' });
            }
          });
          const merged = Array.from(map.values())
            .sort((a, b) => (b.createdAtClient || '').localeCompare(a.createdAtClient || ''))
            .slice(0, 30);
          try {
            localStorage.setItem(storageKeyOrders, JSON.stringify(merged));
          } catch {
            // ignore
          }
          writeOrderRefsCookie(
            storeId,
            merged.map(o => o.orderNumber || o.id)
          );
          return merged;
        });
      }

      const cookieRefs = readOrderRefsCookie(storeId);
      if (cookieRefs.length > 0) {
        const results = await Promise.all(
          cookieRefs.slice(0, 6).map(ref => fetchPublicOrderTracker(storeId, ref))
        );
        if (!active) return;
        const foundTrackers = results.filter((t): t is PublicOrderTracker => Boolean(t));
        if (foundTrackers.length > 0) {
          setSavedOrders(prev => {
            const byKey = new Map<string, PublicStoreOrder>();
            prev.forEach(o => byKey.set(o.orderNumber || o.id, o));
            for (const tr of foundTrackers) {
              const existing =
                prev.find(x => x.id === tr.id || x.orderNumber === tr.orderNumber) || undefined;
              const converted = trackerToPublicOrder(tr, existing, sw);
              byKey.set(converted.orderNumber || converted.id, converted);
            }
            const next = Array.from(byKey.values())
              .sort((a, b) => (b.createdAtClient || '').localeCompare(a.createdAtClient || ''))
              .slice(0, 30);
            try {
              localStorage.setItem(storageKeyOrders, JSON.stringify(next));
            } catch {
              // ignore
            }
            void writeOrdersToPublicIdb(storeId, next);
            return next;
          });
        }
      }
    };

    void recoverOrders();
    return () => {
      active = false;
    };
  }, [storeId, storageKeyOrders]);

  // Fetch public catalog (cache-first for instant open, background silent refresh)
  useEffect(() => {
    let active = true;
    const cached = readCachedCatalog(storeId);
    if (cached) {
      setCatalog(cached);
      setLoading(false);
      setRefreshingCatalog(true);
    } else if (storeId === DEMO_STORE_ID) {
      const demoCat = createDemoPublicStoreCatalog(DEMO_STORE_ID);
      writeCachedCatalog(DEMO_STORE_ID, demoCat);
      setCatalog(demoCat);
      setLoading(false);
      return () => {
        active = false;
      };
    } else {
      setLoading(true);
    }
    setLoadError('');
    setLogoFailed(false);

    if (storeId === DEMO_STORE_ID) {
      setRefreshingCatalog(false);
      return () => {
        active = false;
      };
    }

    fetchPublicStoreCatalog(storeId)
      .then(data => {
        if (!active) return;
        if (!data) {
          if (!cached) {
            setLoadError(
              sw
                ? 'Duka hili halijawekwa mtandaoni bado au kiungo si sahihi. Mmiliki afungue "QR Code ya Duka" kisha abonyeze "Sasisha / Chapisha".'
                : 'This storefront is not published yet or the link is invalid. The shop owner should click "Publish / Update" in Shop QR Catalog.'
            );
          }
        } else {
          setCatalog(data);
          writeCachedCatalog(storeId, data);
        }
      })
      .catch(() => {
        if (!active) return;
        if (!cached) {
          setLoadError(
            sw
              ? 'Imeshindikana kupakia orodha ya duka. Angalia intaneti yako kisha jaribu tena.'
              : 'Unable to load store catalog right now. Please check your internet connection.'
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshingCatalog(false);
        }
      });

    return () => {
      active = false;
    };
  }, [storeId, reloadTick]);

  // Check if a paper receipt QR opened this page with &order=<orderId|orderNumber>
  useEffect(() => {
    let unsub = () => {};
    try {
      const orderParam = new URLSearchParams(window.location.search).get('order')?.trim() || '';
      if (orderParam) {
        const applyTracker = (tr: PublicOrderTracker) => {
          setDeepLinkedTracker(tr);
          setSavedOrders(prev => {
            const existing = prev.find(
              x => x.id === tr.id || x.orderNumber === tr.orderNumber
            );
            const mergedOrd = trackerToPublicOrder(tr, existing, sw);
            const next = [
              mergedOrd,
              ...prev.filter(x => x.id !== mergedOrd.id && x.orderNumber !== mergedOrd.orderNumber)
            ].slice(0, 30);
            try {
              localStorage.setItem(storageKeyOrders, JSON.stringify(next));
            } catch {
              // ignore
            }
            writeOrderRefsCookie(
              storeId,
              next.map(o => o.orderNumber || o.id)
            );
            void writeOrdersToPublicIdb(storeId, next);
            return next;
          });
        };
        void fetchPublicOrderTracker(storeId, orderParam).then(tr => {
          if (tr) applyTracker(tr);
        });
        unsub = subscribeToPublicOrderTracker(storeId, orderParam, tracker => {
          applyTracker(tracker);
        });
      }
    } catch {
      // ignore URL errors
    }
    return () => unsub();
  }, [storeId, storageKeyOrders]);

  // Subscribe in real-time to up to 10 recent customer orders on this device
  const trackedOrderIdsKey = useMemo(
    () =>
      savedOrders
        .slice(0, 10)
        .filter(o => o.id && !o.id.startsWith('local-'))
        .map(o => o.id)
        .join(','),
    [savedOrders]
  );

  useEffect(() => {
    if (!trackedOrderIdsKey) return;
    const ids = trackedOrderIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map(orderId =>
      subscribeToPublicOrderTracker(storeId, orderId, tracker => {
        const signature = `${tracker.status}::${tracker.sellerComment || ''}`;
        const prevSig = prevStatusSnapshotRef.current[orderId];
        const changed = prevSig !== undefined && prevSig !== signature;
        prevStatusSnapshotRef.current[orderId] = signature;

        setSavedOrders(prev => {
          const next = prev.map(ord =>
            ord.id === orderId || ord.orderNumber === tracker.orderNumber
              ? {
                  ...ord,
                  status: tracker.status,
                  sellerComment: tracker.sellerComment || '',
                  ...(Array.isArray(tracker.items) && tracker.items.length > 0 && ord.items.length === 0
                    ? { items: tracker.items }
                    : {})
                }
              : ord
          );
          try {
            localStorage.setItem(storageKeyOrders, JSON.stringify(next));
          } catch {
            // ignore
          }
          void writeOrdersToPublicIdb(storeId, next);
          return next;
        });

        setConfirmedOrder(curr =>
          curr && curr.id === orderId
            ? {
                ...curr,
                status: tracker.status,
                sellerComment: tracker.sellerComment || ''
              }
            : curr
        );

        if (changed) {
          setLiveUpdateBanner({
            orderNumber: tracker.orderNumber,
            status: tracker.status,
            sellerComment: tracker.sellerComment || '',
            itemsCount: tracker.itemsCount,
            totalAmount: tracker.totalAmount
          });
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
              navigator.vibrate([120, 60, 120]);
            } catch {
              // ignore
            }
          }
        }
      })
    );

    return () => {
      unsubs.forEach(fn => fn());
    };
  }, [storeId, trackedOrderIdsKey, storageKeyOrders]);

  const normalizedItems = useMemo(() => normalizeCatalogItems(catalog?.items), [catalog?.items]);

  const shopPrintMeta = useMemo(
    () => ({
      shopName: catalog?.shopName || 'Duka OS Shop',
      branchName: catalog?.branchName || 'Main Branch',
      address: catalog?.shopAddress || '',
      region: catalog?.shopRegion || '',
      phone: catalog?.contactPhone || catalog?.branchPhone || catalog?.whatsappNumber || '',
      whatsapp: catalog?.whatsappNumber || '',
      email: catalog?.shopEmail || '',
      website: catalog?.shopWebsite || '',
      tinNumber: catalog?.tinNumber || '',
      logoUrl: catalog?.shopLogoUrl || '',
      lipaNamba: catalog?.lipaNamba || '',
      lipaNetwork: catalog?.lipaNetwork || '',
      lipaAccountName: catalog?.lipaAccountName || ''
    }),
    [catalog]
  );

  if (loading && !catalog) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <div className="h-12 w-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto animate-pulse">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            {sw ? 'Inafungua Duka la Mtandaoni...' : 'Opening Online Storefront...'}
          </p>
          <p className="text-xs text-slate-500">
            {sw ? 'Tunavuta bidhaa na bei za sasa.' : 'Loading live products and pricing.'}
          </p>
        </div>
      </div>
    );
  }

  if (!catalog || loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center mx-auto">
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
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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

  const categories = ['All', ...Array.from(new Set(normalizedItems.map(i => i.category || 'General')))];

  const filteredItems = normalizedItems.filter(i => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      i.name.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      (i.sku && i.sku.toLowerCase().includes(q));
    const matchesCategory = selectedCategory === 'All' || i.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const getCartQty = (itemId: string): number => {
    return cart.find(c => c.item.id === itemId)?.qty || 0;
  };

  const addToCart = (item: PublicStoreItem) => {
    setConfirmedOrder(null);
    let reachedMax = false;
    setCart(prev => {
      const existing = prev.find(c => c.item.id === item.id);
      if (existing) {
        if (item.stockQty > 0 && existing.qty >= item.stockQty) {
          reachedMax = true;
          return prev;
        }
        return prev.map(c => (c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { item, qty: 1 }];
    });
    setAddedToast(
      reachedMax
        ? sw
          ? `Umeshafikia kiwango cha juu cha stoki (${item.stockQty})`
          : `Reached max available stock (${item.stockQty})`
        : sw
        ? `Umechagua: ${item.name}`
        : `Added: ${item.name}`
    );
    setTimeout(() => {
      setAddedToast(curr => (curr.includes(item.name) || reachedMax ? '' : curr));
    }, 2200);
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
  const cleanPhoneTel = (catalog.contactPhone || catalog.branchPhone || catalog.whatsappNumber || '').replace(
    /\s+/g,
    ''
  );

  const buildOrderWhatsappUrl = (ord: PublicStoreOrder) => {
    const lines = ord.items
      .map(
        (it, idx) =>
          `${idx + 1}. ${it.name} x${it.quantity} = TZS ${(it.sellingPrice * it.quantity).toLocaleString()}`
      )
      .join('\n');

    const payTextSw = ord.paymentReference || ord.paymentNetwork
      ? `\n*Malipo:* ${[ord.paymentNetwork, ord.paymentReference ? `Ref: ${ord.paymentReference}` : ''].filter(Boolean).join(' · ')}`
      : '';
    const payTextEn = ord.paymentReference || ord.paymentNetwork
      ? `\n*Payment:* ${[ord.paymentNetwork, ord.paymentReference ? `Ref: ${ord.paymentReference}` : ''].filter(Boolean).join(' · ')}`
      : '';

    const msg = sw
      ? `*ODA #${ord.orderNumber}*\nDuka: ${ord.shopName}${ord.branchName ? ` (${ord.branchName})` : ''}\nHali: ${getOrderStatusMeta(ord.status, true).label}\n\n*Bidhaa:*\n${lines}\n\n*Jumla:* TZS ${ord.totalAmount.toLocaleString()}\n\n*Mteja:* ${ord.customerName}\n*Simu:* ${ord.customerPhone}\n*Njia:* ${ord.fulfillmentMode === 'pickup' ? 'Nitakuja Kuchukua Dukani' : `Niletewe: ${ord.deliveryAddress || '-'}`}${payTextSw}${ord.note ? `\n*Maelezo:* ${ord.note}` : ''}`
      : `*ORDER #${ord.orderNumber}*\nShop: ${ord.shopName}${ord.branchName ? ` (${ord.branchName})` : ''}\nStatus: ${getOrderStatusMeta(ord.status, false).label}\n\n*Items:*\n${lines}\n\n*Total:* TZS ${ord.totalAmount.toLocaleString()}\n\n*Customer:* ${ord.customerName}\n*Phone:* ${ord.customerPhone}\n*Fulfillment:* ${ord.fulfillmentMode === 'pickup' ? 'In-Shop Pickup' : `Delivery: ${ord.deliveryAddress || '-'}`}${payTextEn}${ord.note ? `\n*Note:* ${ord.note}` : ''}`;

    return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(msg)}`;
  };

  const persistLocalCustomerOrder = (ord: PublicStoreOrder, syncedToCloud = true) => {
    prevStatusSnapshotRef.current[ord.id] = `${ord.status}::${ord.sellerComment || ''}`;
    if (!syncedToCloud) {
      setUnsyncedOrderIds(prev => ({ ...prev, [ord.id]: true }));
    } else {
      setUnsyncedOrderIds(prev => {
        if (!prev[ord.id]) return prev;
        const next = { ...prev };
        delete next[ord.id];
        return next;
      });
    }
    setSavedOrders(prev => {
      const next = [
        ord,
        ...prev.filter(x => x.id !== ord.id && x.orderNumber !== ord.orderNumber)
      ].slice(0, 30);
      try {
        localStorage.setItem(storageKeyOrders, JSON.stringify(next));
      } catch {
        // ignore storage limits
      }
      writeOrderRefsCookie(
        storeId,
        next.map(o => o.orderNumber || o.id)
      );
      void writeOrdersToPublicIdb(storeId, next);
      return next;
    });
  };

  const handleLookupOrderByNumber = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setOrderLookupError('');
    const cleanRef = normalizeOrderTrackerLookupId(orderLookupInput);
    if (!cleanRef) {
      setOrderLookupError(
        sw
          ? 'Weka namba sahihi ya oda (mf. ORD-20261211-1234).'
          : 'Enter a valid order number (e.g. ORD-20261211-1234).'
      );
      return;
    }
    setOrderLookupLoading(true);
    try {
      const tracker = await fetchPublicOrderTracker(storeId, cleanRef);
      if (!tracker) {
        setOrderLookupError(
          sw
            ? `Oda #${cleanRef} haijapatikana kwenye duka hili. Hakikisha herufi/tarakimu ziko sahihi au uliza muuzaji.`
            : `Order #${cleanRef} was not found in this store. Check the number or contact the seller.`
        );
        return;
      }
      const existing = savedOrders.find(
        x => x.id === tracker.id || x.orderNumber === tracker.orderNumber
      );
      const recovered = trackerToPublicOrder(tracker, existing, sw);
      persistLocalCustomerOrder(recovered, true);
      setOrderLookupInput('');
      setShowMyOrdersDrawer(true);
    } catch {
      setOrderLookupError(
        sw
          ? 'Imeshindikana kutafuta oda. Angalia intaneti yako kisha jaribu tena.'
          : 'Could not look up order right now. Please check your internet connection.'
      );
    } finally {
      setOrderLookupLoading(false);
    }
  };

  const handleRetrySyncUnsyncedOrder = async (ord: PublicStoreOrder) => {
    if (!catalog) return;
    setSubmittingOrder(true);
    try {
      const synced = await submitPublicStoreOrder(catalog, {
        customerName: ord.customerName,
        customerPhone: ord.customerPhone,
        fulfillmentMode: ord.fulfillmentMode,
        deliveryAddress: ord.deliveryAddress,
        paymentNetwork: ord.paymentNetwork,
        paymentReference: ord.paymentReference,
        note: ord.note,
        items: ord.items,
        totalAmount: ord.totalAmount
      });
      persistLocalCustomerOrder(synced, true);
      setConfirmedOrder(synced);
    } catch {
      // Keep local warning
    } finally {
      setSubmittingOrder(false);
    }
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

    const resolvedPayNetwork = paymentNetwork.trim() || (paymentReference.trim() ? catalog.lipaNetwork || 'Mobile Money' : '');
    const resolvedPayRef = paymentReference.trim().toUpperCase();

    let createdOrder: PublicStoreOrder;
    let syncedToCloud = true;
    if (storeId === DEMO_STORE_ID || catalog.ownerUid === 'demo-owner') {
      createdOrder = {
        id: `demo-ord-${Date.now()}`,
        orderNumber: generatePublicOrderNumber(),
        storeId: catalog.storeId,
        ownerUid: 'demo-owner',
        shopName: catalog.shopName,
        branchId: catalog.branchId || 'branch-main',
        branchName: catalog.branchName || 'Main Branch',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        fulfillmentMode,
        deliveryAddress: fulfillmentMode === 'pickup' ? '' : deliveryAddress.trim(),
        ...(resolvedPayNetwork ? { paymentNetwork: resolvedPayNetwork } : {}),
        ...(resolvedPayRef ? { paymentReference: resolvedPayRef } : {}),
        note: orderNote.trim(),
        items: orderItems,
        totalAmount: cartSubtotal,
        status: 'Pending',
        sellerComment: '',
        createdAtClient: new Date().toISOString()
      };
      try {
        const kioskKey = `DukaOS_LocalKioskOrders_${catalog.branchId || 'branch-main'}`;
        const existing = JSON.parse(localStorage.getItem(kioskKey) || '[]');
        const nextList = [createdOrder, ...(Array.isArray(existing) ? existing : [])].slice(0, 120);
        localStorage.setItem(kioskKey, JSON.stringify(nextList));
      } catch {
        // ignore storage limits
      }
      setSubmittingOrder(false);
    } else {
      try {
        createdOrder = await submitPublicStoreOrder(catalog, {
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          fulfillmentMode,
          deliveryAddress: fulfillmentMode === 'pickup' ? '' : deliveryAddress.trim(),
          paymentNetwork: resolvedPayNetwork,
          paymentReference: resolvedPayRef,
          note: orderNote.trim(),
          items: orderItems,
          totalAmount: cartSubtotal
        });
      } catch {
        syncedToCloud = false;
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
          ...(resolvedPayNetwork ? { paymentNetwork: resolvedPayNetwork } : {}),
          ...(resolvedPayRef ? { paymentReference: resolvedPayRef } : {}),
          note: orderNote.trim(),
          items: orderItems,
          totalAmount: cartSubtotal,
          status: 'Pending',
          sellerComment: '',
          createdAtClient: new Date().toISOString()
        };
      } finally {
        setSubmittingOrder(false);
      }
    }

    persistLocalCustomerOrder(createdOrder, syncedToCloud);
    setConfirmedOrder(createdOrder);
    setCart([]);
    setOrderNote('');
    setPaymentReference('');
  };

  const handleDownloadOrderPdf = async (ord: PublicStoreOrder) => {
    setDownloadingPdfId(ord.id);
    try {
      await downloadOrderA4Pdf(ord, shopPrintMeta, sw);
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const latestOrder = savedOrders[0] || null;
  const latestOrderStatusInfo = latestOrder ? getOrderStatusMeta(latestOrder.status, sw) : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 text-xs pb-24">
      <div className="max-w-6xl mx-auto px-4 py-4 sm:py-5 space-y-4">
        {/* Live Notification Banner when Seller updates status or comments */}
        {liveUpdateBanner && (
          <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                <Bell className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-xs font-extrabold">
                    {sw ? `Taarifa ya Oda #${liveUpdateBanner.orderNumber}` : `Order Update #${liveUpdateBanner.orderNumber}`}
                  </strong>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                      getOrderStatusMeta(liveUpdateBanner.status, sw).badgeClasses
                    }`}
                  >
                    {getOrderStatusMeta(liveUpdateBanner.status, sw).label}
                  </span>
                </div>
                {liveUpdateBanner.sellerComment && (
                  <p className="text-[11px] text-slate-200 flex items-center gap-1.5">
                    <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {sw ? 'Muuzaji:' : 'Seller:'} "{liveUpdateBanner.sellerComment}"
                    </span>
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLiveUpdateBanner(null);
                  setShowMyOrdersDrawer(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-950 font-bold text-[11px] cursor-pointer"
              >
                {sw ? 'Fungua Risiti' : 'View Order'}
              </button>
              <button
                type="button"
                onClick={() => setLiveUpdateBanner(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Deep-linked paper receipt QR lookup banner (?store=...&order=...) */}
        {deepLinkedTracker && (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              getOrderStatusMeta(deepLinkedTracker.status, sw).bannerClasses
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4" />
                <strong className="text-xs font-extrabold">
                  {sw
                    ? `Ufuatiliaji wa Oda #${deepLinkedTracker.orderNumber}`
                    : `Live Tracking #${deepLinkedTracker.orderNumber}`}
                </strong>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                    getOrderStatusMeta(deepLinkedTracker.status, sw).badgeClasses
                  }`}
                >
                  {getOrderStatusMeta(deepLinkedTracker.status, sw).label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDeepLinkedTracker(null)}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[11px] opacity-90">
              {getOrderStatusMeta(deepLinkedTracker.status, sw).description} ·{' '}
              <strong className="font-mono">
                {deepLinkedTracker.itemsCount} {sw ? 'bidhaa' : 'items'} · TZS{' '}
                {Number(deepLinkedTracker.totalAmount || 0).toLocaleString()}
              </strong>
            </p>
            {Array.isArray(deepLinkedTracker.items) && deepLinkedTracker.items.length > 0 && (
              <div className="bg-white/85 border border-black/10 rounded-xl p-2.5 text-[11px] text-slate-800 space-y-1">
                {deepLinkedTracker.items.map(it => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span>
                      {it.quantity}× {it.name}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      TZS {(it.sellingPrice * it.quantity).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {deepLinkedTracker.sellerComment && (
              <div className="bg-white/90 border border-slate-300 rounded-xl p-2.5 text-[11px] text-slate-900">
                <strong className="block text-[10px] uppercase tracking-wider text-slate-700 mb-0.5">
                  {sw ? 'Maoni ya Muuzaji' : 'Seller Comment'}
                </strong>
                {deepLinkedTracker.sellerComment}
              </div>
            )}
            {(() => {
              const deepOrderObj = trackerToPublicOrder(deepLinkedTracker, undefined, sw);
              return (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={downloadingPdfId === deepOrderObj.id}
                    onClick={() => void handleDownloadOrderPdf(deepOrderObj)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-300" />
                    <span>{downloadingPdfId === deepOrderObj.id ? '...' : 'PDF (A4)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printOrderThermalSlip(deepOrderObj, shopPrintMeta, sw, 80)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Thermal</span>
                  </button>
                </div>
              );
            })()}
          </div>
        )}

        {/* Shop Identity Header */}
        <header className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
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
                    <Building2 className="h-3.5 w-3.5 text-slate-900" />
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
                    href={
                      catalog.shopWebsite.startsWith('http')
                        ? catalog.shopWebsite
                        : `https://${catalog.shopWebsite}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-slate-900 hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>{catalog.shopWebsite}</span>
                  </a>
                )}
                {catalog.tinNumber && (
                  <span className="font-mono text-slate-500">TIN: {catalog.tinNumber}</span>
                )}
                {catalog.lipaNamba && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono font-bold text-slate-900">
                    <Smartphone className="h-3 w-3 text-slate-900" />
                    <span>
                      Lipa ({catalog.lipaNetwork || 'Till'}): {catalog.lipaNamba}
                    </span>
                  </span>
                )}
              </div>

              {catalog.shopDescription && (
                <p className="text-[11px] text-slate-500 max-w-2xl">{catalog.shopDescription}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onLanguageChange && (
              <button
                type="button"
                onClick={() => onLanguageChange(sw ? 'EN' : 'SW')}
                className="px-2.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                title={sw ? 'Switch to English' : 'Badili kwenda Kiswahili'}
              >
                <Languages className="h-3.5 w-3.5 text-slate-900" />
                <span>{sw ? 'SW' : 'EN'}</span>
              </button>
            )}
            {cleanPhoneTel && (
              <a
                href={`tel:${cleanPhoneTel}`}
                className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Phone className="h-3.5 w-3.5 text-slate-900" />
                <span>{sw ? 'Piga Simu' : 'Call Shop'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setReloadTick(t => t + 1)}
              className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 cursor-pointer"
              title={sw ? 'Onyesha bei za sasa' : 'Refresh prices'}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingCatalog ? 'animate-spin text-slate-900' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setShowMyOrdersDrawer(true)}
              className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5 text-slate-900" />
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

        {/* Quick Order Tracking Bar (#ORD-...) so customers returning via Shop QR on any scanner can recover orders */}
        <form
          onSubmit={e => void handleLookupOrderByNumber(e)}
          className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-2"
        >
          <div className="flex items-center gap-2 text-slate-700 shrink-0">
            <Receipt className="h-4 w-4 text-slate-900" />
            <span className="font-bold text-[11px]">
              {sw ? 'Una Namba ya Oda?' : 'Have an Order #?'}
            </span>
          </div>
          <div className="flex-1 flex items-center gap-2">
            <input
              type="text"
              value={orderLookupInput}
              onChange={e => {
                setOrderLookupInput(e.target.value);
                if (orderLookupError) setOrderLookupError('');
              }}
              placeholder={
                sw
                  ? 'Ingiza namba yako (mf. ORD-20261211-1234) kufuatilia hali & risiti...'
                  : 'Enter #ORD-YYYYMMDD-XXXX to track status & download receipt...'
              }
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
            <button
              type="submit"
              disabled={orderLookupLoading || !orderLookupInput.trim()}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs shrink-0 cursor-pointer"
            >
              {orderLookupLoading ? '...' : sw ? 'Fuatilia Oda' : 'Track Order'}
            </button>
          </div>
          {orderLookupError && (
            <p className="text-[11px] font-semibold text-slate-900 sm:ml-2">{orderLookupError}</p>
          )}
        </form>

        {/* Active Customer Notification & Status Summary Card for Most Recent Order */}
        {latestOrder && latestOrderStatusInfo && (
          <div className={`rounded-2xl border p-4 space-y-3 ${latestOrderStatusInfo.bannerClasses}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Bell className="h-4 w-4" />
                  <span className="font-extrabold text-xs">
                    {sw ? 'Hali ya Oda Yako ya Mwisho:' : 'Latest Order Status:'}
                  </span>
                  <span className="font-mono font-extrabold text-xs px-2 py-0.5 rounded bg-slate-900 text-white">
                    #{latestOrder.orderNumber}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${latestOrderStatusInfo.badgeClasses}`}>
                    {latestOrderStatusInfo.label}
                  </span>
                </div>
                <p className="text-[11px] opacity-90">{latestOrderStatusInfo.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={downloadingPdfId === latestOrder.id}
                  onClick={() => void handleDownloadOrderPdf(latestOrder)}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  <FileText className="h-3.5 w-3.5 text-slate-900" />
                  <span>{downloadingPdfId === latestOrder.id ? '...' : 'PDF (A4)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => printOrderThermalSlip(latestOrder, shopPrintMeta, sw, 80)}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-900" />
                  <span>Thermal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMyOrdersDrawer(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{sw ? 'Risiti & QR' : 'Receipt & QR'}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {unsyncedOrderIds[latestOrder.id] && (
              <div className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-950">
                <span>
                  {sw
                    ? 'Mtandao ulikatika wakati wa kutuma oda hii. Bonyeza hapa kuituma dukani sasa.'
                    : 'Network interrupted when placing this order. Tap Retry to sync to shop now.'}
                </span>
                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={() => void handleRetrySyncUnsyncedOrder(latestOrder)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[10px] cursor-pointer"
                >
                  {sw ? 'Tuma Mtandaoni Sasa' : 'Retry Cloud Send'}
                </button>
              </div>
            )}

            {latestOrder.sellerComment && (
              <div className="bg-white/90 border border-slate-300 rounded-xl p-3 flex items-start gap-2 text-slate-900">
                <MessageSquareText className="h-4 w-4 text-slate-900 shrink-0 mt-0.5" />
                <div className="text-[11px]">
                  <strong className="text-slate-700 block text-[10px] uppercase tracking-wider">
                    {sw ? 'Maoni ya Muuzaji' : 'Seller Comment'}
                  </strong>
                  <span>{latestOrder.sellerComment}</span>
                </div>
              </div>
            )}

            <div className="bg-white/75 border border-black/10 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="truncate font-medium text-slate-800">
                {latestOrder.items.map(it => `${it.quantity}× ${it.name}`).join(', ')}
              </span>
              <strong className="font-mono font-extrabold text-slate-900 tabular-nums shrink-0">
                TZS {Number(latestOrder.totalAmount || 0).toLocaleString()}
              </strong>
            </div>
          </div>
        )}

        {/* Added-to-cart visual confirmation toast */}
        {addedToast && (
          <div className="fixed top-4 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 border border-slate-700 animate-fade-in">
            <CheckCircle2 className="h-4 w-4 text-white shrink-0" />
            <span>{addedToast}</span>
          </div>
        )}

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
              className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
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

        {/* Product Cards Grid with Inline Stepper Selection */}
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
              const qtyInCart = getCartQty(item.id);
              const atStockCap = item.stockQty > 0 && qtyInCart >= item.stockQty;

              return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl p-4 flex flex-col justify-between transition-all ${
                      qtyInCart > 0
                        ? 'border-2 border-slate-900 shadow-sm'
                        : 'border border-slate-200'
                    }`}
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

                        {qtyInCart > 0 && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-bold shadow">
                            {qtyInCart} {sw ? 'Kwenye Kikapu' : 'Selected'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{item.category}</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            item.stockQty > 0 ? 'text-slate-700' : 'text-slate-500'
                          }`}
                        >
                          {item.stockQty > 0
                            ? `${sw ? 'Stoki:' : 'Stock:'} ${item.stockQty} ${item.unit || 'pcs'}`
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
                        <p className="text-[11px] text-slate-700 font-semibold font-mono tabular-nums">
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

                      {qtyInCart > 0 ? (
                        <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-300 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, -1)}
                            aria-label={sw ? 'Punguza kiasi' : 'Decrease quantity'}
                            className="h-7 w-7 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="font-mono font-extrabold text-xs min-w-[24px] text-center text-slate-900 tabular-nums">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            disabled={atStockCap}
                            onClick={() => addToCart(item)}
                            aria-label={sw ? 'Ongeza kiasi' : 'Increase quantity'}
                            className="h-7 w-7 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(item)}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-transform"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{sw ? 'Chagua' : 'Add'}</span>
                        </button>
                      )}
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

        {/* Sticky Bottom Checkout Bar whenever customer has selected items */}
        {cartCount > 0 && !showCartDrawer && !showMyOrdersDrawer && (
          <div className="fixed bottom-3 inset-x-3 z-40 max-w-xl mx-auto">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                setShowCartDrawer(true);
              }}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-2xl px-4 py-3.5 shadow-2xl border border-slate-700 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 text-left">
                <div className="h-9 w-9 rounded-xl bg-white text-slate-950 font-mono font-extrabold text-sm flex items-center justify-center">
                  {cartCount}
                </div>
                <div>
                  <span className="text-[11px] text-slate-300 block leading-tight">
                    {sw ? 'Bidhaa Zilizochaguliwa' : 'Selected Items'}
                  </span>
                  <strong className="font-mono text-sm font-extrabold tabular-nums">
                    TZS {cartSubtotal.toLocaleString()}
                  </strong>
                </div>
              </div>
              <span className="px-3.5 py-2 rounded-xl bg-white text-slate-950 font-extrabold text-xs inline-flex items-center gap-1">
                <span>{sw ? 'Thibitisha Oda' : 'Checkout'}</span>
                <ChevronRight className="h-4 w-4" />
              </span>
            </button>
          </div>
        )}

        {/* Customer Bag Drawer with Real Order Number Confirmation, Live Status, QR & PDF/Thermal */}
        {showCartDrawer && (
          <div className="fixed inset-0 bg-slate-950/60 z-50 flex justify-end">
            <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <ShoppingCart className="h-5 w-5 text-slate-900" />
                  <span>
                    {confirmedOrder
                      ? sw
                        ? 'Taarifa & Risiti ya Oda'
                        : 'Order Notification & Receipt'
                      : sw
                      ? 'Oda Yako'
                      : 'Your Order'}
                  </span>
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
                  {/* Live Order Notification & Status Card */}
                  {(() => {
                    const st = getOrderStatusMeta(confirmedOrder.status, sw);
                    return (
                      <div className={`p-4 rounded-2xl border space-y-2.5 ${st.bannerClasses}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-xs">
                            <Bell className="h-4 w-4" />
                            <span>{sw ? 'Taarifa ya Oda' : 'Order Notification'}</span>
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-md border text-[10px] font-bold ${st.badgeClasses}`}>
                            {st.label}
                          </span>
                        </div>

                        <p className="text-[11px] opacity-90 leading-relaxed">{st.description}</p>

                        <div className="bg-white border border-black/10 rounded-xl p-3 flex items-center justify-between gap-2">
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
                            {copiedOrderNo ? (
                              <Check className="h-3.5 w-3.5 text-slate-900" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedOrderNo ? (sw ? 'Imenakiliwa' : 'Copied') : sw ? 'Nakili' : 'Copy'}</span>
                          </button>
                        </div>

                        {unsyncedOrderIds[confirmedOrder.id] && (
                          <div className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 space-y-1.5 text-[11px] text-slate-950">
                            <p>
                              {sw
                                ? 'Mtandao ulikuwa hafifu; oda hii bado haijafika kwenye Cloud ya duka. Tuma kwa WhatsApp au bofya Jaribu Tena.'
                                : 'Weak network: order is saved locally and not yet synced to the shop cloud. Send via WhatsApp or tap Retry.'}
                            </p>
                            <button
                              type="button"
                              disabled={submittingOrder}
                              onClick={() => void handleRetrySyncUnsyncedOrder(confirmedOrder)}
                              className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[10px] cursor-pointer"
                            >
                              {sw ? 'Jaribu Kutuma Mtandaoni Tena' : 'Retry Cloud Sync'}
                            </button>
                          </div>
                        )}

                        <p className="text-[10px] opacity-80">
                          {sw
                            ? 'Hifadhi namba hii au pakua PDF/QR. Uki-scan QR ya duka tena kwenye simu nyingine, weka namba hii kuona hali ya oda yako.'
                            : 'Save this number or download your PDF/QR. If you scan the shop QR on another browser, enter this number to track your order.'}
                        </p>

                        {confirmedOrder.sellerComment && (
                          <div className="bg-white border border-slate-300 rounded-xl p-3 text-[11px] text-slate-900">
                            <strong className="text-slate-700 uppercase text-[10px] tracking-wider flex items-center gap-1 mb-0.5">
                              <MessageSquareText className="h-3.5 w-3.5" />
                              <span>{sw ? 'Maoni ya Muuzaji' : 'Seller Comment'}</span>
                            </strong>
                            <p>{confirmedOrder.sellerComment}</p>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Receipt Summary + Verification QR */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-[11px]">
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
                    {(confirmedOrder.paymentNetwork || confirmedOrder.paymentReference) && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">{sw ? 'Malipo / Muamala:' : 'Payment / Ref:'}</span>
                        <strong className="font-mono text-slate-900">
                          {[confirmedOrder.paymentNetwork, confirmedOrder.paymentReference].filter(Boolean).join(' · ')}
                        </strong>
                      </div>
                    )}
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

                    <div className="pt-2 border-t border-slate-200 flex items-center gap-3">
                      <div className="p-1.5 bg-white border border-slate-200 rounded-lg shrink-0">
                        <QRCodeSVG
                          value={buildOrderQrVerificationUrl(confirmedOrder)}
                          size={72}
                          level="M"
                          fgColor="#0f172a"
                          bgColor="#ffffff"
                        />
                      </div>
                      <div className="text-[10px] text-slate-600 leading-relaxed">
                        <strong className="text-slate-900 block">
                          {sw ? 'QR Code ya Risiti' : 'Receipt Verification QR'}
                        </strong>
                        {sw
                          ? 'Onyesha dukani au skani kuona hali ya oda wakati wowote.'
                          : 'Show at counter or scan to track live status anytime.'}
                      </div>
                    </div>
                  </div>

                  {/* PDF (A4) & Thermal Receipt Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={downloadingPdfId === confirmedOrder.id}
                      onClick={() => void handleDownloadOrderPdf(confirmedOrder)}
                      className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <FileText className="h-4 w-4 text-slate-300" />
                      <span>{downloadingPdfId === confirmedOrder.id ? '...' : sw ? 'Pakua PDF (A4)' : 'Download PDF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => printOrderThermalSlip(confirmedOrder, shopPrintMeta, sw, 80)}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="h-4 w-4" />
                      <span>{sw ? 'Chapisha Thermal' : 'Print Thermal'}</span>
                    </button>
                  </div>

                  {cleanWhatsappDigits && (
                    <a
                      href={buildOrderWhatsappUrl(confirmedOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2"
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
                    <span className="font-mono text-slate-900 tabular-nums">
                      TZS {cartSubtotal.toLocaleString()}
                    </span>
                  </div>

                  <form
                    onSubmit={e => void handleSubmitOrder(e)}
                    className="space-y-3 border-t border-slate-100 pt-3"
                  >
                    <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setFulfillmentMode('pickup')}
                        className={`py-1.5 rounded-lg cursor-pointer ${
                          fulfillmentMode === 'pickup'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {sw ? 'Chukulia Dukani' : 'Shop Pickup'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFulfillmentMode('delivery')}
                        className={`py-1.5 rounded-lg cursor-pointer ${
                          fulfillmentMode === 'delivery'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600'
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

                    {/* Merchant Lipa Namba + Payment Reference Section */}
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[11px] text-slate-950 flex items-center gap-1.5">
                          <Smartphone className="h-3.5 w-3.5 text-slate-900" />
                          <span>
                            {sw
                              ? 'Malipo ya Simu (Lipa Namba & Kumbukumbu)'
                              : 'Mobile Money (Lipa Namba & Reference)'}
                          </span>
                        </span>
                      </div>

                      {catalog.lipaNamba && (
                        <div className="bg-white border border-slate-300 rounded-xl p-2.5 flex items-center gap-3">
                          <div className="p-1 bg-white border border-slate-200 rounded-lg shrink-0">
                            <QRCodeSVG
                              value={`LIPA NAMBA: ${catalog.lipaNamba}\nMTANDAO: ${catalog.lipaNetwork || 'M-Pesa'}\nJINA: ${catalog.lipaAccountName || catalog.shopName}\nKIASI: TZS ${cartSubtotal.toLocaleString()}`}
                              size={58}
                              level="M"
                              fgColor="#0f172a"
                              bgColor="#ffffff"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-[10px] font-bold uppercase text-slate-700">
                              {catalog.lipaNetwork || 'Lipa Namba'}
                            </div>
                            <div className="flex items-center gap-2">
                              <strong className="font-mono text-sm font-black text-slate-900 tabular-nums">
                                {catalog.lipaNamba}
                              </strong>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(catalog.lipaNamba || '');
                                  setCopiedLipa(true);
                                  setTimeout(() => setCopiedLipa(false), 1800);
                                }}
                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-[10px] font-bold cursor-pointer"
                              >
                                {copiedLipa ? (sw ? 'Imenakiliwa' : 'Copied') : sw ? 'Nakili' : 'Copy'}
                              </button>
                            </div>
                            <div className="text-[10px] text-slate-600 truncate">
                              {catalog.lipaAccountName || catalog.shopName}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-700 block mb-1">
                            {sw ? 'Njia ya Kulipia' : 'Payment Method'}
                          </label>
                          <select
                            value={paymentNetwork}
                            onChange={e => setPaymentNetwork(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-900"
                          >
                            <option value="">
                              {sw ? 'Lipa Wakati wa Kupokea / Cash' : 'Pay on Pickup / Delivery'}
                            </option>
                            <option value="M-Pesa">M-Pesa</option>
                            <option value="TigoPesa / Mixx by Yas">TigoPesa / Mixx by Yas</option>
                            <option value="Airtel Money">Airtel Money</option>
                            <option value="Halopesa">Halopesa</option>
                            <option value="Bank / AzamPesa">Bank / NMB / CRDB / AzamPesa</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-700 block mb-1">
                            {sw ? 'Namba ya Muamala (Transaction ID)' : 'Transaction ID (Optional)'}
                          </label>
                          <input
                            type="text"
                            value={paymentReference}
                            onChange={e => setPaymentReference(e.target.value)}
                            placeholder={sw ? 'Mf. BH94K20X1P' : 'e.g. BH94K20X1P'}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono uppercase text-slate-900"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">
                        {sw ? 'Maelezo ya Ziada (Hiari)' : 'Order Note (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={orderNote}
                        onChange={e => setOrderNote(e.target.value)}
                        placeholder={
                          sw ? 'Mf. Rangi au muda wa kuchukua' : 'e.g. Color preference or pickup time'
                        }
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
                          ? 'Thibitisha & Tuma Oda'
                          : 'Confirm & Place Order'}
                      </span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer's Saved Orders History & Live Notifications Drawer */}
      {showMyOrdersDrawer && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-5 flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-slate-900" />
                <span>{sw ? 'Taarifa & Oda Zangu' : 'My Orders & Notifications'}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowMyOrdersDrawer(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Lookup any previous order by #ORD-... inside Oda Zangu drawer */}
            <form
              onSubmit={e => void handleLookupOrderByNumber(e)}
              className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
            >
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
                {sw ? 'Rejesha Oda Kwa Namba (#ORD-...)' : 'Recover Order by Number (#ORD-...)'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={orderLookupInput}
                  onChange={e => {
                    setOrderLookupInput(e.target.value);
                    if (orderLookupError) setOrderLookupError('');
                  }}
                  placeholder="ORD-20261211-1234"
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900"
                />
                <button
                  type="submit"
                  disabled={orderLookupLoading || !orderLookupInput.trim()}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
                >
                  {orderLookupLoading ? '...' : sw ? 'Tafuta' : 'Find'}
                </button>
              </div>
              {orderLookupError && (
                <p className="text-[11px] text-slate-900 font-semibold">{orderLookupError}</p>
              )}
            </form>

            {savedOrders.length === 0 ? (
              <div className="py-10 text-center text-slate-500 space-y-2">
                <p>
                  {sw
                    ? 'Oda zako za nyuma hazipo kwenye kumbukumbu ya kivinjari hiki bado.'
                    : 'No saved orders found in this browser session yet.'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {sw
                    ? 'Kama ulitumia QR Scanner tofauti au simu nyingine, andika namba yako ya oda (#ORD-...) hapo juu kuona taarifa zake papo hapo.'
                    : 'If you opened the QR code in another scanner app or browser, enter your #ORD-... number above to pull it instantly.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {savedOrders.map(ord => {
                  const st = getOrderStatusMeta(ord.status, sw);
                  return (
                    <div
                      key={ord.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="font-mono text-xs font-extrabold text-slate-900">
                          #{ord.orderNumber}
                        </strong>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${st.badgeClasses}`}>
                          {st.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {new Date(ord.createdAtClient).toLocaleString()} · {st.description}
                      </p>
                      {(ord.paymentNetwork || ord.paymentReference) && (
                        <div className="text-[10.5px] font-mono font-bold text-slate-900 bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1 inline-block">
                          {[ord.paymentNetwork, ord.paymentReference ? `Ref: ${ord.paymentReference}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}

                      {ord.sellerComment && (
                        <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-300 text-[11px] text-slate-900">
                          <strong className="text-slate-800 block text-[10px] uppercase tracking-wider">
                            {sw ? 'Maoni ya Muuzaji' : 'Seller Comment'}
                          </strong>
                          <span>{ord.sellerComment}</span>
                        </div>
                      )}

                      <div className="text-[11px] text-slate-700 space-y-0.5 bg-white border border-slate-200 rounded-lg p-2.5">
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

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <strong className="font-mono text-xs text-slate-900 tabular-nums">
                          {sw ? 'Jumla:' : 'Total:'} TZS {ord.totalAmount.toLocaleString()}
                        </strong>
                        <div className="p-1 bg-white border border-slate-200 rounded">
                          <QRCodeSVG
                            value={buildOrderQrVerificationUrl(ord)}
                            size={44}
                            level="L"
                            fgColor="#0f172a"
                            bgColor="#ffffff"
                          />
                        </div>
                      </div>

                      <div className="border-t border-slate-200 pt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={downloadingPdfId === ord.id}
                          onClick={() => void handleDownloadOrderPdf(ord)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <FileText className="h-3 w-3 text-slate-300" />
                          <span>{downloadingPdfId === ord.id ? '...' : 'PDF (A4)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => printOrderThermalSlip(ord, shopPrintMeta, sw, 80)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Thermal</span>
                        </button>
                        {cleanWhatsappDigits && (
                          <a
                            href={buildOrderWhatsappUrl(ord)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold inline-flex items-center gap-1"
                          >
                            <Send className="h-3 w-3" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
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
