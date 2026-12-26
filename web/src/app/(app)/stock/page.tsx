'use client';

import { GodownsAndDeadStockPanel } from '@/components/stock/GodownsAndDeadStockPanel';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, FileUp, Camera, Plus, X, Lock, Trash2, Pencil, History } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { readFastCache, writeFastCache } from '@/lib/fastCache';
import { formatINR } from '@/lib/format';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, MasterCatalogItem } from '@/lib/types';
import { MaterialSwatch } from '@/components/ui/MaterialSwatch';
import { AddSkuModal } from '@/components/modals/AddSkuModal';

interface ParsedBillItem {
  brand: string;
  item_name: string;
  category: string;
  hsn_code: string;
  gst_rate: number;
  qty: number;
  base_uom: string;
  mrp?: number | null;
}

/**
 * Downscales large phone camera photos in-browser (max 1600px, JPEG 0.82)
 * so 8–12 MB iPhone/Android shots upload in <300ms over 4G. PDFs pass through untouched.
 */
async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82)
    );
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'bill-photo';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function StockPageContent() {
  const searchParams = useSearchParams();
  const { staff, pricingEnabled, refreshShellCounts } = useStaff();
  const { showToast } = useToast();

  const [items, setItems] = useState<ClientItem[]>(
    () => readFastCache<ClientItem[]>(`items:${staff.client_id}`) || []
  );
  const [masterCatalog, setMasterCatalog] = useState<MasterCatalogItem[]>(
    () => readFastCache<MasterCatalogItem[]>('master_catalog') || []
  );
  const [filter, setFilter] = useState<string>(searchParams.get('filter') || 'all');
  const [query, setQuery] = useState<string>(searchParams.get('q') || '');
  const [inlineMrp, setInlineMrp] = useState<Record<string, string>>({});
  const [editingMrpId, setEditingMrpId] = useState<string | null>(null);
  const mrpRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClientItem | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [stockInItem, setStockInItem] = useState<ClientItem | null>(null);
  const [stockAdjustMode, setStockAdjustMode] = useState<'add' | 'remove' | 'damaged'>('add');
  const [stockInQty, setStockInQty] = useState('10');
  const [stockInShade, setStockInShade] = useState('DEFAULT');
  const [stockAdjustNote, setStockAdjustNote] = useState('');
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<ClientItem | null>(null);
  const [ledgerItem, setLedgerItem] = useState<ClientItem | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerRows, setLedgerRows] = useState<
    Array<{
      id: string;
      movement_type: string;
      qty_change: number;
      balance_after: number;
      note: string | null;
      created_at: string;
    }>
  >([]);

  // Sync URL query/filter changes (e.g. from Command Palette while already on /stock)
  useEffect(() => {
    const nextFilter = searchParams.get('filter');
    const nextQuery = searchParams.get('q');
    if (nextFilter !== null) setFilter(nextFilter);
    if (nextQuery !== null) {
      setQuery(nextQuery);
      if (nextFilter === null) setFilter('all');
    }
  }, [searchParams]);

  useEffect(() => {
    if (!pricingEnabled && filter === 'missing_mrp') {
      setFilter('all');
    }
  }, [pricingEnabled, filter]);

  // Close open modals on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDeleteItem) setConfirmDeleteItem(null);
      else if (ledgerItem) setLedgerItem(null);
      else if (stockInItem) setStockInItem(null);
      else if (pdfModalOpen) setPdfModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDeleteItem, ledgerItem, stockInItem, pdfModalOpen]);

  // Purchase Bill Scanner
  const [billFile, setBillFile] = useState<File | null>(null);
  const [billText, setBillText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scannedItems, setScannedItems] = useState<ParsedBillItem[]>([]);
  const [supplierName, setSupplierName] = useState('');

  const loadData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    const [{ data: ci }, { data: mc }] = await Promise.all([
      supabase
        .from('client_items')
        .select('*, item_batches(*)')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase.from('master_catalog').select('*').order('brand', { ascending: true }),
    ]);

    const nextItems = (ci || []) as ClientItem[];
    const nextCatalog = (mc || []) as MasterCatalogItem[];
    setItems(nextItems);
    setMasterCatalog(nextCatalog);
    writeFastCache(`items:${staff.client_id}`, nextItems);
    writeFastCache('master_catalog', nextCatalog);
    void refreshShellCounts();
  }, [staff.client_id, refreshShellCounts]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const missingMrpCount = useMemo(
    () => (pricingEnabled ? items.filter((i) => i.mrp === null).length : 0),
    [items, pricingEnabled]
  );
  const lowStockCount = useMemo(
    () =>
      items.filter((i) => {
        const avail = (i.item_batches || []).reduce((s, b) => s + Number(b.qty_available), 0);
        return avail <= Math.max(5, Number(i.min_stock_alert || 0));
      }).length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      const avail = (it.item_batches || []).reduce((s, b) => s + Number(b.qty_available), 0);
      if (pricingEnabled && filter === 'missing_mrp' && it.mrp !== null) return false;
      if (filter === 'low_stock' && avail > Math.max(5, Number(it.min_stock_alert || 0))) return false;
      if (!['all', 'missing_mrp', 'low_stock'].includes(filter) && it.category.toLowerCase() !== filter) {
        return false;
      }
      if (!q) return true;
      const aliasHit = (it.ai_aliases || []).some((a) => a.toLowerCase().includes(q));
      return (
        it.item_name.toLowerCase().includes(q) ||
        (it.brand || '').toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        aliasHit
      );
    });
  }, [items, filter, query]);

  const handleSaveInlineMrp = async (itemId: string) => {
    const val = Number(inlineMrp[itemId]);
    if (!val || val <= 0) return;
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const { error } = await supabase.from('client_items').update({ mrp: val }).eq('id', itemId);
    if (error) {
      showToast(error.message, 'error');
      return;
    }

    const remainingMissing = filteredItems.filter((i) => i.mrp === null && i.id !== itemId);
    if (remainingMissing.length > 0) {
      mrpRefs.current[remainingMissing[0].id]?.focus();
    }

    showToast(`MRP saved (${formatINR(val)})`, 'success');
    await loadData();
  };

  const handleRemoveSku = async (item: ClientItem) => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;

    const { error } = await supabase
      .from('client_items')
      .update({ is_active: false })
      .eq('id', item.id)
      .eq('client_id', staff.client_id);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    showToast(`Removed "${item.item_name}"`, 'warning');
    await loadData();
  };

  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockInItem) return;
    try {
      await apiFetch('/stock/adjust', {
        method: 'POST',
        body: JSON.stringify({
          item_id: stockInItem.id,
          batch_shade_code: stockInItem.track_batch_shade
            ? stockInShade.trim() || 'DEFAULT'
            : 'DEFAULT',
          mode: stockAdjustMode,
          qty: Number(stockInQty),
          note: stockAdjustNote.trim() || undefined,
        }),
      });
      setStockInItem(null);
      setStockAdjustNote('');
      showToast(
        stockAdjustMode === 'add'
          ? 'Stock added & logged in ledger'
          : stockAdjustMode === 'damaged'
            ? 'Marked damaged & logged in ledger'
            : 'Stock reduced & logged in ledger',
        'success'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Stock adjustment failed', 'error');
    }
  };

  const openLedger = async (item: ClientItem) => {
    setLedgerItem(item);
    setLedgerRows([]);
    setLedgerLoading(true);
    const supabase = getSupabaseBrowser();
    if (!supabase) {
      setLedgerLoading(false);
      return;
    }
    const { data } = await supabase
      .from('stock_ledger')
      .select('id, movement_type, qty_change, balance_after, note, created_at')
      .eq('client_id', staff.client_id)
      .eq('item_id', item.id)
      .order('created_at', { ascending: false })
      .limit(40);
    setLedgerRows((data || []) as typeof ledgerRows);
    setLedgerLoading(false);
  };

  const handleScanBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    try {
      const fd = new FormData();
      if (billFile) {
        const prepared = await compressImageIfNeeded(billFile);
        fd.append('file', prepared);
      }
      if (billText.trim()) fd.append('raw_text', billText.trim());
      const res = await apiFetch<{
        ok: boolean;
        parsed: { supplier_name: string; items: ParsedBillItem[] };
      }>('/stock/parse-bill', { method: 'POST', body: fd });
      setSupplierName(res.parsed.supplier_name || '');
      setScannedItems(res.parsed.items || []);
      if (!res.parsed.items?.length) {
        showToast('No items extracted — try a clearer photo or PDF', 'warning');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Scan failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleImportScanned = async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase || scannedItems.length === 0) return;

    let missingAnyMrp = false;
    for (const row of scannedItems) {
      const resolvedMrp =
        pricingEnabled && typeof row.mrp === 'number' && row.mrp > 0 ? row.mrp : null;
      if (pricingEnabled && resolvedMrp === null) missingAnyMrp = true;

      const { data: created } = await supabase
        .from('client_items')
        .insert({
          client_id: staff.client_id,
          item_name: row.item_name,
          brand: row.brand || null,
          category: row.category || 'plywood',
          hsn_code: row.hsn_code || null,
          gst_rate: row.gst_rate || 18,
          mrp: resolvedMrp,
          base_uom: row.base_uom || 'unit',
          track_batch_shade: row.category === 'tiles' || row.category === 'laminates',
        })
        .select('id')
        .single();

      if (created && row.qty > 0) {
        await apiFetch('/stock/in', {
          method: 'POST',
          body: JSON.stringify({
            item_id: created.id,
            batch_shade_code: 'DEFAULT',
            qty: row.qty,
            note: `Purchase Bill (${supplierName || 'Supplier'})`,
          }),
        });
      }
    }

    setScannedItems([]);
    setBillFile(null);
    setBillText('');
    setPdfModalOpen(false);
    if (pricingEnabled && missingAnyMrp) {
      setFilter('missing_mrp');
      showToast('Imported! Fill any missing MRPs inline below', 'warning');
    } else {
      setFilter('all');
      showToast(`Imported ${scannedItems.length} items into stock`, 'success');
    }
    await loadData();
  };

  const customCategories = useMemo(() => {
    const core = new Set(['tiles', 'plywood', 'laminates', 'panels', 'doors', 'glue', 'tapes']);
    return Array.from(
      new Set(
        items
          .map((i) => i.category.trim().toLowerCase())
          .filter((c) => c && !core.has(c))
      )
    );
  }, [items]);

  const pills: Array<{ id: string; label: string; amber?: boolean }> = [
    { id: 'all', label: `All (${items.length})` },
    ...(pricingEnabled
      ? [{ id: 'missing_mrp', label: `Missing MRP (${missingMrpCount})`, amber: missingMrpCount > 0 }]
      : []),
    { id: 'low_stock', label: `Low Stock (${lowStockCount})` },
    { id: 'tiles', label: 'Tiles & Flooring' },
    { id: 'plywood', label: 'Boards & Ply' },
    { id: 'laminates', label: 'Laminates' },
    { id: 'panels', label: 'Panels & Louvers' },
    { id: 'doors', label: 'Doors & Frames' },
    { id: 'glue', label: 'Glue & Chem' },
    { id: 'tapes', label: 'Tapes & Guard' },
    ...customCategories.map((c) => ({
      id: c,
      label: c.charAt(0).toUpperCase() + c.slice(1),
    })),
  ];

  return (
    <div className="space-y-3.5">
      <GodownsAndDeadStockPanel />
      {/* Top Action Row + Search Bar (pins stock list high on mobile) */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search brand, SKU, or slang (e.g. balti)..."
            className="h-10 w-full rounded-2xl border border-slate-200/80 bg-white pl-10 pr-4 text-sm shadow-[0_1px_3px_rgba(15,23,42,0.04)] focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Camera className="h-3.5 w-3.5 text-indigo-600" />
            Scan Bill
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 hover:from-indigo-700 hover:to-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add SKU
          </button>
        </div>
      </div>

      {/* Single Horizontal Scrollable Chip Row on Mobile, Clean Wrap on Desktop */}
      <div className="no-scrollbar -mx-4 flex flex-nowrap gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {pills.map((p) => {
          const active = filter === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setFilter(p.id)}
              className={`tabular-nums shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#0B1221] bg-[#0B1221] text-white shadow-sm'
                  : p.amber
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Material Swatch Precision List */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No SKUs match this filter. Tap <strong>+ Add SKU</strong> or <strong>Scan Bill</strong>.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredItems.map((it) => {
              const avail = (it.item_batches || []).reduce(
                (s, b) => s + Number(b.qty_available),
                0
              );
              const damaged = (it.item_batches || []).reduce(
                (s, b) => s + Number(b.qty_damaged),
                0
              );
              const isMissingMrp = pricingEnabled && it.mrp === null;

              return (
                <div
                  key={it.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    isMissingMrp ? 'bg-amber-50/35' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <MaterialSwatch category={it.category} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold leading-snug text-slate-900">
                          {it.item_name}
                        </p>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600">
                          {it.category}
                        </span>
                        {it.track_batch_shade && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            <Lock className="h-2.5 w-2.5" /> Shade Lock
                          </span>
                        )}
                      </div>
                      <p className="tabular-nums mt-0.5 text-xs text-slate-500">
                        {it.brand || 'Generic'}
                        {it.hsn_code ? ` • HSN ${it.hsn_code}` : ''}
                        {pricingEnabled ? ` • GST ${it.gst_rate}%` : ''}
                        {it.alt_uom && it.conversion_factor
                          ? ` • 1 ${it.base_uom} = ${it.conversion_factor} ${it.alt_uom}`
                          : ''}
                      </p>
                      {(it.ai_aliases || []).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {(it.ai_aliases || []).map((alias) => (
                            <span
                              key={alias}
                              className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              {alias}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Side: Live Stock + Inline Quick MRP + Stock-In + Remove */}
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <div className="tabular-nums text-right">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          avail > 5
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {avail} {it.base_uom}
                      </span>
                      {damaged > 0 && (
                        <p className="mt-0.5 text-[10px] font-semibold text-rose-600">
                          {damaged} damaged
                        </p>
                      )}
                    </div>

                    {pricingEnabled &&
                      (isMissingMrp || editingMrpId === it.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={(el) => {
                              mrpRefs.current[it.id] = el;
                            }}
                            autoFocus={editingMrpId === it.id}
                            type="number"
                            min={1}
                            step="any"
                            value={inlineMrp[it.id] ?? (it.mrp != null ? String(it.mrp) : '')}
                            onChange={(e) =>
                              setInlineMrp((prev) => ({ ...prev, [it.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveInlineMrp(it.id);
                              } else if (e.key === 'Escape') {
                                setEditingMrpId(null);
                              }
                            }}
                            placeholder="MRP ₹"
                            className="tabular-nums w-24 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-right text-xs font-bold text-amber-950 placeholder:text-amber-600/70 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveInlineMrp(it.id)}
                            className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                          >
                            Save
                          </button>
                          {editingMrpId === it.id && (
                            <button
                              type="button"
                              onClick={() => setEditingMrpId(null)}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMrpId(it.id);
                            setInlineMrp((prev) => ({
                              ...prev,
                              [it.id]: it.mrp != null ? String(it.mrp) : '',
                            }));
                          }}
                          title="Click to edit MRP"
                          className="tabular-nums min-w-[78px] rounded-xl px-2 py-1 text-right transition hover:bg-indigo-50"
                        >
                          <p className="text-sm font-extrabold text-slate-900">{formatINR(it.mrp)}</p>
                          <p className="text-[10px] text-slate-400">per {it.base_uom} • edit</p>
                        </button>
                      ))}

                    <button
                      type="button"
                      onClick={() => {
                        setStockInItem(it);
                        setStockAdjustMode('add');
                        setStockInQty('10');
                        setStockInShade(it.track_batch_shade ? '' : 'DEFAULT');
                        setStockAdjustNote('');
                      }}
                      className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      +/- Stock
                    </button>

                    <button
                      type="button"
                      onClick={() => openLedger(it)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
                      title="Stock History"
                      aria-label={`Stock history for ${it.item_name}`}
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingItem(it)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600"
                      title="Edit SKU"
                      aria-label={`Edit ${it.item_name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteItem(it)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      title="Remove SKU"
                      aria-label={`Remove ${it.item_name}`}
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

      {/* Add / Edit SKU Modal */}
      <AddSkuModal
        open={addModalOpen || Boolean(editingItem)}
        editingItem={editingItem}
        onClose={() => {
          setAddModalOpen(false);
          setEditingItem(null);
        }}
        masterCatalog={masterCatalog}
        existingCategories={items.map((i) => i.category)}
        onSaved={loadData}
      />

      {/* Confirm Remove SKU Modal */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-t-3xl border border-slate-200/80 bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">Remove SKU?</h3>
              <p className="mt-1 text-xs text-slate-500">
                <strong>{confirmDeleteItem.item_name}</strong> will be hidden from your active
                Stock Grid and Order Picker. Past invoices remain untouched.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRemoveSku(confirmDeleteItem)}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stock Adjust (+ Add / - Remove / Damaged) Slide-Up Modal */}
      {stockInItem && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setStockInItem(null)}
        >
          <form
            onSubmit={handleStockInSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-3 rounded-t-3xl border border-slate-200/80 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="truncate pr-2 text-sm font-bold text-slate-900">
                Adjust Stock: {stockInItem.item_name}
              </h3>
              <button
                type="button"
                onClick={() => setStockInItem(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'add', label: '+ Add Stock', active: 'bg-emerald-600 text-white' },
                  { id: 'remove', label: '− Remove', active: 'bg-slate-900 text-white' },
                  { id: 'damaged', label: 'Damaged', active: 'bg-amber-600 text-white' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStockAdjustMode(tab.id)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    stockAdjustMode === tab.id
                      ? tab.active
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">
                Quantity ({stockInItem.base_uom})
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="any"
                value={stockInQty}
                onChange={(e) => setStockInQty(e.target.value)}
                placeholder={`Qty (${stockInItem.base_uom})`}
                className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm"
              />
            </div>

            {stockInItem.track_batch_shade && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">
                  Shade / Batch Code
                </label>
                <input
                  required
                  value={stockInShade}
                  onChange={(e) => setStockInShade(e.target.value)}
                  placeholder="e.g. Shade A"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">
                Reason / Note (optional)
              </label>
              <input
                value={stockAdjustNote}
                onChange={(e) => setStockAdjustNote(e.target.value)}
                placeholder={
                  stockAdjustMode === 'add'
                    ? 'e.g. New purchase lot'
                    : stockAdjustMode === 'damaged'
                      ? 'e.g. Corner chipped in godown'
                      : 'e.g. Sample given to architect / count correction'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStockInItem(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`flex-1 rounded-xl py-2.5 text-sm font-semibold text-white shadow-md ${
                  stockAdjustMode === 'add'
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 shadow-indigo-600/25'
                    : stockAdjustMode === 'damaged'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {stockAdjustMode === 'add'
                  ? 'Add Stock'
                  : stockAdjustMode === 'damaged'
                    ? 'Log Damaged Stock'
                    : 'Deduct Stock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Per-SKU Stock History (Ledger) Modal */}
      {ledgerItem && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setLedgerItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <h3 className="truncate text-sm font-bold text-slate-900">
                  Stock History · {ledgerItem.item_name}
                </h3>
                <p className="text-xs text-slate-500">Latest 40 movements in your godown</p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerItem(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ledgerLoading ? (
              <div className="space-y-2 py-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : ledgerRows.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No stock movements logged for this SKU yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {ledgerRows.map((row) => {
                  const isPositive = Number(row.qty_change) > 0;
                  const typeLabel =
                    row.movement_type === 'stock_in'
                      ? 'Stock In'
                      : row.movement_type === 'order_deduct'
                        ? 'Order Dispatch'
                        : row.movement_type === 'return_good'
                          ? 'Return (Good)'
                          : row.movement_type === 'return_damaged'
                            ? 'Return (Damaged)'
                            : 'Adjustment';
                  const ts = new Date(row.created_at).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <div key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800">{typeLabel}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {row.note || '—'} · {ts}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span
                          className={`tabular-nums inline-block rounded-full px-2 py-0.5 text-xs font-bold ${
                            isPositive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {isPositive ? `+${row.qty_change}` : row.qty_change} {ledgerItem.base_uom}
                        </span>
                        <p className="tabular-nums mt-0.5 text-[10px] text-slate-400">
                          Bal: {row.balance_after}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Purchase Bill Scanner Modal (PDF or Camera Photo — never stored) */}
      {pdfModalOpen && (
        <div
          className="fixed inset-0 z-50 !mt-0 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setPdfModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Scan Purchase Bill</h3>
                <p className="text-xs text-slate-500">
                  Take a photo on phone or upload a PDF/image. Extracted in memory &amp; never saved.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPdfModalOpen(false)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleScanBill} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/50 px-3 py-5 text-center transition hover:border-indigo-500 hover:bg-indigo-50">
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                    <Camera className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-900">Take Photo</span>
                  <span className="mt-0.5 text-[10px] text-slate-500">
                    Open phone camera
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) setBillFile(f);
                    }}
                  />
                </label>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-3 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-900">Upload PDF / Photo</span>
                  <span className="mt-0.5 text-[10px] text-slate-500">
                    PDF, JPG or PNG file
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) setBillFile(f);
                    }}
                  />
                </label>
              </div>

              {billFile && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                  <span className="truncate font-semibold text-emerald-900">
                    Selected: {billFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBillFile(null)}
                    className="shrink-0 rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
                    title="Remove file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                Privacy: Photo/PDF is read in memory to extract SKUs{pricingEnabled ? ' & prices' : ''} and immediately discarded — never stored in the database.
              </p>

              <textarea
                rows={2}
                value={billText}
                onChange={(e) => setBillText(e.target.value)}
                placeholder="Or paste purchase bill text here..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={scanning || (!billFile && !billText.trim())}
                className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-xs font-bold text-white disabled:opacity-40"
              >
                {scanning ? 'Reading Bill with AI...' : 'Extract SKUs from Bill'}
              </button>
            </form>

            {scannedItems.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-emerald-700">
                  Extracted {scannedItems.length} items from {supplierName || 'Supplier'}:
                </p>
                {scannedItems.map((row, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <strong>{row.brand}</strong> {row.item_name} — {row.qty} {row.base_uom}
                    </div>
                    {pricingEnabled && typeof row.mrp === 'number' && row.mrp > 0 && (
                      <span className="tabular-nums shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                        {formatINR(row.mrp)}
                      </span>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleImportScanned}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Import {scannedItems.length} Items into Stock
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function StockPage() {
  return (
    <Suspense fallback={<p className="text-xs text-slate-500">Loading stock grid...</p>}>
      <StockPageContent />
    </Suspense>
  );
}
