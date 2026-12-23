/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Image as ImageIcon,
  Trash2,
  FileCode,
  FileCheck,
  CheckCircle2
} from 'lucide-react';
import { db } from '../db';
import { Product, LanguageCode } from '../types';
import { compressImageDataUrl } from '../utils/firebaseSync';

interface QuickUploadHubProps {
  language?: LanguageCode;
  userEmail: string;
  currentBranch: string;
  onRefreshData: () => void;
}

type Mode = 'logo' | 'excel' | 'product_pic';

export default function QuickUploadHub({
  language = 'SW',
  userEmail,
  currentBranch,
  onRefreshData
}: QuickUploadHubProps) {
  const isSw = language === 'SW';
  const [activeMode, setActiveMode] = useState<Mode>('logo');
  const [isDragging, setIsDragging] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [importCount, setImportCount] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [`[${timestamp}] ${msg}`, ...prev.slice(0, 6)]);
  };

  const processUploadedFile = (file: File) => {
    if (!file) return;
    setFileName(file.name);
    addLog(
      isSw
        ? `Faili limechaguliwa: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`
        : `Selected file: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`
    );

    // MODE 1: Business Logo
    if (activeMode === 'logo') {
      if (!file.type.startsWith('image/')) {
        addLog(isSw ? 'Hitilafu: Nembo lazima iwe faili la picha (PNG, JPG, SVG).' : 'Error: Logo must be a valid image file (PNG, JPG, or SVG).');
        return;
      }
      if (file.size > 1.5 * 1024 * 1024) {
        addLog(isSw ? 'Hitilafu: Picha imezidi kiwango cha 1.5 MB.' : 'Error: Image exceeds the 1.5 MB maximum file size.');
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setFilePreview(base64);

        try {
          const profile = db.getProfile();
          profile.logoUrl = base64;
          db.saveProfile(profile, userEmail);

          addLog(
            isSw
              ? 'Imefaulu: Nembo ya biashara imehifadhiwa kwenye mfumo na nyaraka.'
              : 'Success: Business logo updated across workspace headers and documents.'
          );
          onRefreshData();
        } catch {
          addLog(isSw ? 'Hitilafu: Imeshindwa kuhifadhi nembo.' : 'Error: Unable to save logo to local storage.');
        }
      };
      reader.readAsDataURL(file);
    }

    // MODE 2: Inventory CSV / JSON Spreadsheet
    else if (activeMode === 'excel') {
      if (!file.name.endsWith('.csv') && !file.name.endsWith('.json') && !file.name.endsWith('.txt')) {
        addLog(isSw ? 'Hitilafu: Tafadhali pakia faili la .csv au .json.' : 'Error: Please upload a .csv or .json inventory file.');
        return;
      }

      const reader = new FileReader();
      reader.onload = e => {
        const text = e.target?.result as string;
        try {
          if (file.name.endsWith('.json')) {
            const productsList = JSON.parse(text);
            if (Array.isArray(productsList)) {
              let loaded = 0;
              productsList.forEach((item, idx) => {
                if (item.name) {
                  const newProd: Product = {
                    id: `import-${Date.now()}-${idx}`,
                    name: item.name || 'Imported Product',
                    description: item.description || 'Imported via Quick Data Import',
                    sku: item.sku || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
                    barcode: item.barcode || `${Math.floor(100000000000 + Math.random() * 900000000000)}`,
                    qrCode: '',
                    category: item.category || 'General',
                    brand: item.brand || 'General',
                    supplierId: item.supplierId || '',
                    manufacturer: item.manufacturer || '',
                    serialNumber: item.serialNumber || '',
                    batchNumber: item.batchNumber || '',
                    expiryDate: item.expiryDate || '',
                    costPrice: Number(item.costPrice) || 12000,
                    sellingPrice: Number(item.sellingPrice) || 20000,
                    wholesalePrice: Number(item.wholesalePrice) || 18000,
                    reorderLevel: Number(item.reorderLevel) || 5,
                    taxRate: Number(item.taxRate) || 18,
                    quantity: Number(item.quantity) || 20,
                    branchStock: { [currentBranch]: Number(item.quantity) || 20 },
                    variants: [],
                    unit: item.unit || 'pcs',
                    images: [],
                    videos: []
                  };
                  db.addProduct(newProd, userEmail);
                  loaded++;
                }
              });
              setImportCount(loaded);
              addLog(isSw ? `Imefaulu: Bidhaa ${loaded} zimeingizwa kutoka JSON.` : `Success: Imported ${loaded} products from JSON file.`);
            } else {
              addLog(isSw ? 'Hitilafu: Faili la JSON halina orodha sahihi ya bidhaa.' : 'Error: JSON file must contain an array of product records.');
            }
          } else {
            const lines = text.split('\n');
            let loaded = 0;
            for (let i = 1; i < lines.length; i++) {
              const line = lines[i].trim();
              if (line) {
                const cols = line.split(',');
                if (cols[0]) {
                  const cleanedName = cols[0].replace(/"/g, '').trim();
                  const cleanedSku =
                    (cols[1] || '').replace(/"/g, '').trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`;
                  const cleanedBarcode =
                    (cols[2] || '').replace(/"/g, '').trim() || `BC-${Math.floor(10000 + Math.random() * 90000)}`;
                  const cleanedCategory = (cols[3] || '').replace(/"/g, '').trim() || 'General';
                  const costPrice = Number(cols[4]) || 4000;
                  const sellingPrice = Number(cols[5]) || 6500;
                  const quantity = Number(cols[6]) || 15;

                  const newProd: Product = {
                    id: `csv-${Date.now()}-${i}`,
                    name: cleanedName,
                    description: 'Imported from CSV spreadsheet',
                    sku: cleanedSku,
                    barcode: cleanedBarcode,
                    qrCode: '',
                    category: cleanedCategory,
                    brand: 'Standard',
                    supplierId: '',
                    manufacturer: '',
                    serialNumber: '',
                    batchNumber: 'BATCH-CSV',
                    expiryDate: '',
                    costPrice,
                    sellingPrice,
                    wholesalePrice: sellingPrice * 0.9,
                    reorderLevel: 3,
                    taxRate: 18,
                    quantity,
                    branchStock: { [currentBranch]: quantity },
                    variants: [],
                    unit: 'pcs',
                    images: [],
                    videos: []
                  };
                  db.addProduct(newProd, userEmail);
                  loaded++;
                }
              }
            }
            setImportCount(loaded);
            addLog(isSw ? `Imefaulu: Bidhaa ${loaded} zimeingizwa kutoka CSV.` : `Success: Imported ${loaded} product records from CSV.`);
          }
          db.logAudit('CREATE', 'DatabaseImport', `Imported ${file.name} inventory data`, userEmail);
          onRefreshData();
        } catch {
          addLog(isSw ? 'Hitilafu: Imeshindwa kusoma faili. Kagua mpangilio wa CSV/JSON.' : 'Error: Could not parse file. Please verify the CSV/JSON column format.');
        }
      };
      reader.readAsText(file);
    }

    // MODE 3: Product Photo
    else if (activeMode === 'product_pic') {
      if (!file.type.startsWith('image/')) {
        addLog(isSw ? 'Hitilafu: Picha ya bidhaa lazima iwe faili la picha.' : 'Error: Product photo must be an image file.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const rawBase64 = typeof reader.result === 'string' ? reader.result : '';
        if (!rawBase64) return;
        void compressImageDataUrl(rawBase64, 300, 28000).then((compressed) => {
          const finalImg = compressed || rawBase64;
          setFilePreview(finalImg);

          const products = db.getProducts();
          if (products.length > 0) {
            const target = products.find((p) => !p.images || p.images.length === 0) || products[0];
            target.images = [finalImg];
            db.saveProducts(products);
            addLog(isSw ? `Imefaulu: Picha imeunganishwa kwa "${target.name}".` : `Success: Attached product photo to "${target.name}".`);
            onRefreshData();
          } else {
            addLog(isSw ? 'Onyesho la picha limehifadhiwa. Sajili bidhaa kwanza kwenye Stoki.' : 'Saved image preview. Add a product in Inventory first to attach photos.');
          }
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      processUploadedFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      processUploadedFile(file);
    }
  };

  const clearCurrentFileState = () => {
    setFilePreview(null);
    setFileName(null);
    setImportCount(0);
  };

  const downloadSampleCSV = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'Product Name,SKU,Barcode,Category,Cost Price,Selling Price,InStock\n';
    csvContent += '"Premium Wheat Flour 10kg","WF-10KG","600980001","Groceries",14000,18500,22\n';
    csvContent += '"Pure Mineral Water 1.5L","MW-15L","600980002","Beverages",800,1200,150\n';
    csvContent += '"All-Purpose Bar Soap 200g","BS-200G","600980003","Household",1200,1800,45\n';

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'DukaOS_Inventory_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addLog(isSw ? 'Mfano wa CSV umepakuliwa (DukaOS_Inventory_Template.csv).' : 'Downloaded sample CSV template (DukaOS_Inventory_Template.csv).');
  };

  return (
    <div className="duka-card p-4 sm:p-5 space-y-4 text-xs h-full flex flex-col">
      {/* Header */}
      <div className="flex justify-between items-center border-b border-slate-100 pb-3">
        <div>
          <h2 className="font-semibold text-sm text-slate-900 flex items-center gap-2">
            <UploadCloud className="h-4 w-4 text-blue-600" />
            <span>{isSw ? 'Pakia Nembo, Bidhaa au Picha' : 'Quick Data & Asset Import'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isSw
              ? 'Pakia nembo ya duka, orodha ya bidhaa (CSV), au picha'
              : 'Upload your business logo, bulk CSV inventory, or product photos'}
          </p>
        </div>
      </div>

      {/* Mode Selector Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl">
        <button
          type="button"
          onClick={() => {
            setActiveMode('logo');
            clearCurrentFileState();
          }}
          className={`py-1.5 rounded-lg font-semibold px-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-xs whitespace-nowrap ${
            activeMode === 'logo'
              ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ImageIcon className={`h-3.5 w-3.5 shrink-0 ${activeMode === 'logo' ? 'text-blue-600' : ''}`} />
          <span className="truncate">{isSw ? 'Nembo' : 'Brand Logo'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMode('excel');
            clearCurrentFileState();
          }}
          className={`py-1.5 rounded-lg font-semibold px-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-xs whitespace-nowrap ${
            activeMode === 'excel'
              ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSpreadsheet className={`h-3.5 w-3.5 shrink-0 ${activeMode === 'excel' ? 'text-emerald-600' : ''}`} />
          <span className="truncate">{isSw ? 'Orodha CSV' : 'Inventory CSV'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMode('product_pic');
            clearCurrentFileState();
          }}
          className={`py-1.5 rounded-lg font-semibold px-2 transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-xs whitespace-nowrap ${
            activeMode === 'product_pic'
              ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ImageIcon className={`h-3.5 w-3.5 shrink-0 ${activeMode === 'product_pic' ? 'text-indigo-600' : ''}`} />
          <span className="truncate">{isSw ? 'Picha' : 'Product Photo'}</span>
        </button>
      </div>

      {/* Drag-and-Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`h-36 rounded-xl border-[1.5px] border-dashed flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-emerald-500 bg-emerald-50/70'
            : 'border-slate-300/90 bg-slate-50/60 hover:border-emerald-400 hover:bg-emerald-50/25'
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept={activeMode === 'logo' || activeMode === 'product_pic' ? 'image/*' : '.csv,.json,.txt'}
          className="hidden"
        />

        {filePreview && (activeMode === 'logo' || activeMode === 'product_pic') ? (
          <div className="relative h-20 w-20 rounded-lg border border-slate-200 bg-white p-1 group flex items-center justify-center">
            <img
              src={filePreview}
              className="h-full w-full object-contain rounded"
              alt="Uploaded File Preview"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded">
              <Trash2
                className="h-5 w-5 text-white hover:text-red-300"
                onClick={e => {
                  e.stopPropagation();
                  clearCurrentFileState();
                }}
              />
            </div>
          </div>
        ) : fileName && activeMode === 'excel' ? (
          <div className="space-y-1.5 flex flex-col items-center">
            <div className="h-10 w-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center border border-emerald-200">
              <FileCheck className="h-5 w-5" />
            </div>
            <div>
              <strong className="text-xs text-slate-900 block max-w-[250px] truncate">{fileName}</strong>
              {importCount > 0 && (
                <span className="text-xs text-emerald-600 font-semibold block">
                  {isSw ? `Bidhaa ${importCount} zimeingizwa kwenye stoki` : `Imported ${importCount} products into inventory`}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="mx-auto h-9 w-9 text-blue-600 bg-white rounded-lg border border-slate-200 flex items-center justify-center">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <strong className="text-xs font-semibold block text-slate-900">
                {isSw ? 'Buruta na dondosha faili hapa, au bonyeza kuchagua' : 'Drag and drop a file here, or click to browse'}
              </strong>
              <span className="text-xs text-slate-500 block mt-0.5">
                {isSw
                  ? activeMode === 'logo'
                    ? 'PNG, JPG, au SVG kwa nembo (max 1.5 MB)'
                    : activeMode === 'excel'
                      ? 'Pakia orodha ya bidhaa (.csv au .json)'
                      : 'Pakia picha ya bidhaa (PNG au JPG)'
                  : activeMode === 'logo'
                    ? 'PNG, JPG, or SVG for business logo (max 1.5 MB)'
                    : activeMode === 'excel'
                      ? 'Upload a .csv or .json inventory spreadsheet'
                      : 'Upload a product image (PNG or JPG)'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Template helper when CSV mode is active */}
      {activeMode === 'excel' && (
        <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-lg border border-slate-200 gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
            <FileCode className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{isSw ? 'Unahitaji mfano wa faili la CSV?' : 'Need an inventory CSV template?'}</span>
          </div>
          <button
            type="button"
            onClick={downloadSampleCSV}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-md font-semibold text-xs cursor-pointer transition-colors whitespace-nowrap"
          >
            {isSw ? 'Pakua Mfano' : 'Download Template'}
          </button>
        </div>
      )}

      {/* Clean Import Activity Status */}
      {logs.length > 0 && (
        <div className="bg-slate-50 text-slate-700 p-3 rounded-lg text-xs border border-slate-200 space-y-1">
          <div className="flex justify-between items-center text-slate-900 font-semibold border-b border-slate-200/70 pb-1">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>{isSw ? 'Shughuli za Upakiaji' : 'Import Activity'}</span>
            </span>
          </div>
          <div className="space-y-0.5 max-h-[64px] overflow-y-auto custom-scrollbar font-mono">
            {logs.map((log, idx) => (
              <div
                key={idx}
                className={`truncate block leading-snug ${
                  log.includes('Success') || log.includes('Imefaulu')
                    ? 'text-emerald-700 font-semibold'
                    : log.includes('Error') || log.includes('Hitilafu')
                      ? 'text-red-700 bg-red-50 px-1 rounded font-bold'
                      : 'text-slate-600'
                }`}
              >
                {log}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
