'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiDownloadFile } from '@/lib/api';
import { ClientItem, ClientRecord, StaffProfile } from '@/lib/types';
import { Search, Plus, LogOut, FileSpreadsheet, Download } from 'lucide-react';
import { MidnightSidebar } from '@/components/layout/MidnightSidebar';
import { MobileGlassDock } from '@/components/layout/MobileGlassDock';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { useToast } from '@/components/ui/ToastContext';
import { TradeFlowLogo } from '@/components/ui/TradeFlowLogo';
import { NotificationBell } from '@/components/layout/NotificationBell';

interface StaffContextValue {
  staff: StaffProfile;
  client: ClientRecord;
  pendingDraftCount: number;
  missingMrpCount: number;
  toggleEinvoiceRequired: () => Promise<void>;
  refreshShellCounts: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const StaffCtx = createContext<StaffContextValue | null>(null);

export function useStaff(): StaffContextValue {
  const ctx = useContext(StaffCtx);
  if (!ctx) throw new Error('useStaff must be used inside AuthGate');
  return ctx;
}

const PAGE_META: Record<string, { title: string; shortTitle: string; subtitle: string }> = {
  '/orders': {
    title: 'Order Command & WhatsApp AI Inbox',
    shortTitle: 'Inbox',
    subtitle: 'Nagpur Godown • Triage drafts, lock tile shades & issue PDFs',
  },
  '/new-order': {
    title: 'New Direct Order',
    shortTitle: 'New Order',
    subtitle: 'Fast 3-step counter billing with live MRP waterfall',
  },
  '/orders/new': {
    title: 'New Direct Order',
    shortTitle: 'New Order',
    subtitle: 'Fast 3-step counter billing with live MRP waterfall',
  },
  '/stock': {
    title: 'Stock & Inline Quick MRP Grid',
    shortTitle: 'Stock',
    subtitle: 'Shade/batch inventory, slang aliases & price-free bill scanning',
  },
  '/returns': {
    title: 'Returns & Damage Log',
    shortTitle: 'Returns',
    subtitle: 'Route returned material to Good Stock or Damaged ledger',
  },
  '/settings': {
    title: 'Bill & DC Template Studio',
    shortTitle: 'Templates',
    subtitle: 'Customize logo, stamp, terms & columns on customer PDFs',
  },
};

export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [client, setClient] = useState<ClientRecord | null>(null);

  const [pendingDraftCount, setPendingDraftCount] = useState(0);
  const [missingMrpCount, setMissingMrpCount] = useState(0);
  const [paletteItems, setPaletteItems] = useState<ClientItem[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const refreshShellCounts = useCallback(
    async (cid?: string) => {
      const targetClientId = cid || staff?.client_id;
      const supabase = getSupabaseBrowser();
      if (!supabase || !targetClientId) return;

      const [{ count: draftCount }, { data: skuRows }] = await Promise.all([
        supabase
          .from('whatsapp_drafts')
          .select('id', { count: 'exact', head: true })
          .eq('client_id', targetClientId)
          .eq('status', 'needs_review'),
        supabase
          .from('client_items')
          .select('*, item_batches(*)')
          .eq('client_id', targetClientId)
          .eq('is_active', true)
          .order('item_name', { ascending: true }),
      ]);

      const list = (skuRows || []) as ClientItem[];
      setPendingDraftCount(draftCount || 0);
      setMissingMrpCount(list.filter((i) => i.mrp === null).length);
      setPaletteItems(list);
    },
    [staff?.client_id]
  );

  const loadProfile = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setLoading(false);
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData.session?.user?.id ?? null;
    setUserId(uid);

    if (!uid) {
      setStaff(null);
      setClient(null);
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from('staff_users')
      .select(
        'id, client_id, name, phone_number, role, clients(id, business_name, gstin, city, state, einvoice_required)'
      )
      .eq('auth_user_id', uid)
      .eq('is_active', true)
      .maybeSingle();

    if (profile) {
      const c = Array.isArray(profile.clients) ? profile.clients[0] : profile.clients;
      setStaff(profile as StaffProfile);
      setClient(
        (c as ClientRecord) || {
          id: profile.client_id,
          business_name: 'Distributor',
          gstin: null,
          city: 'Nagpur',
          state: 'Maharashtra',
          einvoice_required: false,
        }
      );
      await refreshShellCounts(profile.client_id);
    } else {
      setStaff(null);
      setClient(null);
    }
    setLoading(false);
  }, [refreshShellCounts]);

