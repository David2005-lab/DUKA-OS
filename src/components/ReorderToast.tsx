/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, X, ArrowRight } from 'lucide-react';
import { Product, LanguageCode } from '../types';

interface ReorderToastProps {
  show: boolean;
  onClose: () => void;
  lowStockProducts: Product[];
  currentBranch: string;
  language?: LanguageCode;
  onNavigateToInventory: () => void;
}

export default function ReorderToast({
  show,
  onClose,
  lowStockProducts,
  currentBranch,
  language = 'SW',
  onNavigateToInventory
}: ReorderToastProps) {
  const isSw = language === 'SW';
  const [shouldRender, setShouldRender] = useState(false);
  const [animationClass, setAnimationClass] = useState('translate-y-10 opacity-0');

  useEffect(() => {
    if (show && lowStockProducts.length > 0) {
      setShouldRender(true);
      const renderTimeout = setTimeout(() => {
        setAnimationClass('translate-y-0 opacity-100 scale-100');
      }, 50);

      const dismissTimeout = setTimeout(() => {
        handleDismiss();
      }, 8000);

      return () => {
        clearTimeout(renderTimeout);
        clearTimeout(dismissTimeout);
      };
    } else {
      setAnimationClass('translate-y-10 opacity-0 scale-95');
      const hideTimeout = setTimeout(() => {
        setShouldRender(false);
      }, 300);
      return () => clearTimeout(hideTimeout);
    }
  }, [show, lowStockProducts]);

  const handleDismiss = () => {
    setAnimationClass('translate-y-10 opacity-0 scale-95');
    setTimeout(() => {
      onClose();
    }, 300);
  };

  if (!shouldRender || lowStockProducts.length === 0) return null;

  const count = lowStockProducts.length;

  return (
    <div className="fixed bottom-5 right-5 z-[9999] max-w-[340px] w-full px-4 sm:px-0">
      <div
        className={`duka-glass-popover border-amber-300/80 rounded-2xl p-3.5 flex flex-col gap-3 transition-all duration-300 transform ${animationClass}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-2.5 items-center">
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg border border-amber-200 shrink-0">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <div>
              <strong className="text-xs text-slate-900 block font-bold">
                {isSw ? 'Tahadhari ya Upungufu wa Stoki' : 'Low Stock Inventory Alert'}
              </strong>
              <span className="text-xs text-slate-600 font-medium block mt-0.5 leading-snug">
                {isSw
                  ? `Bidhaa ${count} zipo kwenye kiwango cha chini cha stoki`
                  : `${count} ${count === 1 ? 'item is' : 'items are'} at or below reorder threshold`}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
            title={isSw ? 'Funga' : 'Dismiss'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-slate-50 rounded-lg divide-y divide-slate-200/70 overflow-hidden border border-slate-200">
          {lowStockProducts.slice(0, 3).map(prod => {
            const qty = prod.branchStock[currentBranch] ?? prod.quantity ?? 0;
            return (
              <div key={prod.id} className="p-2.5 flex justify-between items-center text-xs">
                <div className="flex flex-col gap-0.5 truncate max-w-[190px]">
                  <strong className="text-slate-900 truncate block font-semibold leading-snug">
                    {prod.name}
                  </strong>
                  <span className="text-[11px] text-slate-500 font-mono">SKU: {prod.sku}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded font-bold font-mono inline-block">
                    {isSw ? `Imebaki ${qty}` : `${qty} left`}
                  </span>
                  <span className="text-[11px] text-slate-500 block font-mono mt-0.5">
                    {isSw ? `Kikomo: ${prod.reorderLevel}` : `Min: ${prod.reorderLevel}`}
                  </span>
                </div>
              </div>
            );
          })}

          {count > 3 && (
            <div className="p-2 bg-slate-100/70 text-center text-xs font-semibold text-slate-600">
              {isSw
                ? `na bidhaa nyingine ${count - 3} zenye stoki ndogo`
                : `and ${count - 3} more low-stock ${count - 3 === 1 ? 'item' : 'items'}`}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
          <span className="text-slate-500">
            {isSw ? 'Kagua stoki na uagize mzigo mpya' : 'Review stock & purchase orders'}
          </span>
          <button
            type="button"
            onClick={() => {
              handleDismiss();
              onNavigateToInventory();
            }}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>{isSw ? 'Fungua Stoki' : 'Open Inventory'}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
