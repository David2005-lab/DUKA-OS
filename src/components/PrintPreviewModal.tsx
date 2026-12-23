import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Printer,
  X,
  FileText,
  Download,
  Sliders,
  CheckCircle,
  AlertTriangle,
  ExternalLink,
  Scale,
  Feather,
  Bluetooth,
  Share2,
  ChevronDown,
  ChevronUp,
  Info
} from 'lucide-react';
import { db } from '../db';
import { printElement } from '../utils/print';
import {
  ThermalPaperWidth,
  isBluetoothSupported,
  getPrinterPaperWidth,
  setPrinterPaperWidth,
  printBluetoothTestSlip,
  printPlainTextThermal
} from '../utils/bluetoothPrinter';

interface PrintPreviewEventDetail {
  elementId: string;
  docTitle: string;
  preferredFormat?: 'A4' | 'Thermal';
}

interface PrintPreviewModalProps {
  language: 'EN' | 'SW';
  theme: string;
}

const isLikelyMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const touchMobile = /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|Mobile/i.test(ua);
  return touchMobile || window.innerWidth < 640;
};

export default function PrintPreviewModal({ language }: PrintPreviewModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [initialElementId, setInitialElementId] = useState('');
  const [elementId, setElementId] = useState('');
  const [docTitle, setDocTitle] = useState('Document');
  const [selectedFormat, setSelectedFormat] = useState<'A4' | 'Thermal'>('A4');
  const [isTestPageMode, setIsTestPageMode] = useState(false);

  // Custom print tunings
  const [paddingMm, setPaddingMm] = useState<number>(6);
  const [inkSaver, setInkSaver] = useState(false);
  const [showMobileSettings, setShowMobileSettings] = useState(false);

  // HTML source content & diagnostics states
  const [htmlContent, setHtmlContent] = useState('');
  const [elementFound, setElementFound] = useState(false);
  const [elementCount, setElementCount] = useState(0);
  const [itemCount, setItemCount] = useState(0);
  const [containsHeavyBackgrounds, setContainsHeavyBackgrounds] = useState(false);
  const [paperWidth, setPaperWidthState] = useState<ThermalPaperWidth>(() => getPrinterPaperWidth());
  const [btPrinting, setBtPrinting] = useState(false);
  const [printNotice, setPrintNotice] = useState<{ type: 'info' | 'ok' | 'warn'; text: string } | null>(null);
  const [iframeHeight, setIframeHeight] = useState<number>(560);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const sw = language === 'SW';

  useEffect(() => {
    const handleOpenPreview = (e: Event) => {
      const customEvent = e as CustomEvent<PrintPreviewEventDetail>;
      if (customEvent.detail) {
        const { elementId: id, docTitle: title, preferredFormat } = customEvent.detail;
        setInitialElementId(id);
        setElementId(id);
        setDocTitle(title || 'Document');
        setPrintNotice(null);
        setShowMobileSettings(false);

        const isThermal = preferredFormat
          ? preferredFormat === 'Thermal'
          : id.toLowerCase().includes('receipt') ||
            id.toLowerCase().includes('pos') ||
            (title || '').toLowerCase().includes('receipt') ||
            id.toLowerCase().includes('slip');

        setSelectedFormat(isThermal ? 'Thermal' : 'A4');
        setPaddingMm(isThermal ? 3 : 8);
        setIsTestPageMode(false);
        setIsOpen(true);
      }
    };

    window.addEventListener('open-print-preview', handleOpenPreview);
    return () => {
      window.removeEventListener('open-print-preview', handleOpenPreview);
    };
  }, []);

  // Dynamically resolve target element depending on active format selection
  useEffect(() => {
    if (!isOpen || !initialElementId) return;

    if (selectedFormat === 'Thermal') {
      const thermalDomElement = document.getElementById('receipt-printable-canvas');
      setElementId(thermalDomElement ? 'receipt-printable-canvas' : initialElementId);
    } else {
      if (initialElementId === 'receipt-printable-canvas') {
        const a4Candidates = [
          'printable-area-canvas',
          'doc-printer-canvas',
          'quotation-printable-canvas',
          'financial-statement-canvas'
        ];
        const foundCandidate = a4Candidates.find((id) => document.getElementById(id));
        setElementId(foundCandidate || initialElementId);
      } else {
        setElementId(initialElementId);
      }
    }
  }, [selectedFormat, initialElementId, isOpen]);

  // Measure iframe content height so mobile users scroll smoothly in ONE outer scroll container
  const syncIframeHeight = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !doc.body) return;
      const bodyH = doc.body.scrollHeight || 0;
      const docH = doc.documentElement?.scrollHeight || 0;
      const measured = Math.max(bodyH, docH, selectedFormat === 'Thermal' ? 380 : 520);
      setIframeHeight(Math.min(measured + 20, 4200));
    } catch {
      // Ignore cross-origin edge cases
    }
  }, [selectedFormat]);

  // Update dynamic document preview inside modal whenever inputs change
  useEffect(() => {
    if (!isOpen) return;
    if (!isTestPageMode && !elementId) return;

    const stylesheets = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((el) => {
        if (el.tagName === 'LINK') {
          const href = el.getAttribute('href');
          if (href && !href.startsWith('http') && !href.startsWith('//')) {
            const absoluteHref = new URL(href, window.location.origin).href;
            return `<link rel="stylesheet" href="${absoluteHref}">`;
          }
        }
        return el.outerHTML;
      })
      .join('\n');

    const thermalCssWidth = paperWidth === '58mm' ? '58mm' : '80mm';

    const sharedStyle = `
      <style>
        html, body {
          background-color: #ffffff !important;
          color: #000000 !important;
          margin: 0 !important;
          padding: 0 !important;
          width: 100% !important;
          overflow-x: hidden !important;
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .custom-print-canvas {
          box-sizing: border-box !important;
          background: #ffffff !important;
          color: #000000 !important;
          width: 100% !important;
          padding: ${paddingMm}mm !important;
          margin: 0 auto !important;
        }
        .custom-print-canvas, .custom-print-canvas * {
          max-width: 100% !important;
          box-sizing: border-box !important;
          word-wrap: break-word !important;
          overflow-wrap: break-word !important;
        }
        /* Override outer global #receipt-printable-canvas lock so 58mm/80mm preview stays crisp */
        #receipt-printable-canvas {
          width: 100% !important;
          min-width: 0 !important;
          max-width: 100% !important;
          border: none !important;
          box-shadow: none !important;
          padding: 0 !important;
          margin: 0 auto !important;
        }
        /* Ensure dark-mode utility classes still render crisp black text on white paper */
        .dark\\:text-white, .dark\\:text-slate-100, .dark\\:text-slate-200, .dark\\:text-slate-300 {
          color: #0f172a !important;
        }
        .dark\\:bg-slate-950, .dark\\:bg-slate-900, .dark\\:bg-slate-900\\/60 {
          background-color: #ffffff !important;
        }
        ${inkSaver ? `
          * {
            color: #000000 !important;
            background-color: #ffffff !important;
            background-image: none !important;
            border-color: #000000 !important;
            box-shadow: none !important;
            text-shadow: none !important;
          }
          .bg-slate-800, .bg-slate-700, .bg-slate-100, .bg-slate-50 {
            background-color: #f8fafc !important;
            color: #000000 !important;
          }
        ` : ''}
        ${selectedFormat === 'Thermal' ? `
          .custom-print-canvas {
            width: 100% !important;
            max-width: ${thermalCssWidth} !important;
            margin: 0 auto !important;
            padding: ${Math.min(paddingMm, 6)}mm !important;
            font-size: ${paperWidth === '58mm' ? '10px' : '11px'} !important;
          }
        ` : ''}
        button, .no-print, .no-print-area {
          display: none !important;
        }
        @page {
          size: ${selectedFormat === 'Thermal' ? `${thermalCssWidth} auto` : 'A4 portrait'};
          margin: ${selectedFormat === 'Thermal' ? '2mm' : '10mm'} !important;
        }
      </style>
    `;

    let finalHtml = '';

    if (isTestPageMode) {
      setElementFound(true);
      setElementCount(58);
      setItemCount(12);
      setContainsHeavyBackgrounds(false);

      const testContent = `
        <div class="space-y-4 text-center font-mono text-[11px] leading-tight text-black bg-white select-none">
          <div class="border border-black p-2 relative text-center">
            <span class="absolute top-0 left-0 bg-black text-white text-[8px] px-0.5">X:0</span>
            <span class="absolute top-0 right-0 bg-black text-white text-[8px] px-0.5">X:max</span>
            <div class="font-extrabold text-[12px] uppercase">ALIGNMENT TEST PATTERN</div>
            <div class="text-[9px] text-slate-600">${selectedFormat === 'Thermal' ? `${thermalCssWidth} Thermal` : 'A4'} Config</div>
          </div>
          <div class="flex justify-between border-b border-dashed border-gray-400 py-1 font-bold text-[9px]">
            <span>[LEFT EDGE]</span>
            <span>[RIGHT EDGE]</span>
          </div>
          <div class="space-y-1">
            <div class="text-[9px] uppercase font-bold text-slate-500">Center Alignment Check</div>
            <div class="flex justify-center items-center gap-1 font-bold text-black">
              <span>◀---- [</span>
              <span class="font-black text-[13px] text-black">┼</span>
              <span>] ----▶</span>
            </div>
          </div>
          <div class="space-y-1.5 text-left border-y border-black py-2 my-2">
            <div class="text-[9px] uppercase font-bold text-slate-800 text-center mb-1">Line Weight Test</div>
            <div class="space-y-1"><div class="text-[8px]">1.0pt Solid</div><div style="height:1px; background-color:black;"></div></div>
            <div class="space-y-1"><div class="text-[8px]">2.0pt Medium</div><div style="height:2px; background-color:black;"></div></div>
            <div class="space-y-1"><div class="text-[8px]">Dashed Tear Line</div><div class="border-t border-dashed border-black w-full"></div></div>
          </div>
          <div class="space-y-1 text-left">
            <div class="text-[8px]">8px Micro - Terms & ref</div>
            <div class="text-[10px]">10px Compact - Item line</div>
            <div class="text-[11px] font-bold">11px Bold - Totals</div>
            <div class="text-[14px] font-extrabold font-sans text-center">14px RECEIPT TITLE</div>
          </div>
          <div class="bg-black text-white p-2 text-center rounded">
            <div class="font-extrabold text-[10px]">HIGH-CONTRAST DENSITY TEST</div>
            <div class="text-[8px]">Checks print head heat & clarity</div>
          </div>
          <div class="border-t border-dashed border-black pt-2 text-[9px] text-center space-y-1 text-slate-600">
            <div class="font-bold">VIPIMO VYA RISITI - SAWA</div>
            <div>Roll Width: ${thermalCssWidth}</div>
          </div>
        </div>
      `;

      finalHtml = `
        <!DOCTYPE html>
        <html class="light bg-white text-black">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            ${stylesheets}
            ${sharedStyle}
          </head>
          <body>
            <div class="custom-print-canvas">
              ${testContent}
            </div>
          </body>
        </html>
      `;
    } else {
      const sourceElem = document.getElementById(elementId);
      if (!sourceElem) {
        setElementFound(false);
        setHtmlContent('');
        return;
      }

      setElementFound(true);

      const childNodes = sourceElem.querySelectorAll('*');
      setElementCount(childNodes.length);

      const checkTrs = sourceElem.querySelectorAll('tbody tr');
      setItemCount(checkTrs.length || sourceElem.querySelectorAll('.grid > div').length || 0);

      const hasDarkBg =
        sourceElem.className.includes('dark:') ||
        !!sourceElem.querySelector('.bg-slate-900, .bg-slate-950, .bg-black');
      setContainsHeavyBackgrounds(hasDarkBg);

      finalHtml = `
        <!DOCTYPE html>
        <html class="light bg-white text-black">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${docTitle}</title>
            ${stylesheets}
            ${sharedStyle}
          </head>
          <body>
            <div class="custom-print-canvas">
              ${sourceElem.innerHTML}
            </div>
          </body>
        </html>
      `;
    }

    setHtmlContent(finalHtml);

    if (iframeRef.current) {
      const iframeDoc = iframeRef.current.contentDocument || iframeRef.current.contentWindow?.document;
      if (iframeDoc) {
        iframeDoc.open();
        iframeDoc.write(finalHtml);
        iframeDoc.close();
      }
    }

    // Re-measure iframe height as fonts, logos, and SVGs settle
    const timers = [80, 220, 500, 1000].map((delay) => window.setTimeout(syncIframeHeight, delay));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isOpen, elementId, selectedFormat, paperWidth, paddingMm, inkSaver, isTestPageMode, docTitle, syncIframeHeight]);

  if (!isOpen) return null;

  const logPrintEvent = (suffix?: string) => {
    db.addPrintLog({
      documentId: isTestPageMode ? 'TEST-PAGE' : docTitle.split('_')[1] || docTitle || 'N/A',
      documentTitle: isTestPageMode
        ? `Calibration Test Pattern${suffix ? ` (${suffix})` : ''}`
        : `${docTitle}${suffix ? ` (${suffix})` : ''}`,
      printerType: selectedFormat,
      inkSaver,
      triggeredBy: db.getCurrentUser()?.email || 'System'
    });
    window.dispatchEvent(new Event('storage'));
  };

  // Unified primary print handler:
  // On mobile/touch phones, prefer direct DOM @media print (far more reliable than hidden iframe print on Android Chrome & iOS Safari!)
  const handleSmartPrint = () => {
    setPrintNotice(null);

    const mobile = isLikelyMobileDevice();
    const thermalW = selectedFormat === 'Thermal' ? paperWidth : undefined;

    if (mobile && !isTestPageMode && elementFound) {
      printElement(elementId, docTitle, true, thermalW, inkSaver, paddingMm);
      logPrintEvent('Mobile Direct');
      setPrintNotice({
        type: 'info',
        text: sw
          ? 'Dirisha la kuchapa (Print / Save as PDF) limefunguliwa. Kama halionekani, tumia "BT" kwa printa ya Bluetooth au "Shiriki / Hifadhi".'
          : 'System Print / Save as PDF triggered. If nothing opens, use Bluetooth Print or Share / Save receipt.'
      });
      return;
    }

    if (iframeRef.current) {
      try {
        iframeRef.current.contentWindow?.focus();
        iframeRef.current.contentWindow?.print();
        logPrintEvent();
        db.logAudit('TRANSFER', 'Printer', `Executed system print for ${docTitle}`, db.getCurrentUser()?.email || 'System');
      } catch (err) {
        console.error('[Print Preview] Iframe print failed, falling back to direct print', err);
        if (!isTestPageMode && elementFound) {
          printElement(elementId, docTitle, true, thermalW, inkSaver, paddingMm);
          logPrintEvent('Direct Fallback');
        } else {
          setPrintNotice({
            type: 'warn',
            text: sw
              ? 'Kivinjari kimeshindwa kufungua print moja kwa moja. Tumia "Shiriki / Hifadhi" au "Dirisha Jipya".'
              : 'Direct preview print failed. Use "Save / Share" or "New Window".'
          });
        }
      }
    } else if (!isTestPageMode && elementFound) {
      printElement(elementId, docTitle, true, thermalW, inkSaver, paddingMm);
      logPrintEvent('Direct Fallback');
    }
  };

  // Backup New Window Print (no jarring alert())
  const handlePopupWindowPrint = () => {
    setPrintNotice(null);
    try {
      const printWindow = window.open('', '_blank', 'width=900,height=800,scrollbars=yes');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.write(`
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.focus();
                window.print();
              }, 350);
            };
          </script>
        `);
        printWindow.document.close();
        logPrintEvent('New Window');
        db.logAudit('TRANSFER', 'Printer', `Executed fail-safe new-window print for ${docTitle}`, db.getCurrentUser()?.email || 'System');
      } else {
        // Gracefully fall back to direct DOM print or show inline notice
        if (!isTestPageMode && elementFound) {
          printElement(elementId, docTitle, true, selectedFormat === 'Thermal' ? paperWidth : undefined, inkSaver, paddingMm);
          logPrintEvent('Direct Fallback');
          setPrintNotice({
            type: 'info',
            text: sw
              ? 'Kivinjari kilizuia dirisha jipya, hivyo tumefungua njia ya moja kwa moja ya kuchapa (Direct Print).'
              : 'Pop-up was blocked, so direct print mode was triggered instead.'
          });
        } else {
          setPrintNotice({
            type: 'warn',
            text: sw
              ? 'Kivinjari kilizuia dirisha jipya. Tumia "Hifadhi / Shiriki" kupata faili ya risiti.'
              : 'Pop-up was blocked by your browser. Use "Save / Share" to export this receipt.'
          });
        }
      }
    } catch (e) {
      console.error('[Print Preview] Popup print errored:', e);
      if (!isTestPageMode && elementFound) {
        printElement(elementId, docTitle, true, selectedFormat === 'Thermal' ? paperWidth : undefined, inkSaver, paddingMm);
        logPrintEvent('Direct Fallback');
      }
    }
  };

  // Share or download receipt HTML (great on Android/iOS!)
  const handleDownloadOrShareFile = async (preferShare: boolean = false) => {
    setPrintNotice(null);
    const safeName = `${docTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}_Receipt.html`;
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });

    if (preferShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([blob], safeName, { type: 'text/html' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: docTitle,
            files: [file]
          });
          logPrintEvent('Shared File');
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        // Fall through to normal file download
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 150);

    logPrintEvent('Saved File');
    db.logAudit('TRANSFER', 'Printer', `Downloaded receipt file for ${docTitle}`, db.getCurrentUser()?.email || 'System');
    setPrintNotice({
      type: 'ok',
      text: sw
        ? 'Faili ya risiti imepakuliwa! Unaweza kuifungua au kuichapa wakati wowote.'
        : 'Receipt file saved! You can open, share, or print it anytime.'
    });
  };

  const handleBluetoothPrint = async () => {
    setBtPrinting(true);
    setPrintNotice(null);
    try {
      if (isTestPageMode) {
        await printBluetoothTestSlip(db.getProfile()?.name || 'DUKA OS');
      } else {
        const sourceElem = document.getElementById(elementId);
        const rawText = sourceElem?.innerText || docTitle;
        await printPlainTextThermal(docTitle, rawText);
      }
      logPrintEvent(`Bluetooth ${paperWidth}`);
      setPrintNotice({
        type: 'ok',
        text: sw
          ? `Risiti imetumwa kwenye Printa ya Bluetooth (${paperWidth}).`
          : `Sent to Bluetooth Thermal Printer (${paperWidth}).`
      });
    } catch (err) {
      setPrintNotice({
        type: 'warn',
        text: err instanceof Error
          ? err.message
          : sw
          ? 'Imeshindikana kutuma kwenye printa ya Bluetooth.'
          : 'Bluetooth printing failed.'
      });
    } finally {
      setBtPrinting(false);
    }
  };

  const selectThermalWidth = (width: ThermalPaperWidth) => {
    setSelectedFormat('Thermal');
    setPrinterPaperWidth(width);
    setPaperWidthState(width);
    setPaddingMm(width === '58mm' ? 2 : 3);
  };

  const t = {
    modalTitle: sw ? 'Hakiki & Chapa Risiti' : 'Print Preview & Receipt',
    settingsHeader: sw ? 'Mipangilio ya Kuchapa' : 'Print Settings',
    format: sw ? 'Ukubwa wa Karatasi:' : 'Paper Format:',
    formatA4: sw ? 'A4 (Kawaida)' : 'A4 Standard',
    formatThermal: sw ? `Risiti (${paperWidth})` : `Thermal (${paperWidth})`,
    margins: sw ? 'Pambizo (Margins):' : 'Margin Spacing:',
    inkSaverTitle: sw ? 'Hali ya Kuokoa Wino (Eco)' : 'Eco Ink-Saver Mode',
    inkSaverDesc: sw
      ? 'Inaondoa rangi nzito na kuacha maandishi meusi safi kwenye karatasi nyeupe.'
      : 'Removes heavy dark backgrounds for crisp black-on-white printing.',
    diagnosticsTitle: sw ? 'Ukaguzi wa Nyaraka' : 'Document Checks',
    diagnosticsCheckNode: sw ? 'Hali ya Risiti' : 'Canvas Ready',
    diagnosticsElements: sw ? 'Vipengele' : 'Markup Nodes',
    diagnosticsQuality: sw ? 'Wino' : 'Ink Audit',
    diagnosticsItems: sw ? 'Mistari' : 'Line Items',
    checkOk: sw ? '✓ Tayari' : '✓ Ready',
    checkFail: sw ? '✗ Haipo' : '✗ Missing',
    checkWarning: sw ? '⚠ Nzito' : '⚠ Heavy',
    checkNormal: sw ? '✓ Safi' : '✓ Optimal',
    printPrimary: sw ? 'Chapa / Save PDF' : 'Print / Save PDF',
    printFallback: sw ? 'Dirisha Jipya (Mbadala)' : 'Print via New Window',
    downloadHTML: sw ? 'Hifadhi / Pakua Risiti' : 'Save Receipt File',
    shareReceipt: sw ? 'Shiriki / Hifadhi' : 'Share / Save',
    close: sw ? 'Funga' : 'Close',
    noCanvas: sw
      ? 'Risiti haijapatikana kwa sasa. Tafadhali fungua mauzo au nyaraka husika kwanza.'
      : 'Document canvas not found. Open the receipt or invoice view first.'
  };

  const canShareFiles = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const btSupported = isBluetoothSupported();

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setIsOpen(false);
        }
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center p-0 sm:p-4 bg-slate-950/45 backdrop-blur-sm"
    >
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 sm:border border-slate-200/90 dark:border-slate-800 rounded-none sm:rounded-2xl shadow-2xl flex flex-col h-[100dvh] sm:h-[92vh] max-h-[100dvh] sm:max-h-[92vh] text-xs font-sans overflow-hidden">
        {/* Sticky Top Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-50/90 dark:bg-slate-950 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
              <Printer className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate leading-tight">
                {t.modalTitle}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">{docTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="h-10 w-10 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer shrink-0 transition-colors"
            aria-label={t.close}
            title={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Inline Status Notice (replaces jarring alerts) */}
        {printNotice && (
          <div
            className={`px-3.5 py-2 text-[11px] font-semibold flex items-start justify-between gap-2 border-b shrink-0 ${
              printNotice.type === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : printNotice.type === 'warn'
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-blue-50 text-blue-900 border-blue-200'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span className="leading-snug">{printNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setPrintNotice(null)}
              className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Quick Mobile Paper Size Bar + Settings Toggle */}
        <div className="sm:hidden flex items-center justify-between gap-2 px-3 py-2 bg-white border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setSelectedFormat('A4');
                setPaddingMm(8);
              }}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                selectedFormat === 'A4' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              A4
            </button>
            <button
              type="button"
              onClick={() => selectThermalWidth('80mm')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                selectedFormat === 'Thermal' && paperWidth === '80mm'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600'
              }`}
            >
              80mm
            </button>
            <button
              type="button"
              onClick={() => selectThermalWidth('58mm')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                selectedFormat === 'Thermal' && paperWidth === '58mm'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600'
              }`}
            >
              58mm
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMobileSettings((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              showMobileSettings
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>{sw ? 'Mipangilio' : 'Settings'}</span>
            {showMobileSettings ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Main Scrollable Body: Single smooth scroll on mobile, side-by-side on desktop */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-y-auto overscroll-contain sm:overflow-hidden bg-slate-100/80 dark:bg-slate-950/40">
          {/* Preview Panel (Auto-height iframe on mobile so user scrolls with one finger!) */}
          <div className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto p-3 sm:p-5 flex flex-col items-center sm:border-r border-slate-200 dark:border-slate-800/80 shrink-0 sm:shrink">
            <div className="w-full max-w-xl flex justify-between items-center mb-2 px-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <span>{sw ? 'Mwonekano wa Risiti' : 'Live Print Preview'}</span>
              <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                <Scale className="h-3 w-3" />
                <span>{selectedFormat === 'Thermal' ? `${paperWidth} Roll` : 'A4 Portrait'}</span>
              </span>
            </div>

            {elementFound ? (
              <div
                className={`w-full bg-white text-black shadow-lg border transition-all duration-200 mx-auto overflow-hidden ${
                  selectedFormat === 'Thermal'
                    ? paperWidth === '58mm'
                      ? 'max-w-[248px] border-slate-300 border-dashed rounded-md'
                      : 'max-w-[330px] border-slate-300 border-dashed rounded-md'
                    : 'max-w-2xl border-slate-200 rounded-lg'
                }`}
              >
                <iframe
                  ref={iframeRef}
                  id="print-preview-iframe-element"
                  title="Duka OS Print Preview"
                  onLoad={syncIframeHeight}
                  style={{ height: `${iframeHeight}px` }}
                  className="w-full border-none bg-white block"
                  src="about:blank"
                />
                {selectedFormat === 'Thermal' && (
                  <div className="h-2.5 bg-gradient-to-t from-slate-200/60 to-transparent border-t border-dashed border-slate-300 pointer-events-none" />
                )}
              </div>
            ) : (
              <div className="p-8 text-center max-w-sm text-slate-500 dark:text-slate-400 space-y-3 bg-white rounded-xl border border-slate-200">
                <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
                <p className="font-bold text-xs text-slate-800">{t.noCanvas}</p>
                <code className="text-[10px] block font-mono bg-slate-100 p-1.5 rounded select-all">
                  ID: {elementId}
                </code>
              </div>
            )}

            {/* Mobile helper scroll spacing */}
            <div className="h-4 sm:hidden shrink-0" />
          </div>

          {/* Right Panel: Settings, Diagnostics & Desktop Action Buttons */}
          <div
            className={`${
              showMobileSettings ? 'block' : 'hidden sm:block'
            } w-full sm:w-[320px] md:w-[360px] p-4 bg-white dark:bg-slate-900 sm:overflow-y-auto shrink-0 border-t sm:border-t-0 border-slate-200 dark:border-slate-800 space-y-4`}
          >
            {/* Sec 1: Sizing config fields */}
            <div className="space-y-3 border-b pb-3 border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-extrabold text-xs uppercase tracking-wide">
                <Sliders className="h-4 w-4" />
                <span>{t.settingsHeader}</span>
              </div>

              {/* Layout selector */}
              <div className="space-y-1.5 pt-1">
                <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                  {t.format}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFormat('A4');
                      setPaddingMm(8);
                    }}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center gap-1 justify-center border cursor-pointer transition-all ${
                      selectedFormat === 'A4'
                        ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                    <span className="text-[10px]">{t.formatA4}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectThermalWidth('80mm')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center gap-1 justify-center border cursor-pointer transition-all ${
                      selectedFormat === 'Thermal' && paperWidth === '80mm'
                        ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Feather className="h-4 w-4" />
                    <span className="text-[10px]">80mm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectThermalWidth('58mm')}
                    className={`py-2 px-2 rounded-xl font-bold flex flex-col items-center gap-1 justify-center border cursor-pointer transition-all ${
                      selectedFormat === 'Thermal' && paperWidth === '58mm'
                        ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Feather className="h-4 w-4" />
                    <span className="text-[10px]">58mm</span>
                  </button>
                </div>
              </div>

              {/* Margin slider */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[10px] font-bold uppercase text-slate-500">
                  <span>{t.margins}</span>
                  <span className="text-slate-900 dark:text-slate-100 font-mono">{paddingMm}mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={paddingMm}
                  onChange={(e) => setPaddingMm(parseInt(e.target.value, 10))}
                  className="w-full accent-slate-900 h-2 cursor-pointer bg-slate-200 rounded-lg"
                />
              </div>

              {/* Eco Ink Saver */}
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={inkSaver}
                  onChange={(e) => setInkSaver(e.target.checked)}
                  className="accent-slate-900 rounded h-4 w-4 mt-0.5"
                />
                <div className="text-[11px] leading-tight flex-1">
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">{t.inkSaverTitle}</span>
                  <span className="text-slate-500 text-[10px] block mt-0.5">{t.inkSaverDesc}</span>
                </div>
              </label>
            </div>

            {/* Alignment test toggle */}
            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
              <span className="font-bold text-[10px] text-slate-600 uppercase tracking-wider block">
                {sw ? 'Jaribio la Mpangilio' : 'Alignment Test Slip'}
              </span>
              <button
                type="button"
                onClick={() => setIsTestPageMode((v) => !v)}
                className={`w-full py-2 px-3 rounded-lg text-[10px] font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  isTestPageMode
                    ? 'bg-slate-900 hover:bg-slate-800 text-white'
                    : 'bg-white border border-slate-300 hover:bg-slate-100 text-slate-800'
                }`}
              >
                <CheckCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isTestPageMode
                    ? sw
                      ? 'Rudi Kwenye Risiti'
                      : 'Return to Receipt'
                    : sw
                    ? 'Pima Ukurasa wa Jaribio'
                    : 'Load Test Pattern'}
                </span>
              </button>
            </div>

            {/* Diagnostics summary */}
            <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
              <span className="font-bold text-[10px] text-slate-700 tracking-wide uppercase block">
                {t.diagnosticsTitle}
              </span>
              <div className="flex justify-between text-[11px] py-0.5 border-b border-slate-200/60">
                <span className="text-slate-500">{t.diagnosticsCheckNode}</span>
                <span className={`font-bold ${elementFound ? 'text-emerald-700' : 'text-red-600'}`}>
                  {elementFound ? t.checkOk : t.checkFail}
                </span>
              </div>
              <div className="flex justify-between text-[11px] py-0.5 border-b border-slate-200/60">
                <span className="text-slate-500">{t.diagnosticsElements}</span>
                <span className="font-bold text-slate-800 font-mono text-[10px]">{elementCount}</span>
              </div>
              <div className="flex justify-between text-[11px] py-0.5 border-b border-slate-200/60">
                <span className="text-slate-500">{t.diagnosticsQuality}</span>
                <span className="font-bold text-slate-800">
                  {containsHeavyBackgrounds ? t.checkWarning : t.checkNormal}
                </span>
              </div>
              <div className="flex justify-between text-[11px] py-0.5">
                <span className="text-slate-500">{t.diagnosticsItems}</span>
                <span className="font-bold text-slate-800 font-mono text-[10px]">{itemCount}</span>
              </div>
            </div>

            {/* Secondary action buttons (always available on mobile when Settings expanded, and desktop) */}
            <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSmartPrint}
                disabled={!elementFound}
                className="hidden sm:flex w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold uppercase rounded-xl items-center justify-center gap-2 cursor-pointer transition-colors shadow-md text-[11px] tracking-wide"
              >
                <Printer className="h-4 w-4" />
                <span>{t.printPrimary}</span>
              </button>

              {btSupported && (
                <button
                  type="button"
                  disabled={btPrinting || (!elementFound && !isTestPageMode)}
                  onClick={() => void handleBluetoothPrint()}
                  className="hidden sm:flex w-full py-2.5 px-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold uppercase rounded-xl items-center justify-center gap-1.5 cursor-pointer text-[11px]"
                >
                  <Bluetooth className="h-4 w-4" />
                  <span>{btPrinting ? (sw ? 'Inatuma BT...' : 'Sending BT...') : `Bluetooth (${paperWidth})`}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handlePopupWindowPrint}
                disabled={!elementFound}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-bold rounded-xl flex items-center justify-center gap-2 border border-slate-300 cursor-pointer transition-colors text-[11px]"
              >
                <ExternalLink className="h-4 w-4 text-slate-600" />
                <span>{t.printFallback}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadOrShareFile(false)}
                disabled={!elementFound}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors text-[11px]"
              >
                <Download className="h-4 w-4" />
                <span>{t.downloadHTML}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="hidden sm:block w-full py-2 px-3 text-slate-500 hover:text-slate-800 hover:bg-slate-100 font-bold uppercase tracking-wide cursor-pointer rounded-xl transition-colors"
              >
                {t.close}
              </button>
            </div>

            {/* Mobile tip inside settings */}
            <p className="sm:hidden text-[10.5px] leading-relaxed text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              {sw
                ? 'Ushauri wa simu: Kwenye Android/iPhone, bonyeza "Chapa / PDF" hapa chini kuhifadhi PDF au kuchapa kwa Wi-Fi, tumia "BT" kwa printa ya Bluetooth (58mm/80mm), au "Shiriki / Hifadhi" kutuma risiti.'
                : 'Mobile tip: Tap "Print / PDF" below to print or save PDF, use "BT" for 58mm/80mm Bluetooth thermal printers, or "Share / Save" to send the receipt.'}
            </p>
          </div>
        </div>

        {/* Sticky Mobile Bottom Action Bar (Always reachable by thumb!) */}
        <div className="sm:hidden border-t border-slate-200 bg-white px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shrink-0 shadow-[0_-4px_12px_rgba(15,23,42,0.06)]">
          <div className={`grid gap-2 ${btSupported ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={handleSmartPrint}
              disabled={!elementFound}
              className="min-h-[46px] px-2.5 rounded-xl bg-slate-900 active:bg-slate-800 disabled:opacity-45 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span className="truncate">{sw ? 'Chapa / PDF' : 'Print / PDF'}</span>
            </button>

            {btSupported && (
              <button
                type="button"
                disabled={btPrinting || (!elementFound && !isTestPageMode)}
                onClick={() => void handleBluetoothPrint()}
                className="min-h-[46px] px-2 rounded-xl bg-teal-700 active:bg-teal-800 disabled:opacity-45 text-white font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow-sm"
              >
                <Bluetooth className="h-4 w-4 shrink-0" />
                <span className="truncate">{btPrinting ? '...' : `BT ${paperWidth}`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleDownloadOrShareFile(canShareFiles)}
              disabled={!elementFound}
              className="min-h-[46px] px-2.5 rounded-xl bg-slate-100 active:bg-slate-200 disabled:opacity-45 text-slate-900 border border-slate-300 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {canShareFiles ? <Share2 className="h-4 w-4 shrink-0" /> : <Download className="h-4 w-4 shrink-0" />}
              <span className="truncate">{canShareFiles ? (sw ? 'Shiriki' : 'Share') : (sw ? 'Hifadhi' : 'Save')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