  useEffect(() => {
    loadProfile();
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') return;
      loadProfile();
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleEinvoiceRequired = async () => {
    if (!client) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const nextVal = !client.einvoice_required;
    setClient({ ...client, einvoice_required: nextVal });
    const { error } = await supabase
      .from('clients')
      .update({ einvoice_required: nextVal })
      .eq('id', client.id);

    if (error) {
      setClient({ ...client, einvoice_required: !nextVal });
      showToast('Could not update >₹5 Cr setting', 'error');
    } else {
      showToast(
        nextVal
          ? 'Turnover > ₹5 Cr ON — B2B GSTIN locked to DC Only'
          : 'Turnover < ₹5 Cr — DC + GST Invoice enabled',
        nextVal ? 'warning' : 'success'
      );
    }
  };

  const handleExportTally = async () => {
    try {
      await apiDownloadFile('/exports/tally?format=csv', 'tally-export.csv');
      showToast('Tally CSV exported', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowser();
    if (supabase) await supabase.auth.signOut();
    setUserId(null);
    setStaff(null);
    setClient(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-sm">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Loading TradeFlow workspace...</p>
        </div>
      </div>
    );
  }

  if (!userId) {
    return <AuthSplitShell initialStep="entry" onAuthenticated={loadProfile} />;
  }

  if (!staff || !client) {
    return (
      <AuthSplitShell
        initialStep="setup"
        onAuthenticated={loadProfile}
        onSignOut={handleSignOut}
      />
    );
  }

  const meta = PAGE_META[pathname] || PAGE_META['/orders'];

  return (
    <StaffCtx.Provider
      value={{
        staff,
        client,
        pendingDraftCount,
        missingMrpCount,
        toggleEinvoiceRequired,
        refreshShellCounts: () => refreshShellCounts(staff.client_id),
        refreshProfile: loadProfile,
      }}
    >
      <div className="min-h-screen bg-[#F6F8FB]">
        <MidnightSidebar
          client={client}
          staff={staff}
          pendingDraftCount={pendingDraftCount}
          missingMrpCount={missingMrpCount}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onToggleEinvoice={toggleEinvoiceRequired}
          onExportTally={handleExportTally}
          onSignOut={handleSignOut}
        />

        <div className="md:pl-64">
          <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="md:hidden">
                  <TradeFlowLogo variant="icon" theme="light" size={28} />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:hidden">
                    {meta.shortTitle}
                  </h1>
                  <h1 className="hidden truncate text-base font-bold tracking-tight text-slate-900 sm:block">
                    {meta.title}
                  </h1>
                  <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <NotificationBell
                  clientId={client.id}
                  pendingDraftCount={pendingDraftCount}
                  missingMrpCount={missingMrpCount}
                  onLiveEvent={() => refreshShellCounts(staff.client_id)}
                />
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 p-2 text-xs font-medium text-slate-600 md:hidden"
                  aria-label="Search"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleEinvoiceRequired}
                  className={`rounded-full border px-2 py-1 text-[10px] font-semibold md:hidden ${
                    client.einvoice_required
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {client.einvoice_required ? '>₹5Cr' : '<₹5Cr'}
                </button>
                <button
                  type="button"
                  onClick={handleExportTally}
                  className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                  title="Export Tally CSV"
                  aria-label="Export Tally CSV"
                >
                  <Download className="h-4 w-4" />
                </button>
                <Link
                  href="/settings"
                  className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                  title="Bill & DC Templates"
                  aria-label="Bill & DC Templates"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 md:hidden"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>

                <Link
                  href="/new-order"
                  className="hidden items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-blue-700 md:inline-flex"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Order
                </Link>
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 md:pb-10">{children}</main>
        </div>

        <MobileGlassDock
          pendingDraftCount={pendingDraftCount}
          missingMrpCount={missingMrpCount}
        />

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          items={paletteItems}
        />
      </div>
    </StaffCtx.Provider>
  );
}
