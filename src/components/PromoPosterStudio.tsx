/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * DUKA OS: Pro Marketing & Poster Studio (Private Owner / Promoter Kit)
 * Uses 100% Real DUKA OS System Screenshots & Authentic System Capabilities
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
  ExternalLink
} from 'lucide-react';
import { LanguageCode } from '../types';
import { DEV_TEK_WHATSAPP_NUMBER, DEV_TEK_EMAIL } from '../utils/licenseManager';

import dashboardPcShot from '../assets/screenshots/dashboard_pc.png';
import posPcShot from '../assets/screenshots/pos_pc.png';
import inventoryPcShot from '../assets/screenshots/inventory_pc.png';
import packagesPcShot from '../assets/screenshots/packages_pc.png';
import dashboardMobileShot from '../assets/screenshots/dashboard_mobile.png';

interface PromoPosterStudioProps {
  language: LanguageCode;
  onExit?: () => void;
}

type PosterAspect = '4:5' | '9:16' | '16:9';
type PosterLang = 'SW' | 'EN';

interface ProPosterTemplate {
  id: string;
  lang: PosterLang;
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

const PRO_TEMPLATES: ProPosterTemplate[] = [
  {
    id: 'sw-mfumo-kamili',
    lang: 'SW',
    aspect: '4:5',
    platformBadge: 'Instagram / Facebook Feed (4:5)',
    eyebrow: 'DUKA OS | POWERED BY DEV TEK INNOVATION',
    title: 'SIMAMIA DUKA NA MATAWI YAKO KWA MFUMO WA KISASA WA DUKA OS',
    subtitle: 'POS ya Haraka, Stoki, Duka la QR Mtandaoni, Oda za Wateja Hadi POS, Ankara na Hesabu za Faida',
    theme: 'emerald-navy',
    primaryScreenshot: dashboardPcShot,
    primaryShotLabel: 'Dashibodi ya Biashara (PC & Tablet)',
    secondaryScreenshot: dashboardMobileShot,
    secondaryShotLabel: 'Simu ya Mkononi',
    flowSteps: [
      {
        step: '01',
        label: 'Mauzo ya Haraka (POS)',
        desc: 'Scan barcode kwa kamera, chagua Cash, M-Pesa, TigoPesa au Kadi na toa risiti ya Thermal/PDF yenye QR.'
      },
      {
        step: '02',
        label: 'Duka la QR & Oda Hadi POS',
        desc: 'Mteja anascan QR, anaweka oda (#ORD) na kuona status. Unathibitisha na kupeleka POS kulipia kwa bonyeza moja.'
      },
      {
        step: '03',
        label: 'Stoki, Madeni & Faida',
        desc: 'Fuatilia stoki ndogo, tarehe za mwisho (Batch), madeni ya wateja, Z-Report na Cloud Backup muda wote.'
      }
    ],
    bullets: [
      'POS ya Rejareja & Jumla, Kamera Scanner, Hold Order & Risiti za Thermal 80mm / PDF',
      'Duka la QR Mtandaoni kwa kila tawi lenye picha halisi za bidhaa na bei za sasa',
      'Notification ya Oda kwa mteja (Pending, Received, Confirmed, Completed) + ujumbe wa muuzaji',
      'Tab ya "Oda za Wateja" ndani ya POS ili kufuatilia, kuthibitisha na kulipia oda papo hapo',
      'Stoki ya Matawi Mengi, Uhamisho wa Mzigo, Madeni (CRM), Wazabuni & Zamu za Cashier (PIN)',
      'Inafanya kazi Offline (bila intaneti) na Sync mubashara ya wingu + kikumbusho cha Backup'
    ],
    targetAudience: 'Supermarket | Duka la Dawa | Hardware | Jumla | Boutique | Vinywaji | Elektroniki',
    ctaLabel: 'Pata Majaribio ya Bure Siku 7'
  },
  {
    id: 'sw-qr-order-to-pos',
    lang: 'SW',
    aspect: '4:5',
    platformBadge: 'WhatsApp / IG Carousel (4:5)',
    eyebrow: 'DUKA ONLINE & POS | MFUMO WA ODA KWA QR CODE',
    title: 'MTEJA ANASCAN QR NA KUAGIZA: WEWE UNACONFIRM NA KULIPIA KWENYE POS',
    subtitle: 'Hakuna Kuandika Bidhaa Upya Wala Makosa ya Stoki. Kila Oda Ina Namba Yake (#ORD) na Risiti Halali',
    theme: 'cyan-indigo',
    primaryScreenshot: posPcShot,
    primaryShotLabel: 'Keshia ya POS (Retail & Wholesale)',
    secondaryScreenshot: inventoryPcShot,
    secondaryShotLabel: 'Stoki & Bei za Sasa',
    flowSteps: [
      {
        step: '01',
        label: 'Mteja Anascan QR Poster',
        desc: 'Anafungua katalogi ya tawi husika bila kudownload app, anaona picha za bidhaa na bei halisi.'
      },
      {
        step: '02',
        label: 'Anaagiza (#ORD) & Kufuatilia',
        desc: 'Anapata namba yake ya oda na notification mubashara; akiscan tena anasoma historia ya oda zake.'
      },
      {
        step: '03',
        label: 'Thibitisha & Peleka POS',
        desc: 'Bonyeza "Peleka POS Lipia" au fungua "Oda za Wateja" kwenye POS, lipia na stoki inapungua mara moja.'
      }
    ],
    bullets: [
      'Kila duka lina link na QR Poster yake safi ya kubandika dukani au kutuma WhatsApp',
      'Mteja akiscan mara ya pili anakuta taarifa za oda zake zote bila kupoteza kumbukumbu',
      'Muuzaji anaweza kutuma comment kwa mteja mubashara kuhusu maandalizi ya oda',
      'Oda ikilipiwa kwenye POS, ankara na risiti ya Thermal/PDF vinatoka moja kwa moja',
      'Hakuna kupunguza stoki mara mbili na mahesabu yanaingia kwenye Leja Kuu kiotomatiki',
      'Hakuna makato ya kamisheni kwa oda zako, wateja wote ni wako 100%'
    ],
    targetAudience: 'Pokea Oda Mtandaoni Kama Kampuni Kubwa na Umalizie Malipo Kwenye Kaunta ya POS',
    ctaLabel: 'Washa Duka Lako Mtandaoni Leo'
  },
  {
    id: 'sw-vifurushi-status',
    lang: 'SW',
    aspect: '9:16',
    platformBadge: 'WhatsApp Status / Reels / TikTok (9:16)',
    eyebrow: 'DUKA OS MOBILE, TABLET & DESKTOP SUITE',
    title: 'ONGEZA FAIDA, ZUIA UPOTEVU WA STOKI NA UZE HATA BILA INTANETI',
    subtitle: 'Vifurushi Nafuu Kuanzia TZS 45,000 kwa Mwezi. Anza na Majaribio ya Bure Siku 7',
    theme: 'royal-gold',
    primaryScreenshot: packagesPcShot,
    primaryShotLabel: 'Vifurushi vya Starter, Pro & Enterprise',
    secondaryScreenshot: dashboardMobileShot,
    secondaryShotLabel: 'Muonekano wa Simu',
    flowSteps: [
      {
        step: '01',
        label: 'Starter: TZS 45,000 / Mwezi',
        desc: 'Tawi 1 (Bidhaa 250), POS, Risiti za Thermal, Orodha ya Bei, Stoki na Offline PWA Backup.'
      },
      {
        step: '02',
        label: 'Professional: TZS 95,000 / Mwezi',
        desc: 'Matawi 3, Bidhaa 2,500, Uhamisho wa Stoki, Ankara, Wateja CRM, Wazabuni, Wafanyakazi & Leja.'
      },
      {
        step: '03',
        label: 'Enterprise: TZS 180,000 / Mwezi',
        desc: 'Matawi Bila Kikomo, Duka la QR Mtandaoni, Oda Hadi POS, Ripoti za Uchambuzi & Msaada wa Haraka.'
      }
    ],
    bullets: [
      'Inafanya kazi kwenye Simu, Tablet ya Android, Laptop na Kompyuta ya Mezani',
      'Kufunga Siku (Z-Report), PIN ya Cashier & Mmiliki kulinda hesabu za fedha',
      'Sasisha Mfumo kwa bonyeza moja + kikumbusho cha Backup kabla ya kufunga app',
      'Risiti za PDF & Thermal 80mm/58mm zenye QR ya uhakiki wa uhalali'
    ],
    targetAudience: 'Wafanyabiashara Wanaotaka Kukua Haraka Bila Hasara za Daftari',
    ctaLabel: 'Tucheki WhatsApp Kwa Demo Sasa'
  },
  {
    id: 'en-complete-erp',
    lang: 'EN',
    aspect: '4:5',
    platformBadge: 'Instagram / LinkedIn / Facebook (4:5)',
    eyebrow: 'DUKA OS | ENTERPRISE RETAIL & POS COMMAND CENTER',
    title: 'RUN EVERY BRANCH, SALE & ONLINE ORDER FROM ONE SMART PLATFORM',
    subtitle: 'High-Speed POS, Multi-Branch Inventory, QR Online Storefront, Order-to-POS Checkout & Accounting',
    theme: 'royal-gold',
    primaryScreenshot: dashboardPcShot,
    primaryShotLabel: 'Executive Business Dashboard',
    secondaryScreenshot: posPcShot,
    secondaryShotLabel: 'POS & Receipt Terminal',
    flowSteps: [
      {
        step: '01',
        label: 'Lightning POS Terminal',
        desc: 'Camera & USB barcode scanning, Cash/Mobile/Card tenders, VAT control & Thermal/PDF receipts.'
      },
      {
        step: '02',
        label: 'QR Storefront to POS',
        desc: 'Customers scan QR to order (#ORD), track live status, and staff push confirmed orders into POS.'
      },
      {
        step: '03',
        label: 'Full Financial Control',
        desc: 'Real-time profit tracking, CRM credit aging, supplier POs, staff attendance & Z-Reports.'
      }
    ],
    bullets: [
      'Retail & Wholesale Pricing Modes with Instant Barcode & Camera Search',
      'Branch-Specific QR Catalogs with Live Stock & Persistent Order Tracking (#ORD)',
      'Dedicated "Track Orders" Tab Inside POS for 1-Tap Confirm & Payment Checkout',
      'Inventory Valuation, Batch & Expiry Alerts + Inter-Branch Stock Transfers',
      'Double-Entry Accounting Ledger, Expense Control, Invoices & Proforma Quotes',
      'Offline-First PWA Engine + Real-Time Multi-Device Cloud Sync & Auto Backup Alerts'
    ],
    targetAudience: 'Built For: Supermarkets | Pharmacies | Hardware | Wholesale | Boutiques | Electronics',
    ctaLabel: 'Start Your 7-Day Free Trial'
  },
  {
    id: 'en-qr-order-pipeline',
    lang: 'EN',
    aspect: '4:5',
    platformBadge: 'B2B Social Campaign (4:5)',
    eyebrow: 'SMART QR ORDERING | DIRECTLY CONNECTED TO POS',
    title: 'CUSTOMER SCANS QR. TRACKS LIVE ORDER. CASHIER CHECKS OUT IN POS.',
    subtitle: 'Zero Re-Typing. Zero Double Stock Deduction. Complete Order Visibility From Phone to Receipt',
    theme: 'cyan-indigo',
    primaryScreenshot: posPcShot,
    primaryShotLabel: 'POS Checkout & Customer Orders',
    secondaryScreenshot: packagesPcShot,
    secondaryShotLabel: 'Flexible Business Packages',
    flowSteps: [
      {
        step: '01',
        label: 'Scan Branch QR Code',
        desc: 'Shoppers open your live storefront immediately with product photos, live prices and branch stock.'
      },
      {
        step: '02',
        label: 'Live #ORD Notifications',
        desc: 'Customers see Pending, Received, Confirmed or Completed status plus live seller comments.'
      },
      {
        step: '03',
        label: '1-Tap Load Into POS',
        desc: 'Cashiers confirm & load the order straight into POS cart, take payment and issue a QR receipt.'
      }
    ],
    bullets: [
      'Automatic #ORD Persistence Across Browser Refreshes & Repeat QR Scans',
      'Printable Shop QR Posters, PDF Catalogs & 80mm Thermal Order Slips',
      'Real-Time Firebase Order Stream Directly Into Storefront & POS Counter',
      'Single Stock Deduction Guarantee on Final POS Payment Completion',
      'Zero Commissions & Full Ownership of Your Customer Database & WhatsApp Follow-Up',
      'Cryptographic Offline/Online License Verification & Staff PIN Shift Security'
    ],
    targetAudience: 'Turn Every Walk-In & Social Media Visitor Into a Fast Verified POS Sale',
    ctaLabel: 'Book Your Live Walkthrough'
  },
  {
    id: 'en-widescreen-showcase',
    lang: 'EN',
    aspect: '16:9',
    platformBadge: 'LinkedIn / Facebook / Web Banner (16:9)',
    eyebrow: 'POWERED BY DEV TEK INNOVATION | DUKA OS',
    title: 'UPGRADE YOUR RETAIL OPERATIONS WITH ENTERPRISE POS & QR COMMERCE',
    subtitle: 'One Unified App for Tablets, Phones & Desktops. Works Offline & Syncs Live Across Branches',
    theme: 'slate-teal',
    primaryScreenshot: dashboardPcShot,
    primaryShotLabel: 'Multi-Branch Analytics',
    secondaryScreenshot: inventoryPcShot,
    secondaryShotLabel: 'Inventory & Batch Control',
    flowSteps: [
      {
        step: '01',
        label: 'POS & QR Receipts',
        desc: 'Sell faster with barcode scanning, multi-method checkout & verified QR receipts.'
      },
      {
        step: '02',
        label: 'QR Orders -> POS',
        desc: 'Customers order via QR; staff confirm and settle payment straight inside POS.'
      },
      {
        step: '03',
        label: 'Cloud Sync & Backup',
        desc: 'Live multi-device sync, offline reliability & automated safety backup prompts.'
      }
    ],
    bullets: [
      'Starter (TZS 45,000/mo) | Professional (TZS 95,000/mo) | Enterprise Unlimited (TZS 180,000/mo)',
      'Works on Android Tablets, Smartphones, Laptops & POS Terminals With Live Auto-Updates',
      'Instant WhatsApp Business Reporting, Exportable PDF Ledgers & Full Security Audit Logs'
    ],
    targetAudience: 'Trusted All-in-One Commerce Operating System for Growing Businesses',
    ctaLabel: 'Request Free Setup Today'
  }
];

const REAL_SYSTEM_SCREENSHOTS: RealScreenshotAsset[] = [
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
    id: 'shot-pos-pc',
    lang: 'SW',
    screenBadge: 'POS Checkout Screen',
    title: 'Kaunta ya Mauzo (POS), Barcode & Malipo Mengi',
    subtitle: 'Bei za Rejareja & Jumla, Kamera Scanner, M-Pesa/TigoPesa/Visa/Cash, Z-Report & Oda za Wateja.',
    imageSrc: posPcShot,
    recommendedFor: 'Post ya kuonyesha kasi ya uuzaji dukani'
  },
  {
    id: 'shot-inventory-pc',
    lang: 'EN',
    screenBadge: 'Inventory & Batch Screen',
    title: 'Stock Valuation, Low-Stock & Expiry Alerts',
    subtitle: 'Tracks capital value, retail value, batch numbers, expiry alerts, QR labels & branch transfers.',
    imageSrc: inventoryPcShot,
    recommendedFor: 'Supermarkets, Pharmacies & Wholesale stores'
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
    id: 'cap-sw-complete',
    lang: 'SW',
    platform: 'Instagram / Facebook (Kiswahili)',
    title: 'Maelezo Kamili ya Mfumo wa DUKA OS',
    buildBody: (phone, link, offer) =>
      `ACHA KUPOTEZA FAIDA KWENYE DAFTARI. ANZA KUTUMIA DUKA OS LEO!\n\n` +
      `DUKA OS ni mfumo wa kisasa unaokusaidia kusimamia duka au matawi yako yote kwa urahisi kwenye Simu, Tablet au Kompyuta.\n\n` +
      `VIPENGELE VILIVYOPO NDANI YA MFUMO:\n` +
      `1. POS ya Haraka & Barcode: Uza kwa bei ya Rejareja au Jumla, pokea Cash, M-Pesa, TigoPesa au Benki na toa risiti ya Thermal au PDF yenye QR.\n` +
      `2. Duka la QR Mtandaoni & Oda Hadi POS: Wateja wanascan QR yako, wanaona bei halisi na picha za bidhaa, wanaweka oda (#ORD) na kupata notification mubashara (Pending, Received, Confirmed, Completed). Muuzaji anathibitisha na kupeleka oda moja kwa moja kwenye POS kulipia kwa bonyeza moja!\n` +
      `3. Udhibiti wa Stoki & Matawi: Jua thamani ya mtaji wako, pokea tahadhari za bidhaa chache au zinazokaribia ku-expire, na fanya uhamisho kati ya matawi.\n` +
      `4. Wateja (CRM), Madeni & Wazabuni: Fuatilia wanaokudai na unaowadai, tuma ankara na nukuu moja kwa moja WhatsApp au Email.\n` +
      `5. Usalama & Offline PWA: Inafanya kazi hata bila intaneti, ina PIN za wafanyakazi/mmiliki, Cloud Sync mubashara na kikumbusho cha Backup.\n\n` +
      `OFA YA SASA: ${offer}\n` +
      `JARIBU MFUMO HAPA: ${link}\n` +
      `PIGA AU WHATSAPP KWA DEMO YA BURE: ${phone}\n\n` +
      `#DukaOS #MfumoWaMauzo #POSSystem #BiasharaKisasa #DukaMtandaoni #DevTekInnovation`
  },
  {
    id: 'cap-sw-whatsapp',
    lang: 'SW',
    platform: 'WhatsApp Status / Broadcast (Kiswahili)',
    title: 'Ujumbe Mfupi wa Kuvutia Wateja WhatsApp',
    buildBody: (phone, link, offer) =>
      `WATEJA WAKO WAAGIZE KWA QR CODE, WEWE MALIZIA MALIPO KWENYE POS!\n\n` +
      `Ukiwa na mfumo wa DUKA OS:\n` +
      `• Mteja anascan QR Code ya duka lako na kuona bidhaa + bei za sasa\n` +
      `• Anaweka oda na kupata namba yake (#ORD) + notification mubashara\n` +
      `• Unaconfirm oda na kubonyeza "Peleka POS Lipia" ndani ya mfumo\n` +
      `• Stoki inapungua kiotomatiki, risiti inatoka, na faida inaingia kwenye ripoti!\n\n` +
      `Vifurushi: Starter (45,000), Professional (95,000), Enterprise (180,000)\n` +
      `${offer}\n` +
      `Tuma neno "DEMO" WhatsApp sasa: ${phone}\n` +
      `Link: ${link}`
  },
  {
    id: 'cap-en-complete',
    lang: 'EN',
    platform: 'LinkedIn / Instagram / Facebook (English)',
    title: 'Complete Retail ERP & QR Order to POS Pitch',
    buildBody: (phone, link, offer) =>
      `STOP GUESSING YOUR DAILY PROFIT. RUN YOUR BUSINESS WITH DUKA OS.\n\n` +
      `DUKA OS (Powered by Dev Tek Innovation) is an enterprise-grade, offline-capable Retail & POS Suite built for Supermarkets, Pharmacies, Hardware Stores, Wholesalers and Boutiques.\n\n` +
      `WHAT YOU GET IN ONE PLATFORM:\n` +
      `• Fast POS Terminal: Retail & Wholesale pricing, camera/USB barcode scanning, split payment methods and QR-verified 80mm Thermal & PDF receipts.\n` +
      `• QR Online Storefront Connected Straight to POS: Customers scan your branch QR code, browse live stock and photos, place an order (#ORD), track real-time order notifications (Pending, Received, Confirmed, Completed), and cashiers load confirmed orders directly into the POS cart in 1 click!\n` +
      `• Multi-Branch Inventory & Expiry Control: Live stock valuation, low-stock & batch expiry alerts, and inter-branch stock transfers.\n` +
      `• Accounting, CRM & Staff Security: Double-entry ledger, customer credit aging, Z-Reports, shift locks and Owner PIN controls.\n` +
      `• Offline PWA + Cloud Sync: Keep selling when internet drops, with instant cloud sync and automated backup reminders.\n\n` +
      `OFFER: ${offer}\n` +
      `LIVE SYSTEM: ${link}\n` +
      `BOOK A FREE DEMO (CALL / WHATSAPP): ${phone}\n\n` +
      `#DukaOS #RetailERP #POSSystem #InventoryManagement #DigitalStorefront #DevTekInnovation`
  },
  {
    id: 'cap-en-short',
    lang: 'EN',
    platform: 'WhatsApp / Direct Pitch (English)',
    title: 'Short High-Conversion Ad Copy',
    buildBody: (phone, link, offer) =>
      `TURN EVERY QR SCAN INTO A PAID POS SALE WITH DUKA OS!\n\n` +
      `1. Customer scans your shop QR code & picks items\n` +
      `2. Tracks live #ORD status & seller comments on their phone\n` +
      `3. Cashier taps "Send to POS Checkout" & prints receipt\n` +
      `4. Stock, ledger and profit reports update automatically\n\n` +
      `Packages: Starter (TZS 45k), Professional (TZS 95k), Enterprise (TZS 180k)\n` +
      `${offer}\n` +
      `WhatsApp / Call for Setup: ${phone}\n` +
      `${link}`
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
        pillBg: 'rgba(16, 185, 129, 0.16)',
        pillBorder: 'rgba(52, 211, 153, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.80)'
      };
    case 'royal-gold':
      return {
        bgStart: '#0B132B',
        bgMid: '#172554',
        bgEnd: '#1E293B',
        accent: '#F59E0B',
        accentSoft: '#FCD34D',
        pillBg: 'rgba(245, 158, 11, 0.16)',
        pillBorder: 'rgba(251, 191, 36, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.82)'
      };
    case 'cyan-indigo':
      return {
        bgStart: '#070F26',
        bgMid: '#0F172A',
        bgEnd: '#155E75',
        accent: '#06B6D4',
        accentSoft: '#67E8F9',
        pillBg: 'rgba(6, 182, 212, 0.16)',
        pillBorder: 'rgba(34, 211, 238, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.82)'
      };
    case 'slate-teal':
    default:
      return {
        bgStart: '#09111E',
        bgMid: '#0F172A',
        bgEnd: '#0F766E',
        accent: '#14B8A6',
        accentSoft: '#5EEAD4',
        pillBg: 'rgba(20, 184, 166, 0.16)',
        pillBorder: 'rgba(94, 234, 212, 0.45)',
        cardBg: 'rgba(15, 23, 42, 0.82)'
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
  // Subtle drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.restore();

  // Outer bezel
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.save();
  ctx.clip();

  // Top browser chrome bar
  const chromeH = 44;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(x, y, w, chromeH);

  // Traffic dots
  const dotColors = ['#EF4444', '#F59E0B', '#10B981'];
  dotColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + 24 + i * 20, y + chromeH / 2, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.fillText(label, x + 94, y + 28);

  // Screenshot area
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

  // Clean crisp border
  drawRoundedRect(ctx, x, y, w, h, 24);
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

  const [activeSection, setActiveSection] = useState<'pro-cards' | 'screenshots' | 'captions'>('pro-cards');
  const [langFilter, setLangFilter] = useState<'ALL' | 'SW' | 'EN'>('ALL');
  const [brandHeadline, setBrandHeadline] = useState('DUKA OS | DEV TEK INNOVATION');
  const [contactPhone, setContactPhone] = useState(DEV_TEK_WHATSAPP_NUMBER);
  const [contactEmail, setContactEmail] = useState(DEV_TEK_EMAIL);
  const [demoLink, setDemoLink] = useState('https://duka-os-v6bh.onrender.com');
  const [promoOffer, setPromoOffer] = useState(
    sw ? 'Kuanzia TZS 45,000/mwezi | Majaribio Bure Siku 7' : 'From TZS 45,000/mo | 7-Day Free Trial'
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

      const width = tpl.aspect === '16:9' ? 2400 : 1800;
      const height = tpl.aspect === '9:16' ? 3200 : tpl.aspect === '16:9' ? 1350 : 2250;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Luxury Multi-Stop Gradient Backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, palette.bgStart);
      bgGrad.addColorStop(0.55, palette.bgMid);
      bgGrad.addColorStop(1, palette.bgEnd);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const glow1 = ctx.createRadialGradient(width * 0.85, height * 0.12, 40, width * 0.85, height * 0.12, width * 0.55);
      glow1.addColorStop(0, `${palette.accent}2E`);
      glow1.addColorStop(1, 'transparent');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural grid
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

      const pad = tpl.aspect === '16:9' ? 76 : 88;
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
        // WIDESCREEN 16:9 LAYOUT (2400 x 1350)
        drawRoundedRect(ctx, pad, 56, 780, 52, 26);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.strokeStyle = palette.pillBorder;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 23px Inter, system-ui, sans-serif';
        ctx.fillText(brandHeadline.toUpperCase(), pad + 28, 90);

        const leftW = 1220;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 58px Inter, system-ui, sans-serif';
        let curY = wrapCanvasText(ctx, tpl.title, pad, 178, leftW, 70, 2);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '500 28px Inter, system-ui, sans-serif';
        curY = wrapCanvasText(ctx, tpl.subtitle, pad, curY + 10, leftW, 38, 2);

        const stepCardY = curY + 26;
        const stepCardW = (leftW - 32) / 3;
        tpl.flowSteps.forEach((st, idx) => {
          const sx = pad + idx * (stepCardW + 16);
          drawRoundedRect(ctx, sx, stepCardY, stepCardW, 200, 20);
          ctx.fillStyle = palette.cardBg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = palette.accent;
          ctx.font = '900 26px Inter, system-ui, sans-serif';
          ctx.fillText(st.step, sx + 22, stepCardY + 42);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 24px Inter, system-ui, sans-serif';
          ctx.fillText(st.label, sx + 22, stepCardY + 80);

          ctx.fillStyle = '#94A3B8';
          ctx.font = '500 20px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, st.desc, sx + 22, stepCardY + 114, stepCardW - 44, 27, 3);
        });

        let bulletY = stepCardY + 244;
        tpl.bullets.forEach((b) => {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(pad + 14, bulletY - 9, 10, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '600 25px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, b, pad + 38, bulletY, leftW - 44, 34, 2);
          bulletY += 54;
        });

        // Right Column Real Device Screenshots
        const rightX = pad + leftW + 48;
        const rightW = width - rightX - pad;
        drawDeviceWindowScreenshot(ctx, primaryImg, rightX, 56, rightW, 600, tpl.primaryShotLabel, palette.pillBorder);
        drawDeviceWindowScreenshot(
          ctx,
          secondaryImg,
          rightX + 90,
          680,
          rightW - 90,
          360,
          tpl.secondaryShotLabel,
          'rgba(255,255,255,0.28)'
        );

        // Footer Bar
        const footY = height - 220;
        drawRoundedRect(ctx, pad, footY, width - pad * 2, 168, 26);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        drawRoundedRect(ctx, pad + 28, footY + 24, 720, 48, 12);
        ctx.fillStyle = palette.bgMid;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 23px Inter, system-ui, sans-serif';
        ctx.fillText(promoOffer, pad + 48, footY + 56);

        ctx.fillStyle = '#0F172A';
        ctx.font = '900 38px Inter, system-ui, sans-serif';
        ctx.fillText(`${tpl.ctaLabel}: ${contactPhone}`, pad + 28, footY + 122);

        ctx.fillStyle = '#475569';
        ctx.font = '600 22px Inter, system-ui, sans-serif';
        ctx.fillText(`${demoLink}  |  ${contactEmail}`, pad + 780, footY + 120);

        if (qrCanvas) {
          const qSize = 132;
          ctx.drawImage(qrCanvas, width - pad - qSize - 24, footY + 18, qSize, qSize);
        }
      } else {
        // PORTRAIT 4:5 (1800 x 2250) OR STORY 9:16 (1800 x 3200)
        const isStory = tpl.aspect === '9:16';

        // 1. Top Pill & Badge
        drawRoundedRect(ctx, pad, 72, 920, 60, 30);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.strokeStyle = palette.pillBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 25px Inter, system-ui, sans-serif';
        ctx.fillText(brandHeadline.toUpperCase(), pad + 32, 111);

        drawRoundedRect(ctx, width - pad - 240, 72, 240, 60, 30);
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.fillStyle = '#04121E';
        ctx.font = '900 24px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.lang === 'SW' ? 'KISWAHILI' : 'ENGLISH', width - pad - 188, 111);

        // 2. Hero Title & Subtitle
        ctx.fillStyle = '#FFFFFF';
        ctx.font = isStory ? '900 72px Inter, system-ui, sans-serif' : '900 62px Inter, system-ui, sans-serif';
        let curY = wrapCanvasText(ctx, tpl.title, pad, 212, width - pad * 2, isStory ? 84 : 74, 3);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = isStory ? '500 34px Inter, system-ui, sans-serif' : '500 30px Inter, system-ui, sans-serif';
        curY = wrapCanvasText(ctx, tpl.subtitle, pad, curY + 14, width - pad * 2, isStory ? 44 : 40, 2);

        // 3. Real System Screenshots Showcase (Dual Device Mockups)
        const shotY = curY + 30;
        const shotH = isStory ? 740 : 540;
        const mainShotW = Math.round((width - pad * 2) * 0.69);
        const sideShotW = width - pad * 2 - mainShotW - 24;

        drawDeviceWindowScreenshot(
          ctx,
          primaryImg,
          pad,
          shotY,
          mainShotW,
          shotH,
          tpl.primaryShotLabel,
          palette.pillBorder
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
        const flowY = shotY + shotH + 34;
        const flowH = isStory ? 250 : 210;
        const flowW = (width - pad * 2 - 40) / 3;

        tpl.flowSteps.forEach((st, idx) => {
          const fx = pad + idx * (flowW + 20);
          drawRoundedRect(ctx, fx, flowY, flowW, flowH, 22);
          ctx.fillStyle = palette.cardBg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.lineWidth = 2;
          ctx.stroke();

          drawRoundedRect(ctx, fx + 22, flowY + 20, 62, 42, 10);
          ctx.fillStyle = palette.accent;
          ctx.fill();
          ctx.fillStyle = '#04121E';
          ctx.font = '900 24px Inter, system-ui, sans-serif';
          ctx.fillText(st.step, fx + 36, flowY + 49);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 27px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, st.label, fx + 22, flowY + 94, flowW - 44, 32, 1);

          ctx.fillStyle = '#CBD5E1';
          ctx.font = '500 22px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, st.desc, fx + 22, flowY + 130, flowW - 44, 28, 3);
        });

        // 5. Full System Capabilities Card
        const matrixY = flowY + flowH + 28;
        const footH = isStory ? 330 : 270;
        const matrixH = height - matrixY - footH - 68;

        drawRoundedRect(ctx, pad, matrixY, width - pad * 2, matrixH, 28);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = palette.accentSoft;
        ctx.font = '900 26px Inter, system-ui, sans-serif';
        ctx.fillText(
          tpl.lang === 'SW'
            ? 'MAELEZO KAMILI YALIYOMO NDANI YA DUKA OS:'
            : 'COMPLETE CAPABILITIES INSIDE DUKA OS:',
          pad + 36,
          matrixY + 52
        );

        let by = matrixY + 106;
        const bGap = Math.max(66, Math.floor((matrixH - 165) / Math.max(1, tpl.bullets.length)));
        tpl.bullets.forEach((b) => {
          ctx.fillStyle = palette.accent;
          ctx.beginPath();
          ctx.arc(pad + 50, by - 9, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#04121E';
          ctx.font = '900 18px Inter, system-ui, sans-serif';
          ctx.fillText('✓', pad + 43, by - 3);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = isStory ? '700 30px Inter, system-ui, sans-serif' : '700 26px Inter, system-ui, sans-serif';
          wrapCanvasText(ctx, b, pad + 82, by, width - pad * 2 - 120, 34, 2);
          by += bGap;
        });

        drawRoundedRect(ctx, pad + 28, matrixY + matrixH - 72, width - pad * 2 - 56, 48, 12);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '700 22px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.targetAudience, pad + 48, matrixY + matrixH - 40);

        // 6. Clean White Contact + Offer + QR Footer
        const footY = height - footH - 40;
        drawRoundedRect(ctx, pad, footY, width - pad * 2, footH, 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        drawRoundedRect(ctx, pad + 32, footY + 24, width - pad * 2 - 300, 52, 12);
        ctx.fillStyle = palette.bgMid;
        ctx.fill();
        ctx.fillStyle = palette.accentSoft;
        ctx.font = '800 25px Inter, system-ui, sans-serif';
        ctx.fillText(promoOffer, pad + 54, footY + 59);

        ctx.fillStyle = '#0F172A';
        ctx.font = '900 48px Inter, system-ui, sans-serif';
        ctx.fillText(contactPhone, pad + 32, footY + 142);

        ctx.fillStyle = '#1E293B';
        ctx.font = '800 27px Inter, system-ui, sans-serif';
        ctx.fillText(tpl.ctaLabel.toUpperCase(), pad + 32, footY + 188);

        ctx.fillStyle = '#475569';
        ctx.font = '600 23px Inter, system-ui, sans-serif';
        ctx.fillText(`${demoLink}  |  ${contactEmail}`, pad + 32, footY + footH - 26);

        const qBoxSize = footH - 44;
        const qX = width - pad - qBoxSize - 24;
        const qY = footY + 22;
        drawRoundedRect(ctx, qX, qY, qBoxSize, qBoxSize, 18);
        ctx.fillStyle = '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.stroke();

        if (qrCanvas) {
          const qrDrawSize = qBoxSize - 40;
          ctx.drawImage(qrCanvas, qX + 20, qY + 10, qrDrawSize, qrDrawSize);
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = '900 17px Inter, system-ui, sans-serif';
        ctx.fillText('SCAN DEMO / CHAT', qX + 22, qY + qBoxSize - 10);
      }

      triggerCanvasDownload(canvas, `DUKA-OS-${tpl.id.toUpperCase()}-HD.png`);
      setExportSuccessMsg(
        sw
          ? `Poster ya HD imepakuliwa kikamilifu!`
          : `HD Poster downloaded cleanly!`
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

      // Top Branded Header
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

      // Clean Screenshot in center
      ctx.drawImage(img, 0, headerH, canvasW, drawH);

      // Bottom Contact + QR Bar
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
          ? 'Picha halisi ya mfumo yenye namba yako na QR imepakuliwa!'
          : 'Branded system screenshot with your phone and QR downloaded!'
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

  const filteredTemplates = PRO_TEMPLATES.filter((t) => langFilter === 'ALL' || t.lang === langFilter);
  const filteredScreenshots = REAL_SYSTEM_SCREENSHOTS.filter((a) => langFilter === 'ALL' || a.lang === langFilter);
  const filteredCaptions = SOCIAL_CAPTIONS.filter((c) => langFilter === 'ALL' || c.lang === langFilter);

  const privateStudioUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://duka-os-v6bh.onrender.com'}/?posters=1`;

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
        {/* Hidden high-res QR Canvas used to stamp crisp scannable QR onto exported PNG posters */}
        <div ref={hiddenQrWrapRef} className="hidden" aria-hidden="true">
          <QRCodeCanvas
            value={demoLink.trim() || 'https://duka-os-v6bh.onrender.com'}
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
                ? 'Hii ni Studio Maalumu ya Mmiliki (Haionekani kwenye Sidebar ya Wateja)'
                : 'Private Marketing Kit (Hidden From Customer POS Sidebar)'}
            </div>
          </div>

          <button
            onClick={() => handleCopyText('private-link', privateStudioUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-bold transition-colors cursor-pointer"
          >
            {copiedId === 'private-link' ? <Check className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
            {copiedId === 'private-link'
              ? sw
                ? 'Link Imenakiliwa!'
                : 'Private Link Copied!'
              : sw
                ? 'Nakili Link Yako ya Siri (?posters=1)'
                : 'Copy Private Kit Link (?posters=1)'}
          </button>
        </div>

        {/* Studio Header + Live Editor */}
        <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
                <Megaphone className="h-3.5 w-3.5" />
                {sw ? 'Studio ya Matangazo: Picha Halisi za Mfumo' : 'Pro Marketing Kit: Authentic System Screenshots'}
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                {sw
                  ? 'Poster za Kiswahili & Kiingereza Zenye Picha Halisi za DUKA OS'
                  : 'High-Conversion Kiswahili & English Posters With Real System Screens'}
              </h1>
              <p className="text-slate-300 text-xs sm:text-sm max-w-3xl">
                {sw
                  ? 'Hakuna picha za kubuni za AI. Kila poster imetumia screenshot halisi za DUKA OS pamoja na maelezo yote kuanzia POS, Stoki, Duka la QR Mtandaoni, Oda Hadi POS, Risiti, Faida, Backup na Vifurushi.'
                  : 'Zero AI-generated graphics. Every poster combines authentic DUKA OS system screenshots with complete product specifications ready for WhatsApp Status, Instagram, Facebook & LinkedIn.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'SW', 'EN'] as const).map((lf) => (
                <button
                  key={lf}
                  onClick={() => setLangFilter(lf)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    langFilter === lf
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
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
                <Phone className="h-3 w-3 text-emerald-400" />
                {sw ? 'Namba ya Simu / WhatsApp' : 'Phone / WhatsApp'}
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Tag className="h-3 w-3 text-amber-400" />
                {sw ? 'Ofa / Bei ya Kuanzia' : 'Promo Offer / Starting Price'}
              </label>
              <input
                type="text"
                value={promoOffer}
                onChange={(e) => setPromoOffer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Globe className="h-3 w-3 text-sky-400" />
                {sw ? 'Link ya Mfumo / QR Code' : 'System URL / QR Target'}
              </label>
              <input
                type="text"
                value={demoLink}
                onChange={(e) => setDemoLink(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
                <Sparkles className="h-3 w-3 text-purple-400" />
                {sw ? 'Jina la Chapa Juu ya Poster' : 'Top Brand Ribbon'}
              </label>
              <input
                type="text"
                value={brandHeadline}
                onChange={(e) => setBrandHeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>
        </div>

        {exportSuccessMsg && (
          <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shadow-xs">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{exportSuccessMsg}</span>
          </div>
        )}

        {/* Section Tabs */}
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
              ? `Poster Kamili Zenye Screenshots (${filteredTemplates.length})`
              : `Pro Screenshot Posters (${filteredTemplates.length})`}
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
              ? `Screenshots Halisi za Mfumo (${filteredScreenshots.length})`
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
              ? `Maelezo ya Kupost (Captions) (${filteredCaptions.length})`
              : `Ready-to-Post Captions (${filteredCaptions.length})`}
          </button>
        </div>

        {/* SECTION 1: PRO SCREENSHOT POSTERS */}
        {activeSection === 'pro-cards' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {filteredTemplates.map((tpl) => {
              const pal = getThemePalette(tpl.theme);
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
                        className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border"
                        style={{
                          backgroundColor: pal.pillBg,
                          borderColor: pal.pillBorder,
                          color: pal.accentSoft
                        }}
                      >
                        {brandHeadline}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-md bg-white/10 text-slate-200 text-[10px] font-bold">
                          {tpl.platformBadge}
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
                      <div className="sm:col-span-8 rounded-xl overflow-hidden border border-white/20 bg-slate-950 shadow-lg flex flex-col">
                        <div className="bg-slate-800 px-3 py-1.5 flex items-center gap-1.5 border-b border-slate-700">
                          <span className="w-2 h-2 rounded-full bg-rose-500" />
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="ml-2 text-[10px] font-bold text-slate-300 flex items-center gap-1 truncate">
                            <Monitor className="h-3 w-3 text-emerald-400 shrink-0" />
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

                      <div className="sm:col-span-4 rounded-xl overflow-hidden border border-white/20 bg-slate-950 shadow-lg flex flex-col">
                        <div className="bg-slate-800 px-2.5 py-1.5 flex items-center gap-1.5 border-b border-slate-700">
                          <Smartphone className="h-3 w-3 text-sky-400 shrink-0" />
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

                    {/* Authentic Feature Matrix */}
                    <div className="mt-4 rounded-xl bg-slate-950/75 border border-white/10 p-3.5 space-y-2">
                      <div
                        className="text-[10px] font-black uppercase tracking-wider"
                        style={{ color: pal.accentSoft }}
                      >
                        {tpl.lang === 'SW'
                          ? 'MAELEZO KAMILI YALIYOMO NDANI YA DUKA OS:'
                          : 'COMPLETE CAPABILITIES INSIDE DUKA OS:'}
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
                        style={{ backgroundColor: pal.pillBg, color: pal.accentSoft }}
                      >
                        {tpl.targetAudience}
                      </div>
                    </div>

                    {/* High-Contrast CTA Footer */}
                    <div className="mt-4 bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <span
                          className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-extrabold text-white"
                          style={{ backgroundColor: pal.bgMid }}
                        >
                          {promoOffer}
                        </span>
                        <div className="text-base sm:text-lg font-black text-slate-950 tracking-tight">
                          {contactPhone}
                        </div>
                        <div className="text-[10px] font-bold text-slate-600 truncate">
                          {tpl.ctaLabel} | {demoLink}
                        </div>
                      </div>

                      <div className="shrink-0 bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-center">
                        <QRCodeCanvas
                          value={demoLink.trim() || 'https://duka-os-v6bh.onrender.com'}
                          size={56}
                          bgColor="#FFFFFF"
                          fgColor="#0F172A"
                          level="M"
                        />
                        <div className="text-[8px] font-black text-slate-700 mt-0.5">SCAN DEMO</div>
                      </div>
                    </div>
                  </div>

                  {/* Card Export Actions */}
                  <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <ShoppingCart className="h-3.5 w-3.5 text-emerald-600" /> POS
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <QrCode className="h-3.5 w-3.5 text-blue-600" /> QR Order to POS
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <WifiOff className="h-3.5 w-3.5 text-amber-600" /> Offline + Cloud
                      </span>
                    </div>

                    <button
                      onClick={() => handleDownloadProPosterPNG(tpl)}
                      disabled={isExporting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-400" />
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
                      <div className="mt-2 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-2.5 py-1.5">
                        {sw ? 'Bora kwa: ' : 'Best for: '}
                        {shot.recommendedFor}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => handleDownloadBrandedScreenshot(shot)}
                        disabled={isExporting}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {isExporting
                          ? sw
                            ? 'Inaandaa Picha...'
                            : 'Preparing Image...'
                          : sw
                            ? 'Pakua + Namba Yako & QR Code'
                            : 'Download With Your Phone & QR'}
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
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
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
                          ? 'bg-emerald-600 text-white'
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
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition-colors"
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
