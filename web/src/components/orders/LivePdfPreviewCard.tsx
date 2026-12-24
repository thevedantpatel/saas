'use client';

import { ShieldCheck } from 'lucide-react';
import { formatINR } from '@/lib/format';

interface LivePdfPreviewCardProps {
  businessName: string;
  businessGstin?: string | null;
  issueMode: 'challan' | 'invoice' | 'both';
  partyName: string | null;
  partyGstin?: string | null;
  showPrices?: boolean;
  lines: Array<{
    itemName: string;
    shadeCode?: string | null;
    qty: number;
    uom: string;
    unitRate: number;
    lineTotal: number;
  }>;
  taxableTotal: number;
  gstTotal: number;
  grandTotal: number;
}

export function LivePdfPreviewCard({
  businessName,
  businessGstin,
  issueMode,
  partyName,
  partyGstin,
  showPrices = true,
  lines,
  taxableTotal,
  gstTotal,
  grandTotal,
}: LivePdfPreviewCardProps) {
  const docTitle =
    issueMode === 'both'
      ? 'DELIVERY CHALLAN + TAX INVOICE'
      : issueMode === 'invoice'
        ? 'GST TAX INVOICE'
        : 'DELIVERY CHALLAN';
  const totalQty = lines.reduce((sum, l) => sum + Number(l.qty || 0), 0);

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.06)]">
      {/* Top 6px indigo-blue-emerald gradient accent bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-blue-500 to-emerald-500" />

      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">
              Live Customer PDF Preview
            </p>
            <h3 className="mt-0.5 text-sm font-extrabold text-slate-900">{docTitle}</h3>
            <p className="text-xs text-slate-500">
              {businessName}
              {businessGstin ? ` • GSTIN ${businessGstin}` : ''}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            {showPrices
              ? 'Internal referral commissions hidden from PDF'
              : 'Quantity-only Challan (prices hidden)'}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
          <div>
            <span className="text-slate-400">Billed To: </span>
            <strong className="text-slate-900">{partyName || 'Select Party Above'}</strong>
          </div>
          <span className="text-[11px] text-slate-500">{partyGstin || 'Unregistered / Walk-In'}</span>
        </div>

        <div className="mt-3 divide-y divide-slate-100 text-xs">
          {lines.length === 0 ? (
            <p className="py-4 text-center text-slate-400">Add or match line items to preview document</p>
          ) : (
            lines.map((l, idx) => (
              <div key={idx} className="flex items-center justify-between py-2">
                <div className="min-w-0 pr-3">
                  <p className="truncate font-semibold text-slate-800">{l.itemName}</p>
                  <p className="tabular-nums text-[11px] text-slate-500">
                    {showPrices ? `${l.qty} ${l.uom} × ${formatINR(l.unitRate)}` : `${l.qty} ${l.uom}`}
                    {l.shadeCode ? ` • Lot ${l.shadeCode}` : ''}
                  </p>
                </div>
                {showPrices ? (
                  <div className="tabular-nums shrink-0 text-right">
                    <p className="font-bold text-slate-900">{formatINR(l.lineTotal, true)}</p>
                    <p className="text-[10px] text-slate-400">incl. GST</p>
                  </div>
                ) : (
                  <span className="tabular-nums shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                    {l.qty} {l.uom}
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        {showPrices ? (
          <div className="mt-3 space-y-1 border-t border-slate-200/80 pt-3 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Taxable Value</span>
              <span className="tabular-nums font-medium text-slate-700">
                {formatINR(taxableTotal, true)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>GST (CGST + SGST / IGST)</span>
              <span className="tabular-nums font-medium text-slate-700">{formatINR(gstTotal, true)}</span>
            </div>
            <div className="flex justify-between pt-1.5 text-sm font-extrabold text-slate-900">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(grandTotal, true)}</span>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex justify-between border-t border-slate-200/80 pt-3 text-xs font-bold text-slate-900">
            <span>Total Dispatched</span>
            <span className="tabular-nums">
              {lines.length} {lines.length === 1 ? 'item' : 'items'} • {totalQty} qty
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
