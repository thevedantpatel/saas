'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowLeft,
  Sparkles,
  FileUp,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch, getApiBaseUrl } from '@/lib/api';
import { useToast } from '@/components/ui/ToastContext';

const VERTICAL_OPTIONS = [
  { id: 'tiles', label: 'Tiles', swatch: 'from-slate-100 to-stone-300' },
  { id: 'plywood', label: 'Plywood', swatch: 'from-amber-200 to-amber-300' },
  { id: 'laminates', label: 'Laminates', swatch: 'from-zinc-100 to-amber-100' },
  { id: 'doors', label: 'Doors', swatch: 'from-orange-200 to-stone-300' },
  { id: 'glue', label: 'Glue & Tapes', swatch: 'from-[#111827] to-[#C85A32]' },
  { id: 'hardware', label: 'Hardware', swatch: 'from-yellow-100 to-amber-200' },
];

interface UnifiedAuthCardProps {
  initialStep?: 'entry' | 'setup';
  initialPhone?: string;
  onAuthenticated?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
}

export function UnifiedAuthCard({
  initialStep = 'entry',
  initialPhone = '',
  onAuthenticated,
  onSignOut,
}: UnifiedAuthCardProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [step, setStep] = useState<'entry' | 'otp' | 'setup' | 'launchpad'>(initialStep);
  const [entryMode, setEntryMode] = useState<'phone' | 'email'>('phone');

  // Step 1: Phone / Email
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailIsSignup, setEmailIsSignup] = useState(false);

  // Step 2: 6-Digit OTP
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [pilotOtp, setPilotOtp] = useState<string | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Step 3: 30-Sec Shop Setup
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [selectedVerticals, setSelectedVerticals] = useState<string[]>(['tiles', 'plywood']);
  const [einvoiceRequired, setEinvoiceRequired] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/[^\d]/g, '').slice(-10);
    if (digits.length !== 10) {
      setErrorMsg('Enter a valid 10-digit mobile number');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const base = getApiBaseUrl();
      const res = await fetch(`${base}/onboarding/phone-otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits }),
      });
      const json = (await res.json()) as { ok?: boolean; pilotOtp?: string; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || 'Failed to send OTP');

      setPilotOtp(json.pilotOtp || null);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/[^\d]/g, '');
    if (clean.length > 1) {
      // Handle full 6-digit paste
      const next = clean.slice(0, 6).split('');
      while (next.length < 6) next.push('');
      setOtpDigits(next);
      otpRefs.current[Math.min(5, clean.length - 1)]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setErrorMsg('Enter all 6 digits of your OTP');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const base = getApiBaseUrl();
      const res = await fetch(`${base}/onboarding/phone-otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.replace(/[^\d]/g, '').slice(-10), otp: code }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        hasWorkspace?: boolean;
        session?: { access_token: string; refresh_token: string };
        error?: string;
      };
      if (!res.ok || !json.ok || !json.session) {
        throw new Error(json.error || 'OTP verification failed');
      }

      const supabase = getSupabaseBrowser();
      if (supabase) {
        await supabase.auth.setSession(json.session);
      }

      if (json.hasWorkspace) {
        if (onAuthenticated) await onAuthenticated();
        router.push('/orders');
      } else {
        setStep('setup');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = emailIsSignup
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });

      if (res.error) throw res.error;
      if (emailIsSignup && !res.data.session) {
        setErrorMsg('Check your email to confirm your account, then sign in.');
        setLoading(false);
        return;
      }

      const uid = res.data.user?.id;
      const { data: existingStaff } = uid
        ? await supabase
            .from('staff_users')
            .select('id')
            .eq('auth_user_id', uid)
            .eq('is_active', true)
            .maybeSingle()
        : { data: null };

      if (existingStaff) {
        if (onAuthenticated) await onAuthenticated();
        router.push('/orders');
      } else {
        setStep('setup');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Enter your email address above first, then tap Forgot password.');
      return;
    }
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      showToast(`Password reset link sent to ${cleanEmail}`, 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setLoading(false);
    }
  };

  const toggleVertical = (id: string) => {
    setSelectedVerticals((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]
    );
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const digits = phone.replace(/[^\d]/g, '').slice(-10) || '9822000000';
      await apiFetch('/onboarding/setup', {
        method: 'POST',
        body: JSON.stringify({
          business_name: shopName.trim(),
          staff_name: ownerName.trim() || 'Owner',
          phone_number: digits,
          einvoice_required: einvoiceRequired,
          verticals: selectedVerticals,
        }),
      });
      setStep('launchpad');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Workspace setup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchpadSamples = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; imported: number }>('/onboarding/load-samples', {
        method: 'POST',
      });
      showToast(
        res.imported > 0 ? `Loaded ${res.imported} sample items & stock!` : 'Workspace ready!',
        'success'
      );
      if (onAuthenticated) await onAuthenticated();
      router.push('/orders');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load samples', 'error');
      if (onAuthenticated) await onAuthenticated();
      router.push('/orders');
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchpadScan = async () => {
    if (onAuthenticated) await onAuthenticated();
    router.push('/stock');
  };

  return (
    <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.06)] sm:p-7">
      {errorMsg && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* STEP 1 — Unified Entry */}
      {step === 'entry' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              Welcome to CounterSlate
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {entryMode === 'phone'
                ? 'Enter your WhatsApp mobile number to sign in or create a new shop.'
                : 'Sign in or create an owner account using your email.'}
            </p>
          </div>

          {entryMode === 'phone' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mobile Number
                </label>
                <div className="flex h-12 items-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50 focus-within:border-[#C85A32] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#C85A32]/15">
                  <span className="tabular-nums flex h-full items-center border-r border-slate-200 bg-slate-100/70 px-3.5 text-sm font-bold text-slate-700">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                    placeholder="98220 12345"
                    className="tabular-nums h-full flex-1 bg-transparent px-3.5 text-base font-semibold tracking-wide text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || phone.length < 10}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] text-sm font-bold text-white shadow-md shadow-[#C85A32]/20 transition hover:bg-[#B24D28] disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
              >
                {loading ? 'Sending OTP...' : 'Continue with OTP'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailAuth} className="space-y-3.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Owner / Accountant email"
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm focus:border-[#C85A32] focus:bg-white focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm focus:border-[#C85A32] focus:bg-white focus:outline-none"
              />
              {!emailIsSignup && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleForgotPassword}
                    className="text-xs font-semibold text-[#C85A32] hover:text-[#C85A32] disabled:opacity-50"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] text-sm font-bold text-white shadow-md shadow-[#C85A32]/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading
                  ? 'Please wait...'
                  : emailIsSignup
                    ? 'Create Account & Continue'
                    : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmailIsSignup(!emailIsSignup);
                  setErrorMsg(null);
                }}
                className="flex min-h-[44px] w-full items-center justify-center text-center text-xs font-semibold text-slate-500 hover:text-[#C85A32]"
              >
                {emailIsSignup ? 'Already registered? Sign in' : 'New email? Create account'}
              </button>
            </form>
          )}

          <div className="border-t border-slate-100 pt-2 text-center">
            <button
              type="button"
              onClick={() => {
                setEntryMode(entryMode === 'phone' ? 'email' : 'phone');
                setErrorMsg(null);
              }}
              className="inline-flex min-h-[44px] items-center justify-center px-3 text-xs font-semibold text-slate-600 transition hover:text-[#C85A32]"
            >
              {entryMode === 'phone'
                ? 'Sign in with Email instead'
                : 'Use +91 Mobile OTP instead'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 — 6-Digit OTP Verification */}
      {step === 'otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          <div>
            <button
              type="button"
              onClick={() => {
                setStep('entry');
                setErrorMsg(null);
              }}
              className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Change number
            </button>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              Verify 6-digit OTP
            </h2>
            <p className="tabular-nums mt-1 text-xs text-slate-500">
              Sent to <strong>+91 {phone}</strong>
            </p>
          </div>

          {pilotOtp && (
            <div className="flex items-center justify-between rounded-2xl border border-[#F2D5C8] bg-[#FBF1EC] px-3.5 py-2.5 text-xs text-[#111827]">
              <span>
                Pilot Mode OTP: <strong className="tabular-nums text-sm">{pilotOtp}</strong>
              </span>
              <button
                type="button"
                onClick={() => setOtpDigits(pilotOtp.split(''))}
                className="rounded-lg bg-[#C85A32] px-2.5 py-1 text-[11px] font-bold text-white"
              >
                Auto-Fill
              </button>
            </div>
          )}

          <div className="grid grid-cols-6 gap-2">
            {otpDigits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  otpRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={digit}
                onChange={(e) => handleOtpChange(idx, e.target.value)}
                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                className="tabular-nums h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/50 text-center text-lg font-extrabold text-slate-900 focus:border-[#C85A32] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C85A32]/15"
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || otpDigits.join('').length !== 6}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] text-sm font-bold text-white shadow-md shadow-[#C85A32]/20 disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Verify & Continue'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      )}

      {/* STEP 3 — 30-Second New-Shop Setup */}
      {step === 'setup' && (
        <form onSubmit={handleCreateWorkspace} className="space-y-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Verified • New Shop Setup (~30 sec)
            </span>
            <h2 className="mt-2 text-lg font-extrabold tracking-tight text-slate-900">
              Configure your distributorship
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Shop / Firm Name *
              </label>
              <input
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Vidarbha Ply & Tiles"
                className="h-11 w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-3.5 text-sm focus:border-[#C85A32] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Your Name</label>
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Owner name"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 text-sm focus:border-[#C85A32] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                WhatsApp Phone
              </label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                placeholder="10-digit number"
                className="tabular-nums h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 text-sm focus:border-[#C85A32] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* What do you supply? */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              What do you supply?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {VERTICAL_OPTIONS.map((v) => {
                const active = selectedVerticals.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggleVertical(v.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[#C85A32] bg-[#FBF1EC] text-[#9A3F1F]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`h-3 w-3 rounded-full bg-gradient-to-br ${v.swatch}`} />
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Annual Turnover Guard 2-Card Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Annual Turnover Guard (E-Invoice Rule)
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEinvoiceRequired(false)}
                className={`rounded-2xl border p-3 text-left transition ${
                  !einvoiceRequired
                    ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Under ₹5 Crore
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  Direct GST Bills + Challans + Both
                </p>
              </button>

              <button
                type="button"
                onClick={() => setEinvoiceRequired(true)}
                className={`rounded-2xl border p-3 text-left transition ${
                  einvoiceRequired
                    ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                  Above ₹5 Crore
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  B2B Challan-Only (raise IRN in Tally)
                </p>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !shopName.trim()}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] text-sm font-bold text-white shadow-md shadow-[#C85A32]/20 disabled:opacity-50"
          >
            {loading ? 'Creating Workspace...' : 'Create My Workspace'}
            <ArrowRight className="h-4 w-4" />
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full text-center text-xs font-medium text-slate-400 hover:text-slate-700"
            >
              Sign out &amp; switch account
            </button>
          )}
        </form>
      )}

      {/* STEP 4 — Day-1 Zero-Typing Launchpad */}
      {step === 'launchpad' && (
        <div className="space-y-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF1EC] px-2.5 py-1 text-[11px] font-bold text-[#C85A32]">
              <Sparkles className="h-3.5 w-3.5" /> Workspace Live • Day-1 Launchpad
            </span>
            <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900">
              Start with zero typing
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Pick how you want to populate your inventory so you can test your first order in 10
              seconds.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleLaunchpadScan}
            className="flex w-full items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-[#C85A32] hover:bg-[#FBF1EC]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#C85A32] shadow-sm">
              <FileUp className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Scan First Purchase Bill PDF</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Zero typing • Imports SKUs &amp; qty, strictly strips purchase rates
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleLaunchpadSamples}
            className="flex w-full items-start gap-3 rounded-2xl border border-[#F2D5C8] bg-[#C85A32] p-4 text-left text-white shadow-md shadow-[#C85A32]/20 transition hover:bg-[#B24D28] disabled:opacity-50"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold">
                {loading ? 'Loading 43 Master SKUs...' : 'Load 43 Master Interior SKUs'}
              </p>
              <p className="mt-0.5 text-xs text-orange-100">
                Test WhatsApp AI orders, tile shade locking &amp; PDFs in 10 seconds
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              if (onAuthenticated) await onAuthenticated();
              else router.push('/orders');
            }}
            className="w-full rounded-xl border border-[#E7E4DC] bg-white py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-[#FAF9F6] hover:text-[#111827]"
          >
            Skip — Start with Empty Shop
          </button>
        </div>
      )}
    </div>
  );
}
