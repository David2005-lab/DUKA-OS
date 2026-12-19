/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Download, FileText, Table, ChevronDown } from 'lucide-react';

interface ExportButtonProps {
  onExportPDF: () => void;
  onExportCSV: () => void;
  language?: 'EN' | 'SW';
  label?: string;
  className?: string;
  variant?: 'primary' | 'secondary' | 'outline';
  disabled?: boolean;
}

export const ExportButton: React.FC<ExportButtonProps> = ({
  onExportPDF,
  onExportCSV,
  label,
  className = '',
  variant = 'secondary',
  disabled = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const defaultLabel = label || 'Export';

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getVariantStyles = () => {
    switch (variant) {
      case 'primary':
        return 'bg-blue-600 hover:bg-blue-700 text-white border border-blue-600';
      case 'outline':
        return 'bg-transparent border border-slate-300 text-slate-700 hover:bg-slate-50';
      case 'secondary':
      default:
        return 'bg-white border border-slate-200 hover:bg-slate-50 text-slate-700';
    }
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${getVariantStyles()} ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        } ${className}`}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <Download className={`h-3.5 w-3.5 shrink-0 ${variant === 'primary' ? 'text-white' : 'text-blue-600'}`} />
        <span>{defaultLabel}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="origin-top-right absolute right-0 mt-1.5 w-56 rounded-xl shadow-xl bg-white border border-slate-200 z-50 divide-y divide-slate-100 animate-fade-in focus:outline-none overflow-hidden">
          <div className="p-1.5 space-y-1">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onExportPDF();
              }}
              className="w-full text-left px-3 py-2 text-xs rounded-lg flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 font-medium transition-colors cursor-pointer group"
            >
              <div className="p-1.5 rounded-md bg-red-50 text-red-600 border border-red-200">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <span className="font-semibold block text-slate-900">Download PDF Report</span>
                <span className="text-[11px] text-slate-500 block">Formatted printable document</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onExportCSV();
              }}
              className="w-full text-left px-3 py-2 text-xs rounded-lg flex items-center gap-2.5 hover:bg-slate-50 text-slate-700 font-medium transition-colors cursor-pointer group"
            >
              <div className="p-1.5 rounded-md bg-emerald-50 text-emerald-600 border border-emerald-200">
                <Table className="h-4 w-4" />
              </div>
              <div>
                <span className="font-semibold block text-slate-900">Download CSV File</span>
                <span className="text-[11px] text-slate-500 block">Spreadsheet data format</span>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
