import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  X,
  Lock,
  MessageSquare,
  FileSpreadsheet,
  Smartphone,
  ShieldCheck,
  RotateCcw,
  FileUp,
} from 'lucide-react';
import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { InteractiveSlangDemo } from '@/components/landing/InteractiveSlangDemo';
import { PricingSection } from '@/components/landing/PricingSection';
import { FaqSection } from '@/components/landing/FaqSection';
import { MaterialSwatch } from '@/components/ui/MaterialSwatch';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

export const metadata: Metadata = {
  title: 'CounterSlate — Inventory, Shade Locking & WhatsApp Billing for Interior Distributors',
  description:
    'Built exclusively for Indian tile, plywood, laminate, louver, door & adhesive distributors. Parse WhatsApp slang in 3 seconds, lock tile shades, keep mistry commissions secret, and export clean CSV to Tally. ₹999/month or ₹8,999/year.',
};

const MATERIAL_FAMILIES = [
  { key: 'plywood', title: 'Boards & Ply', examples: 'CenturyPly, Greenply, HDHMR, WPC' },
  { key: 'tiles', title: 'Tiles & Flooring', examples: 'Kajaria, Somany, GVT, SPC, Wooden' },
  { key: 'laminates', title: 'Laminates', examples: 'Merino, Greenlam, Acrylic, Veneer' },
  { key: 'panels', title: 'Panels & Louvers', examples: 'WPC Fluted, Charcoal, UV Marble, T-Patti' },
  { key: 'doors', title: 'Doors & Frames', examples: 'Flush Doors, Membrane, WPC Chowkat' },
  { key: 'glue', title: 'Glue & Chem', examples: 'Fevicol SH/Marine, Roff, Epoxy, PU' },
  { key: 'tapes', title: 'Tapes & Guard', examples: 'REHAU Edge Band, Abro, 3M, Floor Guard' },
];

const COMPARISON_ROWS: Array<{
  feature: string;
  paper: string | boolean;
  generic: string | boolean;
  counterslate: string | boolean;
}> = [
  {
    feature: 'Turns WhatsApp slang ("balti", "patra", "farshi") into orders',
    paper: false,
    generic: false,
    counterslate: '3-sec AI + Auto-Learn',
  },
  {
    feature: 'Locks exact Tile Shade / Laminate Batch before tempo dispatch',
    paper: false,
    generic: 'Manual notes only',
    counterslate: 'Atomic Shade Lock',
  },
  {
    feature: 'Secret Mistry / Architect Commission (never printed on customer PDF)',
    paper: 'Diary / risky',
    generic: false,
    counterslate: '100% Private Ledger',
  },
  {
    feature: '43 GST 2.0 Interior SKUs preloaded (dual UOM: box↔sqft, sheet↔sqft)',
    paper: false,
    generic: false,
    counterslate: true,
  },
  {
    feature: 'Supplier Purchase Bill PDF scanner (hides your purchase rate from staff)',
    paper: false,
    generic: false,
    counterslate: true,
  },
  {
    feature: '>₹5 Crore Turnover B2B Challan-only lock + Tally CSV export',
    paper: false,
    generic: 'Complex setup',
    counterslate: '1-Tap Toggle',
  },
  {
    feature: 'No ERP training · Works on Phone + Computer + Unlimited Staff',
    paper: true,
    generic: 'Extra per user',
    counterslate: 'All Included',
  },
];

