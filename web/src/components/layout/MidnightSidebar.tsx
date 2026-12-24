'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  PlusCircle,
  Boxes,
  RotateCcw,
  Search,
  Download,
  ShieldAlert,
  LogOut,
  FileSpreadsheet,
  IndianRupee,
} from 'lucide-react';
import { ClientRecord, StaffProfile } from '@/lib/types';
import { TradeFlowLogo } from '@/components/ui/TradeFlowLogo';

interface MidnightSidebarProps {
  client: ClientRecord;
  staff: StaffProfile;
  pricingEnabled: boolean;
  pendingDraftCount: number;
  missingMrpCount: number;
  onOpenCommandPalette: () => void;
  onToggleEinvoice: () => void;
  onTogglePricing: () => void;
  onExportTally: () => void;
  onSignOut: () => void;
}

export function MidnightSidebar({
  client,
  staff,
  pricingEnabled,
  pendingDraftCount,
  missingMrpCount,
  onOpenCommandPalette,
  onToggleEinvoice,
  onTogglePricing,
  onExportTally,
  onSignOut,
}: MidnightSidebarProps) {
  const pathname = usePathname();

  const navItems = [
    {
      href: '/orders',
      label: 'WhatsApp AI Inbox',
      icon: MessageSquare,
      badge:
        pendingDraftCount > 0 ? (
          <span className="tabular-nums rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
            {pendingDraftCount}
          </span>
        ) : null,
    },
    {
      href: '/new-order',
      label: pricingEnabled ? 'New Direct Order' : 'New Delivery Challan',
      icon: PlusCircle,
      badge: null,
    },
    {
      href: '/stock',
      label: pricingEnabled ? 'Stock & MRP Grid' : 'Stock & Inventory',
      icon: Boxes,
      badge:
        missingMrpCount > 0 ? (
          <span className="tabular-nums rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 ring-1 ring-amber-400/30">
            {missingMrpCount} MRP
          </span>
        ) : null,
    },
    {
      href: '/returns',
      label: 'Returns & Damage',
      icon: RotateCcw,
      badge: null,
    },
    {
      href: '/settings',
      label: 'Settings & Templates',
      icon: FileSpreadsheet,
      badge: null,
    },
  ];

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden border-r border-white/10 bg-[#0B1221] text-white md:flex">
      {/* Subtle luminous top-left indigo glow */}
      <div className="pointer-events-none absolute -left-12 -top-12 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl" />

      {/* Brand lockup + WhatsApp Bot Live */}
      <div className="relative border-b border-white/10 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <TradeFlowLogo variant="icon" theme="dark" size={34} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">
                  {client.business_name}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {staff.name} • {staff.role}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <span className="relative flex h-2 w-2">
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          AI Inbox Ready
        </div>
      </div>

      {/* Universal ⌘K search pill */}
      <div className="relative px-4 pt-4">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/10"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <span>Search SKU or slang...</span>
          </span>
          <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* 5 Primary Nav Links */}
      <nav className="relative flex-1 space-y-1 px-3 py-4">
        {navItems.map(({ href, label, icon: Icon, badge }) => {
          const active =
            href === '/orders'
              ? pathname === '/orders'
              : pathname.startsWith(href) || (href === '/new-order' && pathname === '/orders/new');

          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-gradient-to-r from-indigo-600/90 to-blue-600/90 text-white shadow-md shadow-indigo-900/40'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {badge}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Compliance & Export Dock */}
      <div className="relative space-y-2.5 border-t border-white/10 p-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <IndianRupee
                className={`h-3.5 w-3.5 ${
                  pricingEnabled ? 'text-emerald-400' : 'text-slate-400'
                }`}
              />
              <span>Inventory Pricing</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={pricingEnabled}
              onClick={onTogglePricing}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                pricingEnabled ? 'bg-indigo-500' : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  pricingEnabled ? 'translate-x-[18px]' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
            {pricingEnabled
              ? 'MRP, rates & GST invoices ON.'
              : 'OFF — Stock & Quantity-Only DC.'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <ShieldAlert
                className={`h-3.5 w-3.5 ${
                  client.einvoice_required ? 'text-amber-400' : 'text-emerald-400'
                }`}
              />
              <span>Turnover &gt; ₹5 Cr</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={client.einvoice_required}
              onClick={onToggleEinvoice}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                client.einvoice_required ? 'bg-amber-500' : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  client.einvoice_required ? 'translate-x-[18px]' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
            {client.einvoice_required
              ? 'B2B GSTIN orders locked to DC Only.'
              : 'DC + GST Invoice enabled (<₹5 Cr).'}
          </p>
        </div>

        <button
          type="button"
          onClick={onExportTally}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
        >
          <Download className="h-3.5 w-3.5" />
          Export Tally CSV
        </button>
      </div>
    </aside>
  );
}
