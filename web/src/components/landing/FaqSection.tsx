'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: 'Do I or my staff need computer or ERP training to use CounterSlate?',
    a: 'Not at all. If you can use WhatsApp, you can use CounterSlate. Sign in with your +91 mobile number OTP, load 43 ready-made interior items in 1 tap (or upload a supplier bill PDF), and start billing in under 2 minutes.',
  },
  {
    q: 'Will my customer ever see the mistry or architect commission on the bill?',
    a: 'Never. Customer Delivery Challans and GST Invoices only show item MRP, party discount, and GST. Referral commissions are stored in a separate private owner ledger and are never printed on any PDF.',
  },
  {
    q: 'My turnover is above ₹5 Crore and I raise e-invoices in Tally. Will CounterSlate clash with Tally?',
    a: 'No — CounterSlate is built to work alongside Tally, not fight it. Turn on the ">₹5 Cr Turnover Guard" and all B2B GSTIN orders lock automatically to Delivery Challans. You can also set custom document series prefixes/numbers and export clean Tally CSV anytime.',
  },
  {
    q: 'Does it work on both my mobile phone and shop computer?',
    a: 'Yes! Both are included in ₹999/month or ₹8,999/year. You can even install CounterSlate straight onto your Android or iPhone home screen so it opens full-screen like a native app.',
  },
  {
    q: 'When I upload a supplier purchase bill PDF, will my staff see my purchase rates?',
    a: 'No. Our AI Purchase Bill Scanner strictly strips out all supplier purchase prices and only imports item names, HSN codes, and quantities so your margins stay completely confidential.',
  },
  {
    q: 'What if I sell items outside tiles, plywood, and laminates?',
    a: 'You can add your own custom categories (like False Ceiling, Glass, Hardware, Veneers, or Sanitaryware) right inside "+ Add SKU" and set any GST slab (0%, 5%, 12%, 18%, or 28%).',
  },
];

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="scroll-mt-20 border-t border-slate-200/80 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-700">
            Common Questions
          </p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Everything shop owners ask before switching
          </h2>
        </div>

        <div className="mt-10 divide-y divide-slate-200 rounded-3xl border border-slate-200 bg-slate-50/50">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="px-5 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 text-left"
                >
                  <span className="text-sm font-bold text-slate-900 sm:text-base">{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180 text-slate-900' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 pr-6 text-sm leading-relaxed text-slate-600">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
