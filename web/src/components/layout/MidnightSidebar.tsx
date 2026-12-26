'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  PlusCircle,
  Wallet,
  History,
  Users,
  Boxes,
  RotateCcw,
  Settings,
  Search,
  LogOut,
} from 'lucide-react';
import { ClientRecord, StaffProfile } from '@/lib/types';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';
import { useI18n } from '@/lib/i18n';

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
  const { t } = useI18n();

  const isGodown = staff.role === 'godown';
  const navItems = isGodown
    ? [
        {
          href: '/orders',
          label: t('to_dispatch', 'To Dispatch'),
          icon: MessageSquare,
          badge: null,
        },
        {
          href: '/stock',
          label: t('stock_breakage', 'Stock & Breakage'),
          icon: Boxes,
          badge: null,
        },
      ]
    : [
    {
      href: '/orders',
      label: t('inbox', 'WhatsApp Inbox'),
      icon: MessageSquare,
      badge:
        pendingDraftCount > 0 ? (
          <span className="tabular-nums rounded-full bg-[#FBF1EC] px-2 py-0.5 text-[11px] font-semibold text-[#C85A32]">
            {pendingDraftCount}
          </span>
        ) : null,
    },
    {
      href: '/new-order',
      label: t('new_order', 'New Order'),
      icon: PlusCircle,
      badge: null,
    },
    {
      href: '/money',
      label: t('money', 'Money & Galla'),
      icon: Wallet,
      badge: null,
    },
    {
      href: '/history',
      label: t('history', 'Order History'),
      icon: History,
      badge: null,
    },
    {
      href: '/parties',
      label: t('parties', 'Parties'),
      icon: Users,
      badge: null,
    },
    {
      href: '/stock',
      label: t('stock', 'Stock'),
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
      label: t('returns', 'Returns'),
      icon: RotateCcw,
      badge: null,
    },
    {
      href: '/settings',
      label: t('settings', 'Settings'),
      icon: Settings,
      badge: null,
    },
  ];

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[#E7E4DC] bg-white md:flex">
      {/* Clickable Brand / Business Profile Header */}
      <div className="px-3 pt-4 pb-2">
        <Link
          href="/profile"
          prefetch
          title="Edit Business & Profile Settings"
          className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition ${
            pathname.startsWith('/profile')
              ? 'bg-[#FBF1EC] ring-1 ring-[#F0D2C5]'
              : 'hover:bg-[#FAF9F6]'
          }`}
        >
          <CounterSlateLogo variant="icon" theme="light" size={30} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold tracking-tight text-[#111827]">
              {client.business_name}
            </p>
            <p className="truncate text-[11px] text-[#5C6470]">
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
          className="flex w-full items-center justify-between rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] px-3 py-2 text-xs text-[#5C6470] transition hover:border-[#D8D4CB] hover:bg-white hover:text-[#151921]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            Search SKUs...
          </span>
          <kbd className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 ring-1 ring-[#E7E4DC]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Clean Navigation */}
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
                  ? 'bg-[#FBF1EC] font-semibold text-[#111827]'
                  : 'text-[#5C6470] hover:bg-[#FAF9F6] hover:text-[#151921]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-[18px] w-[18px] ${
                    active ? 'text-[#C85A32]' : 'text-slate-400'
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
