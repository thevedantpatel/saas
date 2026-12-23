'use client';

import { useCallback, useEffect, useState } from 'react';
import { PackagePlus, FileUp, Grid3X3, Boxes, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { ClientItem, MasterCatalogItem } from '@/lib/types';

interface ParsedBillItem {
  brand: string;
  item_name: string;
  category: string;
  hsn_code: string;
  gst_rate: number;
  qty: number;
  base_uom: string;
}

export default function StockPage() {
  const { staff } = useStaff();
  const [tab, setTab] = useState<'list' | 'add' | 'grid' | 'pdf'>('list');
  const [items, setItems] = useState<ClientItem[]>([]);
  const [masterCatalog, setMasterCatalog] = useState<MasterCatalogItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // 2-Layer Add SKU state
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('plywood');
  const [brand, setBrand] = useState('');
  const [baseUom, setBaseUom] = useState('sheet');
  const [trackShade, setTrackShade] = useState(false);
  const [aliases, setAliases] = useState('');
  const [showLayer2, setShowLayer2] = useState(false);
  const [hsnCode, setHsnCode] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [mrp, setMrp] = useState('');
  const [msp, setMsp] = useState('');
  const [defaultRack, setDefaultRack] = useState('');
  const [tallyName, setTallyName] = useState('');
  const [initialQty, setInitialQty] = useState('');
  const [initialShade, setInitialShade] = useState('DEFAULT');

  // Stock-In modal state
  const [stockInItem, setStockInItem] = useState<ClientItem | null>(null);
  const [stockInQty, setStockInQty] = useState('10');
  const [stockInShade, setStockInShade] = useState('DEFAULT');
  const [stockInRack, setStockInRack] = useState('');

  // Quick MRP Grid edits
  const [mrpEdits, setMrpEdits] = useState<Record<string, { mrp: string; msp: string }>>({});

  // Purchase Bill PDF scanner state
  const [billFile, setBillFile] = useState<File | null>(null);
  const [billText, setBillText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scannedItems, setScannedItems] = useState<ParsedBillItem[]>([]);
  const [supplierName, setSupplierName] = useState('');

  const loadData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setLoading(true);
    const [{ data: ci }, { data: mc }] = await Promise.all([
      supabase
        .from('client_items')
        .select('*, item_batches(*)')
        .eq('client_id', staff.client_id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase.from('master_catalog').select('*').order('brand', { ascending: true }),
    ]);

    const list = (ci || []) as ClientItem[];
    setItems(list);
    setMasterCatalog((mc || []) as MasterCatalogItem[]);

    const initialGrid: Record<string, { mrp: string; msp: string }> = {};
    list.forEach((it) => {
      initialGrid[it.id] = {
        mrp: it.mrp != null ? String(it.mrp) : '',
        msp: it.min_selling_price != null ? String(it.min_selling_price) : '',
      };
    });
    setMrpEdits(initialGrid);
    setLoading(false);
  }, [staff.client_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const applyMasterTemplate = (m: MasterCatalogItem) => {
    setItemName(m.item_name);
    setCategory(m.category);
    setBrand(m.brand);
    setBaseUom(m.base_uom);
    setHsnCode(m.hsn_code || '');
    setGstRate(String(m.gst_rate ?? 18));
    setTrackShade(m.category === 'tiles' || m.category === 'laminates');
  };

  const handleAddSku = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowser();
    if (!supabase || !itemName.trim()) return;
    setStatusMsg(null);

    const aliasList = aliases
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    const { data: created, error } = await supabase
      .from('client_items')
      .insert({
        client_id: staff.client_id,
        item_name: itemName.trim(),
        category,
        brand: brand.trim() || null,
        base_uom: baseUom.trim() || 'unit',
        track_batch_shade: trackShade,
        ai_aliases: aliasList,
        hsn_code: hsnCode.trim() || null,
        gst_rate: Number(gstRate) || 18,
        mrp: mrp ? Number(mrp) : null,
        min_selling_price: msp ? Number(msp) : null,
        default_rack: defaultRack.trim() || null,
        tally_item_name: tallyName.trim() || null,
      })
      .select('id')
      .single();

    if (error || !created) {
      setStatusMsg(`Error: ${error?.message || 'Failed to add SKU'}`);
      return;
    }

    if (Number(initialQty) > 0) {
      await apiFetch('/stock/in', {
        method: 'POST',
        body: JSON.stringify({
          item_id: created.id,
          batch_shade_code: trackShade ? initialShade.trim() || 'DEFAULT' : 'DEFAULT',
          rack_location: defaultRack.trim() || undefined,
          qty: Number(initialQty),
          note: 'Opening stock',
        }),
      });
    }

    setItemName('');
    setBrand('');
    setAliases('');
    setMrp('');
    setMsp('');
    setInitialQty('');
    setStatusMsg('SKU saved successfully!');
    await loadData();
    setTab('list');
  };

  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockInItem) return;
    try {
      await apiFetch('/stock/in', {
        method: 'POST',
        body: JSON.stringify({
          item_id: stockInItem.id,
          batch_shade_code: stockInItem.track_batch_shade
            ? stockInShade.trim() || 'DEFAULT'
            : 'DEFAULT',
          rack_location: stockInRack.trim() || undefined,
          qty: Number(stockInQty),
          note: 'Manual Stock-In',
        }),
      });
      setStockInItem(null);
      setStatusMsg('Stock updated & logged in stock_ledger.');
      await loadData();
    } catch (err) {
      setStatusMsg(`Error: ${err instanceof Error ? err.message : 'Stock-In failed'}`);
    }
  };

  const handleSaveMrpGrid = async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setStatusMsg('Saving MRP grid...');
    for (const item of items) {
      const edit = mrpEdits[item.id];
      if (!edit) continue;
      const nextMrp = edit.mrp !== '' ? Number(edit.mrp) : null;
      const nextMsp = edit.msp !== '' ? Number(edit.msp) : null;
      if (nextMrp !== item.mrp || nextMsp !== item.min_selling_price) {
        await supabase
          .from('client_items')
          .update({ mrp: nextMrp, min_selling_price: nextMsp })
          .eq('id', item.id);
      }
    }
    setStatusMsg('Quick MRP Grid saved!');
    await loadData();
  };

  const handleScanBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      if (billFile) fd.append('file', billFile);
      if (billText.trim()) fd.append('raw_text', billText.trim());
      const res = await apiFetch<{ ok: boolean; parsed: { supplier_name: string; items: ParsedBillItem[] } }>(
        '/stock/parse-bill',
        { method: 'POST', body: fd }
      );
      setSupplierName(res.parsed.supplier_name || '');
      setScannedItems(res.parsed.items || []);
      if (!res.parsed.items?.length) {
        setStatusMsg('No items extracted — check PDF text or Groq API key in Railway.');
      }
    } catch (err) {
      setStatusMsg(`Scan error: ${err instanceof Error ? err.message : 'Failed'}`);
    } finally {
      setScanning(false);
    }
  };

  const handleImportScanned = async () => {
    const supabase = getSupabaseBrowser();
    if (!supabase || scannedItems.length === 0) return;
    setStatusMsg('Importing items (MRP left blank intentionally)...');

    for (const row of scannedItems) {
      const { data: created } = await supabase
        .from('client_items')
        .insert({
          client_id: staff.client_id,
          item_name: row.item_name,
          brand: row.brand || null,
          category: row.category || 'plywood',
          hsn_code: row.hsn_code || null,
          gst_rate: row.gst_rate || 18,
          mrp: null, // Strictly blank on PDF import; filled via Quick MRP Grid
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
            note: `Purchase Bill PDF (${supplierName || 'Supplier'})`,
          }),
        });
      }
    }

    setScannedItems([]);
    setBillFile(null);
    setBillText('');
    setStatusMsg('Imported! Now fill selling MRPs in the MRP Grid tab.');
    await loadData();
    setTab('grid');
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Stock &amp; MRP Grid</h2>
        <p className="text-xs text-slate-500">
          Shade/Batch locking, 2-Layer SKU setup &amp; price-free Purchase Bill PDF import.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
        {[
          { id: 'list', label: 'Stock', icon: Boxes },
          { id: 'add', label: '+ SKU', icon: PackagePlus },
          { id: 'grid', label: 'MRP Grid', icon: Grid3X3 },
          { id: 'pdf', label: 'Bill PDF', icon: FileUp },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as typeof tab)}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium ${
              tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'list' && (
        <div className="space-y-2.5">
          {loading ? (
            <p className="text-xs text-slate-500">Loading stock...</p>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-center">
              <p className="text-sm font-medium text-slate-800">No SKUs added yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Tap <strong>+ SKU</strong> to pick from 20 Nagpur templates or scan a Purchase Bill.
              </p>
            </div>
          ) : (
            items.map((it) => {
              const totalAvail = (it.item_batches || []).reduce(
                (acc, b) => acc + Number(b.qty_available),
                0
              );
              const totalDamaged = (it.item_batches || []).reduce(
                (acc, b) => acc + Number(b.qty_damaged),
                0
              );
              return (
                <div key={it.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{it.item_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {it.brand || it.category} • MRP:{' '}
                        {it.mrp != null ? `₹${it.mrp}` : <span className="text-amber-600">Blank</span>}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStockInItem(it);
                        setStockInShade(it.track_batch_shade ? '' : 'DEFAULT');
                        setStockInRack(it.default_rack || '');
                      }}
                      className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      <Plus className="h-3 w-3" /> In
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                      Avail: {totalAvail} {it.base_uom}
                    </span>
                    {totalDamaged > 0 && (
                      <span className="rounded bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                        Damaged: {totalDamaged}
                      </span>
                    )}
                    {(it.item_batches || []).map((b) => (
                      <span key={b.id} className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                        {b.batch_shade_code}: {b.qty_available}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'add' && (
        <form onSubmit={handleAddSku} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {masterCatalog.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Quick-Fill from Nagpur Master Catalog
              </label>
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = masterCatalog.find((m) => m.id === e.target.value);
                  if (found) applyMasterTemplate(found);
                }}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs"
              >
                <option value="">-- Pick a Nagpur SKU template (optional) --</option>
                {masterCatalog.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.brand} — {m.item_name} ({m.base_uom})
                  </option>
                ))}
              </select>
            </div>
          )}

          <p className="text-xs font-semibold text-slate-700">Layer 1: Fast Essentials (&lt;15 sec)</p>
          <input
            required
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="Item name (e.g. Sainik 710 Marine 18mm 8x4)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
            >
              {['plywood', 'tiles', 'laminates', 'doors', 'glue', 'tapes'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Brand"
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
            <input
              required
              value={baseUom}
              onChange={(e) => setBaseUom(e.target.value)}
              placeholder="UOM (sheet)"
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
          </div>

          <input
            value={aliases}
            onChange={(e) => setAliases(e.target.value)}
            placeholder="WhatsApp AI aliases (comma-separated: century 18mm, sainik 18)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={initialQty}
              onChange={(e) => setInitialQty(e.target.value)}
              placeholder="Opening Qty"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={mrp}
              onChange={(e) => setMrp(e.target.value)}
              type="number"
              min={0}
              placeholder="MRP (Rs)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={trackShade}
              onChange={(e) => setTrackShade(e.target.checked)}
              className="rounded"
            />
            Lock by Batch / Shade code (tiles &amp; laminates)
          </label>
          {trackShade && (
            <input
              value={initialShade}
              onChange={(e) => setInitialShade(e.target.value)}
              placeholder="Opening Shade/Batch code (e.g. A2-2026)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          )}

          <button
            type="button"
            onClick={() => setShowLayer2(!showLayer2)}
            className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600"
          >
            <span>Layer 2: HSN, GST, MSP Floor &amp; Tally Name</span>
            {showLayer2 ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showLayer2 && (
            <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3">
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  placeholder="HSN"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  type="number"
                  placeholder="GST %"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  value={msp}
                  onChange={(e) => setMsp(e.target.value)}
                  type="number"
                  placeholder="MSP Floor"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={defaultRack}
                  onChange={(e) => setDefaultRack(e.target.value)}
                  placeholder="Rack (e.g. Godown-B2)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  value={tallyName}
                  onChange={(e) => setTallyName(e.target.value)}
                  placeholder="Tally Item Name"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white"
          >
            Save SKU
          </button>
        </form>
      )}

      {tab === 'grid' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-700">Inline MRP &amp; MSP Floor Grid</p>
            <button
              type="button"
              onClick={handleSaveMrpGrid}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              Save All
            </button>
          </div>
          {items.length === 0 ? (
            <p className="text-xs text-slate-500">Add SKUs first to edit MRPs.</p>
          ) : (
            <div className="space-y-2">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="grid grid-cols-12 items-center gap-1.5 border-b border-slate-100 pb-2 text-xs"
                >
                  <div className="col-span-6 truncate font-medium text-slate-800">{it.item_name}</div>
                  <input
                    type="number"
                    placeholder="MRP"
                    value={mrpEdits[it.id]?.mrp ?? ''}
                    onChange={(e) =>
                      setMrpEdits((prev) => ({
                        ...prev,
                        [it.id]: { ...prev[it.id], mrp: e.target.value },
                      }))
                    }
                    className={`col-span-3 rounded border px-2 py-1 text-xs ${
                      !mrpEdits[it.id]?.mrp ? 'border-amber-400 bg-amber-50' : 'border-slate-300'
                    }`}
                  />
                  <input
                    type="number"
                    placeholder="MSP"
                    value={mrpEdits[it.id]?.msp ?? ''}
                    onChange={(e) =>
                      setMrpEdits((prev) => ({
                        ...prev,
                        [it.id]: { ...prev[it.id], msp: e.target.value },
                      }))
                    }
                    className="col-span-3 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'pdf' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <form onSubmit={handleScanBill} className="space-y-3">
            <p className="text-xs text-slate-600">
              Upload supplier Purchase Bill PDF (or paste bill lines). AI extracts items, HSN &amp;
              qty only — <strong>strictly ignores purchase prices</strong>.
            </p>
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setBillFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600"
            />
            <textarea
              rows={3}
              value={billText}
              onChange={(e) => setBillText(e.target.value)}
              placeholder="Or paste purchase bill text here to test..."
              className="w-full rounded-lg border border-slate-300 p-2 text-xs"
            />
            <button
              type="submit"
              disabled={scanning || (!billFile && !billText.trim())}
              className="w-full rounded-lg bg-slate-900 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              {scanning ? 'Scanning with AI...' : 'Scan Purchase Bill'}
            </button>
          </form>

          {scannedItems.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold text-emerald-700">
                Extracted {scannedItems.length} items from {supplierName || 'Supplier'} (Zero prices):
              </p>
              {scannedItems.map((row, idx) => (
                <div key={idx} className="rounded-lg bg-slate-50 p-2 text-xs">
                  <strong>{row.brand}</strong> {row.item_name} — {row.qty} {row.base_uom} (HSN{' '}
                  {row.hsn_code || 'N/A'}, GST {row.gst_rate}%)
                </div>
              ))}
              <button
                type="button"
                onClick={handleImportScanned}
                className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-medium text-white"
              >
                Import All to Stock &amp; Fill MRPs
              </button>
            </div>
          )}
        </div>
      )}

      {stockInItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
          <form
            onSubmit={handleStockInSubmit}
            className="w-full max-w-md space-y-3 rounded-t-2xl bg-white p-5 shadow-xl"
          >
            <h3 className="text-sm font-semibold text-slate-900">Stock-In: {stockInItem.item_name}</h3>
            <input
              type="number"
              required
              min={0.01}
              step="any"
              value={stockInQty}
              onChange={(e) => setStockInQty(e.target.value)}
              placeholder={`Qty (${stockInItem.base_uom})`}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {stockInItem.track_batch_shade && (
              <input
                required
                value={stockInShade}
                onChange={(e) => setStockInShade(e.target.value)}
                placeholder="Shade / Batch code (e.g. A2-09)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            )}
            <input
              value={stockInRack}
              onChange={(e) => setStockInRack(e.target.value)}
              placeholder="Rack location (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStockInItem(null)}
                className="rounded-lg border border-slate-300 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 py-2 text-xs font-medium text-white"
              >
                Add Stock
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
