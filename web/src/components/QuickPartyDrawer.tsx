'use client';

import { useState } from 'react';
import { X } from 'lucide-react';

export type QuickPartyRole = 'walk_in' | 'architect' | 'carpenter' | 'dealer';

interface QuickPartyDrawerProps {
  open: boolean;
  onClose: () => void;
  onCreated: (party: { name: string; phone: string; partyType: QuickPartyRole; gstin: string }) => void;
}

export function QuickPartyDrawer({ open, onClose, onCreated }: QuickPartyDrawerProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [partyType, setPartyType] = useState<QuickPartyRole>('walk_in');
  const [gstin, setGstin] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreated({ name: name.trim(), phone: phone.trim(), partyType, gstin: gstin.trim() });
    setName('');
    setPhone('');
    setGstin('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Quick-Create Party</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['walk_in', 'architect', 'carpenter', 'dealer'] as QuickPartyRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setPartyType(role)}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium capitalize ${
                    partyType === role
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {role.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Party / Architect / Carpenter name"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone number (optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          <input
            value={gstin}
            onChange={(e) => setGstin(e.target.value)}
            placeholder="GSTIN (optional — triggers E-Invoice check)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Save &amp; Select Party
          </button>
        </form>
      </div>
    </div>
  );
}
