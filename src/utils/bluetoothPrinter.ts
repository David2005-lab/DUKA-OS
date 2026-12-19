/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Web Bluetooth ESC/POS Thermal Printer Engine (58mm & 80mm Portable Printers)
 * Powered by DEV TEK INNOVATION
 */

export type ThermalPaperWidth = '58mm' | '80mm';

const PAPER_WIDTH_KEY = 'SmartERP_ThermalPaperWidth';
const PRINTER_NAME_KEY = 'SmartERP_LastBluetoothPrinterName';

const KNOWN_THERMAL_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb'
];

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<BluetoothRemoteGATTServerLike>;
    disconnect: () => void;
  };
  addEventListener: (type: string, listener: () => void) => void;
}

interface BluetoothRemoteGATTServerLike {
  connected: boolean;
  getPrimaryServices: () => Promise<BluetoothRemoteGATTServiceLike[]>;
}

interface BluetoothRemoteGATTServiceLike {
  getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLike[]>;
}

interface BluetoothRemoteGATTCharacteristicLike {
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

let activeDevice: BluetoothDeviceLike | null = null;
let activeCharacteristic: BluetoothRemoteGATTCharacteristicLike | null = null;

function notifyPrinterChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('bluetooth-printer-status'));
  }
}

export function isBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function getPrinterPaperWidth(): ThermalPaperWidth {
  if (typeof localStorage === 'undefined') return '58mm';
  const saved = localStorage.getItem(PAPER_WIDTH_KEY);
  return saved === '80mm' ? '80mm' : '58mm';
}

export function setPrinterPaperWidth(width: ThermalPaperWidth): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(PAPER_WIDTH_KEY, width);
    notifyPrinterChange();
  }
}

export function getPairedPrinterName(): string | null {
  if (activeDevice?.gatt?.connected) {
    return activeDevice.name || 'Bluetooth Thermal Printer';
  }
  return null;
}

export function getLastPrinterName(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(PRINTER_NAME_KEY);
}

async function resolveWritableCharacteristic(device: BluetoothDeviceLike): Promise<BluetoothRemoteGATTCharacteristicLike> {
  if (!device.gatt) {
    throw new Error('Selected Bluetooth device does not support GATT printing.');
  }
  const server = device.gatt.connected ? await device.gatt.connect() : await device.gatt.connect();
  const services = await server.getPrimaryServices();

  for (const service of services) {
    try {
      const chars = await service.getCharacteristics();
      for (const c of chars) {
        if (c.properties.writeWithoutResponse || c.properties.write) {
          return c;
        }
      }
    } catch {
      // Skip restricted service
    }
  }
  throw new Error('No writable thermal print characteristic found on this Bluetooth device.');
}

export async function connectBluetoothPrinter(): Promise<string> {
  if (!isBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported in this browser. Use Google Chrome or Android Chrome over HTTPS.');
  }

  const bt = (navigator as unknown as {
    bluetooth: {
      requestDevice: (opts: {
        acceptAllDevices: boolean;
        optionalServices: string[];
      }) => Promise<BluetoothDeviceLike>;
    };
  }).bluetooth;

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: KNOWN_THERMAL_SERVICE_UUIDS
  });

  device.addEventListener('gattserverdisconnected', () => {
    activeCharacteristic = null;
    notifyPrinterChange();
  });

  const characteristic = await resolveWritableCharacteristic(device);
  activeDevice = device;
  activeCharacteristic = characteristic;
  const label = device.name || 'Bluetooth Thermal Printer';
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(PRINTER_NAME_KEY, label);
  }
  notifyPrinterChange();
  return label;
}

export function disconnectBluetoothPrinter(): void {
  try {
    if (activeDevice?.gatt?.connected) {
      activeDevice.gatt.disconnect();
    }
  } catch {
    // ignore
  }
  activeDevice = null;
  activeCharacteristic = null;
  notifyPrinterChange();
}

async function ensurePrinterReady(): Promise<BluetoothRemoteGATTCharacteristicLike> {
  if (activeDevice?.gatt?.connected && activeCharacteristic) {
    return activeCharacteristic;
  }
  if (activeDevice && activeDevice.gatt) {
    try {
      activeCharacteristic = await resolveWritableCharacteristic(activeDevice);
      notifyPrinterChange();
      return activeCharacteristic;
    } catch {
      // Fall through to full picker
    }
  }
  await connectBluetoothPrinter();
  if (!activeCharacteristic) {
    throw new Error('Bluetooth printer connection was not completed.');
  }
  return activeCharacteristic;
}

