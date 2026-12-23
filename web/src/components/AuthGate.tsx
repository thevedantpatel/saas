'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { ClientRecord, StaffProfile } from '@/lib/types';
import { LogOut, Building2, ShieldCheck } from 'lucide-react';

interface StaffContextValue {
  staff: StaffProfile;
  client: ClientRecord;
  refreshProfile: () => Promise<void>;
}

const StaffCtx = createContext<StaffContextValue | null>(null);

export function useStaff(): StaffContextValue {
  const ctx = useContext(StaffCtx);
  if (!ctx) throw new Error('useStaff must be used inside AuthGate');
  return ctx;
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
      .select('id, client_id, name, phone_number, role, clients(id, business_name, gstin, city, state, einvoice_required)')
      .eq('auth_user_id', uid)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      setErrorMsg(
        `Database check failed: ${error.message}. Make sure you ran supabase/migrations/001_initial_schema.sql in Supabase SQL Editor.`
      );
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
    } else {
      setStaff(null);
      setClient(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadProfile();
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadProfile();
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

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
        setErrorMsg('Account created! Check your email to confirm, or disable Email Confirmation in Supabase Auth settings.');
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <p className="text-sm text-slate-500">Loading workspace...</p>
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-slate-50 p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-slate-900" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">Nagpur Interior Ops</h1>
              <p className="text-xs text-slate-500">Staff Login • v3.0 MVP</p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-3 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{errorMsg}</div>
          )}

          <form onSubmit={handleAuth} className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Staff email"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Owner Account'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setErrorMsg(null);
            }}
            className="mt-4 w-full text-center text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            {mode === 'signin' ? 'First time? Create owner account' : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    );
  }

  if (!staff || !client) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-slate-50 p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-slate-900" />
            <div>
              <h1 className="text-base font-bold text-slate-900">Setup Your Distributorship</h1>
              <p className="text-xs text-slate-500">One-time tenant &amp; WhatsApp staff setup</p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-3 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{errorMsg}</div>
          )}

          <form onSubmit={handleSetup} className="space-y-3">
            <input
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Business Name (e.g. Vidarbha Ply & Tiles)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="Business GSTIN (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            <input
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Your Name (Owner)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="WhatsApp Phone (e.g. 9822012345)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={einvoiceRequired}
                onChange={(e) => setEinvoiceRequired(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <span>
                <strong>Turnover above ₹5 Cr (E-Invoice Safeguard):</strong> Blocks B2B GST Invoices
                and allows Delivery Challans only.
              </span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {submitting ? 'Setting up...' : 'Launch Workspace'}
            </button>
          </form>

          <button
            type="button"
            onClick={handleSignOut}
            className="mt-3 w-full text-center text-xs text-slate-500 hover:text-slate-800"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <StaffCtx.Provider value={{ staff, client, refreshProfile: loadProfile }}>
      <div className="mx-auto min-h-screen max-w-md bg-slate-50 pb-20 shadow-sm">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold tracking-tight text-slate-900">
              {client.business_name}
            </h1>
            <p className="truncate text-[11px] text-slate-500">
              {staff.name} ({staff.role}) {client.einvoice_required ? '• >₹5 Cr Challan Guard ON' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </header>
        <main className="p-4">{children}</main>
      </div>
    </StaffCtx.Provider>
  );
}
