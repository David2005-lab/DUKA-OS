/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Reusable Column Visibility Hook & Mobile/Desktop Table Column Toggle Toolbar
 */

import React, { useState, useEffect, useRef } from 'react';
import { Columns3, Check, RotateCcw } from 'lucide-react';

export interface TableColumnDef {
  id: string;
  label: string;
  pinned?: boolean;
  defaultVisibleMobile?: boolean;
}

export function useColumnVisibility(tableKey: string, columns: TableColumnDef[]) {
  const storageKey = `SmartERP_TableCols_${tableKey}`;

  const buildDefaults = (isMobile: boolean): Record<string, boolean> => {
    const map: Record<string, boolean> = {};
    for (const col of columns) {
      if (col.pinned) {
        map[col.id] = true;
      } else if (isMobile && col.defaultVisibleMobile === false) {
        map[col.id] = false;
      } else {
        map[col.id] = true;
      }
    }
    return map;
  };

  const [visibleMap, setVisibleMap] = useState<Record<string, boolean>>(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, boolean>;
        const merged = buildDefaults(isMobile);
        for (const col of columns) {
          if (col.pinned) {
            merged[col.id] = true;
          } else if (typeof parsed[col.id] === 'boolean') {
            merged[col.id] = parsed[col.id];
          }
        }
        return merged;
      }
    } catch {
      // ignore storage errors
    }
    return buildDefaults(isMobile);
  });

  const toggleColumn = (id: string) => {
    const target = columns.find(c => c.id === id);
    if (target?.pinned) return;
    setVisibleMap(prev => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const showAllColumns = () => {
    const all: Record<string, boolean> = {};
    for (const col of columns) {
      all[col.id] = true;
    }
    setVisibleMap(all);
    try {
      localStorage.setItem(storageKey, JSON.stringify(all));
    } catch {
      // ignore
    }
  };

  const isVisible = (id: string): boolean => {
    const target = columns.find(c => c.id === id);
    if (target?.pinned) return true;
    return visibleMap[id] !== false;
  };

  const visibleCount = columns.filter(c => isVisible(c.id)).length;

  return {
    visibleMap,
    toggleColumn,
    showAllColumns,
    isVisible,
    visibleCount,
    totalCount: columns.length
  };
}

interface TableColumnToggleProps {
  columns: TableColumnDef[];
  visibleMap: Record<string, boolean>;
  onToggle: (id: string) => void;
  onShowAll: () => void;
  className?: string;
}

export default function TableColumnToggle({
  columns,
  visibleMap,
  onToggle,
  onShowAll,
  className = ''
}: TableColumnToggleProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const visibleCount = columns.filter(c => c.pinned || visibleMap[c.id] !== false).length;

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
        title="Show or hide table columns for mobile & compact readability"
      >
        <Columns3 className="h-3.5 w-3.5 text-slate-500" />
        <span>Columns</span>
        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
          {visibleCount}/{columns.length}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-2.5 space-y-1.5 animate-fade-in">
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 px-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Toggle Columns
            </span>
            <button
              type="button"
              onClick={onShowAll}
              className="text-[10px] font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Show All</span>
            </button>
          </div>

          <div className="space-y-1 max-h-60 overflow-y-auto">
            {columns.map(col => {
              const checked = col.pinned || visibleMap[col.id] !== false;
              return (
                <button
                  key={col.id}
                  type="button"
                  disabled={col.pinned}
                  onClick={() => onToggle(col.id)}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs font-medium text-left transition-colors ${
                    col.pinned
                      ? 'opacity-60 cursor-not-allowed bg-slate-50 text-slate-500'
                      : 'hover:bg-slate-50 text-slate-800 cursor-pointer'
                  }`}
                >
                  <span className="truncate pr-2">
                    {col.label}
                    {col.pinned ? ' (Pinned)' : ''}
                  </span>
                  <span
                    className={`h-4 w-4 rounded flex items-center justify-center border shrink-0 ${
                      checked
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
