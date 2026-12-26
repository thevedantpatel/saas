'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, ArrowRight, ShieldCheck } from 'lucide-react';

const INCLUDED_FEATURES = [
  'Unlimited staff logins (owner, billing clerk & godown team)',
  'WhatsApp AI order parser + Auto-Learn Nagpur counter slang',
  '43 ready-made GST 2.0 interior SKUs across 7 categories (+ custom categories)',
  'Atomic Tile Shade & Laminate Batch locking before tempo dispatch',
  'Per-party MRP discounts + secret Mistry / Architect commission ledger',
  'Custom logo, stamp & Tally-safe document series (DC, GST Bill & Returns)',
  'Automatic >₹5 Crore B2B e-invoice Challan-only compliance lock',
  'Price-free Supplier Purchase Bill PDF scanner & 1-click Tally CSV export',
  'Works on Android, iPhone (installable app) & any desktop browser',
];

export function PricingSection() {
  const [billing, setBilling] = useState<'yearly' | 'monthly'>('yearly');

  return (
    <section id="pricing" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-700">
            Simple, Honest Pricing
          </p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            One plan. Every feature. Zero hidden charges.
          </h2>
          <p className="mt-3 text-base text-slate-600">
            No per-user fees, no separate mobile vs desktop charges, and no expensive ERP AMC.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-7 inline-flex items-center rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              className={`rounded-full px-5 py-2 text-xs font-bold transition sm:text-sm ${
                billing === 'yearly'
                  ? 'bg-[#0B1221] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Yearly · Save ₹2,989
            </button>
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`rounded-full px-5 py-2 text-xs font-bold transition sm:text-sm ${
                billing === 'monthly'
                  ? 'bg-[#0B1221] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Monthly
            </button>
          </div>
        </div>

        {/* Two Clear Cards */}
        <div className="mx-auto mt-10 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
          {/* Monthly Plan */}
          <div
            className={`flex flex-col justify-between rounded-3xl border p-6 transition sm:p-7 ${
              billing === 'monthly'
                ? 'order-first border-slate-900 bg-white shadow-xl ring-2 ring-slate-900/15 md:order-none'
                : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="whitespace-nowrap text-lg font-extrabold text-slate-950">
                  Monthly Flex
                </h3>
                <span className="whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                  Pay monthly
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-500">
                Try CounterSlate on your live counter with zero long-term commitment.
              </p>

              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="tabular-nums text-4xl font-extrabold tracking-tight text-slate-950">
                  ₹999
                </span>
                <span className="text-sm font-semibold text-slate-500">/ month</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">Billed monthly · Cancel anytime</p>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>All features unlocked — no artificial limits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Mobile + Desktop + Unlimited staff</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Free WhatsApp onboarding support</span>
                </li>
              </ul>
            </div>

            <Link
              href="/login"
              className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-900 transition hover:bg-slate-50"
            >
              Start Monthly Plan
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Yearly Plan (Best Value) */}
          <div
            className={`relative flex flex-col justify-between overflow-hidden rounded-3xl bg-[#0B1221] p-6 text-white transition sm:p-7 ${
              billing === 'yearly'
                ? 'order-first shadow-2xl ring-2 ring-sky-400/60 md:order-none'
                : 'shadow-xl'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="whitespace-nowrap text-lg font-extrabold text-white">Annual Pro</h3>
                <span className="whitespace-nowrap rounded-full bg-sky-500/20 px-3 py-1 text-xs font-extrabold text-sky-300">
                  Save 25%
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">
                Save ₹2,989 every year — effectively just ₹750/month for your entire shop.
              </p>

              <div className="mt-6 flex items-baseline gap-2">
                <span className="tabular-nums text-4xl font-extrabold tracking-tight text-white">
                  ₹8,999
                </span>
                <span className="text-sm font-semibold text-slate-400">/ year</span>
                <span className="tabular-nums ml-1 text-sm font-semibold text-slate-500 line-through">
                  ₹11,988
                </span>
              </div>
              <p className="tabular-nums mt-1 text-xs font-semibold text-emerald-300">
                Works out to ₹750/month · 3 months free
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-200">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>Everything in Monthly Flex, locked for 12 months</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>Priority WhatsApp setup with your own stock list</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>Custom Bill &amp; DC branding + Tally series setup</span>
                </li>
              </ul>
            </div>

            <Link
              href="/login"
              className="mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-sky-400"
            >
              Get Annual Plan (₹8,999/yr)
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Full Feature Inclusion Strip */}
        <div className="mx-auto mt-10 max-w-4xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <span>Every CounterSlate subscription includes:</span>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {INCLUDED_FEATURES.map((feat) => (
              <div key={feat} className="flex items-start gap-2.5 text-sm text-slate-700">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                <span>{feat}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
