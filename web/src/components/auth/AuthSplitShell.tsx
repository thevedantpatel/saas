'use client';

import Link from 'next/link';
import { AuthMarketingPanel } from '@/components/auth/AuthMarketingPanel';
import { UnifiedAuthCard } from '@/components/auth/UnifiedAuthCard';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

interface AuthSplitShellProps {
  initialStep?: 'entry' | 'setup';
  onAuthenticated?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
}

export function AuthSplitShell({
  initialStep = 'entry',
  onAuthenticated,
  onSignOut,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-screen bg-[#FAF9F6] md:h-screen md:overflow-hidden">
      {/* Mobile-only compact Slate Navy brand bar */}
      <header className="flex items-center justify-between bg-[#111827] px-4 py-3 text-white md:hidden">
        <Link href="/" className="flex items-center" aria-label="CounterSlate Home">
          <CounterSlateLogo variant="full" theme="dark" size={28} />
        </Link>
        <Link
          href="/"
          className="text-xs font-medium text-slate-300 underline decoration-white/30 underline-offset-4 hover:text-white"
        >
          Home
        </Link>
      </header>

      {/* 50/50 Split Layout */}
      <div className="grid grid-cols-1 md:h-full md:grid-cols-2">
        <div className="order-2 flex flex-col md:order-1 md:h-full md:overflow-y-auto">
          <AuthMarketingPanel />
        </div>

        <div className="order-1 flex items-center justify-center bg-[#FAF9F6] px-4 py-6 sm:px-8 md:order-2 md:h-full md:overflow-y-auto md:py-4">
          <UnifiedAuthCard
            initialStep={initialStep}
            onAuthenticated={onAuthenticated}
            onSignOut={onSignOut}
          />
        </div>
      </div>
    </div>
  );
}
