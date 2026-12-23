'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClipboardList, PlusCircle, Package, RotateCcw } from 'lucide-react';

const TABS = [
  { href: '/orders', label: 'Orders', icon: ClipboardList },
  { href: '/orders/new', label: '+ New', icon: PlusCircle },
  { href: '/stock', label: 'Stock', icon: Package },
  { href: '/returns', label: 'Returns', icon: RotateCcw },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active =
            href === '/orders'
              ? pathname === '/orders'
              : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors ${
                active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
