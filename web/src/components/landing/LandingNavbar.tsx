'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X, ArrowRight } from 'lucide-react';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

const NAV_LINKS = [
  { href: '#product', label: 'Product' },
  { href: '#capabilities', label: 'Capabilities' },
  { href: '#compare', label: 'Compare' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

export function LandingNavbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E7E4DC] bg-[#FAF9F6]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center" aria-label="CounterSlate Home">
          <CounterSlateLogo variant="full" theme="light" size={32} />
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-[#5C6470] transition hover:text-[#111827]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/login"
            className="rounded-xl px-4 py-2 text-sm font-semibold text-[#111827] transition hover:bg-[#F3F1EB]"
          >
            Sign In
          </Link>
          <Link
            href="/login"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#111827] px-4 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
          >
            Start Free
            <ArrowRight className="h-3.5 w-3.5 text-[#C85A32]" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E7E4DC] bg-white text-[#111827] md:hidden"
          aria-label="Toggle menu"
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#E7E4DC] bg-[#FAF9F6] px-4 pb-5 pt-3 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#F3F1EB]"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#E7E4DC] pt-3">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex h-11 items-center justify-center rounded-xl border border-[#E7E4DC] bg-white text-sm font-semibold text-[#111827]"
            >
              Sign In
            </Link>
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#111827] text-sm font-semibold text-white"
            >
              Start Free
              <ArrowRight className="h-3.5 w-3.5 text-[#C85A32]" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
