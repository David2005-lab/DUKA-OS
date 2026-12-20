/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * One-Click Live Demo Mode Engine
 * Seeds rich, realistic multi-sector sample data (Pharmacy Batch & Expiry, Supermarket Barcodes,
 * Hardware Wholesale/Retail, Lipa Namba Till, Customer Orders, and CRM Debt Accounts)
 * while safely snapshotting and protecting any pre-existing merchant workspace data.
 */

import { Branch, BusinessConfig, Customer, Invoice, Product, Transaction } from '../types';
import { PublicStoreCatalog, PublicStoreOrder } from './firebaseSync';
import { LicenseInfo, TIER_CONFIGS } from './licenseManager';

export const DEMO_MODE_KEY = 'DukaOS_DemoModeActive';
export const PRE_DEMO_BACKUP_KEY = 'SmartERP_PreDemoBackup_v1';
export const DEMO_STORE_ID = 'demo-store';

function addDaysIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

export function isLiveDemoActive(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DEMO_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function getDemoProfile(): BusinessConfig {
  return {
    id: 'biz-demo-node',
    name: 'DUKA OS DEMO ENTERPRISE',
    category: 'Supermarket, Pharmacy & Hardware',
    regNumber: 'REG-DEMO-2026',
    tinNumber: '124-889-301',
    vatNumber: 'VAT-409-228',
    address: 'Msimbazi & Kariakoo Plaza, Dar es Salaam',
    region: 'Dar es Salaam',
    district: 'Ilala',
    country: 'Tanzania',
    phone: '+255 620 617 098',
    whatsapp: '+255 620 617 098',
    email: 'demo@dukaos.co.tz',
    website: 'https://duka-os-v6bh.onrender.com/?demo=1',
    description:
      'DUKA OS Live Demo Storefront & Multi-Branch ERP Showcase (Pharmacy, Supermarket & Hardware).',
    logoUrl: '',
    lipaNamba: '5544332',
    lipaNetwork: 'M-Pesa',
    lipaAccountName: 'DUKA OS DEMO ENTERPRISE',
    unlimitedBranches: true,
    companyStamp: 'DUKA OS LIVE DEMO — DEV TEK INNOVATION',
    qrCodeSeed: 'DUKA-OS-DEMO-VERIFY',
    verificationCode: 'DUKAOS-DEMO-2026'
  };
}

export function getDemoBranches(): Branch[] {
  return [
    {
      id: 'branch-main',
      name: 'Makao Makuu (Kariakoo)',
      code: 'HQ-01',
      location: 'Msimbazi Street, Dar es Salaam',
      phone: '+255 620 617 098',
      manager: 'Amina Juma'
    },
    {
      id: 'branch-sinza',
      name: 'Tawi la Sinza',
      code: 'SNZ-02',
      location: 'Shekilango Rd, Kinondoni',
      phone: '+255 754 221 900',
      manager: 'Hassan Mussa'
    },
    {
      id: 'branch-arusha',
      name: 'Tawi la Arusha',
      code: 'ARS-03',
      location: 'Sokoine Rd, Arusha',
      phone: '+255 784 310 450',
      manager: 'Grace Mollel'
    }
  ];
}

export function getDemoProducts(): Product[] {
  return [
    {
      id: 'demo-prod-pharma-1',
      name: 'Amoxicillin 500mg Capsules (Box 100)',
      description: 'Antibiotic capsules with batch & expiry control',
      images: [],
      videos: [],
      sku: 'PHM-AMX-500',
      barcode: '6208800100112',
      qrCode: 'QR-PHM-AMX-500',
      category: 'Duka la Dawa (Pharmacy)',
      brand: 'Shelys Pharma',
      supplierId: 'sup-demo-1',
      manufacturer: 'Shelys Pharmaceuticals',
      serialNumber: 'SN-AMX-2026',
      batchNumber: 'BATCH-AMX-26B4',
      expiryDate: addDaysIso(145),
      costPrice: 12000,
      sellingPrice: 16500,
      wholesalePrice: 14200,
      taxRate: 0,
      quantity: 48,
      reorderLevel: 12,
      branchStock: { 'branch-main': 48, 'branch-sinza': 22, 'branch-arusha': 15 },
      variants: [],
      unit: 'box'
    },
    {
      id: 'demo-prod-pharma-2',
      name: 'Paracetamol 500mg Blister (10x10)',
      description: 'Pain & fever relief tablets (near expiry alert sample)',
      images: [],
      videos: [],
      sku: 'PHM-PCM-500',
      barcode: '6208800100228',
      qrCode: 'QR-PHM-PCM-500',
      category: 'Duka la Dawa (Pharmacy)',
      brand: 'Zenufa',
      supplierId: 'sup-demo-1',
      manufacturer: 'Zenufa Lab',
      serialNumber: 'SN-PCM-2026',
      batchNumber: 'BATCH-PCM-09K',
      expiryDate: addDaysIso(21),
      costPrice: 3800,
      sellingPrice: 5500,
      wholesalePrice: 4600,
      taxRate: 0,
      quantity: 35,
      reorderLevel: 10,
      branchStock: { 'branch-main': 35, 'branch-sinza': 18, 'branch-arusha': 9 },
      variants: [],
      unit: 'pack'
    },
    {
      id: 'demo-prod-pharma-3',
      name: 'Digital Infrared Thermometer',
      description: 'Non-contact clinical forehead thermometer',
      images: [],
      videos: [],
      sku: 'PHM-THM-01',
      barcode: '6208800100396',
      qrCode: 'QR-PHM-THM-01',
      category: 'Duka la Dawa (Pharmacy)',
      brand: 'MedCare',
      supplierId: 'sup-demo-1',
      manufacturer: 'MedCare Devices',
      serialNumber: 'SN-THM-881',
      batchNumber: 'BATCH-MED-26',
      expiryDate: addDaysIso(540),
      costPrice: 28000,
      sellingPrice: 42000,
      wholesalePrice: 35000,
      taxRate: 18,
      quantity: 14,
      reorderLevel: 5,
      branchStock: { 'branch-main': 14, 'branch-sinza': 6, 'branch-arusha': 4 },
      variants: [],
      unit: 'pcs'
    },
    {
      id: 'demo-prod-sup-1',
      name: 'Basmati Rice Premium 5kg',
      description: 'Long-grain aromatic Basmati rice sack',
      images: [],
      videos: [],
      sku: 'SUP-RICE-5KG',
      barcode: '6201100450012',
      qrCode: 'QR-SUP-RICE-5KG',
      category: 'Supermarket & Vyakula',
      brand: 'Royal Harvest',
      supplierId: 'sup-demo-2',
      manufacturer: 'Harvest Mills',
      serialNumber: '',
      batchNumber: 'LOT-RC-04',
      expiryDate: addDaysIso(310),
      costPrice: 17500,
      sellingPrice: 22000,
      wholesalePrice: 19500,
      taxRate: 18,
      quantity: 74,
      reorderLevel: 15,
      branchStock: { 'branch-main': 74, 'branch-sinza': 40, 'branch-arusha': 25 },
      variants: [],
      unit: 'bag'
    },
    {
      id: 'demo-prod-sup-2',
      name: 'Korie Cooking Oil 2 Litres',
      description: 'Double-refined sunflower cooking oil bottle',
      images: [],
      videos: [],
      sku: 'SUP-OIL-2L',
      barcode: '6201100450029',
      qrCode: 'QR-SUP-OIL-2L',
      category: 'Supermarket & Vyakula',
      brand: 'Korie',
      supplierId: 'sup-demo-2',
      manufacturer: 'Korie Industries',
      serialNumber: '',
      batchNumber: 'LOT-OIL-88',
      expiryDate: addDaysIso(260),
      costPrice: 9200,
      sellingPrice: 12000,
      wholesalePrice: 10500,
      taxRate: 18,
      quantity: 56,
      reorderLevel: 12,
      branchStock: { 'branch-main': 56, 'branch-sinza': 30, 'branch-arusha': 20 },
      variants: [],
      unit: 'bottle'
    },
    {
      id: 'demo-prod-sup-3',
      name: 'Azam UHT Fresh Milk 1L (Carton 12)',
      description: 'Long-life pasteurized milk family pack',
      images: [],
      videos: [],
      sku: 'SUP-MLK-12',
      barcode: '6201100450036',
      qrCode: 'QR-SUP-MLK-12',
      category: 'Supermarket & Vyakula',
      brand: 'Azam Dairy',
      supplierId: 'sup-demo-2',
      manufacturer: 'Bakhresa Dairy',
      serialNumber: '',
      batchNumber: 'LOT-AZM-12',
      expiryDate: addDaysIso(75),
      costPrice: 21500,
      sellingPrice: 26500,
      wholesalePrice: 24000,
      taxRate: 18,
      quantity: 8,
      reorderLevel: 10,
      branchStock: { 'branch-main': 8, 'branch-sinza': 12, 'branch-arusha': 6 },
      variants: [],
      unit: 'carton'
    },
    {
      id: 'demo-prod-hdw-1',
      name: 'Twiga Portland Cement 50kg (42.5N)',
      description: 'Structural grade cement bag (Retail & Wholesale tiers)',
      images: [],
      videos: [],
      sku: 'HDW-CEM-50',
      barcode: '6205500900018',
      qrCode: 'QR-HDW-CEM-50',
      category: 'Hardware & Ujenzi',
      brand: 'Twiga Cement',
      supplierId: 'sup-demo-3',
      manufacturer: 'Tanzania Portland Cement',
      serialNumber: '',
      batchNumber: 'KILN-2026-88',
      expiryDate: '',
      costPrice: 15200,
      sellingPrice: 17500,
      wholesalePrice: 16200,
      taxRate: 18,
      quantity: 140,
      reorderLevel: 30,
      branchStock: { 'branch-main': 140, 'branch-sinza': 95, 'branch-arusha': 60 },
      variants: [],
      unit: 'bag'
    },
    {
      id: 'demo-prod-hdw-2',
      name: 'Heavy Duty Claw Hammer 16oz',
      description: 'Forged steel carpentry hammer with anti-slip grip',
      images: [],
      videos: [],
      sku: 'HDW-HMR-16',
      barcode: '6205500900049',
      qrCode: 'QR-HDW-HMR-16',
      category: 'Hardware & Ujenzi',
      brand: 'Total Tools',
      supplierId: 'sup-demo-3',
      manufacturer: 'Total Industrial',
      serialNumber: '',
      batchNumber: '',
      expiryDate: '',
      costPrice: 13500,
      sellingPrice: 19000,
      wholesalePrice: 16000,
      taxRate: 18,
      quantity: 26,
      reorderLevel: 6,
      branchStock: { 'branch-main': 26, 'branch-sinza': 14, 'branch-arusha': 10 },
      variants: [],
      unit: 'pcs'
    },
    {
      id: 'demo-prod-hdw-3',
      name: 'Simba PVC Pressure Pipe 2" (6m)',
      description: 'High-pressure plumbing PVC pipe 6 meters',
      images: [],
      videos: [],
      sku: 'HDW-PVC-2IN',
      barcode: '6205500900070',
      qrCode: 'QR-HDW-PVC-2IN',
      category: 'Hardware & Ujenzi',
      brand: 'Simba Plastics',
      supplierId: 'sup-demo-3',
      manufacturer: 'Simba Plastics Ltd',
      serialNumber: '',
      batchNumber: '',
      expiryDate: '',
      costPrice: 11000,
      sellingPrice: 15000,
      wholesalePrice: 12800,
      taxRate: 18,
      quantity: 5,
      reorderLevel: 10,
      branchStock: { 'branch-main': 5, 'branch-sinza': 19, 'branch-arusha': 12 },
      variants: [],
      unit: 'length'
    }
  ];
}

export function getDemoCustomers(): Customer[] {
  return [
    {
      id: 'cust-demo-1',
      fullName: 'Mama Neema Minimarket',
      companyName: 'Neema Retail & Provision Ltd',
      tinNumber: '119-450-221',
      vatNumber: '',
      regNumber: '',
      address: 'Sinza Mori, Dar es Salaam',
      region: 'Dar es Salaam',
      country: 'Tanzania',
      phone: '+255 754 320 118',
      email: 'neema.stores@example.co.tz',
      photoUrl: '',
      loyaltyPoints: 420,
      creditBalance: 85000,
      notes: 'Makubaliano ya mkopo wa siku 14 (Rejareja & Jumla).'
    },
    {
      id: 'cust-demo-2',
      fullName: 'Juma Mwinyi (Jengo Builders)',
      companyName: 'Jengo Contractors & Hardware',
      tinNumber: '132-901-774',
      vatNumber: 'VAT-88120',
      regNumber: '',
      address: 'Mbezi Beach, Dar es Salaam',
      region: 'Dar es Salaam',
      country: 'Tanzania',
      phone: '+255 713 884 520',
      email: 'procurement@jengobuilders.co.tz',
      photoUrl: '',
      loyaltyPoints: 860,
      creditBalance: 0,
      notes: 'Mteja wa jumla wa saruji na vifaa vya ujenzi.'
    },
    {
      id: 'cust-demo-3',
      fullName: 'Dr. Grace Kimaro',
      companyName: 'Afya Bora Community Pharmacy',
      tinNumber: '108-774-510',
      vatNumber: '',
      regNumber: '',
      address: 'Mikocheni B, Dar es Salaam',
      region: 'Dar es Salaam',
      country: 'Tanzania',
      phone: '+255 784 612 904',
      email: 'afya.bora@example.co.tz',
      photoUrl: '',
      loyaltyPoints: 610,
      creditBalance: 0,
      notes: 'Mteja wa oda za dawa za jumla kila wiki.'
    }
  ];
}

export function getDemoInvoices(): Invoice[] {
  return [
    {
      id: 'inv-demo-1042',
      invoiceNumber: 'INV-2026-1042',
      invoiceDate: addDaysIso(-4),
      invoiceTime: '10:25',
      createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
      dueDate: addDaysIso(3),
      poNumber: 'PO-2026-411',
      refNumber: 'M-Pesa / Lipa 5544332',
      salesperson: 'Amina Juma',
      branchId: 'branch-main',
      customerId: 'cust-demo-1',
      customerDetails: {
        fullName: 'Mama Neema Minimarket',
        companyName: 'Neema Retail & Provision Ltd',
        tinNumber: '119-450-221',
        vatNumber: '',
        regNumber: '',
        address: 'Sinza Mori, Dar es Salaam',
        region: 'Dar es Salaam',
        country: 'Tanzania',
        phone: '+255 754 320 118',
        email: 'neema.stores@example.co.tz'
      },
      status: 'Partially Paid',
      items: [
        {
          id: 'item-1',
          productName: 'Basmati Rice Premium 5kg',
          sku: 'SUP-RICE-5KG',
          barcode: '6201100450012',
          quantity: 12,
          unitPrice: 19500,
          discount: 0,
          taxRate: 18,
          total: 276120
        },
        {
          id: 'item-2',
          productName: 'Korie Cooking Oil 2 Litres',
          sku: 'SUP-OIL-2L',
          barcode: '6201100450029',
          quantity: 14,
          unitPrice: 10500,
          discount: 0,
          taxRate: 18,
          total: 173460
        }
      ],
      subTotal: 381000,
      taxTotal: 68580,
      discountTotal: 0,
      grandTotal: 449580,
      amountPaid: 129580,
      paymentMethod: 'M-Pesa',
      customerSignature: '',
      sellerSignature: 'Amina Juma',
      verificationId: 'VER-DEMO-1042',
      qrCodeUrl: 'DUKA-OS-INV-1042'
    },
    {
      id: 'inv-demo-1045',
      invoiceNumber: 'INV-2026-1045',
      invoiceDate: addDaysIso(-2),
      invoiceTime: '14:10',
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      dueDate: addDaysIso(5),
      poNumber: 'PO-2026-419',
      refNumber: 'MRADI-MBEZI',
      salesperson: 'Hassan Mussa',
      branchId: 'branch-main',
      customerId: 'cust-demo-2',
      customerDetails: {
        fullName: 'Juma Mwinyi (Jengo Builders)',
        companyName: 'Jengo Contractors & Hardware',
        tinNumber: '132-901-774',
        vatNumber: 'VAT-88120',
        regNumber: '',
        address: 'Mbezi Beach, Dar es Salaam',
        region: 'Dar es Salaam',
        country: 'Tanzania',
        phone: '+255 713 884 520',
        email: 'procurement@jengobuilders.co.tz'
      },
      status: 'Pending',
      items: [
        {
          id: 'item-3',
          productName: 'Twiga Portland Cement 50kg (Wholesale)',
          sku: 'HDW-CEM-50',
          barcode: '6205500900018',
          quantity: 40,
          unitPrice: 16200,
          discount: 0,
          taxRate: 0,
          total: 648000
        }
      ],
      subTotal: 648000,
      taxTotal: 0,
      discountTotal: 0,
      grandTotal: 648000,
      amountPaid: 0,
      paymentMethod: 'Bank Transfer',
      customerSignature: '',
      sellerSignature: 'Hassan Mussa',
      verificationId: 'VER-DEMO-1045',
      qrCodeUrl: 'DUKA-OS-INV-1045'
    },
    {
      id: 'inv-demo-1039',
      invoiceNumber: 'INV-2026-1039',
      invoiceDate: addDaysIso(-1),
      invoiceTime: '09:40',
      createdAt: new Date(Date.now() - 1 * 86400000).toISOString(),
      dueDate: addDaysIso(0),
      poNumber: 'PO-2026-402',
      refNumber: 'AFYA-PHM-01',
      salesperson: 'Amina Juma',
      branchId: 'branch-main',
      customerId: 'cust-demo-3',
      customerDetails: {
        fullName: 'Dr. Grace Kimaro',
        companyName: 'Afya Bora Community Pharmacy',
        tinNumber: '108-774-510',
        vatNumber: '',
        regNumber: '',
        address: 'Mikocheni B, Dar es Salaam',
        region: 'Dar es Salaam',
        country: 'Tanzania',
        phone: '+255 784 612 904',
        email: 'afya.bora@example.co.tz'
      },
      status: 'Paid',
      items: [
        {
          id: 'item-4',
          productName: 'Amoxicillin 500mg Capsules (Box 100)',
          sku: 'PHM-AMX-500',
          barcode: '6208800100112',
          quantity: 100,
          unitPrice: 14200,
          discount: 0,
          taxRate: 0,
          total: 1420000
        },
        {
          id: 'item-5',
          productName: 'Digital Infrared Thermometer',
          sku: 'PHM-THM-01',
          barcode: '6208800100396',
          quantity: 10,
          unitPrice: 35000,
          discount: 0,
          taxRate: 0,
          total: 350000
        }
      ],
      subTotal: 1770000,
      taxTotal: 0,
      discountTotal: 0,
      grandTotal: 1770000,
      amountPaid: 1770000,
      paymentMethod: 'M-Pesa',
      customerSignature: '',
      sellerSignature: 'Amina Juma',
      verificationId: 'VER-DEMO-1039',
      qrCodeUrl: 'DUKA-OS-INV-1039'
    }
  ];
}

export function getDemoTransactions(): Transaction[] {
  return [
    {
      id: 'txn-demo-1',
      type: 'Sale',
      date: addDaysIso(0),
      categoryId: 'POS Sales',
      description: 'Mauzo ya Kaunta (POS) - Supermarket & Pharmacy',
      amount: 684500,
      paymentMethod: 'Mobile Money (M-Pesa)',
      referenceId: 'POS-9901',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    },
    {
      id: 'txn-demo-2',
      type: 'Sale',
      date: addDaysIso(-1),
      categoryId: 'Invoice Payment',
      description: 'Malipo ya Ankara INV-2026-1039 (Afya Bora Pharmacy)',
      amount: 1770000,
      paymentMethod: 'M-Pesa',
      referenceId: 'INV-2026-1039',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    },
    {
      id: 'txn-demo-3',
      type: 'Expense',
      date: addDaysIso(-1),
      categoryId: 'Logistics & Transport',
      description: 'Usafirishaji wa mizigo Tawi la Sinza',
      amount: 145000,
      paymentMethod: 'Cash',
      referenceId: 'EXP-201',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    },
    {
      id: 'txn-demo-4',
      type: 'Sale',
      date: addDaysIso(-2),
      categoryId: 'POS Sales',
      description: 'Mauzo ya Jumla ya Saruji & Vifaa vya Ujenzi',
      amount: 920000,
      paymentMethod: 'Bank Transfer',
      referenceId: 'POS-9884',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    },
    {
      id: 'txn-demo-5',
      type: 'Sale',
      date: addDaysIso(-3),
      categoryId: 'POS Sales',
      description: 'Mauzo ya Rejareja ya Mwisho wa Siku (Z-Report)',
      amount: 540000,
      paymentMethod: 'Cash',
      referenceId: 'POS-9850',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    },
    {
      id: 'txn-demo-6',
      type: 'Expense',
      date: addDaysIso(-3),
      categoryId: 'Utilities',
      description: 'Umeme (LUKU) & Intaneti ya Duka',
      amount: 95000,
      paymentMethod: 'Mobile Money',
      referenceId: 'EXP-198',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    },
    {
      id: 'txn-demo-7',
      type: 'Sale',
      date: addDaysIso(-4),
      categoryId: 'Invoice Payment',
      description: 'Malipo ya Awali INV-2026-1042 (Mama Neema)',
      amount: 429580,
      paymentMethod: 'M-Pesa',
      referenceId: 'INV-2026-1042',
      branchId: 'branch-main',
      performedBy: 'demo@dukaos.co.tz'
    }
  ];
}

export function getDemoOrders(): PublicStoreOrder[] {
  const now = Date.now();
  return [
    {
      id: 'demo-ord-4821',
      orderNumber: 'ORD-202612-4821',
      storeId: DEMO_STORE_ID,
      ownerUid: 'demo-owner',
      shopName: 'DUKA OS DEMO ENTERPRISE',
      branchId: 'branch-main',
      branchName: 'Makao Makuu (Kariakoo)',
      customerName: 'Fatuma Ally',
      customerPhone: '+255 754 908 112',
      fulfillmentMode: 'delivery',
      deliveryAddress: 'Kinondoni Studio, Barabara ya Kawawa',
      paymentNetwork: 'M-Pesa',
      paymentReference: 'CK89P21X9M',
      note: 'Tafadhali piga simu ukifika getini.',
      items: [
        {
          id: 'demo-prod-pharma-1',
          name: 'Amoxicillin 500mg Capsules (Box 100)',
          sku: 'PHM-AMX-500',
          unit: 'box',
          quantity: 2,
          sellingPrice: 16500
        },
        {
          id: 'demo-prod-sup-1',
          name: 'Basmati Rice Premium 5kg',
          sku: 'SUP-RICE-5KG',
          unit: 'bag',
          quantity: 2,
          sellingPrice: 22000
        }
      ],
      totalAmount: 77000,
      status: 'Pending',
      sellerComment: '',
      createdAtClient: new Date(now - 1000 * 60 * 14).toISOString()
    },
    {
      id: 'demo-ord-3109',
      orderNumber: 'ORD-202612-3109',
      storeId: DEMO_STORE_ID,
      ownerUid: 'demo-owner',
      shopName: 'DUKA OS DEMO ENTERPRISE',
      branchId: 'branch-main',
      branchName: 'Makao Makuu (Kariakoo)',
      customerName: 'Salim Juma',
      customerPhone: '+255 714 552 330',
      fulfillmentMode: 'pickup',
      deliveryAddress: '',
      paymentNetwork: 'TigoPesa / Mixx by Yas',
      paymentReference: 'TP7742091K',
      note: 'Nakuja kuchukua dukani saa 10 jioni.',
      items: [
        {
          id: 'demo-prod-hdw-1',
          name: 'Twiga Portland Cement 50kg (42.5N)',
          sku: 'HDW-CEM-50',
          unit: 'bag',
          quantity: 5,
          sellingPrice: 17500
        },
        {
          id: 'demo-prod-hdw-2',
          name: 'Heavy Duty Claw Hammer 16oz',
          sku: 'HDW-HMR-16',
          unit: 'pcs',
          quantity: 1,
          sellingPrice: 19000
        }
      ],
      totalAmount: 106500,
      status: 'Confirmed',
      sellerComment: 'Mzigo upo tayari kaunta namba 1, karibu uchukue.',
      createdAtClient: new Date(now - 1000 * 60 * 52).toISOString()
    },
    {
      id: 'demo-ord-1940',
      orderNumber: 'ORD-202612-1940',
      storeId: DEMO_STORE_ID,
      ownerUid: 'demo-owner',
      shopName: 'DUKA OS DEMO ENTERPRISE',
      branchId: 'branch-main',
      branchName: 'Makao Makuu (Kariakoo)',
      customerName: 'Neema Mushi',
      customerPhone: '+255 782 409 811',
      fulfillmentMode: 'pickup',
      deliveryAddress: '',
      paymentNetwork: 'Airtel Money',
      paymentReference: 'AM6190442Z',
      note: '',
      items: [
        {
          id: 'demo-prod-sup-2',
          name: 'Korie Cooking Oil 2 Litres',
          sku: 'SUP-OIL-2L',
          unit: 'bottle',
          quantity: 3,
          sellingPrice: 12000
        }
      ],
      totalAmount: 36000,
      status: 'Completed',
      sellerComment: 'Imethibitishwa na kulipiwa kwenye POS.',
      createdAtClient: new Date(now - 1000 * 60 * 140).toISOString()
    }
  ];
}

export function createDemoPublicStoreCatalog(storeId = DEMO_STORE_ID): PublicStoreCatalog {
  const prof = getDemoProfile();
  const prods = getDemoProducts();
  return {
    storeId,
    ownerUid: 'demo-owner',
    shopName: prof.name,
    shopCategory: prof.category,
    shopDescription: prof.description,
    shopAddress: prof.address,
    shopRegion: prof.region,
    shopEmail: prof.email,
    shopWebsite: prof.website,
    shopLogoUrl: prof.logoUrl || '',
    contactPhone: prof.phone,
    whatsappNumber: prof.whatsapp || prof.phone,
    tinNumber: prof.tinNumber || '',
    lipaNamba: prof.lipaNamba,
    lipaNetwork: prof.lipaNetwork,
    lipaAccountName: prof.lipaAccountName,
    branchId: 'branch-main',
    branchName: 'Makao Makuu (Kariakoo)',
    branchPhone: prof.phone,
    branchManager: 'Amina Juma',
    published: true,
    updatedAtClient: new Date().toISOString(),
    items: prods.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      sku: p.sku,
      unit: p.unit,
      sellingPrice: p.sellingPrice,
      wholesalePrice: p.wholesalePrice,
      minWholesaleQty: 5,
      stockQty: p.branchStock['branch-main'] ?? p.quantity,
      description: p.description
    }))
  };
}

