'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: 'Will my CA still need Tally Prime?',
    a: 'Your counter team never has to touch Tally again. Once a month, click Download Tally Prime XML v2 — it exports strictly GST / Pakka Sales, Credit Notes, Receipts, and Payments with double-entry zero-sum verification. Your CA imports the single XML file straight into Tally for GST returns and audit.',
  },
  {
    q: 'Are scanned purchase bills, UPI screenshots, or visiting cards stored anywhere?',
    a: 'No. Every bill scan, visiting card photo, UPI screenshot, and voice memo is processed strictly in server RAM and immediately discarded after extracting text fields. Your sensitive supplier purchase rates and payment screenshots are never saved in any bucket or database.',
  },
  {
    q: 'Can my godown boy see prices, profit margins, cash balance, or commissions?',
    a: 'Never. Turning on Godown Boy Mode enforces privacy at the API level — all prices, totals, bank balances, and architect/carpenter commissions are stripped before data leaves the server. Their phone shows only two large dispatch tabs: To Dispatch and Stock & Breakage.',
  },
  {
    q: 'How does Dual-Book prevent double-counting when I convert DCs to a GST Bill?',
    a: 'Every time you club or partially convert Delivery Challans (Memo) into a GST Tax Invoice, CounterSlate automatically posts an offsetting credit on the Memo book. Combined Khata reflects the exact true receivable, while your GST / CA export contains zero Memo rows.',
  },
  {
    q: 'Does it work on normal A4 printers and both Android/iPhone?',
    a: 'Yes. Delivery Challans print two identical copies on a single A4 portrait sheet (Customer Copy on top, Office Copy on bottom) with a crisp tear line — and print dialogs open strictly when you tap Print, never as an annoying popup after approval.',
  },
  {
    q: 'We cross ₹5 Crore turnover — how are E-Invoice & E-Way Bills handled?',
    a: 'Flip the >₹5 Cr E-Invoice Safeguard toggle in Settings to prevent accidental un-IRN’d B2B GST bills. Download free Govt E-Way Bill Portal JSON v1.03 on any invoice or challan, reconcile GSTR-2B JSON with ±₹2 tolerance, and generate IRN directly when connected to your GSP key.',
  },
];

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section id="faq" className="scroll-mt-20 border-t border-[#E7E4DC] bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C85A32]">
            Questions &amp; Answers
          </p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-[-0.025em] text-[#111827] sm:text-4xl">
            Built for ground-reality trade questions.
          </h2>
        </div>

        <div className="mt-10 divide-y divide-[#E7E4DC] rounded-3xl border border-[#E7E4DC] bg-[#FAF9F6] px-5 sm:px-7">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left"
                  aria-expanded={isOpen}
                >
                  <span className="text-sm font-bold text-[#111827] sm:text-base">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#5C6470] transition-transform ${
                      isOpen ? 'rotate-180 text-[#C85A32]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 text-sm leading-relaxed text-[#5C6470]">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
