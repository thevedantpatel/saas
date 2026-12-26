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
    <div className="min-h-screen bg-[#F6F8FB] md:h-screen md:overflow-hidden">
      {/* Mobile-only compact Midnight Navy brand bar at very top */}
      <header className="flex items-center justify-between bg-[#0B1221] px-4 py-2.5 text-white md:hidden">
        <Link href="/" className="flex items-center gap-2" aria-label="CounterSlate Home">
          <CounterSlateLogo variant="icon" theme="dark" size={28} />
          <span className="text-sm font-extrabold tracking-tight">CounterSlate</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          AI Inbox Ready
        </span>
      </header>

      {/* 50/50 Split Layout: fits 100vh cleanly on desktop; Auth Card strictly above the fold on mobile */}
      <div className="grid grid-cols-1 md:h-full md:grid-cols-2">
        <div className="order-2 flex flex-col md:order-1 md:h-full md:overflow-y-auto">
          <AuthMarketingPanel />
        </div>

        <div className="order-1 flex items-center justify-center bg-[#F6F8FB] px-4 py-6 sm:px-8 md:order-2 md:h-full md:overflow-y-auto md:py-4">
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
