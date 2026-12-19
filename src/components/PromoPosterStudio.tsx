/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * DUKA OS: Pro Sector Marketing & Poster Studio (Private Owner / Promoter Kit)
 * Uses 100% Real DUKA OS System Screenshots (Zero AI Images, Zero Dash Dividers)
 * Includes Sector Posters (Pharmacy, Supermarket, Hardware), Package Cards & Live Demo QR (?demo=1)
 * Powered by DEV TEK INNOVATION
 */

import React, { useState, useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Download,
  Copy,
  Check,
  Sparkles,
  Share2,
  QrCode,
  Phone,
  Globe,
  Tag,
  Megaphone,
  LayoutGrid,
  CheckCircle2,
  ShoppingCart,
  WifiOff,
  Image as ImageIcon,
  MessageSquareText,
  ArrowLeft,
  Monitor,
  Smartphone,
  ExternalLink,
  Pill,
  Wrench,
  Store
} from 'lucide-react';
import { LanguageCode } from '../types';
import { DEV_TEK_WHATSAPP_NUMBER, DEV_TEK_EMAIL } from '../utils/licenseManager';

import dashboardPcShot from '../assets/screenshots/dashboard_pc.png';
import posPcShot from '../assets/screenshots/pos_pc.png';
import inventoryPcShot from '../assets/screenshots/inventory_pc.png';
import packagesPcShot from '../assets/screenshots/packages_pc.png';
import dashboardMobileShot from '../assets/screenshots/dashboard_mobile.png';
import onlineStorefrontShot from '../assets/screenshots/online_storefront_pc.png';
import posOrdersShot from '../assets/screenshots/pos_orders_pc.png';
import crmDebtShot from '../assets/screenshots/crm_debt_pc.png';

interface PromoPosterStudioProps {
  language: LanguageCode;
  onExit?: () => void;
}

type PosterAspect = '4:5' | '9:16' | '16:9';
type PosterLang = 'SW' | 'EN';
type SectorKey = 'GENERAL' | 'PHARMACY' | 'SUPERMARKET' | 'HARDWARE';

interface PackageTierCard {
  name: string;
  price: string;
  summary: string;
  featured?: boolean;
}

interface ProPosterTemplate {
  id: string;
  lang: PosterLang;
  sector: SectorKey;
  sectorLabel: string;
  aspect: PosterAspect;
  platformBadge: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  theme: 'emerald-navy' | 'royal-gold' | 'cyan-indigo' | 'slate-teal';
  primaryScreenshot: string;
  primaryShotLabel: string;
  secondaryScreenshot: string;
  secondaryShotLabel: string;
  flowSteps: { step: string; label: string; desc: string }[];
  bullets: string[];
  targetAudience: string;
  ctaLabel: string;
}

interface RealScreenshotAsset {
  id: string;
  lang: PosterLang;
  screenBadge: string;
  title: string;
  subtitle: string;
  imageSrc: string;
  recommendedFor: string;
}

interface SocialCaption {
  id: string;
  lang: PosterLang;
  platform: string;
  title: string;
  buildBody: (phone: string, link: string, offer: string) => string;
}

function getPackageComparison(lang: PosterLang): PackageTierCard[] {
  if (lang === 'SW') {
    return [
      {
        name: 'Starter',
        price: 'TZS 45,000 / mwezi',
        summary: 'Tawi 1 · Bidhaa 250 · POS & Risiti za Thermal · Offline PWA'
      },
      {
        name: 'Professional',
        price: 'TZS 95,000 / mwezi',
        summary: 'Matawi 3 · Bidhaa 2,500 · CRM Madeni WhatsApp · Ankara & Leja',
        featured: true
      },
      {
        name: 'Enterprise',
        price: 'TZS 180,000 / mwezi',
        summary: 'Matawi Bila Kikomo · Duka la QR & Lipa Namba · Oda Hadi POS'
      }
    ];
  }
  return [
    {
      name: 'Starter',
      price: 'TZS 45,000 / month',
      summary: '1 Branch · 250 SKUs · POS & Thermal Receipts · Offline PWA'
    },
    {
      name: 'Professional',
      price: 'TZS 95,000 / month',
      summary: '3 Branches · 2,500 SKUs · WhatsApp Debt CRM · Invoices & Ledger',
      featured: true
    },
    {
      name: 'Enterprise',
      price: 'TZS 180,000 / month',
      summary: 'Unlimited Branches · QR Storefront & Lipa Namba · Order to POS'
    }
  ];
}

