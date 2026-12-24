'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageSquare, Plus, History, Boxes } from 'lucide-react';

interface MobileGlassDockProps {
  pendingDraftCount: number;
  missingMrpCount: number;
}

export function MobileGlassDock({ pendingDraftCount, missingMrpCount }: MobileGlassDockProps) {
  const pathname = usePathname();

  const isOrders = pathname === '/orders';
  const isNew = pathname.startsWith('/new-order') || pathname.startsWith('/orders/new');
  const isHistory = pathname.startsWith('/history');
  const isStock = pathname.startsWith('/stock');

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <div className="grid h-16 grid-cols-4 items-center px-2">
        <Link
          prefetch
          href="/orders"
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isOrders ? 'font-semibold text-indigo-600' : 'text-slate-500'
          }`}
        >
          <div className="relative">
            <MessageSquare className="h-5 w-5" />
            {pendingDraftCount > 0 && (
              <span className="tabular-nums absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold text-white">
                {pendingDraftCount}
              </span>
            )}
          </div>
          <span>Inbox</span>
        </Link>

        <Link
          prefetch
          href="/new-order"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isNew ? 'font-semibold text-indigo-600' : 'text-slate-500'
          }`}
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
              isNew
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </span>
          <span>New</span>
        </Link>

        <Link
          prefetch
          href="/history"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isHistory ? 'font-semibold text-indigo-600' : 'text-slate-500'
          }`}
        >
          <History className="h-5 w-5" />
          <span>History</span>
        </Link>

        <Link
          prefetch
          href="/stock"
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            isStock ? 'font-semibold text-indigo-600' : 'text-slate-500'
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
      </div>
    </nav>
  );
}
