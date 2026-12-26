'use client';

import { useState } from 'react';
import { Lock, CheckCircle2, MessageSquare, FileCheck2, Eye, EyeOff } from 'lucide-react';
import { MaterialSwatch } from '@/components/ui/MaterialSwatch';

interface DemoOrder {
  id: string;
  label: string;
  rawMessage: string;
  party: string;
  discountPct: number;
  commissionPct: number;
  docNumber: string;
  items: Array<{
    name: string;
    category: string;
    slangMatched: string;
    qty: string;
    shade?: string;
    amount: number;
  }>;
}

const DEMO_ORDERS: DemoOrder[] = [
  {
    id: 'ply-glue',
    label: 'Ply + Fevicol ("balti")',
    rawMessage: '20 sh century 18mm sainik, 5 balti fevicol marine — urgent site tempo',
    party: 'Sharma Interiors',
    discountPct: 12,
    commissionPct: 3,
    docNumber: 'DC/26-27/0142',
    items: [
      {
        name: 'CenturyPly Sainik 710 Marine BWP 18mm 8x4',
        category: 'plywood',
        slangMatched: '18mm sainik',
        qty: '20 sheet',
        amount: 68710,
      },
      {
        name: 'Fevicol Marine Waterproof D3 5kg Bucket',
        category: 'glue',
        slangMatched: '5 balti',
        qty: '5 bucket',
        amount: 7700,
      },
    ],
  },
  {
    id: 'tiles-shade',
    label: 'Tiles + Shade Lock',
    rawMessage: '18 box kajaria 2x4 statuario shade A, 4 bag roff t02 tile chemical',
    party: 'Nagpur Buildcon',
    discountPct: 15,
    commissionPct: 4,
    docNumber: 'INV/26-27/0308',
    items: [
      {
        name: 'Kajaria Eternity GVT Statuario 600x1200mm',
        category: 'tiles',
        slangMatched: '2x4 statuario',
        qty: '18 box',
        shade: 'Shade A • Locked',
        amount: 28305,
      },
      {
        name: 'Roff T02 Vitrified Tile Adhesive 20kg Bag',
        category: 'glue',
        slangMatched: 'tile chemical',
        qty: '4 bag',
        amount: 1904,
      },
    ],
  },
  {
    id: 'mica-louver',
    label: 'Sunmica + Louvers',
    rawMessage: '12 mica merino gloss white + 25 fluted louver 9.5ft + 3 roll white patti',
    party: 'Ar. Deshmukh Studio',
    discountPct: 10,
    commissionPct: 5,
    docNumber: 'DC/26-27/0143',
    items: [
      {
        name: 'Merino Decorative HPL Sunmica 1.0mm 8x4',
        category: 'laminates',
        slangMatched: '12 mica',
        qty: '12 sheet',
        shade: 'Lot B2 • Locked',
        amount: 16740,
      },
      {
        name: 'Euro Pratik WPC Fluted Wall Louver 9.5ft',
        category: 'panels',
        slangMatched: 'fluted louver',
        qty: '25 piece',
        shade: 'Teak #4 • Locked',
        amount: 8775,
      },
      {
        name: 'REHAU PVC Edge Banding 22x0.8mm White',
        category: 'tapes',
        slangMatched: 'white patti',
        qty: '3 roll',
        amount: 3375,
      },
    ],
  },
];

function formatRupees(n: number) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function InteractiveSlangDemo() {
  const [selectedId, setSelectedId] = useState(DEMO_ORDERS[0].id);
  const [showOwnerView, setShowOwnerView] = useState(true);

  const active = DEMO_ORDERS.find((d) => d.id === selectedId) || DEMO_ORDERS[0];
  const taxable = active.items.reduce((s, it) => s + it.amount, 0);
  const gst = Math.round(taxable * 0.18);
  const grandTotal = taxable + gst;
  const hiddenComm = Math.round((taxable * active.commissionPct) / 100);

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-20px_rgba(11,18,33,0.16)]">
      {/* Top interactive switcher */}
      <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
          <MessageSquare className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>Try a real WhatsApp message:</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_ORDERS.map((order) => (
            <button
              key={order.id}
              type="button"
              onClick={() => setSelectedId(order.id)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                selectedId === order.id
                  ? 'bg-[#0B1221] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {order.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Raw WhatsApp Message */}
        <div className="flex flex-col justify-between border-b border-slate-200 bg-[#0B1221] p-5 text-white lg:col-span-5 lg:border-b-0 lg:border-r">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              1. Forwarded WhatsApp Order
            </p>
            <div className="mt-3 rounded-2xl rounded-tl-sm border border-white/10 bg-white/[0.07] p-4">
              <p className="text-xs font-semibold text-emerald-300">{active.party} · WhatsApp</p>
              <p className="mt-1.5 text-sm leading-relaxed text-white">
                &ldquo;{active.rawMessage}&rdquo;
              </p>
              <p className="mt-2 text-right text-[10px] text-slate-400">11:42 AM ✓✓</p>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Slang Understood Automatically
              </p>
              <div className="flex flex-wrap gap-1.5">
                {active.items.map((it) => (
                  <span
                    key={it.name}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    &ldquo;{it.slangMatched}&rdquo;
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="whitespace-nowrap text-xs font-semibold text-slate-300">
                Preview Mode
              </span>
              <button
                type="button"
                onClick={() => setShowOwnerView((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/20"
              >
                {showOwnerView ? (
                  <>
                    <Eye className="h-3.5 w-3.5 text-amber-300" /> Owner View
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-sky-300" /> Customer PDF
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              {showOwnerView
                ? 'You see both the buyer discount AND the secret mistry / architect commission.'
                : 'Your customer PDF shows ONLY clean items, shade lock & MRP discount — commission stays 100% hidden.'}
            </p>
          </div>
        </div>

        {/* Right: Structured CounterSlate Challan / Bill */}
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  2. Ready in 3 Seconds
                </p>
                <h3 className="mt-0.5 text-base font-extrabold text-slate-950">
                  {active.docNumber} · {active.party}
                </h3>
              </div>
              <span className="inline-flex whitespace-nowrap items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                <FileCheck2 className="h-3.5 w-3.5" />
                {active.discountPct}% Discount Applied
              </span>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {active.items.map((it) => (
                <div key={it.name} className="flex items-start justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <MaterialSwatch category={it.category} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug text-slate-900">{it.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="tabular-nums font-semibold text-slate-700">{it.qty}</span>
                        {it.shade && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                            <Lock className="h-2.5 w-2.5" />
                            {it.shade}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-sm font-extrabold text-slate-900">
                    {formatRupees(it.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
              <span>Taxable + 18% GST</span>
              <span className="tabular-nums whitespace-nowrap font-semibold text-slate-700">
                {formatRupees(taxable)} + {formatRupees(gst)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-bold text-slate-700">Bill Total</span>
              <span className="tabular-nums whitespace-nowrap text-xl font-extrabold text-slate-950">
                {formatRupees(grandTotal)}
              </span>
            </div>

            {showOwnerView ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0B1221] px-4 py-2.5 text-xs text-amber-300">
                <span className="inline-flex items-center gap-1.5 font-semibold leading-snug">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Secret Commission ({active.commissionPct}% · hidden from PDF)
                </span>
                <span className="tabular-nums shrink-0 font-extrabold">{formatRupees(hiddenComm)}</span>
              </div>
            ) : (
              <div className="rounded-2xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
                Customer PDF View: Internal commission completely hidden. Ready to share on WhatsApp.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