const PRO_TEMPLATES: ProPosterTemplate[] = [
  {
    id: 'sw-sector-pharmacy',
    lang: 'SW',
    sector: 'PHARMACY',
    sectorLabel: 'Duka la Dawa / Pharmacy',
    aspect: '4:5',
    platformBadge: 'Sector Poster · Pharmacy (4:5)',
    eyebrow: 'DUKA OS PHARMACY EDITION | BATCH & EXPIRY + ODA ZA QR',
    title: 'MFUMO BORA WA DUKA LA DAWA: BATCH, EXPIRY, POS NA ODA ZA MTANDAONI',
    subtitle: 'Zuia Hasara ya Dawa Kuisha Muda, Pokea Oda za Wateja na Kumbukumbu za Lipa Namba Moja kwa Moja Ndani ya POS',
    theme: 'emerald-navy',
    primaryScreenshot: inventoryPcShot,
    primaryShotLabel: 'Stoki ya Dawa, Batch & Tahadhari za Expiry',
    secondaryScreenshot: onlineStorefrontShot,
    secondaryShotLabel: 'Duka la QR & Lipa Namba',
    flowSteps: [
      {
        step: '01',
        label: 'Batch & Tarehe za Mwisho',
        desc: 'Kila dawa ina Batch na Expiry Date yake; mfumo unatoa tahadhari kabla hazijapoteza muda.'
      },
      {
        step: '02',
        label: 'Duka la QR & Lipa Namba',
        desc: 'Wateja wanaagiza mtandaoni, wanalipa kwa Lipa Namba yako na kuweka Transaction ID (M-Pesa/TigoPesa).'
      },
      {
        step: '03',
        label: 'Thibitisha & Uza POS',
        desc: 'Oda zinafika POS moja kwa moja. Bonyeza "Ingiza POS Lipia" kutoa risiti na kupunguza stoki.'
      }
    ],
    bullets: [
      'Tahadhari za mapema za dawa zinazokaribia ku-expire na bidhaa zilizopungua ghalani',
      'Bei ya Rejareja kwa mgonjwa na Bei ya Jumla kwa kliniki au vituo vya afya',
      'Duka la QR Mtandaoni lenye Lipa Namba QR & sehemu ya mteja kuweka Kumbukumbu ya Muamala',
      'Kudai madeni ya kliniki/wateja kupitia WhatsApp kwa kubofya mara moja pamoja na namba za ankara',
      'Inafanya kazi Offline (bila intaneti) na Sync mubashara ya wingu + PIN za wauzaji wa zamu'
    ],
    targetAudience: 'Maalum Kwa: Maduka ya Dawa (Pharmacy) | Duka la Dawa Muhimu (ADDO) | Bohari za Vifaa Tiba',
    ctaLabel: 'Scan QR Kujaribu Live Demo Sasa'
  },
  {
    id: 'sw-sector-supermarket',
    lang: 'SW',
    sector: 'SUPERMARKET',
    sectorLabel: 'Supermarket & Minimarket',
    aspect: '4:5',
    platformBadge: 'Sector Poster · Supermarket (4:5)',
    eyebrow: 'DUKA OS SUPERMARKET EDITION | BARCODE, THERMAL & ODA ZA WATEJA',
    title: 'UZA KWA KASI YA BARCODE, TOA RISITI ZA THERMAL NA POKEA ODA ZA QR NDANI YA POS',
    subtitle: 'Keshia ya Haraka, Kichapishi cha Risiti 80mm/58mm, Lipa Namba QR na Kifurushi Nafuu Bila Makato ya Kamisheni',
    theme: 'cyan-indigo',
    primaryScreenshot: posOrdersShot,
    primaryShotLabel: 'Oda za Wateja & Malipo ya Lipa Namba Ndani ya POS',
    secondaryScreenshot: posPcShot,
    secondaryShotLabel: 'Keshia ya Barcode & Thermal',
    flowSteps: [
      {
        step: '01',
        label: 'Scan Barcode kwa Kasi',
        desc: 'Tumia Scanner ya USB au kamera ya simu/tablet kuuza bidhaa nyingi ndani ya sekunde chache.'
      },
      {
        step: '02',
        label: 'Risiti za Thermal 80mm',
        desc: 'Chapisha risiti halali za Bluetooth/USB zenye jina la duka, Lipa Namba yako na QR ya uhakiki.'
      },
      {
        step: '03',
        label: 'Oda za QR Hadi POS',
        desc: 'Wateja wanaagiza wakiwa nyumbani au dukani, keshia anaconfirm na kumalizia malipo POS.'
      }
    ],
    bullets: [
      'Malipo ya Cash, M-Pesa, TigoPesa, Airtel Money, Kadi na Gawio la Malipo (Split Tender)',
      'Uhakiki wa Namba ya Muamala (Transaction ID) iliyowekwa na mteja moja kwa moja kwenye kadi ya oda',
      'Funga Siku (Z-Report) kuhesabu droo ya keshia na kuzuia upotevu wa fedha zamu ikibadilika',
      'Simamia matawi mengi (Sinza, Kariakoo, Arusha) kwenye dashibodi moja kwa wakati halisi',
      'Majaribio ya Bure Siku 7 + Demo ya papo hapo ukiscan QR Code hapo chini'
    ],
    targetAudience: 'Maalum Kwa: Supermarkets | Minimarkets | Maduka ya Vinywaji | Groceries | Vyakula & Vipodozi',
    ctaLabel: 'Scan QR Upate Demo ya Supermarket'
  },
  {
    id: 'sw-sector-hardware',
    lang: 'SW',
    sector: 'HARDWARE',
    sectorLabel: 'Hardware & Jumla',
    aspect: '4:5',
    platformBadge: 'Sector Poster · Hardware & Jumla (4:5)',
    eyebrow: 'DUKA OS HARDWARE & JUMLA | BEI ZA JUMLA/REJAREJA & MADENI WHATSAPP',
    title: 'SIMAMIA HARDWARE NA BIASHARA YA JUMLA: BEI ZA MADAWAJA, UHAMISHO NA MADENI YA WHATSAPP',
    subtitle: 'Tenga Bei ya Rejareja na Jumla, Hamisha Mzigo Kati ya Stoo na Dai Madeni kwa Bonyeza Moja WhatsApp',
    theme: 'royal-gold',
    primaryScreenshot: crmDebtShot,
    primaryShotLabel: 'Jedwali la Kudai Madeni WhatsApp kwa Kubofya Mara 1',
    secondaryScreenshot: onlineStorefrontShot,
    secondaryShotLabel: 'Katalogi ya Bei & Lipa Namba',
    flowSteps: [
      {
        step: '01',
        label: 'Bei ya Jumla & Rejareja',
        desc: 'Badilisha kaunta ya POS au katalogi kati ya mteja wa rejareja na mteja wa jumla papo hapo.'
      },
      {
        step: '02',
        label: 'Dai Madeni WhatsApp (CRM)',
        desc: 'Bonyeza kitufe kimoja kumtumia mdaiwa ujumbe wenye jina, namba za ankara, deni kamili na Lipa Namba.'
      },
      {
        step: '03',
        label: 'Uhamisho wa Matawi & Ankara',
        desc: 'Hamisha mzigo kutoka Bohari kuu kwenda matawini na tuma Proforma/Ankara PDF kwa wakandarasi.'
      }
    ],
    bullets: [
      'Hesabu ya faida halisi ya siku, mwezi na thamani ya stoki yote iliyoko stoo',
      'Ujumbe wa kudai madeni unaoundwa kiotomatiki ukiwa na namba ya ankara (#INV) na salio kamili',
      'Katalogi ya QR Mtandaoni kwa wakandarasi kuona stoki ya saruji, nondo, rangi na mabomba kabla ya kuagiza',
      'Leja kamili ya matumizi, manunuzi (Purchase Orders), wazabuni na kumbukumbu za wafanyakazi',
      'Inafanya kazi hata bila intaneti stoo au dukani, na kufanya Cloud Sync mtandao ukirudi'
    ],
    targetAudience: 'Maalum Kwa: Hardware Stores | Vifaa vya Ujenzi | Maduka ya Jumla | Vipuri (Spare Parts) | Elektroniki',
    ctaLabel: 'Anza Majaribio ya Bure Siku 7 Leo'
  },
  {
    id: 'sw-qr-order-to-pos',
    lang: 'SW',
    sector: 'GENERAL',
    sectorLabel: 'Duka la QR & Oda Hadi POS',
    aspect: '4:5',
    platformBadge: 'QR Store + Lipa Namba (4:5)',
    eyebrow: 'DUKA LA QR MTANDAONI & LIPA NAMBA | MOJA KWA MOJA KWENYE POS',
    title: 'MTEJA ANASCAN QR, ANALIPA KWA LIPA NAMBA NA WEWE UNAPOKEA ODA NDANI YA POS',
    subtitle: 'Hakuna Kamisheni. Picha Halisi za Katalogi ya Duka Lako Mtandaoni + Oda za Wateja na Kumbukumbu ya M-Pesa/TigoPesa',
    theme: 'slate-teal',
    primaryScreenshot: onlineStorefrontShot,
    primaryShotLabel: 'Duka la QR Mtandaoni & Lipa Namba',
    secondaryScreenshot: posOrdersShot,
    secondaryShotLabel: 'Oda & Namba ya Muamala Ndani ya POS',
    flowSteps: [
      {
        step: '01',
        label: 'Mteja Anascan Poster ya QR',
        desc: 'Anaona picha za bidhaa, bei za sasa, stoki ya tawi na QR/Namba ya Lipa Namba dukani kwako.'
      },
      {
        step: '02',
        label: 'Anaweka Transaction ID',
        desc: 'Anachagua M-Pesa, TigoPesa au Airtel Money, anaingiza Kumbukumbu ya Muamala na kupata #ORD.'
      },
      {
        step: '03',
        label: 'Thibitisha & Malizia POS',
        desc: 'Oda inaingia kwenye POS ikiwa na Transaction ID; unathibitisha, kutoa risiti na kupunguza stoki.'
      }
    ],
    bullets: [
      'Kila tawi lina QR Poster ya A4 yenye Lipa Namba na katalogi yake ya mtandaoni',
      'Mteja akiscan mara ya pili anakuta historia ya oda zake (#ORD) na maoni ya muuzaji',
      'Inapunguza ucheleweshaji wa kaunta na kuzuia makosa ya kuandika upya bidhaa za mteja',
      'Inafanya kazi vizuri kwenye Simu, Tablet na Kompyuta bila kulazimisha mteja kudownload app'
    ],
    targetAudience: 'Inafaa Kwa Biashara Zote Zinazopokea Oda za WhatsApp, Simu na Wateja wa Duka la Mtandaoni',
    ctaLabel: 'Scan QR Kujaribu Duka la Demo Sasa'
  },
  {
    id: 'sw-vifurushi-status',
    lang: 'SW',
    sector: 'GENERAL',
    sectorLabel: 'WhatsApp Status / TikTok (9:16)',
    aspect: '9:16',
    platformBadge: 'WhatsApp Status / Reels (9:16)',
    eyebrow: 'DUKA OS MOBILE, TABLET & DESKTOP SUITE',
    title: 'BADILISHA DAFTARI KWA DUKA OS: POS, LIPA NAMBA QR, MADENI WHATSAPP & STOKI',
    subtitle: 'Vifurushi Nafuu Kuanzia TZS 45,000 kwa Mwezi. Pata Majaribio ya Bure Siku 7 Leo',
    theme: 'emerald-navy',
    primaryScreenshot: posOrdersShot,
    primaryShotLabel: 'Oda za Wateja Ndani ya POS',
    secondaryScreenshot: dashboardMobileShot,
    secondaryShotLabel: 'Simu ya Mkononi',
    flowSteps: [
      {
        step: '01',
        label: 'Duka la Dawa (Pharmacy)',
        desc: 'Fuatilia Batch, tarehe za mwisho (Expiry Alerts), stoki na mauzo ya dawa kwa usahihi.'
      },
      {
        step: '02',
        label: 'Supermarket & Minimarket',
        desc: 'Barcode scanner, risiti za Thermal 80mm, Lipa Namba QR & keshia yenye PIN.'
      },
      {
        step: '03',
        label: 'Hardware & Jumla',
        desc: 'Bei za jumla na rejareja, uhamisho wa matawi & dai madeni kwa bonyeza 1 WhatsApp.'
      }
    ],
    bullets: [
      'Mteja akiscan QR ya tangazo anaingia kwenye Live Demo ya mfumo papo hapo bila usumbufu',
      'Kumbukumbu ya malipo ya M-Pesa, TigoPesa & Airtel Money inaingia moja kwa moja na oda (#ORD)',
      'Offline PWA: Uza hata bila intaneti kisha mfumo unasawazisha mtandao ukirudi',
      'Risiti halali zenye QR ya uhakiki, Z-Report ya kufunga siku na Backup ya Cloud + JSON'
    ],
    targetAudience: 'Supermarket | Pharmacy | Hardware | Jumla | Boutique | Vinywaji | Elektroniki',
    ctaLabel: 'Tucheki WhatsApp Kwa Demo & Usajili'
  },
  {
    id: 'en-sector-pharmacy',
    lang: 'EN',
    sector: 'PHARMACY',
    sectorLabel: 'Pharmacy & Medical Stores',
    aspect: '4:5',
    platformBadge: 'Sector Poster · Pharmacy (4:5)',
    eyebrow: 'DUKA OS PHARMACY SUITE | BATCH, EXPIRY & QR ONLINE ORDERS',
    title: 'SMART PHARMACY ERP: TRACK BATCH & EXPIRY, PREVENT LOSS & ACCEPT QR ORDERS',
    subtitle: 'Monitor Expiring Stock Early, Sell Faster at the Counter & Accept Lipa Namba Mobile Money References Inside POS',
    theme: 'emerald-navy',
    primaryScreenshot: inventoryPcShot,
    primaryShotLabel: 'Batch Numbers & Expiry Alerts View',
    secondaryScreenshot: onlineStorefrontShot,
    secondaryShotLabel: 'Online QR Storefront',
    flowSteps: [
      {
        step: '01',
        label: 'Batch & Expiry Shield',
        desc: 'Track every batch number and expiry window so slow stock is cleared well before loss.'
      },
      {
        step: '02',
        label: 'QR Ordering + Lipa Namba',
        desc: 'Patients and clinics scan QR to order, pay via Till and attach their Transaction ID.'
      },
      {
        step: '03',
        label: '1-Click POS Checkout',
        desc: 'Orders arrive directly inside POS for verification, Thermal/PDF receipts and stock update.'
      }
    ],
    bullets: [
      'Retail & wholesale pricing tiers for walk-in patients, clinics and partner chemists',
      'Real-time low-stock thresholds, supplier Purchase Orders and audit-ready stock logs',
      '1-click WhatsApp credit reminders to overdue clinic accounts with invoice numbers & Till details',
      'Offline-ready PWA engine + staff shift PIN security & instant cloud backup sync'
    ],
    targetAudience: 'Built For: Retail Pharmacies | Community Drug Shops | Wholesale Medical Suppliers',
    ctaLabel: 'Scan QR To Launch Instant Live Demo'
  },
  {
    id: 'en-sector-supermarket',
    lang: 'EN',
    sector: 'SUPERMARKET',
    sectorLabel: 'Supermarket & Minimarket',
    aspect: '4:5',
    platformBadge: 'Sector Poster · Supermarket (4:5)',
    eyebrow: 'DUKA OS SUPERMARKET SUITE | BARCODE POS, THERMAL RECEIPTS & QR COMMERCE',
    title: 'HIGH-SPEED BARCODE POS, 80MM THERMAL RECEIPTS & LIVE QR ORDERS TO COUNTER',
    subtitle: 'Connect Walk-In Checkout, Lipa Namba Mobile Money & Multi-Branch Stock Control Under One Roof',
    theme: 'cyan-indigo',
    primaryScreenshot: posOrdersShot,
    primaryShotLabel: 'Customer Orders & Payment Ref Inside POS',
    secondaryScreenshot: posPcShot,
    secondaryShotLabel: 'POS & Receipt Terminal',
    flowSteps: [
      {
        step: '01',
        label: 'Rapid Barcode Checkout',
        desc: 'USB & camera barcode scanning with hold-cart and split Cash/Mobile/Card tenders.'
      },
      {
        step: '02',
        label: 'Lipa Namba & Transaction ID',
        desc: 'Customers view your Till QR online and submit their M-Pesa / TigoPesa confirmation code.'
      },
      {
        step: '03',
        label: 'Thermal Receipts & Z-Report',
        desc: 'Print verified 80mm/58mm slips via Bluetooth/USB and reconcile cash at shift close.'
      }
    ],
    bullets: [
      'Zero re-typing: Load confirmed QR orders straight into POS cart for fast payment completion',
      'Multi-branch live dashboard tracking sales revenue, margin and reorder alerts across locations',
      'Instant 1-click WhatsApp business summary for shop owners every evening',
      'Includes 7-Day Free Trial and interactive sample-data Live Demo via QR code below'
    ],
    targetAudience: 'Built For: Supermarkets | Minimarkets | Liquor Stores | Groceries | Cosmetics & Retail',
    ctaLabel: 'Scan QR For Instant Interactive Demo'
  },
  {
    id: 'en-sector-hardware',
    lang: 'EN',
    sector: 'HARDWARE',
    sectorLabel: 'Hardware & Wholesale',
    aspect: '4:5',
    platformBadge: 'Sector Poster · Hardware & Wholesale (4:5)',
    eyebrow: 'DUKA OS HARDWARE & WHOLESALE | TIERED PRICING & WHATSAPP DEBT COLLECTION',
    title: 'RUN HARDWARE & WHOLESALE TRADE: TIERED PRICING, BRANCH TRANSFERS & DEBT COLLECTION',
    subtitle: 'Switch Retail/Wholesale Prices Instantly, Transfer Warehouse Stock & Collect Credit Balances With 1-Click WhatsApp',
    theme: 'royal-gold',
    primaryScreenshot: crmDebtShot,
    primaryShotLabel: '1-Click WhatsApp Debt Collection Table',
    secondaryScreenshot: dashboardPcShot,
    secondaryShotLabel: 'Executive Profit Dashboard',
    flowSteps: [
      {
        step: '01',
        label: 'Wholesale & Retail Tiers',
        desc: 'Handle contractor bulk discounts and single walk-in hardware sales on one register.'
      },
      {
        step: '02',
        label: '1-Click WhatsApp Reminders',
        desc: 'Send official balance reminders showing invoice numbers, debt total and your Lipa Namba.'
      },
      {
        step: '03',
        label: 'Transfers & Proforma Quotes',
        desc: 'Move stock between depots cleanly and issue branded A4 PDF quotations & invoices.'
      }
    ],
    bullets: [
      'Track capital valuation, gross margin, supplier bills and double-entry expenses accurately',
      'Public QR catalog with live depot stock and Lipa Namba QR instructions for contractors',
      'Dedicated CRM debtor ledger filter so zero overdue credit invoices slip through the cracks',
      'Works reliably offline in warehouses and syncs live whenever internet connection returns'
    ],
    targetAudience: 'Built For: Hardware & Building Supplies | Wholesale Depots | Auto Spare Parts | Electronics',
    ctaLabel: 'Start 7-Day Free Trial Today'
  },
  {
    id: 'en-widescreen-showcase',
    lang: 'EN',
    sector: 'GENERAL',
    sectorLabel: 'Widescreen Showcase (16:9)',
    aspect: '16:9',
    platformBadge: 'LinkedIn / Facebook / Web Banner (16:9)',
    eyebrow: 'POWERED BY DEV TEK INNOVATION | DUKA OS ENTERPRISE',
    title: 'POS, QR STOREFRONT, LIPA NAMBA & CRM DEBT COLLECTION IN ONE PLATFORM',
    subtitle: 'Sector-Ready for Pharmacies, Supermarkets & Hardware Stores. Try Live Demo Instantly Via QR',
    theme: 'slate-teal',
    primaryScreenshot: onlineStorefrontShot,
    primaryShotLabel: 'QR Online Storefront & Lipa Namba',
    secondaryScreenshot: posOrdersShot,
    secondaryShotLabel: 'Customer Orders Inside POS',
    flowSteps: [
      {
        step: '01',
        label: 'POS + Barcode + Thermal',
        desc: 'Sell offline or online with multi-tender checkout, Z-Reports and QR-verified slips.'
      },
      {
        step: '02',
        label: 'QR Store + Mobile Money Ref',
        desc: 'Shoppers pay to Lipa Namba, submit Transaction ID and cashiers load orders into POS.'
      },
      {
        step: '03',
        label: 'WhatsApp Debt Collection',
        desc: 'Send instant invoice balance reminders with Lipa Namba in 1 click from CRM.'
      }
    ],
    bullets: [
      'Starter (TZS 45,000/mo) | Professional (TZS 95,000/mo) | Enterprise (TZS 180,000/mo)',
      'Dedicated Modules for Pharmacy (Batch/Expiry), Supermarket (Thermal/Barcode) & Hardware (Wholesale)',
      '7-Day Free Trial & Zero Commission Fees on Online QR Storefront Orders'
    ],
    targetAudience: 'All-In-One Commerce Operating System for Growing Retail & Wholesale Businesses',
    ctaLabel: 'Scan QR For Instant Live Demo'
  }
];

