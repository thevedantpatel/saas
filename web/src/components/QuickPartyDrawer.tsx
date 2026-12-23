'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { useStaff } from '@/components/AuthGate';
import { Party } from '@/lib/types';

export type QuickPartyRole = 'walk_in' | 'architect' | 'carpenter' | 'dealer' | 'contractor';

interface QuickPartyDrawerProps {
  open: boolean;
  onClose: () => void;
  onCreated: (party: Party) => void;
}

export function QuickPartyDrawer({ open, onClose, onCreated }: QuickPartyDrawerProps) {
  const { staff } = useStaff();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [partyType, setPartyType] = useState<QuickPartyRole>('walk_in');
  const [gstin, setGstin] = useState('');
  const [defaultDiscount, setDefaultDiscount] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    setSaving(true);
    setError(null);
    const { data, error: insErr } = await supabase
      .from('parties')
      .insert({
        client_id: staff.client_id,
        name: name.trim(),
        party_type: partyType,
        phone: phone.trim() || null,
        gstin: gstin.trim().toUpperCase() || null,
        default_discount_pct: Number(defaultDiscount) || 0,
      })
      .select('*')
      .single();

    setSaving(false);
    if (insErr || !data) {
      setError(insErr?.message || 'Could not create party');
      return;
    }

    setName('');
    setPhone('');
    setGstin('');
    setDefaultDiscount('0');
    onCreated(data as Party);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Quick-Create Party</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && <p className="mb-3 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
            <div className="grid grid-cols-5 gap-1">
              {(['walk_in', 'architect', 'carpenter', 'dealer', 'contractor'] as QuickPartyRole[]).map(
                (role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setPartyType(role)}
                    className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-medium capitalize ${
                      partyType === role
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {role.replace('_', ' ')}
                  </button>
                )
              )}
            </div>
          </div>

          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Party / Architect / Carpenter name"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={defaultDiscount}
              onChange={(e) => setDefaultDiscount(e.target.value)}
              placeholder="Default Disc %"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
          <input
            value={gstin}
            onChange={(e) => setGstin(e.target.value)}
            placeholder="GSTIN (optional — triggers >₹5 Cr E-Invoice check)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save & Select Party'}
          </button>
        </form>
      </div>
    </div>
  );
}
