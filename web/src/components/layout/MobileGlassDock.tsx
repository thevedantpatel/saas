'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageSquare, Plus, Boxes, RotateCcw } from 'lucide-react';

interface MobileGlassDockProps {
  pendingDraftCount: number;
  missingMrpCount: number;
}

export function MobileGlassDock({ pendingDraftCount, missingMrpCount }: MobileGlassDockProps) {
  const pathname = usePathname();

  const isOrders = pathname === '/orders';
  const isNew = pathname.startsWith('/new-order') || pathname.startsWith('/orders/new');
  const isStock = pathname.startsWith('/stock');
  const isReturns = pathname.startsWith('/returns');

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 h-16 rounded-2xl border border-white/10 bg-[#0B1221]/95 px-2 shadow-2xl backdrop-blur-xl md:hidden"
    >
      <div className="grid h-full grid-cols-4 items-center">
        <Link
          href="/orders"
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
            isOrders ? 'text-white' : 'text-slate-400'
          }`}
        >
          <div className="relative">
            <MessageSquare className="h-5 w-5" />
            {pendingDraftCount > 0 && (
              <span className="tabular-nums absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-white">
                {pendingDraftCount}
              </span>
            )}
          </div>
          <span>Inbox</span>
        </Link>

        <Link
          href="/new-order"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
            isNew ? 'text-white' : 'text-slate-300'
          }`}
        >
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 shadow-md shadow-indigo-600/35 transition ${
              isNew ? 'ring-2 ring-white/50' : ''
            }`}
          >
            <Plus className="h-4 w-4 stroke-[2.75] text-white" />
          </span>
          <span>New</span>
        </Link>

        <Link
          href="/stock"
          className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
            isStock ? 'text-white' : 'text-slate-400'
          }`}
        >
          <div className="relative">
            <Boxes className="h-5 w-5" />
            {missingMrpCount > 0 && (
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-[#0B1221]" />
            )}
          </div>
          <span>Stock</span>
        </Link>

        <Link
          href="/returns"
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
            isReturns ? 'text-white' : 'text-slate-400'
          }`}
        >
          <RotateCcw className="h-5 w-5" />
          <span>Returns</span>
        </Link>
      </div>
    </nav>
  );
}
