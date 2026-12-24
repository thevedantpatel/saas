'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X, CheckCircle2, Share2, Truck, Printer, Lock, ExternalLink } from 'lucide-react';
import { formatINR } from '@/lib/format';
import { useStaff } from '@/components/AuthGate';

export interface ShareSheetPayload {
  docNumber: string;
  partyName: string;
  totalAmount: number;
  issueMode: 'challan' | 'invoice' | 'both';
  pdfUrl: string | null;
  hasHiddenCommission?: boolean;
  hidePrice?: boolean;
}

interface DualPdfShareModalProps {
  payload: ShareSheetPayload | null;
  onClose: () => void;
}

export function DualPdfShareModal({ payload, onClose }: DualPdfShareModalProps) {
  const { client } = useStaff();
  const [printing, setPrinting] = useState(false);
  const autoPrintedUrlRef = useRef<string | null>(null);

  const printPdfDocument = useCallback(async (url: string) => {
    setPrinting(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('PDF fetch failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '1px';
      iframe.style.height = '1px';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.src = blobUrl;

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.open(url, '_blank', 'noopener');
        }
        setPrinting(false);
        setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          iframe.remove();
        }, 60_000);
      };

      document.body.appendChild(iframe);
    } catch {
      setPrinting(false);
      window.open(url, '_blank', 'noopener');
    }
  }, []);

  useEffect(() => {
    if (!payload) {
      autoPrintedUrlRef.current = null;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload, onClose]);

  // Auto-open print dialog right when order is approved (if enabled in Settings, ON by default)
  useEffect(() => {
    if (!payload?.pdfUrl) return;
    const autoPrint = client.template_settings?.auto_print_on_approve !== false;
    if (!autoPrint) return;
    if (autoPrintedUrlRef.current === payload.pdfUrl) return;
    autoPrintedUrlRef.current = payload.pdfUrl;
    const timer = window.setTimeout(() => {
      printPdfDocument(payload.pdfUrl!);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [payload?.pdfUrl, client.template_settings?.auto_print_on_approve, printPdfDocument]);

  if (!payload) return null;

  const showAmount = !payload.hidePrice && payload.totalAmount > 0;
  const docLabel =
    payload.issueMode === 'invoice'
      ? 'GST Bill (A4)'
      : payload.issueMode === 'both'
        ? 'DC + GST Bill'
        : 'Delivery Challan (A5)';

  const shareDocument = async (label: string) => {
    const amountPart = showAmount ? ` — ${formatINR(payload.totalAmount, true)}` : '';
    const text = `${label} (${payload.docNumber}) for ${payload.partyName}${amountPart}${
      payload.pdfUrl ? `\nPDF: ${payload.pdfUrl}` : ''
    }`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${label} ${payload.docNumber}`,
          text,
          url: payload.pdfUrl || undefined,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        // Fallback to WhatsApp URL if native share is unavailable
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-6 pb-[max(28px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Order Approved &amp; Ready</h2>
              <p className="tabular-nums text-xs text-slate-500">
                {payload.docNumber} • {payload.partyName}
                {showAmount ? ` • ${formatINR(payload.totalAmount, true)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {payload.issueMode === 'both' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700">
              Combined bill ready • Inventory deducted once
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
              Stock deducted • {printing ? 'Opening print dialog...' : 'Ready to print & share'}
            </span>
          )}

          {payload.hasHiddenCommission && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0B1221] px-3 py-1 text-[11px] font-semibold text-amber-300">
              <Lock className="h-3 w-3" /> Referral commission hidden
            </span>
          )}
        </div>

        <div className="mt-5 space-y-2.5">
          {payload.pdfUrl && (
            <button
              type="button"
              onClick={() => printPdfDocument(payload.pdfUrl!)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-blue-700"
            >
              <Printer className="h-4 w-4" />
              {printing ? 'Preparing Printer...' : `Print ${docLabel}`}
            </button>
          )}

          {(payload.issueMode === 'invoice' || payload.issueMode === 'both') && (
            <button
              type="button"
              onClick={() => shareDocument('GST Tax Invoice')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
            >
              <Share2 className="h-4 w-4" />
              Share GST Bill on WhatsApp (Buyer)
            </button>
          )}

          {(payload.issueMode === 'challan' || payload.issueMode === 'both') && (
            <button
              type="button"
              onClick={() => shareDocument('Delivery Challan')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0B1221] py-3 text-sm font-semibold text-white shadow-md transition hover:bg-slate-900"
            >
              <Truck className="h-4 w-4 text-amber-300" />
              Share Delivery Challan (Tempo / Godown)
            </button>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                if (payload.pdfUrl) window.open(payload.pdfUrl, '_blank', 'noopener');
              }}
              disabled={!payload.pdfUrl}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
