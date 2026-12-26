'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageSquare, Plus, Wallet, History, Boxes } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

interface MobileGlassDockProps {
  pendingDraftCount: number;
  missingMrpCount: number;
  isGodown?: boolean;
}

export function MobileGlassDock({ pendingDraftCount, missingMrpCount, isGodown }: MobileGlassDockProps) {
  const pathname = usePathname();
  const { t } = useI18n();

  const isOrders = pathname === '/orders';
  const isNew = pathname.startsWith('/new-order') || pathname.startsWith('/orders/new');
  const isMoney = pathname.startsWith('/money');
  const isHistory = pathname.startsWith('/history');
  const isStock = pathname.startsWith('/stock');

  if (isGodown) {
    return (
      <nav
        aria-label="Godown Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E7E4DC] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <div className="grid h-16 grid-cols-2 items-center px-2">
          <Link
            prefetch
            href="/orders"
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-xs font-bold ${
              isOrders ? 'text-[#C85A32]' : 'text-[#5C6470]'
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            <span>{t('to_dispatch', 'To Dispatch')}</span>
          </Link>
          <Link
            prefetch
            href="/stock"
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-xs font-bold ${
              isStock ? 'text-[#C85A32]' : 'text-[#5C6470]'
            }`}
          >
            <Boxes className="h-5 w-5" />
            <span>{t('stock_breakage', 'Stock & Breakage')}</span>
          </Link>
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E7E4DC] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        <Link
          prefetch
          href="/orders"
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isOrders ? 'font-semibold text-[#C85A32]' : 'text-[#5C6470]'
          }`}
        >
          <div className="relative">
            <MessageSquare className="h-5 w-5" />
            {pendingDraftCount > 0 && (
              <span className="tabular-nums absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C85A32] px-1 text-[9px] font-bold text-white">
                {pendingDraftCount}
              </span>
            )}
          </div>
          <span>{t('inbox', 'Inbox')}</span>
        </Link>

        <Link
          prefetch
          href="/new-order"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isNew ? 'font-semibold text-[#111827]' : 'text-[#5C6470]'
          }`}
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
              isNew
                ? 'bg-[#111827] text-white shadow-sm'
                : 'bg-[#FBF1EC] text-[#C85A32]'
            }`}
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </span>
          <span>{t('new_order', 'New')}</span>
        </Link>

        <Link
          prefetch
          href="/money"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isMoney ? 'font-semibold text-[#C85A32]' : 'text-[#5C6470]'
          }`}
        >
          <Wallet className="h-5 w-5" />
          <span>{t('money', 'Money')}</span>
        </Link>

        <Link
          prefetch
          href="/stock"
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isStock ? 'font-semibold text-[#C85A32]' : 'text-[#5C6470]'
          }`}
        >
          <div className="relative">
            <Boxes className="h-5 w-5" />
            {missingMrpCount > 0 && (
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />
            )}
          </div>
          <span>Stock</span>
        </Link>

        <Link
          prefetch
          href="/history"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isHistory ? 'font-semibold text-[#C85A32]' : 'text-[#5C6470]'
          }`}
        >
          <History className="h-5 w-5" />
          <span>History</span>
        </Link>
      </div>
    </nav>
  );
}
