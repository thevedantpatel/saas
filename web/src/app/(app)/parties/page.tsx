'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Phone,
  Users,
  X,
  MapPin,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { readFastCache, writeFastCache } from '@/lib/fastCache';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { Party } from '@/lib/types';
import { getInitials } from '@/lib/format';

type PartyRole = Party['party_type'];
type RoleFilter = 'all' | PartyRole;

const ROLE_META: Record<PartyRole, { label: string; badge: string }> = {
  walk_in: { label: 'Customer / Walk-In', badge: 'bg-slate-100 text-slate-700' },
  dealer: { label: 'Dealer', badge: 'bg-indigo-50 text-indigo-700' },
  architect: { label: 'Architect / Interior', badge: 'bg-violet-50 text-violet-700' },
  carpenter: { label: 'Carpenter', badge: 'bg-amber-50 text-amber-800' },
  contractor: { label: 'Contractor', badge: 'bg-emerald-50 text-emerald-700' },
};

const ROLE_OPTIONS: Array<{ value: PartyRole; label: string }> = [
  { value: 'walk_in', label: 'Customer / Walk-In' },
  { value: 'architect', label: 'Architect / Interior Designer' },
  { value: 'carpenter', label: 'Carpenter' },
  { value: 'dealer', label: 'Dealer / Retailer' },
  { value: 'contractor', label: 'Contractor' },
];

