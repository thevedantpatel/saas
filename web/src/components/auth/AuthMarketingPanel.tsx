'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

export function AuthMarketingPanel() {
  return (
    <div className="flex flex-1 flex-col justify-between bg-[#111827] px-6 py-7 text-white sm:px-10 lg:px-12 lg:py-9">
      <div className="space-y-6 lg:space-y-7">
        {/* Desktop Top Bar */}
        <div className="hidden items-center justify-between gap-3 md:flex">
          <Link href="/" aria-label="CounterSlate Home">
            <CounterSlateLogo variant="full" theme="dark" size={34} />
          </Link>
          <Link
            href="/"
            className="text-xs font-medium text-slate-400 transition hover:text-white"
          >
            ← Back to home
          </Link>
        </div>

        {/* Editorial Headline */}
        <div>
          <p className="font-ledger text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">
            Tiles · Plywood · Pipes · Sanitary · Hardware
          </p>
          <h1 className="font-editorial mt-3 text-4xl leading-[1.04] tracking-[-0.02em] text-white lg:text-[46px]">
            Your counter runs on WhatsApp, cash, and trust.{' '}
            <em className="text-[#C85A32]">Your software should too.</em>
          </h1>
        </div>

        {/* 3 Hairline-Divided Trade Truths */}
        <div className="divide-y divide-white/15 border-y border-white/15 text-sm">
          <div className="flex items-baseline gap-3 py-3">
            <span className="font-ledger text-xs font-semibold text-[#C85A32]">01</span>
            <p className="text-slate-200">
              15-second Hinglish WhatsApp → 2-copy A4 tear-sheet DC
            </p>
          </div>
          <div className="flex items-baseline gap-3 py-3">
            <span className="font-ledger text-xs font-semibold text-[#C85A32]">02</span>
            <p className="text-slate-200">
              Dual-Book Khata (Pakka GST + Kaccha Memo) with zero double-counting
            </p>
          </div>
          <div className="flex items-baseline gap-3 py-3">
            <span className="font-ledger text-xs font-semibold text-[#C85A32]">03</span>
            <p className="text-slate-200">
              Godown Boy Mode strips every ₹ figure before data leaves the server
            </p>
          </div>
        </div>

        {/* Compact Tactile Printed A4 DC Slip */}
        <div className="overflow-hidden rounded-xl border border-white/15 bg-white text-[#111827] shadow-[0_20px_50px_-24px_rgba(0,0,0,0.5)]">
          <div className="p-4 pb-3">
            <div className="flex items-center justify-between border-b border-[#111827] pb-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#111827]">
                  Mehta Traders
                </p>
                <p className="text-[10px] text-[#5C6470]">Sharma Interiors · Shade B4 Locked</p>
              </div>
              <span className="font-ledger text-[10px] font-semibold text-[#111827]">
                DC/26-27/0142
              </span>
            </div>
            <div className="mt-2 flex justify-between text-[11px]">
              <span className="font-medium">Kajaria 2×2 GVT Ivory (B4)</span>
              <span className="font-ledger font-semibold">20 Box</span>
            </div>
          </div>

          <div className="flex items-center bg-[#FAF9F6] px-4 py-1">
            <div className="flex-1 border-t border-dashed border-[#9CA3AF]" />
            <span className="font-ledger mx-2 text-[9px] uppercase tracking-[0.14em] text-[#5C6470]">
              ✂ Tear along dotted line
            </span>
            <div className="flex-1 border-t border-dashed border-[#9CA3AF]" />
          </div>

          <div className="flex items-center justify-between bg-[#FDFCFA] px-4 py-2.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#C85A32]">
              <Lock className="h-3 w-3" /> ₹1,480 arch. comm. hidden
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#111827]">
              Office Copy
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Monospace Line */}
      <p className="font-ledger mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/15 pt-4 text-[11px] text-slate-400">
        <span>RAM-only AI</span>
        <span>·</span>
        <span>Tally Prime XML v2</span>
        <span>·</span>
        <span className="whitespace-nowrap">EN · हिं · मर · ગુજ</span>
      </p>
    </div>
  );
}