const REAL_SYSTEM_SCREENSHOTS: RealScreenshotAsset[] = [
  {
    id: 'shot-online-storefront',
    lang: 'SW',
    screenBadge: 'Duka la QR Mtandaoni',
    title: 'Duka la QR Mtandaoni & Lipa Namba (Live Preview)',
    subtitle: 'Inaonyesha katalogi ya tawi, Lipa Namba (M-Pesa), bei za rejareja na jumla, na ufuatiliaji wa #ORD.',
    imageSrc: onlineStorefrontShot,
    recommendedFor: 'Post ya kuonyesha wateja jinsi duka lako la QR linavyofanya kazi'
  },
  {
    id: 'shot-pos-orders',
    lang: 'SW',
    screenBadge: 'Oda Ndani ya POS',
    title: 'Oda za Wateja & Kumbukumbu ya Muamala Ndani ya POS',
    subtitle: 'Inaonyesha #ORD, M-Pesa / TigoPesa Ref, Thibitisha & Ingiza POS Fanya Malipo kwa kubofya moja.',
    imageSrc: posOrdersShot,
    recommendedFor: 'Post ya kuonyesha uhusiano wa moja kwa moja kati ya QR na keshia'
  },
  {
    id: 'shot-crm-debt',
    lang: 'SW',
    screenBadge: 'CRM Kudai Madeni',
    title: 'Jedwali la Kudai Madeni WhatsApp kwa Kubofya Mara 1',
    subtitle: 'Onyesha jumla ya madeni, namba za ankara zisizolipwa na kitufe cha Dai WhatsApp chenye Lipa Namba.',
    imageSrc: crmDebtShot,
    recommendedFor: 'Wafanyabiashara wa jumla, hardware na maduka yanayokopesha'
  },
  {
    id: 'shot-inventory-pc',
    lang: 'EN',
    screenBadge: 'Inventory & Batch Screen',
    title: 'Stock Valuation, Batch Numbers & Expiry Alerts',
    subtitle: 'Tracks capital value, retail value, batch numbers, expiry alerts, QR labels & branch transfers.',
    imageSrc: inventoryPcShot,
    recommendedFor: 'Pharmacies, Supermarkets & Wholesale stores'
  },
  {
    id: 'shot-pos-pc',
    lang: 'SW',
    screenBadge: 'POS Checkout Screen',
    title: 'Kaunta ya Mauzo (POS), Barcode & Risiti za Thermal',
    subtitle: 'Bei za Rejareja & Jumla, Kamera Scanner, M-Pesa/TigoPesa/Visa/Cash & Z-Report.',
    imageSrc: posPcShot,
    recommendedFor: 'Post ya kuonyesha kasi ya uuzaji dukani'
  },
  {
    id: 'shot-dashboard-pc',
    lang: 'SW',
    screenBadge: 'Desktop & Tablet View',
    title: 'Dashibodi Kuu ya Biashara (Live KPIs & Chati)',
    subtitle: 'Inaonyesha mapato halisi, wateja, ankara zinazosubiri, tahadhari za stoki na mwenendo wa siku 5.',
    imageSrc: dashboardPcShot,
    recommendedFor: 'Post ya kwanza kuonyesha uzuri na taaluma ya mfumo'
  },
  {
    id: 'shot-packages-pc',
    lang: 'SW',
    screenBadge: 'Packages & Pricing',
    title: 'Vifurushi vya DUKA OS (Starter, Pro & Enterprise)',
    subtitle: 'Onyesha bei rasmi za wazi (TZS 45,000 / 95,000 / 180,000) na Majaribio ya Bure Siku 7.',
    imageSrc: packagesPcShot,
    recommendedFor: 'Post ya bei na kufunga mauzo kwa wateja wapya'
  },
  {
    id: 'shot-dashboard-mobile',
    lang: 'SW',
    screenBadge: 'Mobile App View',
    title: 'Simamia Duka Kwenye Simu (Mobile & Offline PWA)',
    subtitle: 'Muonekano safi wa simu wenye tahadhari za Cloud Backup, Offline Backup na muhtasari wa mauzo.',
    imageSrc: dashboardMobileShot,
    recommendedFor: 'WhatsApp Status kuonyesha inafanya kazi kwenye simu'
  }
];

