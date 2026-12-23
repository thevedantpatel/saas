'use client';

import { useEffect, useState } from 'react';
import { X, Lock, Tag } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { Party } from '@/lib/types';

export type QuickRoleChip = 'Walk-In' | 'Architect' | 'Designer' | 'Carpenter' | 'Dealer';
export type CommercialMode = 'discount' | 'commission' | 'both';

export interface CreatedPartyMeta {
  party: Party;
  commercialMode: CommercialMode;
  commissionPct: number;
}

interface QuickPartyDrawerProps {
  open: boolean;
  onClose: () => void;
  onCreated: (party: Party, meta?: CreatedPartyMeta) => void;
}

const ROLE_TO_DB: Record<QuickRoleChip, Party['party_type']> = {
  'Walk-In': 'walk_in',
  Architect: 'architect',
  Designer: 'architect',
  Carpenter: 'carpenter',
  Dealer: 'dealer',
};

export function QuickPartyDrawer({ open, onClose, onCreated }: QuickPartyDrawerProps) {
  const { staff } = useStaff();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [roleChip, setRoleChip] = useState<QuickRoleChip>('Walk-In');
  const [commercialMode, setCommercialMode] = useState<CommercialMode>('discount');
  const [discountPct, setDiscountPct] = useState('0');
  const [commissionPct, setCommissionPct] = useState('3');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const showDiscount = commercialMode === 'discount' || commercialMode === 'both';
  const showCommission = commercialMode === 'commission' || commercialMode === 'both';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    setSaving(true);
    setError(null);
    const appliedDiscount = showDiscount ? Number(discountPct) || 0 : 0;
    const appliedCommission = showCommission ? Number(commissionPct) || 0 : 0;

    const { data, error: insErr } = await supabase
      .from('parties')
      .insert({
        client_id: staff.client_id,
        name: name.trim(),
        party_type: ROLE_TO_DB[roleChip],
        phone: phone.trim() || null,
        gstin: gstin.trim().toUpperCase() || null,
        default_discount_pct: appliedDiscount,
      })
      .select('*')
      .single();

    setSaving(false);
    if (insErr || !data) {
      setError(insErr?.message || 'Could not create party');
      return;
    }

    const created = data as Party;
    showToast(`Added ${created.name} (${roleChip})`, 'success');
    onCreated(created, {
      party: created,
      commercialMode,
      commissionPct: appliedCommission,
    });
    setName('');
    setPhone('');
    setGstin('');
    setDiscountPct('0');
    setCommissionPct('3');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Quick-Add Party / Referral</h2>
            <p className="text-xs text-slate-500">Assign role &amp; commercial terms in 10 seconds</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* 1-tap Role chips */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Party Role
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(['Walk-In', 'Architect', 'Designer', 'Carpenter', 'Dealer'] as QuickRoleChip[]).map(
                (chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRoleChip(chip)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      roleChip === chip
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {chip}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Party / Architect name"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (10 digits)"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <input
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase())}
            placeholder="GSTIN (optional)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
          />

          {/* 3-Way Commercial Toggle */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Commercial Structure
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
              {(
                [
                  { id: 'discount', label: 'Discount' },
                  { id: 'commission', label: 'Commission' },
                  { id: 'both', label: 'Both' },
                ] as Array<{ id: CommercialMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCommercialMode(opt.id)}
                  className={`rounded-xl py-1.5 text-xs font-semibold transition ${
                    commercialMode === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Visual Privacy Split */}
          <div className="space-y-2.5">
            {showDiscount && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                    <Tag className="h-3.5 w-3.5" />
                    <span>Discount on MRP (%) — Printed on Bill</span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="tabular-nums w-20 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-right text-sm font-bold text-emerald-900 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {showCommission && (
              <div className="rounded-2xl border border-white/10 bg-[#0B1221] p-3 text-amber-300">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Lock className="h-3.5 w-3.5 text-amber-400" />
                    <span>Private Commission (%) — Hidden from PDF</span>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={commissionPct}
                    onChange={(e) => setCommissionPct(e.target.value)}
                    className="tabular-nums w-20 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-right text-sm font-bold text-amber-200 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving Party...' : 'Save & Select Party'}
          </button>
        </form>
      </div>
    </div>
  );
}
