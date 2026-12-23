'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiDownloadFile, apiFetch } from '@/lib/api';
import { ClientItem, ClientRecord, StaffProfile } from '@/lib/types';
import { Building2, ShieldCheck, Search, Plus, LogOut, FileSpreadsheet } from 'lucide-react';
import { MidnightSidebar } from '@/components/layout/MidnightSidebar';
import { MobileGlassDock } from '@/components/layout/MobileGlassDock';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { useToast } from '@/components/ui/ToastContext';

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

const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  '/orders': {
    title: 'Order Command & WhatsApp AI Inbox',
    subtitle: 'Nagpur Godown • Triage drafts, lock tile shades & issue PDFs',
  },
  '/new-order': {
    title: 'New Direct Order',
    subtitle: 'Fast 3-step counter billing with live MRP waterfall',
  },
  '/orders/new': {
    title: 'New Direct Order',
    subtitle: 'Fast 3-step counter billing with live MRP waterfall',
  },
  '/stock': {
    title: 'Stock & Inline Quick MRP Grid',
    subtitle: 'Shade/batch inventory, slang aliases & price-free bill scanning',
  },
  '/returns': {
    title: 'Returns & Damage Log',
    subtitle: 'Route returned material to Good Stock or Damaged ledger',
  },
  '/settings': {
    title: 'Bill & DC Template Studio',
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Shell badges & ⌘K state
  const [pendingDraftCount, setPendingDraftCount] = useState(0);
  const [missingMrpCount, setMissingMrpCount] = useState(0);
  const [paletteItems, setPaletteItems] = useState<ClientItem[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Auth form state
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Onboarding form state
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [einvoiceRequired, setEinvoiceRequired] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [phone, setPhone] = useState('');

  const refreshShellCounts = useCallback(async (cid?: string) => {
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
  }, [staff?.client_id]);

  const loadProfile = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setErrorMsg('Supabase environment variables are missing.');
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

    const { data: profile, error } = await supabase
      .from('staff_users')
      .select(
        'id, client_id, name, phone_number, role, clients(id, business_name, gstin, city, state, einvoice_required)'
      )
      .eq('auth_user_id', uid)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      setErrorMsg(`Database check failed: ${error.message}`);
      setLoading(false);
      return;
    }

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
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadProfile();
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  // Global ⌘K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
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

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res =
        mode === 'signin'
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });

      if (res.error) throw res.error;
      if (mode === 'signup' && !res.data.session) {
        setErrorMsg(
          'Account created! Check your email to confirm, or disable Confirm Email in Supabase Auth.'
        );
      } else {
        await loadProfile();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch('/onboarding/setup', {
        method: 'POST',
        body: JSON.stringify({
          business_name: businessName,
          gstin: gstin || undefined,
          einvoice_required: einvoiceRequired,
          staff_name: staffName,
          phone_number: phone,
        }),
      });
      await loadProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setSubmitting(false);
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
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] p-4">
        <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.06)]">
          <div className="relative bg-[#0B1221] px-6 py-6 text-white">
            <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-indigo-500/25 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 shadow-lg shadow-indigo-600/30">
                <ShieldCheck className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight">TradeFlow Nagpur Ops</h1>
                <p className="text-xs text-slate-400">Interior Distribution SaaS • v3.0</p>
              </div>
            </div>
          </div>

          <div className="p-6">
            {errorMsg && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-3.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Staff email"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'signin'
                    ? 'Sign In'
                    : 'Create Owner Account'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setErrorMsg(null);
              }}
              className="mt-4 w-full text-center text-xs font-semibold text-slate-600 hover:text-indigo-600"
            >
              {mode === 'signin'
                ? 'First time? Create owner account'
                : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!staff || !client) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] p-4">
        <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.06)]">
          <div className="relative bg-[#0B1221] px-6 py-5 text-white">
            <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-indigo-500/25 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600">
                <Building2 className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold">Setup Your Distributorship</h1>
                <p className="text-xs text-slate-400">One-time tenant &amp; WhatsApp staff setup</p>
              </div>
            </div>
          </div>

          <div className="p-6">
            {errorMsg && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSetup} className="space-y-3">
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Business Name (e.g. Vidarbha Ply & Tiles)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="Business GSTIN (optional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm uppercase focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Your Name (Owner)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="WhatsApp Phone (10 digits)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <label className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <input
                  type="checkbox"
                  checked={einvoiceRequired}
                  onChange={(e) => setEinvoiceRequired(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span>
                  <strong>Turnover above ₹5 Cr:</strong> Locks B2B GSTIN orders to Delivery Challan
                  only so Tally raises IRN invoices.
                </span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 disabled:opacity-50"
              >
                {submitting ? 'Setting up...' : 'Launch Workspace'}
              </button>
            </form>

            <button
              type="button"
              onClick={handleSignOut}
              className="mt-3 w-full text-center text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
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
          {/* Sticky Top Context Header */}
          <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1221] text-xs font-extrabold text-white md:hidden">
                  TF
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                    {meta.title}
                  </h1>
                  <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {/* Mobile Search & Compliance Pills */}
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 md:hidden"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="hidden xs:inline">Search</span>
                </button>
                <button
                  type="button"
                  onClick={toggleEinvoiceRequired}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold md:hidden ${
                    client.einvoice_required
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {client.einvoice_required ? '>₹5Cr' : '<₹5Cr'}
                </button>
                <Link
                  href="/settings"
                  className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 md:hidden"
                  title="Bill & DC Templates"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 md:hidden"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>

                {/* Desktop Quick + New Order Pill CTA */}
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
