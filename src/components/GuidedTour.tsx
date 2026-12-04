/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ShoppingCart,
  Package,
  FileText,
  Settings,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  X,
  Award
} from 'lucide-react';
import { LanguageCode } from '../types';

interface GuidedTourProps {
  show: boolean;
  onClose: () => void;
  setActiveTab: (tab: string) => void;
  language?: LanguageCode;
}

interface TourStep {
  id: string;
  tab: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
  visual: React.ReactNode;
}

export default function GuidedTour({ show, onClose, setActiveTab }: GuidedTourProps) {
  const [currentStep, setCurrentStep] = useState(0);

  const steps: TourStep[] = [
    {
      id: 'welcome',
      tab: 'dashboard',
      title: 'Welcome to Duka OS Enterprise Suite',
      desc: 'Duka OS brings your sales, inventory, invoicing, customer accounts, and financial reporting together in one organized workspace.',
      icon: <Sparkles className="h-5 w-5 text-blue-600" />,
      visual: (
        <div className="h-28 bg-slate-50 rounded-xl border border-slate-200 flex flex-col items-center justify-center p-4 text-center space-y-2">
          <div className="h-10 w-10 bg-blue-50 rounded-full flex items-center justify-center border border-blue-200">
            <Award className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <span className="font-bold text-xs text-slate-900 block">Duka OS Enterprise Suite</span>
            <span className="text-[11px] text-slate-500 font-medium block">
              Real-time sales, inventory, and financial management
            </span>
          </div>
        </div>
      )
    },
    {
      id: 'pos',
      tab: 'pos',
      title: 'Point of Sale (POS) Terminal',
      desc: 'Scan barcodes or search products, add items to the cart, apply discounts, select a payment method, and print 80mm thermal receipts or A4 invoices.',
      icon: <ShoppingCart className="h-5 w-5 text-emerald-600" />,
      visual: (
        <div className="h-28 bg-slate-50 rounded-xl border border-slate-200 p-3 flex flex-col justify-between font-mono text-xs">
          <div className="flex justify-between items-center border-b border-slate-200 pb-1">
            <span className="font-bold text-slate-500 uppercase text-[10px]">POS Terminal #01</span>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
              READY
            </span>
          </div>
          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between text-slate-700">
              <span>Premium Rice 25kg</span>
              <span>1 x TZS 75,000</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Refined Sugar 1kg</span>
              <span>3 x TZS 3,500</span>
            </div>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1 font-bold text-xs text-slate-900">
            <span>TOTAL DUE:</span>
            <span className="text-emerald-700">TZS 85,500</span>
          </div>
        </div>
      )
    },
    {
      id: 'inventory',
      tab: 'inventory',
      title: 'Inventory & Branch Transfers',
      desc: 'Track product quantities by branch, configure minimum reorder thresholds, generate shelf barcode/QR labels, and transfer stock between locations.',
      icon: <Package className="h-5 w-5 text-blue-600" />,
      visual: (
        <div className="h-28 bg-slate-50 rounded-xl border border-slate-200 p-3 flex flex-col justify-between">
          <div className="flex justify-between items-center">
            <span className="font-bold text-[11px] text-slate-500 uppercase">Branch Stock Control</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              LOW STOCK ALERT
            </span>
          </div>
          <div className="p-2 bg-white border border-slate-200 rounded-lg flex justify-between items-center">
            <div>
              <strong className="text-slate-900 block text-xs">Premium Wheat Flour 10kg</strong>
              <span className="text-[10px] text-slate-500 block font-mono">Reorder Threshold: 15 Bags</span>
            </div>
            <span className="font-mono font-bold text-xs text-rose-600">8 Bags Left</span>
          </div>
        </div>
      )
    },
    {
      id: 'documents',
      tab: 'documents',
      title: 'Document Center & PDF Exports',
      desc: 'Preview, print, and download formatted PDFs for commercial invoices, sales receipts, and customer price quotations with digital verification seals.',
      icon: <FileText className="h-5 w-5 text-blue-600" />,
      visual: (
        <div className="h-28 bg-slate-50 rounded-xl border border-slate-200 p-3 flex flex-col gap-2 justify-center">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-slate-700 font-semibold text-xs">
              A4 Commercial Invoice
            </div>
            <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-800 font-semibold text-xs">
              80mm Thermal Receipt
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'settings',
      tab: 'settings',
      title: 'Settings, Branches & Security Audit Log',
      desc: 'Manage your business profile, tax registration numbers (TIN/VAT), company branches, and review a complete chronological log of user actions.',
      icon: <Settings className="h-5 w-5 text-slate-600" />,
      visual: (
        <div className="h-28 bg-slate-50 rounded-xl border border-slate-200 p-3 flex flex-col justify-center space-y-1.5">
          <span className="text-[10px] font-bold uppercase text-slate-500 block">System Audit Log</span>
          <div className="p-1.5 bg-white rounded border border-slate-200 text-[11px] font-mono flex items-center justify-between">
            <span className="text-slate-500">[12:44:03] LOGIN</span>
            <span className="font-semibold text-slate-800">admin@enterprise-erp.com</span>
          </div>
          <div className="p-1.5 bg-white rounded border border-slate-200 text-[11px] font-mono flex items-center justify-between">
            <span className="text-slate-500">[12:44:05] INVOICE</span>
            <span className="font-semibold text-emerald-700">INV-2026-001 Created</span>
          </div>
        </div>
      )
    },
    {
      id: 'finish',
      tab: 'dashboard',
      title: 'Ready for Daily Operations',
      desc: 'You can reopen this tour anytime from the top workspace bar, or press Cmd/Ctrl + K to quickly search and jump to any module.',
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
      visual: (
        <div className="h-28 bg-emerald-50/50 rounded-xl border border-emerald-200 p-4 flex flex-col items-center justify-center text-center space-y-2">
          <div className="h-9 w-9 bg-emerald-600 text-white rounded-full flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <strong className="text-xs text-emerald-900 block font-bold">Workspace Ready</strong>
            <span className="text-[10px] text-emerald-700 block font-semibold">Duka OS Enterprise Suite</span>
          </div>
        </div>
      )
    }
  ];

  useEffect(() => {
    if (show) {
      const step = steps[currentStep];
      if (step) {
        setActiveTab(step.tab);
      }
    }
  }, [currentStep, show]);

  if (!show) return null;

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = () => {
    localStorage.setItem('SmartERP_GuidedTour_Completed', 'true');
    setCurrentStep(0);
    onClose();
  };

  const step = steps[currentStep];

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 select-none">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 relative text-xs flex flex-col space-y-4 animate-fade-in">
        {/* Header */}
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">{step.icon}</div>
            <div>
              <span className="text-[10px] text-blue-600 uppercase font-bold tracking-wider block">
                Step {currentStep + 1} of {steps.length}
              </span>
              <strong className="text-sm text-slate-900 block font-bold">{step.title}</strong>
            </div>
          </div>
          <button
            onClick={handleComplete}
            className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer rounded-lg hover:bg-slate-100 transition-colors"
            title="Close Tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Visual */}
        <div className="overflow-hidden">{step.visual}</div>

        {/* Description */}
        <p className="text-xs text-slate-600 leading-relaxed min-h-[48px]">{step.desc}</p>

        {/* Footer Controls */}
        <div className="flex justify-between items-center pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentStep(idx)}
                className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                  idx === currentStep ? 'w-5 bg-slate-900' : 'w-2 bg-slate-200 hover:bg-slate-300'
                }`}
              />
            ))}
          </div>

          <div className="flex gap-2">
            {currentStep > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{currentStep === steps.length - 1 ? 'Finish Tour' : 'Next'}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
