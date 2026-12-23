'use client';

import { Check, Sparkles, Lock, ShieldCheck, Layers } from 'lucide-react';

export function AuthMarketingPanel() {
  const pillars = [
    {
      title: 'Zero Tile Shade Mix-Ups',
      desc: 'Locks exact Shade / Lot stock atomically before tempo dispatch.',
    },
    {
      title: 'Auto Dealer Discounts + Private Commissions',
      desc: 'MRP rules applied per party; architect & carpenter payouts stay hidden from PDFs.',
    },
    {
      title: 'DC, GST Bill, or Both — Tally Ready',
      desc: 'Issue in 1 tap, share via WhatsApp, and export clean CSV to Tally.',
    },
  ];

  return (
    <div className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#0B1221] px-6 py-6 text-white sm:px-8 lg:px-10 lg:py-7">
      {/* Subtle luminous top-left indigo glow */}
      <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-0 h-56 w-56 rounded-full bg-blue-500/10 blur-3xl" />

      <div className="relative space-y-4 lg:space-y-5">
        {/* Desktop Top Lockup */}
        <div className="hidden items-center justify-between gap-3 md:flex">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-xs font-extrabold text-white shadow-lg shadow-indigo-600/35">
              TF
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">TradeFlow</p>
              <p className="text-[11px] text-slate-400">For Interior Material Distributors</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            WhatsApp Bot Ready
          </span>
        </div>

        {/* Hero Copy */}
        <div className="space-y-2">
          <span className="inline-block rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-indigo-300">
            Built for Tiles, Plywood, Laminates &amp; Hardware
          </span>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white lg:text-[28px]">
            Turn messy WhatsApp orders into locked Challans in{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-blue-400 to-emerald-400 bg-clip-text text-transparent">
              15 seconds.
            </span>
          </h1>
          <p className="max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
            Stop re-typing chats, mixing up tile shades on site, or losing track of architect
            commissions.
          </p>
        </div>

        {/* 3 High-Impact Value Pillars */}
        <div className="space-y-2">
          {pillars.map((p) => (
            <div
              key={p.title}
              className="flex items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                <Check className="h-3 w-3 stroke-[2.75]" />
              </span>
              <div>
                <p className="text-xs font-bold text-white">{p.title}</p>
                <p className="text-[11px] leading-snug text-slate-400">{p.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Compact Live WhatsApp -> Challan Proof Card */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <p className="truncate font-medium text-slate-200">
              &ldquo;60 box statuario + 5 balti fevicol sh&rdquo;
            </p>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              <Sparkles className="h-2.5 w-2.5" /> AI Parsed
            </span>
          </div>

          <div className="mt-2 rounded-xl bg-white p-2.5 text-slate-900 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="tabular-nums text-xs font-extrabold text-slate-900">
                DC-2026-090 + GST Bill
              </p>
              <span className="tabular-nums text-xs font-extrabold text-slate-900">₹1,17,250</span>
            </div>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
              Kajaria 2x4 • Fevicol SH 5kg (&ldquo;balti&rdquo;)
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                <Lock className="h-2.5 w-2.5" /> Shade A Locked
              </span>
              <span className="tabular-nums rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                18% Off
              </span>
              <span className="rounded-full bg-[#0B1221] px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Arch. Comm Hidden
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Trust Bar */}
      <div className="relative mt-4 flex flex-wrap items-center gap-4 border-t border-white/10 pt-3 text-[11px] font-medium text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-indigo-400" />
          Unlimited Staff &amp; Godowns
        </span>
        <span className="text-white/20">|</span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Zero Tally Double-Entry
        </span>
      </div>
    </div>
  );
}
