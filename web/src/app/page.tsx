import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, X } from 'lucide-react';
import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { InteractiveProductShowcase } from '@/components/landing/InteractiveProductShowcase';
import { PricingSection } from '@/components/landing/PricingSection';
import { FaqSection } from '@/components/landing/FaqSection';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

export const metadata: Metadata = {
  title: 'CounterSlate — The AI-Native OS for Indian Building-Material Distributors',
  description:
    'Built for tiles, plywood, laminates, PVC pipes, sanitaryware, paints & hardware distributors. WhatsApp AI orders, 2-copy A4 DCs, Dual-Book Khata, Evening Galla closing, Godown Boy Mode & Tally Prime XML v2.',
};

const TRADES = [
  'Tiles & Ceramics',
  'Plywood & Laminates',
  'PVC & CPVC Pipes',
  'Sanitaryware',
  'Paints & Adhesives',
  'Hardware & Doors',
  'Cement & Steel',
];

const CHAPTERS = [
  {
    num: '01',
    title: 'WhatsApp AI to 2-Copy A4 Tear-Sheet DC',
    body: 'Forward messy text, photo captions, or Hindi/Hinglish/Marathi/Gujarati voice notes straight from WhatsApp. CounterSlate locks exact tile shades or laminate batches, prevents overselling, and prepares a clean 2-copy A4 sheet (Customer + Office) — never auto-popping a print dialog.',
    detail: 'Auto-learns your shop slang · Optional smart companion chips',
  },
  {
    num: '02',
    title: 'Dual-Book Money & Evening Galla Closing',
    body: 'Switch instantly between Combined (Owner), GST / Pakka (CA), and Unbilled DC / Memo with zero double-counting when DCs convert into GST bills. Record Cash, UPI, Bank & PDC cheques, approve salesman cash handovers, and balance your evening cash drawer in 30 seconds.',
    detail: 'Bill-wise aging (0–15 / 16–30 / 31–60 / 60+) · AI Bank Matcher',
  },
  {
    num: '03',
    title: 'Living 360° Party Card & Secret Commissions',
    body: 'Track every Customer, Architect, Interior Designer, Carpenter, and Builder across multiple sites. Store category, brand, or SKU-wise discounts and private commissions that never appear on any customer PDF. Capture 5-second voice memos and spot silent repeat buyers automatically.',
    detail: 'Referral graph · Account Confirmation Khata PDF · Visiting Card AI',
  },
  {
    num: '04',
    title: 'Role Privacy Lock, RAM-Only AI & CA-Ready GST',
    body: 'Hand your godown boy a locked 2-tab phone with zero rupee symbols. Give your CA a read-only GST login. Every scanned purchase bill, visiting card, and UPI screenshot is parsed strictly in RAM and discarded immediately. Export balanced Tally Prime XML v2 & free Govt E-Way Bill JSON.',
    detail: 'GSTR-2B ±₹2 matcher · Multi-godown · E-Invoice IRN ready',
  },
];

