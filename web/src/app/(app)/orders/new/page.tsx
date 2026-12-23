'use client';

import { useMemo, useState } from 'react';
import { QuickPartyDrawer } from '@/components/QuickPartyDrawer';

export default function NewOrderPage() {
  const idempotencyKey = useMemo(
    () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'pending'),
    []
  );
  const [partyName, setPartyName] = useState('');
  const [docType, setDocType] = useState<'challan' | 'invoice'>('challan');
  const [itemText, setItemText] = useState('');
  const [qty, setQty] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">New Direct Order</h2>
        <p className="text-xs text-slate-500">
          3-step form with UUID anti-double-order guard.
        </p>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">1. Party (Mandatory)</label>
          <div className="flex gap-2">
            <input
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Select or type party name"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              + Quick
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">2. Document Type</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDocType('challan')}
              className={`rounded-lg border py-2 text-xs font-medium ${
                docType === 'challan'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              Delivery Challan
            </button>
            <button
              type="button"
              onClick={() => setDocType('invoice')}
              className={`rounded-lg border py-2 text-xs font-medium ${
                docType === 'invoice'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              GST Invoice (&le;₹5 Cr)
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">3. Add Item</label>
          <div className="flex gap-2">
            <input
              value={itemText}
              onChange={(e) => setItemText(e.target.value)}
              placeholder="e.g. CenturyPly Sainik 710 18mm"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!partyName.trim() || !itemText.trim()}
          className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Save Draft Order
        </button>

        <p className="text-[11px] text-slate-400">
          Idempotency key: <code className="break-all">{idempotencyKey}</code>
        </p>
      </div>

      <QuickPartyDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(party) => setPartyName(party.name)}
      />
    </div>
  );
}
