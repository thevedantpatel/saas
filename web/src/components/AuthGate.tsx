'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiDownloadFile } from '@/lib/api';
import { ClientItem, ClientRecord, StaffProfile } from '@/lib/types';
import { Search, Plus, LogOut, FileSpreadsheet, Download, Menu, X, ShieldAlert, IndianRupee } from 'lucide-react';
import { MidnightSidebar } from '@/components/layout/MidnightSidebar';
import { MobileGlassDock } from '@/components/layout/MobileGlassDock';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { AuthSplitShell } from '@/components/auth/AuthSplitShell';
import { useToast } from '@/components/ui/ToastContext';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { I18nProvider } from '@/lib/i18n';

interface StaffContextValue {
  staff: StaffProfile;
  client: ClientRecord;
  pricingEnabled: boolean;
  showPricesOnDc: boolean;
  pendingDraftCount: number;
  missingMrpCount: number;
  toggleEinvoiceRequired: () => Promise<void>;
  togglePricingEnabled: () => Promise<void>;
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
    title: 'WhatsApp Inbox',
    shortTitle: 'Inbox',
    subtitle: 'Incoming orders ready for quick approval',
  },
  '/new-order': {
    title: 'New Order',
    shortTitle: 'New Order',
    subtitle: 'Pick buyer and materials to issue & print',
  },
  '/orders/new': {
    title: 'New Order',
    shortTitle: 'New Order',
    subtitle: 'Pick buyer and materials to issue & print',
  },
  '/history': {
    title: 'Order History',
    shortTitle: 'History',
    subtitle: 'Past Delivery Challans, GST Bills & Returns',
  },
  '/money': {
    title: 'Money & Galla',
    shortTitle: 'Money',
    subtitle: 'Cash drawer, UPI/Bank receipts, daily expenses & dual-book balance',
  },
  '/parties': {
    title: 'Parties & Contacts',
    shortTitle: 'Parties',
    subtitle: 'Customers, Architects, Interior Designers, Carpenters & Dealers',
  },
  '/stock': {
    title: 'Stock & Inventory',
    shortTitle: 'Stock',
    subtitle: 'Manage SKUs, batches, MRPs & slang aliases',
  },
  '/returns': {
    title: 'Returns & Damage',
    shortTitle: 'Returns',
    subtitle: 'Route returned material to Good Stock or Damaged ledger',
  },
  '/settings': {
    title: 'Settings & Templates',
    shortTitle: 'Settings',
    subtitle: 'A5 Delivery Challan layout, GST bill branding & shop preferences',
  },
  '/profile': {
    title: 'Business & Profile Settings',
    shortTitle: 'Profile',
    subtitle: 'Edit your personal details, WhatsApp number & business information',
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
        'id, client_id, name, phone_number, role, clients(id, business_name, gstin, city, state, einvoice_required, template_settings)'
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
          template_settings: null,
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

  const togglePricingEnabled = async () => {
    if (!client) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const prevTpl = client.template_settings || {};
    const nextEnabled = prevTpl.pricing_enabled === false;
    const nextTpl = { ...prevTpl, pricing_enabled: nextEnabled };
    setClient({ ...client, template_settings: nextTpl });
    const { error } = await supabase
      .from('clients')
      .update({ template_settings: nextTpl })
      .eq('id', client.id);

    if (error) {
      setClient({ ...client, template_settings: prevTpl });
      showToast('Could not update Inventory Pricing setting', 'error');
    } else {
      showToast(
        nextEnabled
          ? 'Inventory Pricing ON — MRP, rates & GST invoices active'
          : 'Inventory Pricing OFF — Stock & Quantity-Only DC mode',
        nextEnabled ? 'success' : 'warning'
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
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E7E4DC] bg-white px-5 py-3.5 shadow-sm">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#C85A32] border-t-transparent" />
          <p className="text-sm font-medium text-slate-600">Loading CounterSlate workspace...</p>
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

  const isGodown = staff.role === 'godown';
  const GODOWN_BLOCKED_PREFIXES = ['/money', '/parties', '/settings', '/new-order', '/orders/new', '/history', '/profile'];
  const isBlockedForGodown =
    isGodown && GODOWN_BLOCKED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (isBlockedForGodown) {
    if (typeof window !== 'undefined') {
      window.location.replace('/orders');
    }
    return null;
  }

  const pricingEnabled = !isGodown && client.template_settings?.pricing_enabled !== false;
  const showPricesOnDc = pricingEnabled && client.template_settings?.show_prices_on_dc !== false;
  const effectiveMissingMrpCount = pricingEnabled ? missingMrpCount : 0;

  const baseMeta = PAGE_META[pathname] || PAGE_META['/orders'];
  const meta =
    !pricingEnabled && pathname === '/stock'
      ? {
          title: 'Stock & Batch Inventory',
          shortTitle: 'Stock',
          subtitle: 'Shade/batch inventory, slang aliases & price-free bill scanning',
        }
      : !pricingEnabled && (pathname === '/new-order' || pathname === '/orders/new')
        ? {
            title: 'New Order',
            shortTitle: 'New Order',
            subtitle: 'Fast counter dispatch in Stock & Challan-only mode',
          }
        : baseMeta;

  return (
    <I18nProvider>
    <StaffCtx.Provider
      value={{
        staff,
        client,
        pricingEnabled,
        showPricesOnDc,
        pendingDraftCount,
        missingMrpCount: effectiveMissingMrpCount,
        toggleEinvoiceRequired,
        togglePricingEnabled,
        refreshShellCounts: () => refreshShellCounts(staff.client_id),
        refreshProfile: loadProfile,
      }}
    >
      <div className="min-h-[100dvh] bg-[#F9FAFB]">
        <MidnightSidebar
          client={client}
          staff={staff}
          pricingEnabled={pricingEnabled}
          pendingDraftCount={pendingDraftCount}
          missingMrpCount={effectiveMissingMrpCount}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onToggleEinvoice={toggleEinvoiceRequired}
          onTogglePricing={togglePricingEnabled}
          onExportTally={handleExportTally}
          onSignOut={handleSignOut}
        />

        <div className="md:pl-60">
          <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <Link
                  href="/profile"
                  aria-label="Business & Profile Settings"
                  className="md:hidden"
                >
                  <CounterSlateLogo variant="icon" theme="light" size={28} />
                </Link>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 sm:hidden">
                    {meta.shortTitle}
                  </h1>
                  <h1 className="hidden truncate text-base font-semibold tracking-tight text-slate-900 sm:block">
                    {meta.title}
                  </h1>
                  <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 md:hidden"
                  aria-label="Search SKUs"
                >
                  <Search className="h-4 w-4" />
                </button>

                <NotificationBell
                  clientId={client.id}
                  pendingDraftCount={pendingDraftCount}
                  missingMrpCount={effectiveMissingMrpCount}
                  onLiveEvent={() => refreshShellCounts(staff.client_id)}
                />

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 md:hidden"
                  aria-label="Shop menu"
                >
                  <Menu className="h-4 w-4" />
                </button>

                {pathname !== '/new-order' && pathname !== '/orders/new' && (
                  <Link
                    href="/new-order"
                    className="hidden items-center gap-1.5 rounded-xl bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1E293B] md:inline-flex"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Order
                  </Link>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-8 sm:pt-7 md:pb-12">{children}</main>
        </div>

        <MobileGlassDock
          pendingDraftCount={pendingDraftCount}
          missingMrpCount={effectiveMissingMrpCount}
          isGodown={staff.role === 'godown'}
        />

        {/* Mobile Shop Menu Bottom Sheet (replaces crowded header icons) */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-sm md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white p-5 pb-[max(28px,env(safe-area-inset-bottom))] shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3.5">
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 -m-1 transition hover:bg-slate-50"
                >
                  <CounterSlateLogo variant="icon" theme="light" size={32} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-slate-950">
                      {client.business_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {staff.name} · {staff.role} · Edit profile →
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
                  aria-label="Close menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <Link
                  href="/parties"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Plus className="h-4 w-4 shrink-0 text-indigo-600" />
                    Parties &amp; Contacts
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xs text-slate-400">
                    Buyers / Archs →
                  </span>
                </Link>

                <Link
                  href="/returns"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[48px] items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                    Returns &amp; Damage Log
                  </span>
                  <span className="text-xs text-slate-400">Good / Damaged →</span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[48px] items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                    Settings &amp; Templates
                  </span>
                  <span className="text-xs text-slate-400">Logo, Pricing &amp; Series →</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleExportTally();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-left text-sm font-semibold text-slate-900"
                >
                  <span className="flex items-center gap-3">
                    <Download className="h-4 w-4 text-emerald-600" />
                    Export Tally CSV
                  </span>
                  <span className="text-xs text-slate-400">Download</span>
                </button>

                <div className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <IndianRupee
                        className={`h-4 w-4 shrink-0 ${
                          pricingEnabled ? 'text-indigo-600' : 'text-slate-400'
                        }`}
                      />
                      Inventory Pricing
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {pricingEnabled
                        ? 'ON — MRP, rates & GST invoices active'
                        : 'OFF — Stock & Quantity-Only DC mode'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pricingEnabled}
                    onClick={togglePricingEnabled}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      pricingEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        pricingEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <ShieldAlert
                        className={`h-4 w-4 shrink-0 ${
                          client.einvoice_required ? 'text-amber-600' : 'text-emerald-600'
                        }`}
                      />
                      Turnover &gt; ₹5 Crore
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {client.einvoice_required
                        ? 'ON — B2B GSTIN orders locked to DC Only'
                        : 'OFF — DC + GST Invoice enabled'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={client.einvoice_required}
                    onClick={toggleEinvoiceRequired}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      client.einvoice_required ? 'bg-amber-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        client.einvoice_required ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          items={paletteItems}
        />
      </div>
    </StaffCtx.Provider>
    </I18nProvider>
  );
}