function renderCompareCell(val: string | boolean, highlight = false) {
  if (val === true) {
    return (
      <span
        className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
          highlight ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-700'
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <X className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className={`text-xs font-bold ${highlight ? 'text-sky-300' : 'text-slate-600'}`}>
      {val}
    </span>
  );
}

export default function MarketingHomePage() {
  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      <LandingNavbar />

      <main>
        {/* HERO SECTION */}
        <section className="relative overflow-hidden border-b border-slate-200/80 bg-white pb-16 pt-12 sm:pb-24 sm:pt-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-sky-700 sm:text-xs sm:tracking-[0.2em]">
                For Tiles, Plywood, Laminates &amp; Hardware Distributors
              </p>

              <h1 className="mt-3.5 text-3xl font-extrabold leading-[1.12] tracking-[-0.03em] text-slate-950 sm:text-5xl lg:text-[56px]">
                Turn messy WhatsApp orders into locked Challans in 15 seconds.
              </h1>

              <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:mt-5 sm:text-lg">
                Simple enough to run from your phone with zero ERP training. Lock exact tile shades,
                keep carpenter &amp; architect commissions strictly private, and export clean bills
                straight to Tally.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:mt-8 sm:flex-row">
                <Link
                  href="/login"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#0B1221] px-6 text-sm font-extrabold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800 sm:w-auto sm:px-7"
                >
                  Start Free with Mobile OTP
                  <ArrowRight className="h-4 w-4 text-sky-400" />
                </Link>
                <a
                  href="#pricing"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-white px-6 text-sm font-bold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50 sm:w-auto sm:px-7"
                >
                  See Pricing — ₹8,999/year
                </a>
              </div>

              <div className="mx-auto mt-7 grid max-w-md grid-cols-2 gap-x-4 gap-y-2.5 text-left text-xs font-semibold text-slate-500 sm:flex sm:max-w-none sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-6">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" /> 30-second setup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" /> 43 GST 2.0 SKUs ready
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" /> Works with Tally
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" /> Phone &amp; Desktop
                </span>
              </div>
            </div>

            {/* LIVE INTERACTIVE DEMO */}
            <div className="mt-10 sm:mt-14">
              <InteractiveSlangDemo />
            </div>
          </div>
        </section>

        {/* 7 INTERIOR MATERIAL FAMILIES STRIP */}
        <section className="border-b border-slate-200/80 bg-[#F6F8FB] py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-700">
                  Preloaded Master Catalog
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950">
                  43 interior SKUs across 7 categories — plus your own custom categories
                </h2>
              </div>
              <p className="text-xs font-semibold text-slate-500">
                Includes HSN, GST 2.0 rates (5% &amp; 18%), dual units &amp; counter slang
              </p>
            </div>

            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
              {MATERIAL_FAMILIES.map((fam, idx) => (
                <div
                  key={fam.key}
                  className={`rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${
                    idx === MATERIAL_FAMILIES.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  <MaterialSwatch category={fam.key} size="sm" />
                  <p className="mt-2.5 text-xs font-extrabold text-slate-900">{fam.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{fam.examples}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS (3 STEPS) */}
        <section id="how-it-works" className="scroll-mt-20 border-b border-slate-200/80 bg-white py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-700">
                No Computer Course Needed
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                Go live on your counter in 3 simple steps
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  title: 'Login with Phone OTP',
                  desc: 'Just like WhatsApp — enter your +91 number, pick your material categories, and load 43 ready-made SKUs or scan a supplier bill PDF.',
                },
                {
                  step: '02',
                  title: 'Forward WhatsApp or Tap Counter',
                  desc: 'Forward any party message into CounterSlate AI or bill in 3 taps on the counter. Tile shades lock automatically so nothing gets double-sold.',
                },
                {
                  step: '03',
                  title: 'Share Branded PDF & Export Tally',
                  desc: 'Send your logo-stamped Delivery Challan or GST Bill to the buyer and tempo driver on WhatsApp, then export clean CSV for your accountant.',
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-3xl border border-slate-200 bg-[#F6F8FB] p-6 sm:p-7"
                >
                  <span className="tabular-nums inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0B1221] text-sm font-extrabold text-sky-400">
                    {s.step}
                  </span>
                  <h3 className="mt-4 text-lg font-extrabold text-slate-950">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CORE FEATURE DEEP DIVES */}
        <section id="features" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-700">
                Every Feature Built Around Real Godown Pain
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                Why distributors switch from registers, Excel &amp; heavy ERPs
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-slate-950">
                  WhatsApp Counter Slang AI + Auto-Learn
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Parties never type full SKU codes — they write <em>&ldquo;5 balti fevicol&rdquo;</em>,{' '}
                  <em>&ldquo;18mm patra&rdquo;</em>, or <em>&ldquo;2x4 farshi&rdquo;</em>. CounterSlate
                  parses it in 3 seconds and remembers every correction your clerk makes.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-slate-950">
                  Atomic Tile Shade &amp; Batch Locking
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Never send 18 boxes of Shade A and 7 boxes of Shade B by mistake. CounterSlate warns
                  before dispatch if a single lot doesn&apos;t have enough stock and deducts
                  atomically.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0B1221] text-amber-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-slate-950">
                  Private Mistry &amp; Architect Commissions
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Set dealer discounts that print cleanly on the customer PDF — while keeping
                  carpenter, interior designer, and architect commissions locked in your private
                  owner ledger.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
                  <FileUp className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-slate-950">
                  Price-Free Purchase Bill Scanner + 1-Tap MRP Edit
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Upload a supplier PDF bill to add opening stock without typing — CounterSlate
                  automatically strips out your confidential purchase prices so staff only see MRPs.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-800">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-slate-950">
                  Custom Branded PDFs &amp; Tally Series Continuity
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Upload your shop logo, stamp, bank/UPI details, and continue your exact Tally
                  invoice numbers (or set a separate prefix). Flip on the &gt;₹5 Cr guard for B2B
                  Challan-only compliance.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-slate-950">
                  Site Returns, Tempo Damage &amp; Mobile App
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Route site leftovers back to Good Stock and broken pieces to Damaged separately.
                  Install CounterSlate right on your Android or iPhone home screen with our fast mobile
                  dock.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* COMPARISON SECTION */}
        <section id="compare" className="scroll-mt-20 border-y border-slate-200/80 bg-white py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-700">
                Honest Comparison
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                Built for your exact trade — not generic kirana billing
              </h2>
            </div>

            {/* Mobile stacked comparison cards (zero horizontal clipping) */}
            <div className="mt-8 space-y-3 md:hidden">
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.feature}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <p className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs font-bold leading-snug text-slate-900">
                    {row.feature}
                  </p>
                  <div className="grid grid-cols-3 divide-x divide-slate-100 text-center">
                    <div className="p-2.5">
                      <p className="mb-1.5 text-[10px] font-bold uppercase text-slate-400">
                        Register
                      </p>
                      {renderCompareCell(row.paper)}
                    </div>
                    <div className="p-2.5">
                      <p className="mb-1.5 text-[10px] font-bold uppercase text-slate-400">
                        Generic
                      </p>
                      {renderCompareCell(row.generic)}
                    </div>
                    <div className="bg-[#0B1221] p-2.5">
                      <p className="mb-1.5 text-[10px] font-bold uppercase text-sky-400">
                        CounterSlate
                      </p>
                      {renderCompareCell(row.counterslate, true)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop full comparison table */}
            <div className="mt-10 hidden overflow-hidden rounded-3xl border border-slate-200 shadow-sm md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-4">What Matters at Your Counter</th>
                    <th className="px-4 py-4 text-center">WhatsApp / Register</th>
                    <th className="px-4 py-4 text-center">Generic Billing Apps</th>
                    <th className="bg-[#0B1221] px-5 py-4 text-center text-white">CounterSlate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="bg-white">
                      <td className="px-5 py-4 font-semibold text-slate-800">{row.feature}</td>
                      <td className="px-4 py-4 text-center">{renderCompareCell(row.paper)}</td>
                      <td className="px-4 py-4 text-center">{renderCompareCell(row.generic)}</td>
                      <td className="bg-[#0B1221] px-5 py-4 text-center">
                        {renderCompareCell(row.counterslate, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* PRICING SECTION (₹999/month & ₹8,999/year) */}
        <PricingSection />

        {/* FAQ SECTION */}
        <FaqSection />

        {/* FINAL CTA BANNER */}
        <section className="px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-5xl overflow-hidden rounded-[32px] bg-[#0B1221] px-6 py-12 text-center text-white shadow-2xl sm:px-12 sm:py-16">
            <div className="mx-auto flex justify-center">
              <CounterSlateLogo variant="full" theme="dark" size={40} />
            </div>
            <h2 className="mx-auto mt-6 max-w-2xl text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Try CounterSlate on your own stock list today.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Start in 30 seconds with your +91 mobile number. Plans start at{' '}
              <strong className="text-white">₹999/month</strong> or{' '}
              <strong className="text-sky-300">₹8,999/year</strong> (save ₹2,989).
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-sky-500 px-5 text-sm font-extrabold text-slate-950 transition hover:bg-sky-400 sm:w-auto sm:px-7"
              >
                Start Free Workspace
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <a
                href="/downloads/CounterSlate-v1.0.apk"
                download="CounterSlate-v1.0.apk"
                className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-white/15 bg-white/10 px-5 text-sm font-bold text-white transition hover:bg-white/20 sm:w-auto sm:px-6"
              >
                <Smartphone className="h-4 w-4 shrink-0 text-sky-400" />
                Download Android App (.apk)
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 bg-white pb-20 pt-10 md:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <CounterSlateLogo variant="full" theme="light" size={30} />
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
            <a href="#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="#compare" className="hover:text-slate-900">
              Comparison
            </a>
            <a href="#pricing" className="hover:text-slate-900">
              Pricing
            </a>
            <Link href="/login" className="hover:text-slate-900">
              Sign In
            </Link>
          </div>
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} CounterSlate · Made for Indian Distributors
          </p>
        </div>
      </footer>
    </div>
  );
}