export function startLiveDemoSession(): void {
  if (typeof localStorage === 'undefined') return;

  // Snapshot existing merchant data once before entering demo mode
  if (localStorage.getItem(DEMO_MODE_KEY) !== '1' && !localStorage.getItem(PRE_DEMO_BACKUP_KEY)) {
    const snapshot: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('SmartERP_') || k.startsWith('DukaOS_'))) {
        const val = localStorage.getItem(k);
        if (val !== null) {
          snapshot[k] = val;
        }
      }
    }
    try {
      localStorage.setItem(PRE_DEMO_BACKUP_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore quota
    }
  }

  const demoLicense: LicenseInfo = {
    key: 'DUKA-DEMO-7DAYS-TRIAL',
    tier: 'Enterprise',
    clientName: 'DUKA OS DEMO ENTERPRISE',
    issuedAt: addDaysIso(0),
    expiresAt: addDaysIso(7),
    issuedAtMs: Date.now(),
    expiresAtMs: Date.now() + 7 * 24 * 60 * 60 * 1000,
    maxBranches: TIER_CONFIGS.Enterprise.maxBranches,
    durationLabel: '7-Day Live Demo',
    isTrial: true
  };

  localStorage.setItem(DEMO_MODE_KEY, '1');
  localStorage.setItem('SmartERP_Profile', JSON.stringify(getDemoProfile()));
  localStorage.setItem('SmartERP_Branches', JSON.stringify(getDemoBranches()));
  localStorage.setItem('SmartERP_Products', JSON.stringify(getDemoProducts()));
  localStorage.setItem('SmartERP_Customers', JSON.stringify(getDemoCustomers()));
  localStorage.setItem('SmartERP_Invoices', JSON.stringify(getDemoInvoices()));
  localStorage.setItem('SmartERP_Transactions', JSON.stringify(getDemoTransactions()));
  localStorage.removeItem('SmartERP_ActiveLicenseSeal_v1');
  localStorage.setItem('SmartERP_ActiveLicense_v1', JSON.stringify(demoLicense));
  localStorage.setItem('DukaOS_LocalKioskOrders_branch-main', JSON.stringify(getDemoOrders()));
  localStorage.setItem(`DukaOS_PublicCatalogCache_${DEMO_STORE_ID}`, JSON.stringify(createDemoPublicStoreCatalog(DEMO_STORE_ID)));
  localStorage.setItem('DukaOS_SavedPublicStoreId_branch-main', DEMO_STORE_ID);
  localStorage.setItem('SmartERP_SessionBranch', 'branch-main');
  localStorage.setItem('DukaOS_OnboardingDismissed', '1');

  window.dispatchEvent(new CustomEvent('db-update', { detail: { key: 'SmartERP_DemoSeed' } }));
  window.dispatchEvent(new Event('license-updated'));
}

