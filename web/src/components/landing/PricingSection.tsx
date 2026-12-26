'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

const STANDARD_ITEMS = [
  'Up to 5 staff users (Owner, Counter, Godown, Salesman)',
  'WhatsApp text & photo orders + slang auto-learning',
  '2-copy A4 tear-sheet Delivery Challans',
  'Dual-Book Khata (Combined / GST / Memo) with zero double-count',
  'Cash, UPI, Bank accounts, Expenses & Evening Galla closing',
  'Salesman cash handover approvals',
  'Quotations & club/partial DCs → 1 GST bill',
  'GST Tax Invoices with UPI QR & GSTIN fetch',
  'Tally Prime XML v2 (strictly GST book)',
  'English, हिन्दी, मराठी, ગુજરાતી',
];

const PRO_ITEMS = [
  'Unlimited staff & multi-godown shade transfers',
  'WhatsApp voice notes (Hindi / Hinglish / Marathi / Gujarati)',
  'AI bank statement matcher (HDFC / ICICI / SBI / Axis)',
  'Camera UPI screenshot & visiting card scan (RAM-only)',
  'CRM Radar (silent buyers) & 5-second voice memos',
  'Partial Sales Orders, POD & LR / Bilty tracking',
  'Brand-wise factory breakage claim sheets',
  'Free Govt E-Way Bill JSON v1.03 & E-Invoice IRN',
  'GSTR-2B reconciliation (±₹2 tolerance)',
  'PDC cheque bounce reversal & Ask Your Business bar',
];

export function PricingSection() {
  const [billing, setBilling] = useState<'yearly' | 'monthly'>('yearly');

  return (
    <section id="pricing" className="scroll-mt-20 border-t border-[#E7E4DC] bg-[#FAF9F6] py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="font-ledger text-[11px] font-medium uppercase tracking-[0.2em] text-[#C85A32]">
              Pricing
            </p>
            <h2 className="font-editorial mt-3 text-4xl leading-[1.06] tracking-[-0.02em] text-[#111827] sm:text-5xl">
              One honest price. Generous enough to stop using three apps.
            </h2>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div className="inline-flex w-fit items-center rounded-lg border border-[#E7E4DC] bg-white p-1">
              <button
                type="button"
                onClick={() => setBilling('yearly')}
                className={`rounded-md px-4 py-1.5 text-xs font-semibold transition ${
                  billing === 'yearly' ? 'bg-[#111827] text-white' : 'text-[#5C6470]'
                }`}
              >
                Yearly · Save up to 25%
              </button>
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`rounded-md px-4 py-1.5 text-xs font-semibold transition ${
                  billing === 'monthly' ? 'bg-[#111827] text-white' : 'text-[#5C6470]'
                }`}
              >
                Monthly
              </button>
            </div>
            <p className="text-[11px] font-medium text-[#5C6470]">
              14-day free trial · Prices exclude 18% GST · Cancel anytime
            </p>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Standard Counter */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#DEDAD0] bg-white p-7 sm:p-9">
            <div>
              <div className="flex items-baseline justify-between gap-3 border-b border-[#E7E4DC] pb-5">
                <div>
                  <h3 className="text-xl font-bold text-[#111827]">Standard Counter</h3>
                  <p className="mt-1 text-xs text-[#5C6470]">Up to 5 staff users · 1 godown</p>
                </div>
                <div className="text-right">
                  <p className="font-ledger text-3xl font-semibold text-[#111827]">
                    {billing === 'yearly' ? '₹8,999' : '₹999'}
                  </p>
                  <p className="text-[11px] text-[#5C6470]">
                    {billing === 'yearly' ? 'per year (₹750/mo)' : 'per month'}
                  </p>
                </div>
              </div>

              <ul className="mt-6 space-y-2.5 text-sm text-[#111827]">
                {STANDARD_ITEMS.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="font-ledger text-[#C85A32]">—</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/login"
              className="mt-9 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#111827] bg-white text-sm font-semibold text-[#111827] transition hover:bg-[#F3F1EB]"
            >
              Start Standard Free <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Pro Distribution */}
          <div className="flex flex-col justify-between rounded-2xl bg-[#111827] p-7 text-white sm:p-9">
            <div>
              <div className="flex items-baseline justify-between gap-3 border-b border-white/15 pb-5">
                <div>
                  <h3 className="text-xl font-bold text-white">Pro Distribution</h3>
                  <p className="mt-1 text-xs text-slate-400">Unlimited staff &amp; godowns</p>
                </div>
                <div className="text-right">
                  <p className="font-ledger text-3xl font-semibold text-white">
                    {billing === 'yearly' ? '₹17,999' : '₹1,799'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {billing === 'yearly' ? 'per year (₹1,500/mo)' : 'per month'}
                  </p>
                </div>
              </div>

              <p className="font-ledger mt-5 text-[11px] uppercase tracking-[0.14em] text-[#C85A32]">
                Everything in Standard, plus
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-200">
                {PRO_ITEMS.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="font-ledger text-[#C85A32]">—</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/login"
              className="mt-9 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C85A32] text-sm font-semibold text-white transition hover:bg-[#B14C27]"
            >
              Start Pro Free <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
