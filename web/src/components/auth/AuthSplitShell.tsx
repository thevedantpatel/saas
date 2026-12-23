'use client';

import { AuthMarketingPanel } from '@/components/auth/AuthMarketingPanel';
import { UnifiedAuthCard } from '@/components/auth/UnifiedAuthCard';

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
    <div className="min-h-screen bg-[#F6F8FB]">
      {/* Mobile-only compact Midnight Navy brand bar at very top */}
      <div className="flex items-center justify-between bg-[#0B1221] px-4 py-3 text-white md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-xs font-extrabold text-white">
            TF
          </div>
          <span className="text-sm font-extrabold tracking-tight">TradeFlow</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          WhatsApp Bot Live
        </span>
      </div>

      {/* 50/50 Split Layout: Auth Card strictly above the fold on mobile (order-1 md:order-2) */}
      <div className="grid min-h-[calc(100vh-56px)] grid-cols-1 md:min-h-screen md:grid-cols-2">
        <div className="order-2 flex flex-col md:order-1">
          <AuthMarketingPanel />
        </div>

        <div className="order-1 flex items-center justify-center bg-[#F6F8FB] px-4 py-8 sm:px-8 md:order-2">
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