async function sendRawBytes(bytes: Uint8Array): Promise<void> {
  const characteristic = await ensurePrinterReady();
  const chunkSize = 20; // Safe BLE ATT MTU chunk
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.slice(offset, Math.min(offset + chunkSize, bytes.length));
    if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(chunk);
    } else if (characteristic.writeValue) {
      await characteristic.writeValue(chunk);
    } else {
      throw new Error('Printer characteristic does not expose a write method.');
    }
    await new Promise(resolve => setTimeout(resolve, 14));
  }
}

function asciiClean(input: string): string {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E\n]/g, '');
}

class EscPosBuilder {
  private buffer: number[] = [];
  private readonly cols: number;

  constructor(paperWidth: ThermalPaperWidth) {
    this.cols = paperWidth === '80mm' ? 48 : 32;
    this.raw([0x1b, 0x40]); // ESC @ Initialize
  }

  raw(bytes: number[]) {
    for (const b of bytes) this.buffer.push(b & 0xff);
    return this;
  }

  align(mode: 'left' | 'center' | 'right') {
    const code = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    return this.raw([0x1b, 0x61, code]);
  }

  bold(on: boolean) {
    return this.raw([0x1b, 0x45, on ? 1 : 0]);
  }

  size(mode: 'normal' | 'tall' | 'large') {
    const val = mode === 'large' ? 0x11 : mode === 'tall' ? 0x01 : 0x00;
    return this.raw([0x1d, 0x21, val]);
  }

  text(str: string) {
    const clean = asciiClean(str);
    for (let i = 0; i < clean.length; i++) {
      this.buffer.push(clean.charCodeAt(i));
    }
    return this;
  }

  line(str = '') {
    this.text(str);
    this.buffer.push(0x0a);
    return this;
  }

  hr(ch = '-') {
    return this.line(ch.repeat(this.cols));
  }

  twoCol(left: string, right: string) {
    const cleanL = asciiClean(left);
    const cleanR = asciiClean(right);
    const maxLeft = Math.max(4, this.cols - cleanR.length - 1);
    const leftTrimmed = cleanL.length > maxLeft ? cleanL.slice(0, maxLeft - 1) + '.' : cleanL;
    const spaces = Math.max(1, this.cols - leftTrimmed.length - cleanR.length);
    return this.line(`${leftTrimmed}${' '.repeat(spaces)}${cleanR}`);
  }

  feed(lines = 3) {
    for (let i = 0; i < lines; i++) {
      this.buffer.push(0x0a);
    }
    return this;
  }

  cut() {
    return this.raw([0x1d, 0x56, 0x42, 0x00]); // GS V B 0 partial cut
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.buffer);
  }
}

export async function printBluetoothTestSlip(shopName = 'DUKA OS ENTERPRISE'): Promise<void> {
  const width = getPrinterPaperWidth();
  const esc = new EscPosBuilder(width);
  esc
    .align('center')
    .bold(true)
    .size('large')
    .line(shopName.slice(0, 20))
    .size('normal')
    .bold(false)
    .line(`THERMAL CALIBRATION (${width})`)
    .hr('=')
    .align('left')
    .twoCol('Printer Mode:', `ESC/POS ${width}`)
    .twoCol('Status:', 'CONNECTED OK')
    .twoCol('Date:', new Date().toLocaleDateString())
    .hr('-')
    .align('center')
    .line('Powered by DEV TEK INNOVATION')
    .feed(3)
    .cut();

  await sendRawBytes(esc.toUint8Array());
}

export interface ThermalPosReceiptInput {
  shopName: string;
  tin?: string;
  phone?: string;
  address?: string;
  lipaNetwork?: string;
  lipaNamba?: string;
  lipaAccountName?: string;
  invoiceNumber: string;
  timestamp: string;
  cashier: string;
  paymentMethod: string;
  items: { name: string; quantity: number; unitPrice: number; total: number }[];
  subTotal: number;
  taxTotal?: number;
  discountTotal?: number;
  grandTotal: number;
  footer?: string;
}

