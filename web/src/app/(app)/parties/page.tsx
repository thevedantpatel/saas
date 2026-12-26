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
  FileText,
  ExternalLink,
  Percent,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { readFastCache, writeFastCache } from '@/lib/fastCache';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, GstinLookupResponse, Party } from '@/lib/types';
import { formatINR, getInitials } from '@/lib/format';
import { getPartyCommissionRulesMap } from '@/lib/pricing';
import { PartyRateRulesSection, PartyRatesModal } from '@/components/modals/PartyRatesModal';
import { Party360Drawer } from '@/components/parties/Party360Drawer';
import { CrmRadarPanel } from '@/components/parties/CrmRadarPanel';

type PartyRole = Party['party_type'];
type RoleFilter = 'all' | PartyRole;

const ROLE_META: Record<PartyRole, { label: string; badge: string }> = {
  walk_in: { label: 'Customer / Walk-In', badge: 'bg-slate-100 text-slate-700' },
  dealer: { label: 'Dealer', badge: 'bg-[#FBF1EC] text-[#C85A32]' },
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
  const { staff, client, pricingEnabled } = useStaff();
  const { showToast } = useToast();

  const cached = readFastCache<Party[]>(`parties:${staff.client_id}`);
  const [parties, setParties] = useState<Party[]>(() => cached || []);
  const [items, setItems] = useState<ClientItem[]>(
    () => readFastCache<ClientItem[]>(`items:${staff.client_id}`) || []
  );
  const [discountRuleCounts, setDiscountRuleCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(() => !cached);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [party360Id, setParty360Id] = useState<string | null>(null);
  const [showRadar, setShowRadar] = useState(false);
  const [scanningCard, setScanningCard] = useState(false);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<Party | null>(null);
  const [name, setName] = useState('');
  const [partyType, setPartyType] = useState<PartyRole>('walk_in');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [partyState, setPartyState] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('0');
  const [creditDays, setCreditDays] = useState('30');
  const [discountPct, setDiscountPct] = useState('0');
  const [saving, setSaving] = useState(false);
  const [fetchingGst, setFetchingGst] = useState(false);
  const [gstMeta, setGstMeta] = useState<{ status: string; tone: 'green' | 'amber' | 'red'; detail?: string } | null>(null);

  // Delete confirmation state
  const [confirmDelete, setConfirmDelete] = useState<Party | null>(null);

  // Category / Brand / SKU-wise Rates & Commissions modal state
  const [ratesParty, setRatesParty] = useState<Party | null>(null);

  // Party Order History drawer state
  const [historyParty, setHistoryParty] = useState<Party | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [openingPdfId, setOpeningPdfId] = useState<string | null>(null);
  const [partyDocs, setPartyDocs] = useState<
    Array<{
      id: string;
      doc_number: string;
      doc_type: string;
      status: string;
      total_amount: number | null;
      created_at: string;
      document_items?: Array<{ item_name: string; qty: number; uom: string }>;
    }>
  >([]);

  const commRulesMap = useMemo(
    () =>
      getPartyCommissionRulesMap(
        client.template_settings as Record<string, unknown> | null | undefined
      ),
    [client.template_settings]
  );

  const loadParties = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [partyRes, itemsRes, rulesRes] = await Promise.all([
      supabase
        .from('parties')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('client_items')
        .select('*')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('item_name'),
      supabase
        .from('party_pricing_rules')
        .select('party_id')
        .eq('client_id', staff.client_id),
    ]);

    if (partyRes.error) {
      showToast(partyRes.error.message || 'Could not load parties', 'error');
    }
    const next = (partyRes.data || []) as Party[];
    setParties(next);
    writeFastCache(`parties:${staff.client_id}`, next);

    if (itemsRes.data) {
      setItems(itemsRes.data as unknown as ClientItem[]);
    }

    const countsMap: Record<string, number> = {};
    for (const r of (rulesRes.data || []) as Array<{ party_id: string }>) {
      countsMap[r.party_id] = (countsMap[r.party_id] || 0) + 1;
    }
    setDiscountRuleCounts(countsMap);
    setLoading(false);
  }, [staff.client_id, showToast]);

  useEffect(() => {
    loadParties();
  }, [loadParties]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDelete) setConfirmDelete(null);
      else if (ratesParty) setRatesParty(null);
      else if (historyParty) setHistoryParty(null);
      else if (modalOpen) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, confirmDelete, historyParty, ratesParty]);

  const openPartyHistory = async (p: Party) => {
    setHistoryParty(p);
    setPartyDocs([]);
    setHistoryLoading(true);
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setHistoryLoading(false);
      return;
    }
    const { data } = await supabase
      .from('documents')
      .select('id, doc_number, doc_type, status, total_amount, created_at, document_items(item_name, qty, uom)')
      .eq('client_id', staff.client_id)
      .or(`party_id.eq.${p.id},referred_by_party_id.eq.${p.id}`)
      .neq('status', 'draft')
      .order('created_at', { ascending: false })
      .limit(40);
    setPartyDocs((data || []) as typeof partyDocs);
    setHistoryLoading(false);
  };

  const handleOpenPdf = async (docId: string) => {
    setOpeningPdfId(docId);
    try {
      const res = await apiFetch<{ pdf_url: string | null }>(`/orders/${docId}/pdf`);
      if (res.pdf_url) {
        window.open(res.pdf_url, '_blank', 'noopener,noreferrer');
      } else {
        showToast('PDF not available for this document', 'warning');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open PDF', 'error');
    } finally {
      setOpeningPdfId(null);
    }
  };

  const openAddModal = () => {
    setEditingParty(null);
    setName('');
    setPartyType('walk_in');
    setPhone('');
    setGstin('');
    setAddress('');
    setCity('');
    setPartyState('');
    setOpeningBalance('0');
    setCreditLimit('0');
    setCreditDays('30');
    setDiscountPct('0');
    setGstMeta(null);
    setModalOpen(true);
  };

  const openEditModal = (p: Party) => {
    const ext = p as Party & { state?: string; opening_balance?: number; credit_limit?: number; credit_days?: number };
    setEditingParty(p);
    setName(p.name || '');
    setPartyType(p.party_type || 'walk_in');
    setPhone(p.phone || '');
    setGstin(p.gstin || '');
    setAddress(p.address || '');
    setCity(p.city || '');
    setPartyState(ext.state || '');
    setOpeningBalance(String(ext.opening_balance ?? 0));
    setCreditLimit(String(ext.credit_limit ?? 0));
    setCreditDays(String(ext.credit_days ?? 30));
    setDiscountPct(String(p.default_discount_pct ?? 0));
    setGstMeta(null);
    setModalOpen(true);
  };

  const handleFetchGst = async () => {
    const clean = gstin.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length !== 15) {
      showToast('Enter full 15-character GSTIN first', 'warning');
      return;
    }
    setFetchingGst(true);
    setGstMeta(null);
    try {
      const res = await apiFetch<GstinLookupResponse>(`/gst/lookup/${encodeURIComponent(clean)}`);
      setGstin(res.gstin);
      if (res.trade_name || res.legal_name) setName(res.trade_name || res.legal_name || name);
      if (res.address) setAddress(res.address);
      if (res.city) setCity(res.city);
      const isCancelled = (res.status || '').toLowerCase().includes('cancel');
      setGstMeta({
        status: res.status || 'Verified',
        tone: isCancelled || !res.checksum_valid ? 'red' : res.source === 'checksum_only' ? 'amber' : 'green',
        detail: [res.state, res.entity_type, res.source === 'cache' ? 'Cached' : res.source === 'live' ? 'Live GST' : 'Format Check']
          .filter(Boolean)
          .join(' · '),
      });
      showToast(
        res.legal_name || res.trade_name
          ? `Fetched GST details for ${res.trade_name || res.legal_name}`
          : res.checksum_valid
            ? `Valid GSTIN (${res.state || 'India'} · ${res.entity_type || 'Entity'})`
            : 'Warning: GSTIN checksum digit looks invalid',
        !res.checksum_valid || isCancelled ? 'warning' : 'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not check GSTIN', 'error');
    } finally {
      setFetchingGst(false);
    }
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
      state: partyState.trim() || null,
      opening_balance: Number(openingBalance) || 0,
      credit_limit: Math.max(0, Number(creditLimit) || 0),
      credit_days: Math.max(0, Math.round(Number(creditDays) || 0)),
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
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C85A32] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowRadar((s) => !s)}
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
              showRadar
                ? 'border-[#C85A32] bg-[#FBF1EC] text-[#C85A32]'
                : 'border-[#E7E4DC] bg-white text-[#111827] hover:bg-[#FAF9F6]'
            }`}
          >
            {showRadar ? 'Directory' : 'CRM Radar'}
          </button>

          <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E7E4DC] bg-white px-3.5 text-xs font-semibold text-[#111827] hover:bg-[#FAF9F6]">
            {scanningCard ? 'Scanning…' : 'Scan Card'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setScanningCard(true);
                try {
                  const fd = new FormData();
                  fd.append('file', file);
                  const res = await apiFetch<{
                    ok: boolean;
                    businessName?: string;
                    contactPerson?: string;
                    phone?: string;
                    city?: string;
                    gstin?: string;
                    suggestedRole?: PartyRole;
                    message?: string;
                  }>('/ai/scan-card', { method: 'POST', body: fd });
                  openAddModal();
                  if (res.ok) {
                    if (res.businessName || res.contactPerson) setName(res.businessName || res.contactPerson || '');
                    if (res.phone) setPhone(res.phone);
                    if (res.city) setCity(res.city);
                    if (res.gstin) setGstin(res.gstin);
                    if (res.suggestedRole) setPartyType(res.suggestedRole);
                    showToast('Card read in RAM — image discarded!', 'success');
                  } else {
                    showToast(res.message || 'Fill details manually', 'warning');
                  }
                } catch {
                  showToast('Card scan unavailable right now', 'warning');
                } finally {
                  setScanningCard(false);
                }
              }}
            />
          </label>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#C85A32] px-4 text-xs font-semibold text-white transition hover:bg-[#B24D28]"
          >
            <Plus className="h-4 w-4" />
            Add Party / Contact
          </button>
        </div>
      </div>

      {showRadar && <CrmRadarPanel onOpenParty={(id) => setParty360Id(id)} />}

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
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#C85A32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B24D28]"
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
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => openPartyHistory(p)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openPartyHistory(p);
                      }
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
                  >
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
                        {(() => {
                          const totalRules =
                            (discountRuleCounts[p.id] || 0) + (commRulesMap[p.id]?.length || 0);
                          if (totalRules === 0) return null;
                          return (
                            <span className="tabular-nums rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              {totalRules} {totalRules === 1 ? 'rate rule' : 'rate rules'}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        {p.phone && (
                          <a
                            href={`tel:${p.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="tabular-nums inline-flex items-center gap-1 hover:text-[#C85A32]"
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
                      onClick={() => setParty360Id(p.id)}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#F0D2C5] bg-[#FBF1EC] px-3 text-xs font-semibold text-[#C85A32] transition hover:bg-[#f7e5dc]"
                    >
                      360°
                    </button>
                    <button
                      type="button"
                      onClick={() => setRatesParty(p)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F2D5C8] bg-[#FBF1EC] px-3 text-xs font-semibold text-[#C85A32] transition hover:bg-[#F6DFD5]"
                    >
                      <Percent className="h-3.5 w-3.5" />
                      Rates
                    </button>
                    <button
                      type="button"
                      onClick={() => openPartyHistory(p)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition hover:border-[#E6B8A2] hover:bg-[#FBF1EC] hover:text-[#C85A32]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Orders
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-[#E6B8A2] hover:bg-[#FBF1EC] hover:text-[#C85A32]"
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
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#C85A32] focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#C85A32] focus:outline-none"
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
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#C85A32] focus:outline-none"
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
                      className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#C85A32] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    GSTIN (Optional)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={gstin}
                      onChange={(e) => {
                        setGstin(e.target.value.toUpperCase());
                        setGstMeta(null);
                      }}
                      maxLength={15}
                      placeholder="27AAAAA0000A1Z5"
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm uppercase text-slate-900 focus:border-[#C85A32] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={fetchingGst || gstin.trim().length < 15}
                      onClick={() => void handleFetchGst()}
                      className="shrink-0 rounded-xl bg-[#111827] px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
                    >
                      {fetchingGst ? '...' : 'Fetch'}
                    </button>
                  </div>
                  {gstMeta && (
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        gstMeta.tone === 'green'
                          ? 'text-[#0D7A52]'
                          : gstMeta.tone === 'red'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {gstMeta.status}
                      {gstMeta.detail ? ` · ${gstMeta.detail}` : ''}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Your City"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#C85A32] focus:outline-none"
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
                  placeholder="e.g. Main Market Road, Your City"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#C85A32] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">State</label>
                  <input
                    value={partyState}
                    onChange={(e) => setPartyState(e.target.value)}
                    placeholder="e.g. Gujarat"
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#C85A32] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Opening Bal ₹</label>
                  <input
                    type="number"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#C85A32] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Credit Limit ₹</label>
                  <input
                    type="number"
                    min={0}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#C85A32] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Credit Days</label>
                  <input
                    type="number"
                    min={0}
                    value={creditDays}
                    onChange={(e) => setCreditDays(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#C85A32] focus:outline-none"
                  />
                </div>
              </div>

              {editingParty && (
                <PartyRateRulesSection
                  party={editingParty}
                  items={items}
                  onUpdated={() => void loadParties()}
                />
              )}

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
                  className="flex-1 rounded-xl bg-[#C85A32] py-2.5 text-sm font-semibold text-white transition hover:bg-[#B24D28] disabled:opacity-50"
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

      {/* Party Order History Modal */}
      {historyParty && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-900/35 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setHistoryParty(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {historyParty.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {ROLE_META[historyParty.party_type]?.label || 'Party'}
                  {historyParty.phone ? ` · ${historyParty.phone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryParty(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {historyLoading ? (
              <div className="space-y-2 py-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : partyDocs.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-slate-700">No orders yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Delivery Challans, GST Bills &amp; Returns for {historyParty.name} will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {partyDocs.map((doc) => {
                  const dateLabel = new Date(doc.created_at).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                  const items = doc.document_items || [];
                  const itemSummary =
                    items.length === 0
                      ? '—'
                      : items
                          .slice(0, 2)
                          .map((i) => `${i.qty} ${i.uom} ${i.item_name}`)
                          .join(', ') + (items.length > 2 ? ` +${items.length - 2} more` : '');
                  const typeLabel =
                    doc.doc_type === 'invoice'
                      ? 'GST Bill'
                      : doc.doc_type === 'return'
                        ? 'Return'
                        : 'DC';
                  const typeStyle =
                    doc.doc_type === 'invoice'
                      ? 'bg-[#FBF1EC] text-[#C85A32]'
                      : doc.doc_type === 'return'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-slate-100 text-slate-700';

                  return (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums text-xs font-bold text-slate-900">
                            {doc.doc_number}
                          </span>
                          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${typeStyle}`}>
                            {typeLabel}
                          </span>
                          <span className="text-[11px] text-slate-400">{dateLabel}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{itemSummary}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {pricingEnabled && doc.total_amount !== null && Number(doc.total_amount) > 0 && (
                          <span className="tabular-nums text-xs font-bold text-slate-900">
                            {formatINR(Number(doc.total_amount))}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={openingPdfId === doc.id}
                          onClick={() => handleOpenPdf(doc.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:border-[#E6B8A2] hover:bg-[#FBF1EC] hover:text-[#C85A32] disabled:opacity-50"
                        >
                          <ExternalLink className="h-3 w-3" />
                          {openingPdfId === doc.id ? '...' : 'PDF'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Category / Brand / SKU-wise Discounts & Hidden Commissions Modal */}
      <PartyRatesModal
        party={ratesParty}
        items={items}
        onClose={() => setRatesParty(null)}
        onUpdated={() => void loadParties()}
      />

      <Party360Drawer partyId={party360Id} onClose={() => setParty360Id(null)} />
    </div>
  );
}
