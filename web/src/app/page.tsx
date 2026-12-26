import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Lock } from 'lucide-react';
import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { CounterDayWalkthrough } from '@/components/landing/CounterDayWalkthrough';
import { PricingSection } from '@/components/landing/PricingSection';
import { FaqSection } from '@/components/landing/FaqSection';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

export const metadata: Metadata = {
  title: 'CounterSlate — Built for Real Indian Building-Material Counters',
  description:
    'Turn Hinglish WhatsApp orders into 2-copy A4 challans in 15 seconds. Dual-Book Khata with zero double-counting, evening galla closing, Godown Boy privacy lock & Tally Prime XML v2.',
};

const LEDGER_ROWS = [
  {
    job: 'WhatsApp Hinglish orders & voice notes',
    diary: 'Read & re-type by hand',
    legacy: 'Not supported',
    cs: '15 sec + learns slang',
  },
  {
    job: '2-copy A4 tear-sheet DC (Vehicle No. blank)',
    diary: 'Carbon pad',
    legacy: 'Clunky templates',
    cs: 'Built in, manual print',
  },
  {
    job: 'Tile shade / laminate batch lock',
    diary: 'Hope godown remembers',
    legacy: 'Free-text note',
    cs: 'Atomic stock lock',
  },
  {
    job: 'Pakka GST + Kaccha Memo reconciliation',
    diary: 'Two separate diaries',
    legacy: 'Double-count risk',
    cs: 'Auto offset on bill',
  },
  {
    job: 'Architect & carpenter secret commission',
    diary: 'Personal pocket book',
    legacy: 'Visible to staff',
    cs: 'Hidden from all PDFs',
  },
  {
    job: 'Godown boy price privacy',
    diary: 'Paper slips',
    legacy: 'Shows rates & totals',
    cs: 'Zero ₹ sent from API',
  },
  {
    job: 'Monthly Tally XML for CA',
    diary: 'Shoebox of bills',
    legacy: 'Manual re-entry',
    cs: '1 GST-only XML file',
  },
];