export async function printPosReceiptThermal(receipt: ThermalPosReceiptInput): Promise<void> {
  const width = getPrinterPaperWidth();
  const esc = new EscPosBuilder(width);

  esc
    .align('center')
    .bold(true)
    .size('large')
    .line((receipt.shopName || 'DUKA OS SHOP').slice(0, 22))
    .size('normal')
    .bold(false);

  if (receipt.address) esc.line(receipt.address);
  if (receipt.phone) esc.line(`Tel: ${receipt.phone}`);
  if (receipt.tin) esc.line(`TIN: ${receipt.tin}`);
  if (receipt.lipaNamba) {
    esc.line(
      `${receipt.lipaNetwork || 'LIPA NAMBA'}: ${receipt.lipaNamba}${
        receipt.lipaAccountName ? ` (${receipt.lipaAccountName})` : ''
      }`
    );
  }

  esc
    .hr('=')
    .align('left')
    .bold(true)
    .line(`SALES RECEIPT: ${receipt.invoiceNumber}`)
    .bold(false)
    .line(`Date: ${receipt.timestamp}`)
    .line(`Cashier: ${receipt.cashier}`)
    .line(`Method: ${receipt.paymentMethod}`)
    .hr('-');

  if (receipt.items.length > 0) {
    for (const item of receipt.items) {
      esc.bold(true).line(item.name).bold(false);
      esc.twoCol(
        `  ${item.quantity} x ${item.unitPrice.toLocaleString()}`,
        `TZS ${item.total.toLocaleString()}`
      );
    }
    esc.hr('-');
  }

  esc.twoCol('Subtotal:', `TZS ${receipt.subTotal.toLocaleString()}`);
  if (receipt.discountTotal && receipt.discountTotal > 0) {
    esc.twoCol('Discount:', `-TZS ${receipt.discountTotal.toLocaleString()}`);
  }
  if (receipt.taxTotal && receipt.taxTotal > 0) {
    esc.twoCol('Incl. VAT:', `TZS ${receipt.taxTotal.toLocaleString()}`);
  }
  esc
    .hr('=')
    .bold(true)
    .size('tall')
    .twoCol('TOTAL PAID:', `TZS ${receipt.grandTotal.toLocaleString()}`)
    .size('normal')
    .bold(false)
    .hr('=');

  if (receipt.footer) {
    esc.align('center').line(receipt.footer);
  }
  esc.align('center').line('DUKA OS · DEV TEK INNOVATION').feed(4).cut();

  await sendRawBytes(esc.toUint8Array());
}

export interface ThermalZReportInput {
  shopName: string;
  branchName: string;
  reportRef: string;
  date: string;
  cashier: string;
  shift: string;
  salesCount: number;
  cashSales: number;
  mobileMoneySales: number;
  bankCardSales: number;
  creditIssuedTotal: number;
  expensesTotal: number;
  totalCollected: number;
  expectedDrawerCash: number;
  countedCash: number;
  variance: number;
}

export async function printZReportThermal(report: ThermalZReportInput): Promise<void> {
  const width = getPrinterPaperWidth();
  const esc = new EscPosBuilder(width);

  esc
    .align('center')
    .bold(true)
    .size('tall')
    .line((report.shopName || 'DUKA OS').slice(0, 24))
    .size('normal')
    .line('END-OF-DAY Z-REPORT')
    .bold(false)
    .line(`Ref: ${report.reportRef}`)
    .line(`${report.branchName} • ${report.date}`)
    .hr('=')
    .align('left')
    .twoCol('Cashier:', report.cashier)
    .twoCol('Shift:', report.shift)
    .twoCol('Sales Receipts:', `${report.salesCount}`)
    .hr('-')
    .twoCol('Cash Sales:', `TZS ${report.cashSales.toLocaleString()}`)
    .twoCol('Mobile Money:', `TZS ${report.mobileMoneySales.toLocaleString()}`)
    .twoCol('Bank / Card:', `TZS ${report.bankCardSales.toLocaleString()}`)
    .twoCol('Credit Issued:', `TZS ${report.creditIssuedTotal.toLocaleString()}`)
    .twoCol('Expenses:', `-TZS ${report.expensesTotal.toLocaleString()}`)
    .hr('=')
    .bold(true)
    .twoCol('TOTAL COLLECTED:', `TZS ${report.totalCollected.toLocaleString()}`)
    .bold(false)
    .twoCol('Expected Cash:', `TZS ${report.expectedDrawerCash.toLocaleString()}`)
    .twoCol('Counted Cash:', `TZS ${report.countedCash.toLocaleString()}`)
    .bold(true)
    .twoCol(
      'Variance:',
      report.variance === 0
        ? 'BALANCED'
        : report.variance > 0
        ? `+${report.variance.toLocaleString()}`
        : `-${Math.abs(report.variance).toLocaleString()}`
    )
    .bold(false)
    .hr('=')
    .align('center')
    .line('DUKA OS • DEV TEK INNOVATION')
    .feed(4)
    .cut();

  await sendRawBytes(esc.toUint8Array());
}

export async function printPlainTextThermal(title: string, rawText: string): Promise<void> {
  const width = getPrinterPaperWidth();
  const maxCols = width === '80mm' ? 48 : 32;
  const esc = new EscPosBuilder(width);

  esc
    .align('center')
    .bold(true)
    .line(title.slice(0, maxCols))
    .bold(false)
    .hr('=')
    .align('left');

  const lines = asciiClean(rawText)
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (line.length <= maxCols) {
      esc.line(line);
    } else {
      for (let i = 0; i < line.length; i += maxCols) {
        esc.line(line.slice(i, i + maxCols));
      }
    }
  }

  esc.hr('-').align('center').line('DUKA OS • DEV TEK INNOVATION').feed(4).cut();
  await sendRawBytes(esc.toUint8Array());
}