export function exitLiveDemoSession(): void {
  if (typeof localStorage === 'undefined') return;
  const backupRaw = localStorage.getItem(PRE_DEMO_BACKUP_KEY);

  const keysToClear: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k.startsWith('SmartERP_') || k.startsWith('DukaOS_')) && k !== PRE_DEMO_BACKUP_KEY) {
      keysToClear.push(k);
    }
  }
  keysToClear.forEach((k) => localStorage.removeItem(k));

  if (backupRaw) {
    try {
      const parsed = JSON.parse(backupRaw) as Record<string, string>;
      Object.entries(parsed).forEach(([k, v]) => {
        if (k !== DEMO_MODE_KEY && k !== PRE_DEMO_BACKUP_KEY) {
          localStorage.setItem(k, v);
        }
      });
    } catch {
      // ignore malformed backup
    }
  }

  localStorage.removeItem('SmartERP_ActiveLicenseSeal_v1');
  localStorage.removeItem(DEMO_MODE_KEY);
  localStorage.removeItem(PRE_DEMO_BACKUP_KEY);

  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('demo');
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
  } catch {
    // ignore URL errors
  }

  window.dispatchEvent(new CustomEvent('db-update', { detail: { key: 'SmartERP_DemoExit' } }));
  window.dispatchEvent(new Event('license-updated'));
}
