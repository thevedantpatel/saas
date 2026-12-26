'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, ArrowRight } from 'lucide-react';

const STANDARD_FEATURES = [
  'Up to 5 staff users (Owner, Counter, Godown Boy, Salesman)',
  'WhatsApp AI text & photo order parsing + auto-learn slang',
  '2-Copy A4 tear-sheet Delivery Challans (no auto-print popup)',
  'Dual-Book Khata (Combined, GST/Pakka, Memo) with zero double-count',
  'Cash / UPI / Bank accounts, Daily Expenses & Evening Galla Closing',
  'Salesman cash handover approval flow',
  'Quotations → 1-click Order & Club/Partial DCs → 1 GST Bill',
  'GST Tax Invoices with Dynamic UPI QR & GSTIN Auto-Fetch',
  'Tally Prime XML v2 export (strictly GST book, zero-sum balanced)',
  'Regional languages: English, हिन्दी, मराठी, ગુજરાતી',
];

const PRO_FEATURES = [
  'Unlimited staff logins & unlimited Multi-Godown transfers',
  'WhatsApp Voice Notes (Whisper Hindi/Hinglish/Marathi/Gujarati)',
  'AI Bank Statement Matcher (HDFC/ICICI/SBI/Axis CSV & XLSX)',
  'Camera UPI Screenshot & Visiting Card AI (strict RAM-only)',
  'CRM Radar (silent buyers & stalled quotes) + 5s Voice Memos',
  'Sales Orders partial multi-trip dispatch & POD / LR tracking',
  'Factory Breakage Claim Sheet grouped by Brand & Supplier',
  'Free Govt E-Way Bill JSON v1.03 & E-Invoice IRN adapter',
  'GSTR-2B ITC Reconciliation (±₹2 rounding tolerance)',
  'PDC Cheque lifecycle (atomic bounce reversal) & Ask Your Business',
];

export function PricingSection() {
  const [billing, setBilling] = useState<'yearly' | 'monthly'>('yearly');

  return (
    <section id="pricing" className="scroll-mt-20 border-t border-[#E7E4DC] bg-[#FAF9F6] py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C85A32]">
            Transparent Pricing
          </p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-[-0.025em] text-[#111827] sm:text-4xl">
            Built generously to replace multiple tools.
          </h2>
          <p className="mt-3 text-base text-[#5C6470]">
            No AMC surprises, no paid mobile add-ons, and no hidden charges per invoice.
          </p>

          <div className="mt-7 inline-flex items-center rounded-full border border-[#E7E4DC] bg-white p-1">
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              className={`rounded-full px-5 py-2 text-xs font-semibold transition sm:text-sm ${
                billing === 'yearly'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#5C6470] hover:text-[#111827]'
              }`}
            >
              Yearly · Save 25%
            </button>
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`rounded-full px-5 py-2 text-xs font-semibold transition sm:text-sm ${
                billing === 'monthly'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#5C6470] hover:text-[#111827]'
              }`}
            >
              Monthly
            </button>
          </div>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-2">
          {/* Standard Counter */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#E7E4DC] bg-white p-7 sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-[#111827]">Standard Counter</h3>
                <span className="rounded-full bg-[#F3F1EB] px-3 py-1 text-xs font-semibold text-[#5C6470]">
                  Up to 5 staff
                </span>
              </div>
              <p className="mt-2 text-sm text-[#5C6470]">
                Everything a single-counter distributor needs to retire diaries and scattered Excel sheets.
              </p>

              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="tabular-nums text-4xl font-extrabold tracking-tight text-[#111827]">
                  {billing === 'yearly' ? '₹8,999' : '₹999'}
                </span>
                <span className="text-sm font-medium text-[#5C6470]">
                  {billing === 'yearly' ? '/ year' : '/ month'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#5C6470]">
                {billing === 'yearly' ? 'Works out to ₹750/month · billed annually' : 'Cancel anytime · no lock-in'}
              </p>

              <ul className="mt-7 space-y-3 text-sm text-[#111827]">
                {STANDARD_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#C85A32]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/login"
              className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[#111827] bg-white text-sm font-semibold text-[#111827] transition hover:bg-[#F3F1EB]"
            >
              Start Standard Free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Pro Distribution */}
          <div className="flex flex-col justify-between rounded-3xl bg-[#111827] p-7 text-white shadow-[0_24px_60px_-24px_rgba(17,24,39,0.45)] sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-white">Pro Distribution</h3>
                <span className="rounded-full bg-[#C85A32] px-3 py-1 text-xs font-semibold text-white">
                  Most Popular
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">
                Full AI automation, multi-godown control, and government GST compliance for growing distributors.
              </p>

              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="tabular-nums text-4xl font-extrabold tracking-tight text-white">
                  {billing === 'yearly' ? '₹17,999' : '₹1,799'}
                </span>
                <span className="text-sm font-medium text-slate-400">
                  {billing === 'yearly' ? '/ year' : '/ month'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {billing === 'yearly' ? 'Works out to ₹1,500/month · unlimited staff & godowns' : 'Cancel anytime · instant upgrade'}
              </p>

              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-[#C85A32]">
                Everything in Standard, plus:
              </p>
              <ul className="mt-3 space-y-3 text-sm text-slate-200">
                {PRO_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#C85A32]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/login"
              className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] text-sm font-semibold text-white transition hover:bg-[#B14C27]"
            >
              Start Pro Free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
