'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X, CheckCircle2, Printer, Download, Share2, Lock } from 'lucide-react';
import { formatINR } from '@/lib/format';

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
  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const autoHandledUrlRef = useRef<string | null>(null);
  const cachedBlobRef = useRef<{ url: string; blob: Blob } | null>(null);

  const safeFilename = (docNum: string) =>
    `${(docNum || 'CounterSlate-Doc').replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`;

  const getPdfBlob = useCallback(async (url: string): Promise<Blob> => {
    if (cachedBlobRef.current?.url === url) {
      return cachedBlobRef.current.blob;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('PDF fetch failed');
    const blob = await res.blob();
    cachedBlobRef.current = { url, blob };
    return blob;
  }, []);

  const downloadPdfDocument = useCallback(
    async (url: string, docNumber: string) => {
      setDownloading(true);
      try {
        const blob = await getPdfBlob(url);
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = safeFilename(docNumber);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
      } catch {
        window.open(url, '_blank', 'noopener');
      } finally {
        setDownloading(false);
      }
    },
    [getPdfBlob]
  );

  const printPdfDocument = useCallback(
    async (url: string) => {
      setPrinting(true);
      try {
        const blob = await getPdfBlob(url);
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
    },
    [getPdfBlob]
  );

  useEffect(() => {
    if (!payload) {
      autoHandledUrlRef.current = null;
      cachedBlobRef.current = null;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload, onClose]);

  // Preload PDF blob silently in background for 0ms Print/Download; only auto-download on desktop (never hijack mobile screen)
  useEffect(() => {
    if (!payload?.pdfUrl) return;
    if (autoHandledUrlRef.current === payload.pdfUrl) return;
    autoHandledUrlRef.current = payload.pdfUrl;

    const isMobile =
      typeof navigator !== 'undefined' && /iphone|ipad|ipod|android/i.test(navigator.userAgent);

    getPdfBlob(payload.pdfUrl)
      .then(() => {
        if (!isMobile) {
          downloadPdfDocument(payload.pdfUrl!, payload.docNumber);
        }
      })
      .catch(() => {
        // Ignore silent preload failure; buttons still work on tap
      });
  }, [payload?.pdfUrl, payload?.docNumber, getPdfBlob, downloadPdfDocument]);

  if (!payload) return null;

  const showAmount = !payload.hidePrice && payload.totalAmount > 0;
  const docLabel =
    payload.issueMode === 'invoice'
      ? 'GST Bill (A4)'
      : payload.issueMode === 'both'
        ? 'DC + GST Bill'
        : 'Delivery Challan (A5)';

  const shareGstBill = async () => {
    const amountPart = showAmount ? ` — ${formatINR(payload.totalAmount, true)}` : '';
    const text = `GST Tax Invoice (${payload.docNumber}) for ${payload.partyName}${amountPart}${
      payload.pdfUrl ? `\nPDF: ${payload.pdfUrl}` : ''
    }`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `GST Tax Invoice ${payload.docNumber}`,
          text,
          url: payload.pdfUrl || undefined,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/35 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-sm overflow-x-hidden overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(28px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">Order Approved</h2>
              <p className="tabular-nums truncate text-xs text-slate-500">
                {payload.docNumber} · {payload.partyName}
                {showAmount ? ` · ${formatINR(payload.totalAmount, true)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Stock deducted.{' '}
          {printing
            ? 'Opening print dialog...'
            : 'PDF downloaded automatically — ready for dispatch.'}
        </p>

        {payload.hasHiddenCommission && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
            <Lock className="h-3 w-3 text-slate-500" /> Referral commission kept off-bill
          </p>
        )}

        <div className="mt-5 space-y-2.5">
          {payload.pdfUrl && (
            <button
              type="button"
              onClick={() => printPdfDocument(payload.pdfUrl!)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C85A32] py-2.5 text-sm font-semibold text-white transition hover:bg-[#B24D28]"
            >
              <Printer className="h-4 w-4" />
              {printing ? 'Preparing Printer...' : `Print ${docLabel}`}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (payload.pdfUrl) downloadPdfDocument(payload.pdfUrl, payload.docNumber);
              }}
              disabled={!payload.pdfUrl || downloading}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'Saving...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Done
            </button>
          </div>

          {(payload.issueMode === 'invoice' || payload.issueMode === 'both') && (
            <button
              type="button"
              onClick={shareGstBill}
              className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-medium text-slate-500 transition hover:text-[#C85A32]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Send GST Bill to buyer on WhatsApp
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