const COMPARISON_ROWS: Array<{
  feature: string;
  paper: string | boolean;
  legacy: string | boolean;
  counterslate: string | boolean;
}> = [
  {
    feature: 'Parses WhatsApp slang & voice notes into dispatch-ready orders',
    paper: false,
    legacy: false,
    counterslate: 'AI + Auto-Learn',
  },
  {
    feature: 'Dual-Book Khata (Combined / GST / Memo) with zero double-counting',
    paper: '2 separate diaries',
    legacy: 'Manual risk',
    counterslate: 'Built-in Offset',
  },
  {
    feature: 'A4 2-copy tear-sheet DC with handwritten Vehicle No. space',
    paper: 'Carbon books',
    legacy: 'Clunky templates',
    counterslate: '1-Click Ready',
  },
  {
    feature: 'Locks exact Tile Shade / Batch before tempo dispatch',
    paper: false,
    legacy: 'Notes only',
    counterslate: 'Atomic Lock',
  },
  {
    feature: 'Evening Cash Drawer (Galla) + Salesman Cash Handover approval',
    paper: 'Nightly tally',
    legacy: 'Manual journal',
    counterslate: '30-sec Close',
  },
  {
    feature: 'Godown Boy Mode (strips all ₹, margins & commissions at API)',
    paper: false,
    legacy: false,
    counterslate: 'Zero ₹ Leak',
  },
  {
    feature: 'RAM-only camera AI (bills, visiting cards & UPI screenshots)',
    paper: false,
    legacy: false,
    counterslate: 'Never Stored',
  },
  {
    feature: 'Tally Prime XML v2 (GST only) + Free E-Way JSON + GSTR-2B',
    paper: false,
    legacy: 'Extra add-ons',
    counterslate: 'Included',
  },
  {
    feature: 'Zero training · Phone + Desktop + Regional languages',
    paper: true,
    legacy: 'Heavy course',
    counterslate: 'EN · हिं · मर · ગુજ',
  },
];

