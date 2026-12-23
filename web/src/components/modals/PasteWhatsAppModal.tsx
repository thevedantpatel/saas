'use client';

import { useEffect, useState } from 'react';
import { X, Sparkles, MessageSquare } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';

const NAGPUR_SAMPLES = [
  '20 sh century 18mm sainik, 5 balti fevicol marine',
  '12 box kajaria statuario 600x1200 shade A, 4 roll white edge banding',
  '15 patra 18mm greenply gold, 8 merino gloss white',
];

interface PasteWhatsAppModalProps {
  open: boolean;
  onClose: () => void;
  onIngested: () => Promise<void>;
}

export function PasteWhatsAppModal({ open, onClose, onIngested }: PasteWhatsAppModalProps) {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim()) return;
    setParsing(true);
    setErrorMsg(null);
    try {
      await apiFetch('/whatsapp/ingest', {
        method: 'POST',
        body: JSON.stringify({
          raw_text: rawText.trim(),
          sender_phone: senderPhone.trim() || undefined,
        }),
      });
      showToast('AI parsed WhatsApp message into Draft Queue!', 'success');
      setRawText('');
      setSenderPhone('');
      await onIngested();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI parse failed';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setParsing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Paste / Test WhatsApp AI Order</h2>
              <p className="text-xs text-slate-500">
                Runs live AI parser against your SKUs &amp; learned Nagpur slang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              1-Tap Nagpur Slang Samples
            </p>
            <div className="flex flex-wrap gap-1.5">
              {NAGPUR_SAMPLES.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setRawText(sample)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  Sample #{idx + 1}
                </button>
              ))}
            </div>
          </div>

          <textarea
            required
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder='Paste buyer WhatsApp text here, e.g. "20 sh century 18mm, 5 balti fevicol"'
            className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
          />

          <input
            value={senderPhone}
            onChange={(e) => setSenderPhone(e.target.value)}
            placeholder="Forwarding staff phone (optional)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
          />

          <button
            type="submit"
            disabled={parsing || !rawText.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            {parsing ? 'Parsing with AI...' : 'Parse into Draft Queue'}
          </button>
        </form>
      </div>
    </div>
  );
}