const SOCIAL_CAPTIONS: SocialCaption[] = [
  {
    id: 'cap-sw-pharmacy',
    lang: 'SW',
    platform: 'Duka la Dawa / Pharmacy (Kiswahili)',
    title: 'Tangazo Maalum la Maduka ya Dawa (Batch, Expiry & QR)',
    buildBody: (phone, link, offer) =>
      `DUKA LAKO LA DAWA LINAENDELEA KUPOTEZA FAIDA KWA DAWA KU-EXPIRE AU STOKI KUPOTEA?\n\n` +
      `Tumia DUKA OS Pharmacy Edition:\n` +
      `1. Kila dawa inasajiliwa na Batch Number & Expiry Date na kukupa tahadhari mapema.\n` +
      `2. Duka la QR Mtandaoni: Wateja na kliniki wanaona bei na kulipia Lipa Namba yako (na kuweka Namba ya Muamala M-Pesa/TigoPesa).\n` +
      `3. Oda zinaingia moja kwa moja kwenye POS kwa uthibitisho na risiti.\n` +
      `4. Dai madeni ya kliniki na wateja WhatsApp kwa bonyeza moja.\n\n` +
      `Vifurushi: Starter (45,000), Professional (95,000), Enterprise (180,000)\n` +
      `OFA: ${offer}\n` +
      `JARIBU LIVE DEMO HAPA SASA: ${link}\n` +
      `PIGA AU WHATSAPP: ${phone}\n\n` +
      `#DukaOS #PharmacyTanzania #DukaLaDawa #POS #BatchExpiry`
  },
  {
    id: 'cap-sw-supermarket',
    lang: 'SW',
    platform: 'Supermarket & Hardware (Kiswahili)',
    title: 'Tangazo la Supermarket, Minimarket & Hardware',
    buildBody: (phone, link, offer) =>
      `SUPERMARKET, MINIMARKET AU HARDWARE YAKO INAHITAJI KASI NA HESABU SAFI ZA KILA SIKU!\n\n` +
      `Ndani ya mfumo wa DUKA OS unapata:\n` +
      `• POS ya Barcode & Risiti za Thermal 80mm/58mm zenye Lipa Namba yako\n` +
      `• Bei ya Rejareja & Bei ya Jumla + Uhamisho wa stoki kati ya matawi\n` +
      `• Duka la QR Mtandaoni: Mteja anascan, analipa Lipa Namba na oda inaingia POS kulipiwa\n` +
      `• Kitufe cha Kudai Madeni WhatsApp chenye jina la mteja, ankara na salio kamili\n` +
      `• Inafanya kazi Offline (bila intaneti) + Cloud Backup ya moja kwa moja\n\n` +
      `Vifurushi: Starter (45,000/mwezi) · Professional (95,000/mwezi) · Enterprise (180,000/mwezi)\n` +
      `${offer}\n` +
      `BONYEZA HAPA KUJARIBU LIVE DEMO BURE: ${link}\n` +
      `WHATSAPP KWA USAJILI: ${phone}`
  },
  {
    id: 'cap-en-sector-all',
    lang: 'EN',
    platform: 'LinkedIn / Facebook / WhatsApp (English)',
    title: 'All-Sector Pitch: Pharmacy, Supermarket & Hardware + Live Demo',
    buildBody: (phone, link, offer) =>
      `UPGRADE YOUR PHARMACY, SUPERMARKET OR HARDWARE STORE WITH DUKA OS.\n\n` +
      `Built for fast African retail and wholesale trade:\n` +
      `• Pharmacy Mode: Batch & Expiry tracking, early alerts and clinical wholesale tiers.\n` +
      `• Supermarket Mode: Barcode scanning, 80mm Thermal receipts, split tenders and Z-Reports.\n` +
      `• Hardware & Wholesale Mode: Bulk tiers, depot stock transfers and 1-click WhatsApp debt collection.\n` +
      `• QR Online Storefront + Lipa Namba: Customers scan QR, enter M-Pesa/TigoPesa Transaction ID and cashiers check out confirmed orders straight in POS.\n\n` +
      `Pricing: Starter (TZS 45k) · Professional (TZS 95k) · Enterprise (TZS 180k)\n` +
      `OFFER: ${offer}\n` +
      `TRY INTERACTIVE LIVE DEMO NOW: ${link}\n` +
      `WHATSAPP / CALL: ${phone}\n\n` +
      `#DukaOS #RetailERP #PharmacyPOS #SupermarketPOS #HardwareERP`
  }
];