function renderCell(val: string | boolean, highlight = false) {
  if (val === true) {
    return (
      <span
        className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
          highlight ? 'bg-[#C85A32]/20 text-[#C85A32]' : 'bg-emerald-50 text-emerald-700'
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F3F1EB] text-[#9CA3AF]">
        <X className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className={`text-xs font-semibold ${highlight ? 'text-[#F7F5F0]' : 'text-[#5C6470]'}`}>
      {val}
    </span>
  );
}

export default function MarketingHomePage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111827]">
      <LandingNavbar />

      <main>
        {/* HERO */}
        <section className="px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C85A32] sm:text-xs">
                Built for Indian Building-Material Distributors
              </p>

              <h1 className="mt-4 text-4xl font-extrabold leading-[1.08] tracking-[-0.035em] text-[#111827] sm:text-5xl lg:text-[60px]">
                The AI-native operating system for Indian trade counters.
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#5C6470] sm:text-lg">
                Replace scattered diaries, billing software, and endless WhatsApp calls with one calm
                workspace — from slang orders and 2-copy A4 challans to Dual-Book Khata, Evening Galla,
                and Tally Prime XML v2.
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#111827] px-7 text-sm font-semibold text-white transition hover:bg-[#1E293B] sm:w-auto"
                >
                  Start Free with Mobile OTP
                  <ArrowRight className="h-4 w-4 text-[#C85A32]" />
                </Link>
                <a
                  href="#pricing"
                  className="inline-flex h-12 w-full items-center justify-center rounded-2xl border border-[#E7E4DC] bg-white px-7 text-sm font-semibold text-[#111827] transition hover:bg-[#F3F1EB] sm:w-auto"
                >
                  See Pricing — from ₹8,999/yr
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-xs font-medium text-[#5C6470]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#C85A32]" /> Works on Phone &amp; Desktop
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#C85A32]" /> Normal A4 2-Copy Printer
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#C85A32]" /> RAM-Only Secure AI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#C85A32]" /> CA-Ready Tally XML v2
                </span>
              </div>
            </div>

            <div className="mt-12 sm:mt-16">
              <InteractiveProductShowcase />
            </div>
          </div>
        </section>

        {/* TRADE COVERAGE STRIP */}
        <section className="border-y border-[#E7E4DC] bg-white py-8">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5C6470]">
              Purpose-built for real Indian wholesale trades
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              {TRADES.map((trade) => (
                <span
                  key={trade}
                  className="text-sm font-semibold tracking-tight text-[#111827]/85 sm:text-[15px]"
                >
                  {trade}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* FOUR ARCHITECTURAL CHAPTERS */}
        <section id="capabilities" className="scroll-mt-20 py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C85A32]">
                Phase 1 → Phase 4 Complete
              </p>
              <h2 className="mt-2.5 text-3xl font-extrabold tracking-[-0.025em] text-[#111827] sm:text-4xl">
                Designed around how distributors actually run their counter.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              {CHAPTERS.map((ch) => (
                <article
                  key={ch.num}
                  className="flex flex-col justify-between rounded-3xl border border-[#E7E4DC] bg-white p-7 transition hover:border-[#D6D1C6] sm:p-8"
                >
                  <div>
                    <span className="tabular-nums text-xs font-bold tracking-[0.18em] text-[#C85A32]">
                      {ch.num}
                    </span>
                    <h3 className="mt-3 text-xl font-bold tracking-tight text-[#111827]">
                      {ch.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#5C6470] sm:text-[15px]">
                      {ch.body}
                    </p>
                  </div>
                  <p className="mt-6 border-t border-[#F3F1EB] pt-4 text-xs font-semibold text-[#111827]">
                    {ch.detail}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* COMPARISON TABLE */}
        <section id="compare" className="scroll-mt-20 border-t border-[#E7E4DC] bg-white py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C85A32]">
                Why Switch
              </p>
              <h2 className="mt-2.5 text-3xl font-extrabold tracking-[-0.025em] text-[#111827] sm:text-4xl">
                Beyond diaries and legacy Indian billing software.
              </h2>
            </div>

            <div className="mt-12 overflow-x-auto rounded-3xl border border-[#E7E4DC]">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E7E4DC] bg-[#FAF9F6]">
                    <th className="px-5 py-4 text-xs font-bold uppercase tracking-wider text-[#5C6470]">
                      Daily Trade Reality
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold uppercase tracking-wider text-[#5C6470]">
                      Paper &amp; Diaries
                    </th>
                    <th className="px-4 py-4 text-center text-xs font-bold uppercase tracking-wider text-[#5C6470]">
                      Legacy ERPs
                    </th>
                    <th className="bg-[#111827] px-5 py-4 text-center text-xs font-bold uppercase tracking-wider text-[#F7F5F0]">
                      CounterSlate
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E4DC]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="bg-white">
                      <td className="px-5 py-4 text-sm font-medium text-[#111827]">
                        {row.feature}
                      </td>
                      <td className="px-4 py-4 text-center">{renderCell(row.paper)}</td>
                      <td className="px-4 py-4 text-center">{renderCell(row.legacy)}</td>
                      <td className="bg-[#111827] px-5 py-4 text-center">
                        {renderCell(row.counterslate, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <PricingSection />
        <FaqSection />

        {/* CLOSING CTA */}
        <section className="px-4 py-20 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-5xl rounded-3xl bg-[#111827] px-6 py-14 text-center text-white sm:px-12 sm:py-16">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C85A32]">
              Ready in 30 Seconds
            </p>
            <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl">
              Run your counter calmly tomorrow morning.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
              Log in with your mobile OTP, invite your godown team with zero ₹ access, and issue your first 2-copy A4 Delivery Challan today.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] px-7 text-sm font-semibold text-white transition hover:bg-[#B14C27] sm:w-auto"
              >
                Start Free Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#product"
                className="inline-flex h-12 w-full items-center justify-center rounded-2xl border border-white/20 px-7 text-sm font-semibold text-white transition hover:bg-white/10 sm:w-auto"
              >
                Try Interactive Demo
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#E7E4DC] bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-3">
            <CounterSlateLogo variant="full" theme="light" size={28} />
            <span className="text-xs text-[#5C6470]">· Orders, Stock &amp; Accounts</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-[#5C6470]">
            <a href="#product" className="hover:text-[#111827]">Product</a>
            <a href="#capabilities" className="hover:text-[#111827]">Capabilities</a>
            <a href="#compare" className="hover:text-[#111827]">Compare</a>
            <a href="#pricing" className="hover:text-[#111827]">Pricing</a>
            <a href="#faq" className="hover:text-[#111827]">FAQ</a>
            <Link href="/login" className="font-semibold text-[#111827]">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
