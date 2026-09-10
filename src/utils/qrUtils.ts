/**
 * QR Code & Label Generation Utilities
 * Provides helpers for opening the QR Studio modal from any view,
 * exporting QR codes to PNG/SVG, copying to clipboard, sharing via Web Share API,
 * and printing high-density adhesive thermal labels and shelf price tags.
 */

import { Product, Invoice } from '../types';

export type QRTargetType = 'product' | 'invoice' | 'custom';

export interface QRGeneratorEventDetail {
  type?: QRTargetType;
  product?: Product;
  invoice?: Invoice;
  customCode?: string;
  customTitle?: string;
}

const OPEN_QR_MODAL_EVENT = 'duka-open-qr-studio';

/**
 * Dispatch global event to open the QR Generator Modal
 */
export function openQRGenerator(detail?: QRGeneratorEventDetail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<QRGeneratorEventDetail>(OPEN_QR_MODAL_EVENT, { detail }));
  }
}

/**
 * Subscribe to open QR Generator events
 */
export function onOpenQRGenerator(callback: (detail: QRGeneratorEventDetail) => void) {
  if (typeof window === 'undefined') return () => {};

  const handler = (e: Event) => {
    const customEvent = e as CustomEvent<QRGeneratorEventDetail>;
    callback(customEvent.detail || {});
  };

  window.addEventListener(OPEN_QR_MODAL_EVENT, handler);
  return () => window.removeEventListener(OPEN_QR_MODAL_EVENT, handler);
}

/**
 * Convert an SVG DOM Element to a high-resolution PNG data URL or Blob
 */
export async function svgToPngBlob(
  svgElement: SVGSVGElement,
  scale: number = 3,
  backgroundColor: string = '#ffffff'
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      const xmlSerializer = new XMLSerializer();
      const svgString = xmlSerializer.serializeToString(svgElement);
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const width = (svgElement.clientWidth || 256) * scale;
        const height = (svgElement.clientHeight || 256) * scale;
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Failed to get 2d context for canvas'));
          return;
        }

        // Fill background color
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, width, height);

        // Draw image onto canvas
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);

        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Canvas toBlob failed'));
          }
        }, 'image/png');
      };

      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };

      img.src = url;
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Download a Blob or DataURL as a file
 */
export function downloadFile(blobOrUrl: Blob | string, filename: string) {
  const link = document.createElement('a');
  if (typeof blobOrUrl === 'string') {
    link.href = blobOrUrl;
  } else {
    link.href = URL.createObjectURL(blobOrUrl);
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof blobOrUrl !== 'string') {
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}

/**
 * Copy image Blob directly to system clipboard
 */
export async function copyImageToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('Clipboard image copy not supported or permitted in this context', err);
    return false;
  }
}

/**
 * Copy plain text to clipboard
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const input = document.createElement('textarea');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    const success = document.execCommand('copy');
    document.body.removeChild(input);
    return success;
  } catch (err) {
    console.warn('Failed to copy text to clipboard', err);
    return false;
  }
}

/**
 * Share image and payload via native Web Share API
 */
export async function shareQRCode(
  title: string,
  text: string,
  imageBlob?: Blob,
  url?: string
): Promise<boolean> {
  if (typeof navigator.share !== 'function') {
    return false;
  }

  try {
    const shareData: ShareData = {
      title,
      text,
      url: url || window.location.origin
    };

    if (imageBlob && navigator.canShare) {
      const file = new File([imageBlob], 'duka-qr-code.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        shareData.files = [file];
      }
    }

    await navigator.share(shareData);
    return true;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      // User cancelled share
      return true;
    }
    console.warn('Web Share failed', err);
    return false;
  }
}

/**
 * Print a target element or thermal tag
 */
export function printLabelElement(containerElement: HTMLElement, title: string = 'Label'): void {
  const printWindow = window.open('', '_blank', 'width=600,height=600');
  if (!printWindow) {
    window.print();
    return;
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>${title}</title>
        <style>
          @page {
            margin: 3mm;
            size: auto;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          }
          body {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            background: #ffffff;
            color: #000000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .printable-label {
            width: 100%;
            max-width: 320px;
            margin: 0 auto;
            page-break-inside: avoid;
          }
          @media print {
            body {
              min-height: auto;
            }
          }
        </style>
      </head>
      <body>
        <div class="printable-label">
          ${containerElement.innerHTML}
        </div>
        <script>
          window.onload = function() {
            window.focus();
            setTimeout(function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }, 300);
          };
        </script>
      </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}