function getThemePalette(theme: ProPosterTemplate['theme']) {
  switch (theme) {
    case 'emerald-navy':
      return {
        bgStart: '#071529',
        bgMid: '#0D2744',
        bgEnd: '#064E3B',
        accent: '#10B981',
        accentSoft: '#6EE7B7',
        badgeBg: 'rgba(16, 185, 129, 0.16)',
        badgeBorder: 'rgba(52, 211, 153, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.84)'
      };
    case 'royal-gold':
      return {
        bgStart: '#0B132B',
        bgMid: '#172554',
        bgEnd: '#1E293B',
        accent: '#F59E0B',
        accentSoft: '#FCD34D',
        badgeBg: 'rgba(245, 158, 11, 0.16)',
        badgeBorder: 'rgba(251, 191, 36, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.86)'
      };
    case 'cyan-indigo':
      return {
        bgStart: '#070F26',
        bgMid: '#0F172A',
        bgEnd: '#155E75',
        accent: '#06B6D4',
        accentSoft: '#67E8F9',
        badgeBg: 'rgba(6, 182, 212, 0.16)',
        badgeBorder: 'rgba(34, 211, 238, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.84)'
      };
    case 'slate-teal':
    default:
      return {
        bgStart: '#09111E',
        bgMid: '#0F172A',
        bgEnd: '#0F766E',
        accent: '#14B8A6',
        accentSoft: '#5EEAD4',
        badgeBg: 'rgba(20, 184, 166, 0.16)',
        badgeBorder: 'rgba(94, 234, 212, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.84)'
      };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 10
): number {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;
  let linesDrawn = 0;

  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      if (linesDrawn + 1 >= maxLines) {
        ctx.fillText(`${line}...`, x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = words[n];
      currentY += lineHeight;
      linesDrawn++;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

function drawDeviceWindowScreenshot(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  borderColor: string
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  drawRoundedRect(ctx, x, y, w, h, 22);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, x, y, w, h, 22);
  ctx.save();
  ctx.clip();

  const chromeH = 42;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x, y, w, chromeH);

  const dotColors = ['#EF4444', '#F59E0B', '#10B981'];
  dotColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + 22 + i * 18, y + chromeH / 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  ctx.fillText(label, x + 84, y + 27);

  const imgAreaY = y + chromeH;
  const imgAreaH = h - chromeH;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x, imgAreaY, w, imgAreaH);

  if (img) {
    const scale = Math.min(w / img.width, imgAreaH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, x + (w - dw) / 2, imgAreaY + (imgAreaH - dh) / 2, dw, dh);
  }
  ctx.restore();

  drawRoundedRect(ctx, x, y, w, h, 22);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string) {
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function PromoPosterStudio({ language, onExit }: PromoPosterStudioProps) {
  const sw = language === 'SW';
  const baseOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://duka-os-v6bh.onrender.com';

  const [activeSection, setActiveSection] = useState<'pro-cards' | 'screenshots' | 'captions'>('pro-cards');
  const [langFilter, setLangFilter] = useState<'ALL' | 'SW' | 'EN'>('ALL');
  const [sectorFilter, setSectorFilter] = useState<'ALL' | SectorKey>('ALL');
  const [brandHeadline, setBrandHeadline] = useState('DUKA OS | DEV TEK INNOVATION');
  const [contactPhone, setContactPhone] = useState(DEV_TEK_WHATSAPP_NUMBER);
  const [contactEmail] = useState(DEV_TEK_EMAIL);
  const [demoLink, setDemoLink] = useState(`${baseOrigin}/?demo=1`);
  const [promoOffer, setPromoOffer] = useState(
    sw ? 'Majaribio ya Bure Siku 7 | Kuanzia TZS 45,000/mwezi' : '7-Day Free Trial | From TZS 45,000/mo'
  );
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);

  const hiddenQrWrapRef = useRef<HTMLDivElement>(null);

  const getQrCanvasElement = (): HTMLCanvasElement | null => {
    return hiddenQrWrapRef.current?.querySelector('canvas') || null;
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2200);
    });
  };

  const handleDownloadProPosterPNG = async (tpl: ProPosterTemplate) => {
    try {
      setExportingId(tpl.id);
      const palette = getThemePalette(tpl.theme);
      const pkgs = getPackageComparison(tpl.lang);

      const width = tpl.aspect === '16:9' ? 2400 : 1800;
      const height = tpl.aspect === '9:16' ? 3350 : tpl.aspect === '16:9' ? 1420 : 2520;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, palette.bgStart);
      bgGrad.addColorStop(0.55, palette.bgMid);
      bgGrad.addColorStop(1, palette.bgEnd);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const glow1 = ctx.createRadialGradient(
        width * 0.85,
        height * 0.12,
        40,
        width * 0.85,
        height * 0.12,
        width * 0.55
      );
      glow1.addColorStop(0, `${palette.accent}2E`);
      glow1.addColorStop(1, 'transparent');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1.5;
      const gridGap = 90;
      for (let gx = 0; gx < width; gx += gridGap) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += gridGap) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      const pad = tpl.aspect === '16:9' ? 76 : 84;
      let primaryImg: HTMLImageElement | null = null;
      let secondaryImg: HTMLImageElement | null = null;
      try {
        [primaryImg, secondaryImg] = await Promise.all([
          loadImageElement(tpl.primaryScreenshot),
          loadImageElement(tpl.secondaryScreenshot)
        ]);
      } catch {
        // continue gracefully
      }
      const qrCanvas = getQrCanvasElement();

      if (tpl.aspect === '16:9') {
        drawRoundedRect(ctx, pad, 48, 860, 48, 10);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.strokeStyle = palette.badgeBorder;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 21px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.eyebrow.toUpperCase(), pad + 24, 79);

        const leftW = 1230;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 52px Inter, system-ui, sans-serif';
        let curY = wrapCanvasText(ctx, tpl.title, pad, 152, leftW, 64, 2);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '500 26px Inter, system-ui, sans-serif';
        curY = wrapCanvasText(ctx, tpl.subtitle, pad, curY + 8, leftW, 34, 2);

        const stepCardY = curY + 20;
        const stepCardW = (leftW - 32) / 3;
        tpl.flowSteps.forEach((st, idx) => {
          const sx = pad + idx * (stepCardW + 16);
          drawRoundedRect(ctx, sx, stepCardY, stepCardW, 185, 18);
          ctx.fillStyle = palette.cardBg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = palette.accent;
          ctx.font = '900 24px Inter, system-ui, sans-serif';
          ctx.fillText(st.step, sx + 20, stepCardY + 38);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 22px Inter, system-ui, sans-serif';
          ctx.fillText(st.label, sx + 20, stepCardY + 74);

          ctx.fillStyle = '#94A3B8';
          ctx.font = '500 19px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, st.desc, sx + 20, stepCardY + 106, stepCardW - 40, 25, 3);
        });

        // 3 Package Comparison Cards in 16:9
        const pkgY = stepCardY + 210;
        const pkgW = (leftW - 32) / 3;
        pkgs.forEach((pk, idx) => {
          const px = pad + idx * (pkgW + 16);
          drawRoundedRect(ctx, px, pkgY, pkgW, 154, 16);
          ctx.fillStyle = pk.featured ? 'rgba(16, 185, 129, 0.16)' : 'rgba(2, 6, 23, 0.80)';
          ctx.fill();
          ctx.strokeStyle = pk.featured ? palette.accent : 'rgba(255,255,255,0.18)';
          ctx.lineWidth = pk.featured ? 3 : 2;
          ctx.stroke();

          ctx.fillStyle = pk.featured ? palette.accentSoft : '#E2E8F0';
          ctx.font = '900 22px Inter, system-ui, sans-serif';
          ctx.fillText(pk.name.toUpperCase(), px + 18, pkgY + 36);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '900 26px Inter, system-ui, sans-serif';
          ctx.fillText(pk.price, px + 18, pkgY + 72);

          ctx.fillStyle = '#CBD5E1';
          ctx.font = '500 17px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, pk.summary, px + 18, pkgY + 102, pkgW - 36, 22, 2);
        });

        let bulletY = pkgY + 205;
        tpl.bullets.forEach((b) => {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(pad + 14, bulletY - 9, 9, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '600 23px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, b, pad + 36, bulletY, leftW - 44, 30, 2);
          bulletY += 56;
        });

        const rightX = pad + leftW + 44;
        const rightW = width - rightX - pad;
        drawDeviceWindowScreenshot(ctx, primaryImg, rightX, 48, rightW, 600, tpl.primaryShotLabel, palette.badgeBorder);
        drawDeviceWindowScreenshot(
          ctx,
          secondaryImg,
          rightX + 60,
          676,
          rightW - 60,
          450,
          tpl.secondaryShotLabel,
          'rgba(255,255,255,0.28)'
        );

        const footY = height - 220;
        drawRoundedRect(ctx, pad, footY, width - pad * 2, 168, 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        drawRoundedRect(ctx, pad + 28, footY + 24, 760, 48, 10);
        ctx.fillStyle = palette.bgMid;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 23px Inter, system-ui, sans-serif';
        ctx.fillText(promoOffer, pad + 48, footY + 56);

        ctx.fillStyle = '#0F172A';
        ctx.font = '900 38px Inter, system-ui, sans-serif';
        ctx.fillText(`${tpl.ctaLabel}: ${contactPhone}`, pad + 28, footY + 122);

        ctx.fillStyle = '#475569';
        ctx.font = '600 21px Inter, system-ui, sans-serif';
        ctx.fillText(`${demoLink}  |  ${contactEmail}`, pad + 28, footY + 154);

        if (qrCanvas) {
          const qSize = 132;
          ctx.drawImage(qrCanvas, width - pad - qSize - 24, footY + 18, qSize, qSize);
        }
      } else {
        const isStory = tpl.aspect === '9:16';

        // 1. Top Sector + Brand Header Badges
        drawRoundedRect(ctx, pad, 64, 980, 56, 12);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.strokeStyle = palette.badgeBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 22px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.eyebrow.toUpperCase(), pad + 26, 100);

        drawRoundedRect(ctx, width - pad - 420, 64, 420, 56, 12);
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.fillStyle = '#04121E';
        ctx.font = '900 22px Inter, system-ui, sans-serif';
        ctx.fillText(
          `${tpl.sectorLabel.toUpperCase()} · ${tpl.lang}`,
          width - pad - 395,
          100
        );

        // 2. Hero Title & Subtitle
        ctx.fillStyle = '#FFFFFF';
        ctx.font = isStory ? '900 66px Inter, system-ui, sans-serif' : '900 56px Inter, system-ui, sans-serif';
        let curY = wrapCanvasText(ctx, tpl.title, pad, 196, width - pad * 2, isStory ? 78 : 68, 3);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = isStory ? '500 32px Inter, system-ui, sans-serif' : '500 28px Inter, system-ui, sans-serif';
        curY = wrapCanvasText(ctx, tpl.subtitle, pad, curY + 12, width - pad * 2, isStory ? 42 : 38, 2);

        // 3. Dual Real Device Screenshots
        const shotY = curY + 26;
        const shotH = isStory ? 660 : 510;
        const mainShotW = Math.round((width - pad * 2) * 0.64);
        const sideShotW = width - pad * 2 - mainShotW - 24;

        drawDeviceWindowScreenshot(
          ctx,
          primaryImg,
          pad,
          shotY,
          mainShotW,
          shotH,
          tpl.primaryShotLabel,
          palette.badgeBorder
        );

        drawDeviceWindowScreenshot(
          ctx,
          secondaryImg,
          pad + mainShotW + 24,
          shotY,
          sideShotW,
          shotH,
          tpl.secondaryShotLabel,
          'rgba(255,255,255,0.28)'
        );

        // 4. 3-Step Workflow Row
        const flowY = shotY + shotH + 30;
        const flowH = isStory ? 235 : 205;
        const flowW = (width - pad * 2 - 40) / 3;

        tpl.flowSteps.forEach((st, idx) => {
          const fx = pad + idx * (flowW + 20);
          drawRoundedRect(ctx, fx, flowY, flowW, flowH, 18);
          ctx.fillStyle = palette.cardBg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.lineWidth = 2;
          ctx.stroke();

          drawRoundedRect(ctx, fx + 20, flowY + 18, 58, 38, 8);
          ctx.fillStyle = palette.accent;
          ctx.fill();
          ctx.fillStyle = '#04121E';
          ctx.font = '900 22px Inter, system-ui, sans-serif';
          ctx.fillText(st.step, fx + 34, flowY + 45);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 25px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, st.label, fx + 20, flowY + 86, flowW - 40, 30, 1);

          ctx.fillStyle = '#CBD5E1';
          ctx.font = '500 21px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, st.desc, fx + 20, flowY + 120, flowW - 40, 27, 3);
        });

        // 5. Packages Comparison Strip (Starter, Professional, Enterprise + 7-Day Free Trial)
        const pkgSectionY = flowY + flowH + 26;
        const pkgHeaderH = 44;
        drawRoundedRect(ctx, pad, pkgSectionY, width - pad * 2, pkgHeaderH, 10);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '900 23px Inter, system-ui, sans-serif';
        ctx.fillText(
          tpl.lang === 'SW'
            ? 'VIFURUSHI VYA DUKA OS  |  MAJARIBIO YA BURE SIKU 7 (FREE TRIAL)'
            : 'DUKA OS PRICING PACKAGES  |  7-DAY FREE TRIAL INCLUDED',
          pad + 24,
          pkgSectionY + 30
        );

        const pkgCardsY = pkgSectionY + pkgHeaderH + 14;
        const pkgCardH = isStory ? 210 : 184;
        const pkgCardW = (width - pad * 2 - 40) / 3;

        pkgs.forEach((pk, idx) => {
          const px = pad + idx * (pkgCardW + 20);
          drawRoundedRect(ctx, px, pkgCardsY, pkgCardW, pkgCardH, 18);
          ctx.fillStyle = pk.featured ? 'rgba(16, 185, 129, 0.16)' : 'rgba(2, 6, 23, 0.80)';
          ctx.fill();
          ctx.strokeStyle = pk.featured ? palette.accent : 'rgba(255,255,255,0.16)';
          ctx.lineWidth = pk.featured ? 3.5 : 2;
          ctx.stroke();

          ctx.fillStyle = pk.featured ? palette.accentSoft : '#CBD5E1';
          ctx.font = '900 24px Inter, system-ui, sans-serif';
          ctx.fillText(pk.name.toUpperCase(), px + 22, pkgCardsY + 40);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '900 30px Inter, system-ui, sans-serif';
          ctx.fillText(pk.price, px + 22, pkgCardsY + 82);

          ctx.fillStyle = '#CBD5E1';
          ctx.font = '500 20px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, pk.summary, px + 22, pkgCardsY + 118, pkgCardW - 44, 26, 2);
        });

        // 6. Sector Capabilities Card
        const matrixY = pkgCardsY + pkgCardH + 26;
        const footH = isStory ? 310 : 265;
        const matrixH = height - matrixY - footH - 64;

        drawRoundedRect(ctx, pad, matrixY, width - pad * 2, matrixH, 24);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = palette.accentSoft;
        ctx.font = '900 24px Inter, system-ui, sans-serif';
        ctx.fillText(
          tpl.lang === 'SW'
            ? `VIPENGELE VYA ${tpl.sectorLabel.toUpperCase()} NDANI YA DUKA OS:`
            : `${tpl.sectorLabel.toUpperCase()} CAPABILITIES INSIDE DUKA OS:`,
          pad + 34,
          matrixY + 48
        );

        let by = matrixY + 98;
        const bGap = Math.max(60, Math.floor((matrixH - 160) / Math.max(1, tpl.bullets.length)));
        tpl.bullets.forEach((b) => {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(pad + 48, by - 9, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#04121E';
          ctx.font = '900 17px Inter, system-ui, sans-serif';
          ctx.fillText('✓', pad + 42, by - 3);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = isStory ? '700 27px Inter, system-ui, sans-serif' : '700 24px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, b, pad + 78, by, width - pad * 2 - 110, 32, 2);
          by += bGap;
        });

        drawRoundedRect(ctx, pad + 24, matrixY + matrixH - 68, width - pad * 2 - 48, 44, 10);
        ctx.fillStyle = palette.badgeBg;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '700 21px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.targetAudience, pad + 44, matrixY + matrixH - 38);

        // 7. Clean White CTA + Live Demo QR Footer
        const footY = height - footH - 36;
        drawRoundedRect(ctx, pad, footY, width - pad * 2, footH, 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        drawRoundedRect(ctx, pad + 32, footY + 24, width - pad * 2 - 300, 50, 10);
        ctx.fillStyle = palette.bgMid;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 24px Inter, system-ui, sans-serif';
        ctx.fillText(promoOffer, pad + 52, footY + 58);

        ctx.fillStyle = '#0F172A';
        ctx.font = '900 46px Inter, system-ui, sans-serif';
        ctx.fillText(contactPhone, pad + 32, footY + 138);

        ctx.fillStyle = '#1E293B';
        ctx.font = '800 26px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.ctaLabel.toUpperCase(), pad + 32, footY + 184);

        ctx.fillStyle = '#475569';
        ctx.font = '600 22px Inter, system-ui, sans-serif';
        ctx.fillText(`${demoLink}  |  ${contactEmail}`, pad + 32, footY + footH - 26);

        const qBoxSize = footH - 40;
        const qX = width - pad - qBoxSize - 24;
        const qY = footY + 20;
        drawRoundedRect(ctx, qX, qY, qBoxSize, qBoxSize, 16);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.stroke();

        if (qrCanvas) {
          const qrDrawSize = qBoxSize - 42;
          ctx.drawImage(qrCanvas, qX + 21, qY + 10, qrDrawSize, qrDrawSize);
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = '900 16px Inter, system-ui, sans-serif';
        ctx.fillText(
          tpl.lang === 'SW' ? 'SCAN LIVE DEMO' : 'SCAN LIVE DEMO',
          qX + 28,
          qY + qBoxSize - 11
        );
      }

      triggerCanvasDownload(canvas, `DUKA-OS-${tpl.id.toUpperCase()}-HD.png`);
      setExportSuccessMsg(
        sw
          ? 'Poster ya HD yenye vifurushi na Live Demo QR imepakuliwa!'
          : 'HD sector poster with pricing cards and Live Demo QR downloaded!'
      );
      setTimeout(() => setExportSuccessMsg(null), 4000);
    } finally {
      setExportingId(null);
    }
  };

  const handleDownloadBrandedScreenshot = async (shot: RealScreenshotAsset) => {
    try {
      setExportingId(shot.id);
      const img = await loadImageElement(shot.imageSrc);
      const headerH = 150;
      const footerH = 190;
      const canvasW = Math.max(1400, img.width);
      const scale = canvasW / img.width;
      const drawH = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = headerH + drawH + footerH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const hGrad = ctx.createLinearGradient(0, 0, canvasW, headerH);
      hGrad.addColorStop(0, '#09152B');
      hGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, canvasW, headerH);

      ctx.fillStyle = '#34D399';
      ctx.font = '800 22px Inter, system-ui, sans-serif';
      ctx.fillText(brandHeadline.toUpperCase(), 48, 52);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 38px Inter, system-ui, sans-serif';
      ctx.fillText(shot.title, 48, 108);

      ctx.drawImage(img, 0, headerH, canvasW, drawH);

      const fy = headerH + drawH;
      const fGrad = ctx.createLinearGradient(0, fy, canvasW, fy + footerH);
      fGrad.addColorStop(0, '#09152B');
      fGrad.addColorStop(1, '#064E3B');
      ctx.fillStyle = fGrad;
      ctx.fillRect(0, fy, canvasW, footerH);

      ctx.fillStyle = '#10B981';
      ctx.fillRect(0, fy, canvasW, 6);

      ctx.fillStyle = '#34D399';
      ctx.font = '800 25px Inter, system-ui, sans-serif';
      ctx.fillText(promoOffer, 48, fy + 56);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 44px Inter, system-ui, sans-serif';
      ctx.fillText(
        `${shot.lang === 'SW' ? 'Piga au WhatsApp:' : 'Call or WhatsApp:'} ${contactPhone}`,
        48,
        fy + 114
      );

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 23px Inter, system-ui, sans-serif';
      ctx.fillText(`${demoLink}  |  ${contactEmail}`, 48, fy + 158);

      const qBox = 148;
      const qx = canvasW - 48 - qBox;
      const qy = fy + 21;
      drawRoundedRect(ctx, qx - 8, qy - 8, qBox + 16, qBox + 16, 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      const qrCanvas = getQrCanvasElement();
      if (qrCanvas) {
        ctx.drawImage(qrCanvas, qx, qy, qBox, qBox);
      }

      triggerCanvasDownload(canvas, `DUKA-OS-${shot.id}-BRANDED.png`);
      setExportSuccessMsg(
        sw
          ? 'Picha halisi ya mfumo yenye namba yako na Live Demo QR imepakuliwa!'
          : 'Branded system screenshot with your phone and Live Demo QR downloaded!'
      );
      setTimeout(() => setExportSuccessMsg(null), 4000);
    } finally {
      setExportingId(null);
    }
  };

  const handleDownloadRawScreenshot = (shot: RealScreenshotAsset) => {
    const link = document.createElement('a');
    link.href = shot.imageSrc;
    link.download = `DUKA-OS-${shot.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredTemplates = PRO_TEMPLATES.filter((t) => {
    const matchLang = langFilter === 'ALL' || t.lang === langFilter;
    const matchSector = sectorFilter === 'ALL' || t.sector === sectorFilter;
    return matchLang && matchSector;
  });
  const filteredScreenshots = REAL_SYSTEM_SCREENSHOTS.filter((a) => langFilter === 'ALL' || a.lang === langFilter);
  const filteredCaptions = SOCIAL_CAPTIONS.filter((c) => langFilter === 'ALL' || c.lang === langFilter);

  const privateStudioUrl = `${baseOrigin}/?posters=1`;

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
        {/* Hidden high-res QR Canvas used to stamp crisp scannable Live Demo QR onto exported PNG posters */}
        <div ref={hiddenQrWrapRef} className="hidden" aria-hidden="true">
          <QRCodeCanvas
            value={demoLink.trim() || `${baseOrigin}/?demo=1`}
            size={360}
            bgColor="#FFFFFF"
            fgColor="#0F172A"
            level="M"
          />
        </div>

        {/* Top Private Studio Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-xs">
          <div className="flex items-center gap-3">
            {onExit && (
              <button
                onClick={onExit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {sw ? 'Rudi Kwenye Mfumo' : 'Back to DUKA OS'}
              </button>
            )}
            <div className="text-xs text-slate-600 font-semibold">
              {sw
                ? 'Studio Maalumu ya Mmiliki (Haionekani kwenye Sidebar ya Wateja)'
                : 'Private Owner Marketing Kit (Hidden From Customer ERP Sidebar)'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/?demo=1"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-[11px] font-bold transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {sw ? 'Fungua Live Demo (?demo=1)' : 'Preview Live Demo (?demo=1)'}
            </a>
            <button
              onClick={() => handleCopyText('private-link', privateStudioUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-[11px] font-bold transition-colors cursor-pointer"
            >
              {copiedId === 'private-link' ? <Check className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
              {copiedId === 'private-link'
                ? sw
                  ? 'Link Imenakiliwa!'
                  : 'Private Link Copied!'
                : sw
                  ? 'Nakili Link ya Siri (?posters=1)'
                  : 'Copy Private Kit Link (?posters=1)'}
            </button>
          </div>
        </div>

        {/* Studio Header + Live Editor */}
        <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white/10 border border-white/20 text-slate-200 text-[11px] font-bold uppercase tracking-wider">
                <Megaphone className="h-3.5 w-3.5" />
                {sw ? 'Poster Maalum za Sekta & Picha Halisi za Mfumo' : 'Sector-Specific Posters & Real System Screenshots'}
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                {sw
                  ? 'Poster za Pharmacy, Supermarket & Hardware Zenye Bei za Vifurushi + QR ya Live Demo'
                  : 'Pharmacy, Supermarket & Hardware Posters With Package Cards & Live Demo QR'}
              </h1>
              <p className="text-slate-300 text-xs sm:text-sm max-w-3xl">
                {sw
                  ? 'Kila poster inaonyesha picha halisi za Duka la QR Mtandaoni, Oda za Wateja ndani ya POS, Lipa Namba QR, Madeni WhatsApp, na kulinganisha Starter / Pro / Enterprise + Majaribio ya Bure Siku 7.'
                  : 'Every poster showcases authentic screenshots of Online QR Storefront, POS Track Orders, Lipa Namba QR, CRM WhatsApp reminders and clear Starter / Pro / Enterprise comparison cards.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'SW', 'EN'] as const).map((lf) => (
                <button
                  key={lf}
                  onClick={() => setLangFilter(lf)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    langFilter === lf
                      ? 'bg-white text-slate-950 border-white shadow-sm'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {lf === 'ALL' ? (sw ? 'Zote (SW + EN)' : 'All (SW + EN)') : lf === 'SW' ? 'Kiswahili' : 'English'}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-5 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Phone className="h-3 w-3 text-slate-300" />
                {sw ? 'Namba ya Simu / WhatsApp' : 'Phone / WhatsApp'}
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-slate-400"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Tag className="h-3 w-3 text-slate-300" />
                {sw ? 'Ofa / Bei ya Kuanzia' : 'Promo Offer / Starting Price'}
              </label>
              <input
                type="text"
                value={promoOffer}
                onChange={(e) => setPromoOffer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-slate-400"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Globe className="h-3 w-3 text-slate-300" />
                {sw ? 'Link ya QR Code (Live Demo)' : 'QR Target URL (Live Demo)'}
              </label>
              <input
                type="text"
                value={demoLink}
                onChange={(e) => setDemoLink(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-slate-400"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setDemoLink(`${baseOrigin}/?demo=1`)}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  ?demo=1
                </button>
                <button
                  type="button"
                  onClick={() => setDemoLink(`${baseOrigin}/?store=demo-store`)}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  ?store=demo-store
                </button>
                <button
                  type="button"
                  onClick={() => setDemoLink('https://duka-os-v6bh.onrender.com/?demo=1')}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-semibold cursor-pointer"
                >
                  Production Demo
                </button>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Sparkles className="h-3 w-3 text-slate-300" />
                {sw ? 'Jina la Chapa Juu ya Poster' : 'Top Brand Ribbon'}
              </label>
              <input
                type="text"
                value={brandHeadline}
                onChange={(e) => setBrandHeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>
        </div>

        {exportSuccessMsg && (
          <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 text-xs font-bold shadow-xs">
            <CheckCircle2 className="h-4 w-4 text-slate-900 shrink-0" />
            <span>{exportSuccessMsg}</span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveSection('pro-cards')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                activeSection === 'pro-cards'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
              {sw
                ? `Poster za Sekta & Bei (${filteredTemplates.length})`
                : `Sector & Pricing Posters (${filteredTemplates.length})`}
            </button>

            <button
              onClick={() => setActiveSection('screenshots')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                activeSection === 'screenshots'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ImageIcon className="h-4 w-4" />
              {sw
                ? `Screenshots Halisi (${filteredScreenshots.length})`
                : `Real System Screenshots (${filteredScreenshots.length})`}
            </button>

            <button
              onClick={() => setActiveSection('captions')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                activeSection === 'captions'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <MessageSquareText className="h-4 w-4" />
              {sw
                ? `Maelezo ya Kupost (${filteredCaptions.length})`
                : `Ready-to-Post Captions (${filteredCaptions.length})`}
            </button>
          </div>

          {activeSection === 'pro-cards' && (
            <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
              {(
                [
                  { id: 'ALL', label: sw ? 'Sekta Zote' : 'All Sectors', icon: LayoutGrid },
                  { id: 'PHARMACY', label: sw ? 'Duka la Dawa' : 'Pharmacy', icon: Pill },
                  { id: 'SUPERMARKET', label: 'Supermarket', icon: ShoppingCart },
                  { id: 'HARDWARE', label: sw ? 'Hardware / Jumla' : 'Hardware', icon: Wrench },
                  { id: 'GENERAL', label: sw ? 'QR Store & Jumla' : 'QR & General', icon: Store }
                ] as const
              ).map((sf) => {
                const IconComp = sf.icon;
                return (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => setSectorFilter(sf.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      sectorFilter === sf.id
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5" />
                    <span>{sf.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* SECTION 1: PRO SECTOR SCREENSHOT POSTERS */}
        {activeSection === 'pro-cards' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {filteredTemplates.map((tpl) => {
              const pal = getThemePalette(tpl.theme);
              const pkgs = getPackageComparison(tpl.lang);
              const isExporting = exportingId === tpl.id;

              return (
                <div
                  key={tpl.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
                >
                  {/* Structured High-Contrast Poster Preview */}
                  <div
                    className="p-5 sm:p-6 text-white relative overflow-hidden"
                    style={{
                      background: `linear-gradient(135deg, ${pal.bgStart} 0%, ${pal.bgMid} 55%, ${pal.bgEnd} 100%)`
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <span
                        className="px-3 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider border"
                        style={{
                          backgroundColor: pal.badgeBg,
                          borderColor: pal.badgeBorder,
                          color: pal.accentSoft
                        }}
                      >
                        {tpl.eyebrow}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-md bg-white/10 text-slate-200 text-[10px] font-bold">
                          {tpl.sectorLabel}
                        </span>
                        <span
                          className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase text-slate-950"
                          style={{ backgroundColor: pal.accent }}
                        >
                          {tpl.lang === 'SW' ? 'KISWAHILI' : 'ENGLISH'}
                        </span>
                      </div>
                    </div>

                    <h2 className="text-lg sm:text-xl font-black leading-tight tracking-tight text-white">
                      {tpl.title}
                    </h2>
                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{tpl.subtitle}</p>

                    {/* Dual Authentic Device-Framed Screenshots */}
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                      <div className="sm:col-span-7 rounded-xl overflow-hidden border border-white/20 bg-slate-950 shadow-lg flex flex-col">
                        <div className="bg-slate-800 px-3 py-1.5 flex items-center gap-1.5 border-b border-slate-700">
                          <span className="w-2 h-2 rounded-full bg-slate-500" />
                          <span className="w-2 h-2 rounded-full bg-slate-400" />
                          <span className="w-2 h-2 rounded-full bg-slate-300" />
                          <span className="ml-2 text-[10px] font-bold text-slate-300 flex items-center gap-1 truncate">
                            <Monitor className="h-3 w-3 text-slate-300 shrink-0" />
                            {tpl.primaryShotLabel}
                          </span>
                        </div>
                        <div className="bg-slate-50 flex-1 flex items-center justify-center p-1">
                          <img
                            src={tpl.primaryScreenshot}
                            alt={tpl.primaryShotLabel}
                            referrerPolicy="no-referrer"
                            className="w-full h-44 sm:h-48 object-contain"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-5 rounded-xl overflow-hidden border border-white/20 bg-slate-950 shadow-lg flex flex-col">
                        <div className="bg-slate-800 px-2.5 py-1.5 flex items-center gap-1.5 border-b border-slate-700">
                          <Smartphone className="h-3 w-3 text-slate-300 shrink-0" />
                          <span className="text-[10px] font-bold text-slate-300 truncate">
                            {tpl.secondaryShotLabel}
                          </span>
                        </div>
                        <div className="bg-slate-50 flex-1 flex items-center justify-center p-1">
                          <img
                            src={tpl.secondaryScreenshot}
                            alt={tpl.secondaryShotLabel}
                            referrerPolicy="no-referrer"
                            className="w-full h-44 sm:h-48 object-contain"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3-Step Clean Flow Cards */}
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {tpl.flowSteps.map((st) => (
                        <div
                          key={st.step}
                          className="rounded-xl p-3 border border-white/15 flex flex-col gap-1"
                          style={{ backgroundColor: pal.cardBg }}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-black text-slate-950 shrink-0"
                              style={{ backgroundColor: pal.accent }}
                            >
                              {st.step}
                            </span>
                            <span className="text-[11px] font-extrabold text-white leading-tight">{st.label}</span>
                          </div>
                          <p className="text-[10px] text-slate-300 leading-snug mt-0.5">{st.desc}</p>
                        </div>
                      ))}
                    </div>

                    {/* Package & Pricing Comparison Strip */}
                    <div className="mt-4 space-y-2">
                      <div
                        className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-between"
                        style={{ backgroundColor: pal.badgeBg, color: pal.accentSoft }}
                      >
                        <span>{tpl.lang === 'SW' ? 'VIFURUSHI NA BEI ZA DUKA OS' : 'DUKA OS PRICING PACKAGES'}</span>
                        <span>{tpl.lang === 'SW' ? 'MAJARIBIO YA BURE SIKU 7' : '7-DAY FREE TRIAL'}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {pkgs.map((pk) => (
                          <div
                            key={pk.name}
                            className={`rounded-xl p-2.5 border ${
                              pk.featured
                                ? 'bg-slate-900 border-slate-400'
                                : 'bg-slate-950/80 border-white/15'
                            }`}
                          >
                            <div
                              className="text-[10px] font-black uppercase tracking-wider"
                              style={{ color: pk.featured ? pal.accentSoft : '#CBD5E1' }}
                            >
                              {pk.name}
                            </div>
                            <div className="text-xs font-black text-white mt-0.5 tabular-nums">{pk.price}</div>
                            <p className="text-[10px] text-slate-300 mt-1 leading-snug">{pk.summary}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Authentic Sector Feature Matrix */}
                    <div className="mt-4 rounded-xl bg-slate-950/75 border border-white/10 p-3.5 space-y-2">
                      <div
                        className="text-[10px] font-black uppercase tracking-wider"
                        style={{ color: pal.accentSoft }}
                      >
                        {tpl.lang === 'SW'
                          ? `VIPENGELE VYA ${tpl.sectorLabel.toUpperCase()} NDANI YA DUKA OS:`
                          : `${tpl.sectorLabel.toUpperCase()} CAPABILITIES INSIDE DUKA OS:`}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {tpl.bullets.map((b, i) => (
                          <div key={i} className="flex items-start gap-2 text-[11px] text-slate-100 font-medium">
                            <CheckCircle2
                              className="h-3.5 w-3.5 shrink-0 mt-0.5"
                              style={{ color: pal.accent }}
                            />
                            <span>{b}</span>
                          </div>
                        ))}
                      </div>
                      <div
                        className="mt-2 px-2.5 py-1.5 rounded-lg text-[10px] font-bold"
                        style={{ backgroundColor: pal.badgeBg, color: pal.accentSoft }}
                      >
                        {tpl.targetAudience}
                      </div>
                    </div>

                    {/* High-Contrast CTA + Live Demo QR Footer */}
                    <div className="mt-4 bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <span
                          className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-extrabold text-white"
                          style={{ backgroundColor: pal.bgMid }}
                        >
                          {promoOffer}
                        </span>
                        <div className="text-base sm:text-lg font-black text-slate-950 tracking-tight tabular-nums">
                          {contactPhone}
                        </div>
                        <div className="text-[10px] font-bold text-slate-600 truncate">
                          {tpl.ctaLabel} | {demoLink}
                        </div>
                      </div>

                      <div className="shrink-0 bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-center">
                        <QRCodeCanvas
                          value={demoLink.trim() || `${baseOrigin}/?demo=1`}
                          size={58}
                          bgColor="#FFFFFF"
                          fgColor="#0F172A"
                          level="M"
                        />
                        <div className="text-[8px] font-black text-slate-800 mt-0.5">SCAN LIVE DEMO</div>
                      </div>
                    </div>
                  </div>

                  {/* Card Export Actions */}
                  <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <ShoppingCart className="h-3.5 w-3.5 text-slate-800" /> POS & Lipa Namba
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <QrCode className="h-3.5 w-3.5 text-slate-800" /> Live Demo QR
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <WifiOff className="h-3.5 w-3.5 text-slate-800" /> Offline + Cloud
                      </span>
                    </div>

                    <button
                      onClick={() => handleDownloadProPosterPNG(tpl)}
                      disabled={isExporting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5 text-white" />
                      {isExporting
                        ? sw
                          ? 'Inatengeneza HD...'
                          : 'Rendering HD...'
                        : sw
                          ? 'Pakua Poster ya HD (.PNG)'
                          : 'Download HD Poster (.PNG)'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SECTION 2: REAL SYSTEM SCREENSHOTS (CLEAN & BRANDED) */}
        {activeSection === 'screenshots' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredScreenshots.map((shot) => {
              const isExporting = exportingId === shot.id;
              return (
                <div
                  key={shot.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col"
                >
                  <div className="relative bg-slate-100 h-64 overflow-hidden border-b border-slate-200 flex items-center justify-center p-2">
                    <img
                      src={shot.imageSrc}
                      alt={shot.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain rounded-lg"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[10px] font-black">
                        {shot.screenBadge}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900">{shot.title}</h3>
                      <p className="text-xs text-slate-600 mt-1">{shot.subtitle}</p>
                      <div className="mt-2 text-[11px] font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5">
                        {sw ? 'Bora kwa: ' : 'Best for: '}
                        {shot.recommendedFor}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => handleDownloadBrandedScreenshot(shot)}
                        disabled={isExporting}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {isExporting
                          ? sw
                            ? 'Inaandaa Picha...'
                            : 'Preparing Image...'
                          : sw
                            ? 'Pakua + Namba Yako & Live Demo QR'
                            : 'Download With Your Phone & Demo QR'}
                      </button>

                      <button
                        onClick={() => handleDownloadRawScreenshot(shot)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {sw ? 'Pakua Screenshot Halisi' : 'Download Raw Screenshot'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SECTION 3: READY-TO-POST CAPTIONS */}
        {activeSection === 'captions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredCaptions.map((cap) => {
              const body = cap.buildBody(contactPhone, demoLink, promoOffer);
              const isCopied = copiedId === cap.id;
              const waShareHref = `https://wa.me/?text=${encodeURIComponent(body)}`;

              return (
                <div
                  key={cap.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-[10px] font-extrabold uppercase">
                        {cap.platform}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-black ${
                          cap.lang === 'SW'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-200 text-slate-900'
                        }`}
                      >
                        {cap.lang === 'SW' ? 'KISWAHILI' : 'ENGLISH'}
                      </span>
                    </div>

                    <h3 className="text-sm font-black text-slate-900">{cap.title}</h3>

                    <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed max-h-72 overflow-y-auto">
                      {body}
                    </pre>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleCopyText(cap.id, body)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        isCopied
                          ? 'bg-slate-800 text-white'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {isCopied
                        ? sw
                          ? 'Imenakiliwa!'
                          : 'Copied!'
                        : sw
                          ? 'Nakili Maelezo (Copy)'
                          : 'Copy Post Caption'}
                    </button>

                    <a
                      href={waShareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-bold transition-colors"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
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