export default function PartiesPage() {
  const { staff, pricingEnabled } = useStaff();
  const { showToast } = useToast();

  const cached = readFastCache<Party[]>(`parties:${staff.client_id}`);
  const [parties, setParties] = useState<Party[]>(() => cached || []);
  const [loading, setLoading] = useState(() => !cached);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);
  const [name, setName] = useState('');
  const [partyType, setPartyType] = useState<PartyRole>('walk_in');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Nagpur');
  const [discountPct, setDiscountPct] = useState('0');
  const [saving, setSaving] = useState(false);

  // Delete confirmation state
  const [confirmDelete, setConfirmDelete] = useState<Party | null>(null);

  const loadParties = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { data, error } = await supabase
      .from('parties')
      .select('*')
      .eq('client_id', staff.client_id)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) {
      showToast(error.message || 'Could not load parties', 'error');
    }
    const next = (data || []) as Party[];
    setParties(next);
    writeFastCache(`parties:${staff.client_id}`, next);
    setLoading(false);
  }, [staff.client_id, showToast]);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDelete) setConfirmDelete(null);
      else if (modalOpen) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, confirmDelete]);

  const openAddModal = () => {
    setEditingParty(null);
    setName('');
    setPartyType('walk_in');
    setPhone('');
    setGstin('');
    setAddress('');
    setCity('Nagpur');
    setDiscountPct('0');
    setModalOpen(true);
  };

  const openEditModal = (p: Party) => {
    setEditingParty(p);
    setName(p.name || '');
    setPartyType(p.party_type || 'walk_in');
    setPhone(p.phone || '');
    setGstin(p.gstin || '');
    setAddress(p.address || '');
    setCity(p.city || 'Nagpur');
    setDiscountPct(String(p.default_discount_pct ?? 0));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    setSaving(true);
    const payload = {
      name: name.trim(),
      party_type: partyType,
      phone: phone.trim() || null,
      gstin: gstin.trim().toUpperCase() || null,
      address: address.trim() || null,
      city: city.trim() || null,
      default_discount_pct: Math.max(0, Math.min(100, Number(discountPct) || 0)),
    };

    if (editingParty) {
      const { error } = await supabase
        .from('parties')
        .update(payload)
        .eq('id', editingParty.id)
        .eq('client_id', staff.client_id);
      setSaving(false);
      if (error) {
        showToast(error.message || 'Could not update party', 'error');
        return;
      }
      showToast(`Updated ${payload.name}`, 'success');
    } else {
      const { error } = await supabase.from('parties').insert({
        client_id: staff.client_id,
        ...payload,
      });
      setSaving(false);
      if (error) {
        showToast(error.message || 'Could not add party', 'error');
        return;
      }
      showToast(`Added ${payload.name}`, 'success');
    }

    setModalOpen(false);
    void loadParties();
  };

  const handleDelete = async (p: Party) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const { error } = await supabase
      .from('parties')
      .update({ is_active: false })
      .eq('id', p.id)
      .eq('client_id', staff.client_id);

    if (error) {
      showToast(error.message || 'Could not remove party', 'error');
      return;
    }
    const next = parties.filter((x) => x.id !== p.id);
    setParties(next);
    writeFastCache(`parties:${staff.client_id}`, next);
    setConfirmDelete(null);
    showToast(`Removed ${p.name}`, 'success');
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: parties.length,
      walk_in: 0,
      architect: 0,
      carpenter: 0,
      dealer: 0,
      contractor: 0,
    };
    for (const p of parties) {
      c[p.party_type] = (c[p.party_type] || 0) + 1;
    }
    return c;
  }, [parties]);

  const filteredParties = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parties.filter((p) => {
      if (roleFilter !== 'all' && p.party_type !== roleFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.gstin || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q)
      );
    });
  }, [parties, query, roleFilter]);

  return (
    <div className="space-y-6">
      {/* Top Search & Add CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer, architect, carpenter, phone, or GSTIN..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Party / Contact
        </button>
      </div>

      {/* Role Filter Chips */}
      <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {(
          [
            { id: 'all', label: `All (${counts.all})` },
            { id: 'walk_in', label: `Customers (${counts.walk_in})` },
            { id: 'architect', label: `Architects & Interiors (${counts.architect})` },
            { id: 'carpenter', label: `Carpenters (${counts.carpenter})` },
            { id: 'dealer', label: `Dealers (${counts.dealer})` },
            { id: 'contractor', label: `Contractors (${counts.contractor})` },
          ] as Array<{ id: RoleFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setRoleFilter(tab.id)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              roleFilter === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Clean Directory List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
                  <div className="space-y-2">
                    <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-52 animate-pulse rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredParties.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <Users className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              {parties.length === 0 ? 'No customers or contacts yet' : 'No matching contacts'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {parties.length === 0
                ? 'Add your regular buyers, architects, interior designers, and carpenters here.'
                : 'Try a different search keyword or clear the role filter.'}
            </p>
            {parties.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" /> Add First Contact
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredParties.map((p) => {
              const roleInfo = ROLE_META[p.party_type] || ROLE_META.walk_in;
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                      {getInitials(p.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">{p.name}</p>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${roleInfo.badge}`}
                        >
                          {roleInfo.label}
                        </span>
                        {pricingEnabled && Number(p.default_discount_pct) > 0 && (
                          <span className="tabular-nums rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {p.default_discount_pct}% disc
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        {p.phone && (
                          <a
                            href={`tel:${p.phone}`}
                            className="tabular-nums inline-flex items-center gap-1 hover:text-indigo-600"
                          >
                            <Phone className="h-3 w-3 text-slate-400" />
                            {p.phone}
                          </a>
                        )}
                        {p.gstin && <span className="tabular-nums">GSTIN: {p.gstin}</span>}
                        {(p.address || p.city) && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                            {[p.address, p.city].filter(Boolean).join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(p)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      title="Remove contact"
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Party Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/35 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingParty ? 'Edit Party / Contact' : 'Add Party / Contact'}
                </h2>
                <p className="text-xs text-slate-500">
                  Customer, Architect, Interior Designer, Carpenter or Dealer
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Role *</label>
                <select
                  value={partyType}
                  onChange={(e) => setPartyType(e.target.value as PartyRole)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Name / Firm Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sharma Interiors, Ramesh Carpenter"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                {pricingEnabled && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Default Discount (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={discountPct}
                      onChange={(e) => setDiscountPct(e.target.value)}
                      className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    GSTIN (Optional)
                  </label>
                  <input
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="27AAAAA0000A1Z5"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Nagpur"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Address / Site Location (Optional)
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Dharampeth, Nagpur"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingParty ? 'Save Changes' : 'Add Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Remove Party Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/35 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-t-3xl border border-slate-200 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">Remove Contact?</h3>
              <p className="mt-1 text-xs text-slate-500">
                <strong>{confirmDelete.name}</strong> will be hidden from your active buyer list.
                Past Delivery Challans and invoices remain untouched.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDelete)}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
