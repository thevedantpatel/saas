'use client';

import { useState } from 'react';
import { PackagePlus, FileUp, Grid3X3 } from 'lucide-react';

export default function StockPage() {
  const [tab, setTab] = useState<'add' | 'grid' | 'pdf'>('add');

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Stock &amp; MRP Grid</h2>
        <p className="text-xs text-slate-500">
          2-Layer Add Item, Shade/Batch locking &amp; price-free Purchase Bill PDF import.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setTab('add')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium ${
            tab === 'add' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <PackagePlus className="h-3.5 w-3.5" /> Add SKU
        </button>
        <button
          type="button"
          onClick={() => setTab('grid')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium ${
            tab === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Grid3X3 className="h-3.5 w-3.5" /> MRP Grid
        </button>
        <button
          type="button"
          onClick={() => setTab('pdf')}
          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium ${
            tab === 'pdf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <FileUp className="h-3.5 w-3.5" /> Bill PDF
        </button>
      </div>

      {tab === 'add' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-700">Layer 1: Core Item Details</p>
          <input
            placeholder="Item name (e.g. Sainik 710 Marine 18mm 8x4)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Brand"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Base UOM (sheet/box)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" className="rounded border-slate-300" />
            Track Batch / Shade lock
          </label>
          <button
            type="button"
            className="w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white"
          >
            Save SKU
          </button>
        </div>
      )}

      {tab === 'grid' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm">
          Quick MRP Grid will load your SKUs from <code>client_items</code> once Supabase keys are
          connected in Vercel.
        </div>
      )}

      {tab === 'pdf' && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center shadow-sm">
          <FileUp className="mx-auto h-6 w-6 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-800">Upload Purchase Bill PDF</p>
          <p className="mt-1 text-xs text-slate-500">
            AI extracts items, HSN &amp; qty only — strictly ignores purchase prices.
          </p>
        </div>
      )}
    </div>
  );
}
