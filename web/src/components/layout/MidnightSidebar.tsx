'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  PlusCircle,
  History,
  Users,
  Boxes,
  RotateCcw,
  Settings,
  Search,
  LogOut,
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
  pendingDraftCount,
  missingMrpCount,
  onOpenCommandPalette,
  onSignOut,
}: MidnightSidebarProps) {
  const pathname = usePathname();

  const navItems = [
    {
      href: '/orders',
      label: 'WhatsApp Inbox',
      icon: MessageSquare,
      badge:
        pendingDraftCount > 0 ? (
          <span className="tabular-nums rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
            {pendingDraftCount}
          </span>
        ) : null,
    },
    {
      href: '/new-order',
      label: 'New Order',
      icon: PlusCircle,
      badge: null,
    },
    {
      href: '/history',
      label: 'Order History',
      icon: History,
      badge: null,
    },
    {
      href: '/parties',
      label: 'Parties & Contacts',
      icon: Users,
      badge: null,
    },
    {
      href: '/stock',
      label: 'Stock',
      icon: Boxes,
      badge:
        missingMrpCount > 0 ? (
          <span className="tabular-nums rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
            {missingMrpCount} MRP
          </span>
        ) : null,
    },
    {
      href: '/returns',
      label: 'Returns',
      icon: RotateCcw,
      badge: null,
    },
    {
      href: '/settings',
      label: 'Settings',
      icon: Settings,
      badge: null,
    },
  ];

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200/80 bg-white md:flex">
      {/* Clickable Brand / Business Profile Header */}
      <div className="px-3 pt-4 pb-2">
        <Link
          href="/profile"
          prefetch
          title="Edit Business & Profile Settings"
          className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition ${
            pathname.startsWith('/profile')
              ? 'bg-indigo-50/90 ring-1 ring-indigo-200/70'
              : 'hover:bg-slate-50'
          }`}
        >
          <TradeFlowLogo variant="icon" theme="light" size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold tracking-tight text-slate-900">
              {client.business_name}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {staff.name} · {staff.role}
            </p>
          </div>
        </Link>
      </div>

      {/* Subtle Quick Search */}
      <div className="px-4 pb-3">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2 text-xs text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-700"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            Search SKUs...
          </span>
          <kbd className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 ring-1 ring-slate-200">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Clean 5-Item Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-2">
        {navItems.map((item) => {
          const active =
            item.href === '/orders'
              ? pathname === '/orders'
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition active:scale-[0.98] ${
                active
                  ? 'bg-indigo-50/90 font-semibold text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-[18px] w-[18px] ${
                    active ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                />
                {item.label}
              </span>
              {item.badge}
            </Link>
          );
        })}
      </nav>

      {/* Quiet Footer */}
      <div className="border-t border-slate-100 p-3">
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
        >
          <LogOut className="h-4 w-4 text-slate-400" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