export default function MarketingHomePage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111827]">
      <LandingNavbar />

      <main>
        {/* ASYMMETRIC EDITORIAL HERO */}
        <section className="px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Copy Column */}
            <div className="lg:col-span-7">
              <p className="font-ledger text-[11px] font-medium uppercase tracking-[0.2em] text-[#5C6470]">
                Tiles · Plywood · Pipes · Sanitary · Hardware
              </p>

              <h1 className="font-editorial mt-5 text-5xl leading-[1.02] tracking-[-0.025em] text-[#111827] sm:text-6xl lg:text-[72px]">
                Your counter runs on WhatsApp, cash, and trust.{' '}
                <em className="text-[#C85A32]">Your software should too.</em>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#5C6470] sm:text-lg">
                Turn Hinglish WhatsApp orders into 2-copy A4 challans in 15 seconds. Keep pakka GST
                and kaccha memo separated with zero double-counting. Close your evening galla to the
                exact rupee.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-5">
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#111827] px-6 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
                >
                  Open Your Counter Free
                  <ArrowRight className="h-4 w-4 text-[#C85A32]" />
                </Link>
                <a
                  href="#day"
                  className="text-sm font-semibold text-[#111827] underline decoration-[#C85A32]/60 underline-offset-4 transition hover:text-[#C85A32]"
                >
                  Walk through a 10:30 AM order ↓
                </a>
              </div>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-[#DEDAD0] pt-6">
                <div>
                  <p className="font-ledger text-2xl font-semibold text-[#111827]">15 sec</p>
                  <p className="mt-0.5 text-xs text-[#5C6470]">WhatsApp to locked DC</p>
                </div>
                <div>
                  <p className="font-ledger text-2xl font-semibold text-[#111827]">₹0</p>
                  <p className="mt-0.5 text-xs text-[#5C6470]">Leak in Godown Mode</p>
                </div>
                <div>
                  <p className="font-ledger text-2xl font-semibold text-[#111827]">1 file</p>
                  <p className="mt-0.5 text-xs text-[#5C6470]">Tally XML v2 for CA</p>
                </div>
              </div>
            </div>

            {/* Right Tactile Printed A4 2-Copy Tear-Sheet DC */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto max-w-md">
                {/* Floating real WhatsApp slip */}
                <div className="relative z-10 -mb-4 ml-2 mr-8 rounded-2xl rounded-bl-sm border border-[#DEDAD0] bg-[#FFFFFF] px-4 py-3 shadow-[0_12px_30px_-16px_rgba(17,24,39,0.22)]">
                  <p className="font-ledger text-[10px] uppercase tracking-wider text-[#C85A32]">
                    WhatsApp · 10:31 AM
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#111827]">
                    &ldquo;20 box kajaria 2x2 ivory B4 + 4 balti fevicol — Sharma site&rdquo;
                  </p>
                </div>

                {/* Printed A4 2-copy sheet */}
                <div className="overflow-hidden rounded-xl border border-[#D8D3C8] bg-white shadow-[0_30px_70px_-30px_rgba(17,24,39,0.28)]">
                  {/* Top Half: Customer / Delivery Copy */}
                  <div className="p-5 pb-4">
                    <div className="flex items-start justify-between gap-2 border-b border-[#111827] pb-2.5">
                      <div>
                        <p className="text-xs font-extrabold uppercase tracking-wide text-[#111827]">
                          Mehta Traders
                        </p>
                        <p className="text-[10px] text-[#5C6470]">Delivery Challan · Shade Locked</p>
                      </div>
                      <div className="text-right">
                        <span className="font-ledger rounded bg-[#111827] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
                          Customer Copy
                        </span>
                        <p className="font-ledger mt-1 text-[10px] font-semibold text-[#111827]">
                          DC/26-27/0142
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex justify-between text-[10px] text-[#5C6470]">
                      <span>
                        To: <strong className="text-[#111827]">Sharma Interiors</strong>
                      </span>
                      <span className="font-ledger">26 Dec 2026</span>
                    </div>

                    <div className="mt-3 divide-y divide-[#F0EDE6] border-y border-[#E7E4DC] text-[11px]">
                      <div className="flex items-center justify-between gap-2 py-2">
                        <span className="font-medium text-[#111827]">
                          Kajaria 2×2 GVT Ivory <span className="text-[#5C6470]">(B4)</span>
                        </span>
                        <span className="font-ledger shrink-0 whitespace-nowrap font-semibold text-[#111827]">20 Box</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-2">
                        <span className="font-medium text-[#111827]">Fevicol Marine 20kg</span>
                        <span className="font-ledger shrink-0 whitespace-nowrap font-semibold text-[#111827]">4 Bucket</span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between text-[10px] text-[#5C6470]">
                      <span>
                        Vehicle No.:{' '}
                        <em className="font-editorial border-b border-dashed border-[#9CA3AF] px-1.5 text-sm text-[#1E3A8A]">
                          MH-31-CB-4821
                        </em>
                      </span>
                      <span>Gate Check ✓</span>
                    </div>
                  </div>

                  {/* Real A4 Perforation Cut Line */}
                  <div className="relative flex items-center bg-[#FAF9F6] px-4 py-1.5">
                    <div className="flex-1 border-t border-dashed border-[#9CA3AF]" />
                    <span className="font-ledger mx-2.5 whitespace-nowrap text-[9px] uppercase tracking-[0.18em] text-[#5C6470]">
                      ✂ Tear along dotted line ✂
                    </span>
                    <div className="flex-1 border-t border-dashed border-[#9CA3AF]" />
                  </div>

                  {/* Bottom Half: Office / Billing Copy */}
                  <div className="bg-[#FDFCFA] p-5 pt-4">
                    <div className="flex items-center justify-between">
                      <span className="font-ledger rounded bg-[#F3F1EB] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#111827]">
                        Office / Billing Copy
                      </span>
                      <span className="font-ledger text-[10px] font-semibold text-[#5C6470]">
                        DC/26-27/0142
                      </span>
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-3">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#C85A32]">
                        <Lock className="h-3 w-3 shrink-0" /> ₹1,480 arch. comm. kept private
                      </span>
                      <div className="shrink-0 text-right">
                        <p className="whitespace-nowrap text-[10px] font-bold uppercase tracking-wide text-[#111827]">
                          for Mehta Traders
                        </p>
                        <p className="mt-2.5 text-[9px] text-[#5C6470]">Authorised Signatory</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE "A DAY AT A REAL COUNTER" */}
        <CounterDayWalkthrough />

        {/* FULL-BLEED DARK EDITORIAL MANIFESTO */}
        <section className="bg-[#111827] py-20 text-white sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="font-ledger text-[11px] uppercase tracking-[0.2em] text-[#C85A32]">
              Three promises legacy software refuses to make
            </p>
            <div className="mt-10 grid grid-cols-1 divide-y divide-white/15 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="py-6 md:py-0 md:pr-8">
                <h3 className="font-editorial text-3xl leading-[1.1] text-white">
                  Your godown boy never sees a single rupee.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  Prices, buying costs, bank balances, and commissions are stripped at the server before anything reaches his phone.
                </p>
              </div>
              <div className="py-6 md:px-8 md:py-0">
                <h3 className="font-editorial text-3xl leading-[1.1] text-white">
                  Your purchase bills vanish from memory.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  Supplier PDFs, visiting cards, UPI screenshots, and voice notes are read in server RAM and dropped immediately.
                </p>
              </div>
              <div className="py-6 md:py-0 md:pl-8">
                <h3 className="font-editorial text-3xl leading-[1.1] text-white">
                  Your kaccha memo never leaks into Tally.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  Tally Prime XML v2 exports strictly pakka GST vouchers, mathematically balanced to ₹0.00 before download.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ARCHITECTURAL RULED LEDGER COMPARISON */}
        <section id="compare" className="scroll-mt-20 bg-[#FAF9F6] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-xl">
              <p className="font-ledger text-[11px] font-medium uppercase tracking-[0.2em] text-[#C85A32]">
                Honest comparison
              </p>
              <h2 className="font-editorial mt-3 text-4xl leading-[1.06] tracking-[-0.02em] text-[#111827] sm:text-5xl">
                Built for trade counters, not accountants in back rooms.
              </h2>
            </div>

            {/* Desktop ruled ledger table */}
            <div className="mt-12 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[660px] border-collapse text-left">
                <thead>
                  <tr className="border-b-2 border-[#111827]">
                    <th className="py-3 pr-4 text-xs font-bold uppercase tracking-wider text-[#5C6470]">
                      Daily job
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#5C6470]">
                      Paper diaries
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#5C6470]">
                      Tally / Vyapar / Busy
                    </th>
                    <th className="py-3 pl-4 text-xs font-bold uppercase tracking-wider text-[#C85A32]">
                      CounterSlate
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0]">
                  {LEDGER_ROWS.map((r) => (
                    <tr key={r.job}>
                      <td className="py-4 pr-4 text-sm font-semibold text-[#111827]">{r.job}</td>
                      <td className="px-4 py-4 text-sm text-[#5C6470]">{r.diary}</td>
                      <td className="px-4 py-4 text-sm text-[#5C6470]">{r.legacy}</td>
                      <td className="font-ledger py-4 pl-4 text-xs font-semibold text-[#111827]">
                        {r.cs}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked comparison cards so CounterSlate is never cut off */}
            <div className="mt-10 space-y-3 md:hidden">
              {LEDGER_ROWS.map((r) => (
                <div key={r.job} className="rounded-2xl border border-[#DEDAD0] bg-white p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#111827]">{r.job}</h3>
                  <div className="rounded-xl border border-[#F2D5C8] bg-[#FBF1EC] px-3 py-2">
                    <p className="font-ledger text-[10px] font-semibold uppercase tracking-wider text-[#C85A32]">
                      CounterSlate
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#111827]">{r.cs}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-0.5 text-[11px] text-[#5C6470]">
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[9px] text-slate-400">Paper diaries</p>
                      <p className="mt-0.5">{r.diary}</p>
                    </div>
                    <div>
                      <p className="font-semibold uppercase tracking-wide text-[9px] text-slate-400">Tally / Vyapar / Busy</p>
                      <p className="mt-0.5">{r.legacy}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <PricingSection />
        <FaqSection />

        {/* QUIET EDITORIAL CLOSING */}
        <section className="border-t border-[#E7E4DC] bg-[#FAF9F6] px-4 py-24 sm:px-6 sm:py-32">
          <div className="mx-auto max-w-4xl text-center">
            <h2 className="font-editorial text-5xl leading-[1.04] tracking-[-0.025em] text-[#111827] sm:text-6xl">
              Stop reconciling your shop at 10 PM.
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-base text-[#5C6470]">
              Set up in 30 seconds with your mobile number. Invite your godown team with zero rupee access today.
            </p>
            <div className="mt-9">
              <Link
                href="/login"
                className="inline-flex h-13 items-center gap-2 rounded-xl bg-[#111827] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#C85A32]"
              >
                Open Your Counter Free
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E7E4DC] bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <CounterSlateLogo variant="full" theme="light" size={28} />
            <span className="text-xs text-[#5C6470]">· Made in India for building-material distributors</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-[#5C6470]">
            <a href="#day" className="hover:text-[#111827]">A Day on CounterSlate</a>
            <a href="#compare" className="hover:text-[#111827]">Compare</a>
            <a href="#pricing" className="hover:text-[#111827]">Pricing</a>
            <a href="#faq" className="hover:text-[#111827]">FAQ</a>
            <a href="mailto:support@counterslate.in" className="hover:text-[#111827]">support@counterslate.in</a>
            <Link href="/login" className="font-semibold text-[#111827]">Sign In</Link>
          </div>
        </div>
        <div className="mx-auto mt-6 flex max-w-6xl flex-wrap items-center justify-center gap-4 border-t border-[#F0EDE6] px-4 pt-5 text-[11px] text-[#5C6470] sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} CounterSlate · RAM-only AI processing · Zero ad tracking</span>
          <span>GST &amp; Tally Prime XML v2 compatible · Privacy &amp; Terms available on request</span>
        </div>
      </footer>
    </div>
  );
}
