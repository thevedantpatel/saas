'use client';

import { useEffect, useMemo, useState } from 'react';
import { X, ChevronDown, ChevronUp, Sparkles, Plus } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { ClientItem, MasterCatalogItem } from '@/lib/types';

export const CORE_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'plywood', label: 'Boards & Plywood (Ply, HDHMR, MDF, WPC)' },
  { id: 'laminates', label: 'Laminates & Surface Overlays (HPL, Acrylic, Veneer)' },
  { id: 'doors', label: 'Doors, Moulded Skins & WPC Chowkats' },
  { id: 'panels', label: 'Wall Panels, Louvers, UV Marble & T-Patti' },
  { id: 'tiles', label: 'Tiles & Flooring (GVT, SPC, HDF, Bamboo)' },
  { id: 'glue', label: 'Adhesives, Tile Chemicals, Sealants & Coatings' },
  { id: 'tapes', label: 'Edge Bands, Tapes & Floor Guard' },
];

interface AddSkuModalProps {
  open: boolean;
  onClose: () => void;
  masterCatalog: MasterCatalogItem[];
  existingCategories?: string[];
  editingItem?: ClientItem | null;
  onSaved: () => Promise<void>;
}

export function AddSkuModal({
  open,
  onClose,
  masterCatalog,
  existingCategories = [],
  editingItem = null,
  onSaved,
}: AddSkuModalProps) {
  const { staff, pricingEnabled } = useStaff();
  const { showToast } = useToast();
  const isEditing = Boolean(editingItem);

  // Layer 1 (Category first -> filters Master Catalog templates)
  const [category, setCategory] = useState('plywood');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [itemName, setItemName] = useState('');
  const [openingQty, setOpeningQty] = useState('');
  const [baseUom, setBaseUom] = useState('sheet');
  const [mrp, setMrp] = useState('');

  // Layer 2 (collapsed accordion)
  const [showLayer2, setShowLayer2] = useState(false);
  const [trackShade, setTrackShade] = useState(false);
  const [initialShade, setInitialShade] = useState('Shade A');
  const [altUom, setAltUom] = useState('');
  const [convFactor, setConvFactor] = useState('');
  const [msp, setMsp] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [slangInput, setSlangInput] = useState('');
  const [slangTags, setSlangTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setCategory((editingItem.category || 'plywood').toLowerCase());
      setIsAddingCategory(false);
      setCustomCategory('');
      setBrand(editingItem.brand || '');
      setItemName(editingItem.item_name || '');
      setOpeningQty('');
      setBaseUom(editingItem.base_uom || 'sheet');
      setMrp(editingItem.mrp != null ? String(editingItem.mrp) : '');
      setTrackShade(Boolean(editingItem.track_batch_shade));
      setInitialShade('Shade A');
      setAltUom(editingItem.alt_uom || '');
      setConvFactor(
        editingItem.conversion_factor != null ? String(editingItem.conversion_factor) : ''
      );
      setMsp(editingItem.min_selling_price != null ? String(editingItem.min_selling_price) : '');
      setHsnCode(editingItem.hsn_code || '');
      setGstRate(String(editingItem.gst_rate ?? 18));
      setSlangInput('');
      setSlangTags(Array.isArray(editingItem.ai_aliases) ? editingItem.ai_aliases : []);
      setShowLayer2(false);
    } else {
      setCategory('plywood');
      setIsAddingCategory(false);
      setCustomCategory('');
      setBrand('');
      setItemName('');
      setOpeningQty('');
      setBaseUom('sheet');
      setMrp('');
      setTrackShade(false);
      setInitialShade('Shade A');
      setAltUom('');
      setConvFactor('');
      setMsp('');
      setHsnCode('');
      setGstRate('18');
      setSlangInput('');
      setSlangTags([]);
      setShowLayer2(false);
    }
  }, [open, editingItem]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const customExistingCategories = useMemo(() => {
    const coreIds = new Set(CORE_CATEGORIES.map((c) => c.id));
    return Array.from(
      new Set(
        existingCategories
          .map((c) => c.trim().toLowerCase())
          .filter((c) => c && !coreIds.has(c))
      )
    );
  }, [existingCategories]);

  const filteredMasterTemplates = useMemo(() => {
    if (isAddingCategory) return [];
    return masterCatalog.filter((m) => m.category.toLowerCase() === category.toLowerCase());
  }, [masterCatalog, category, isAddingCategory]);

  if (!open) return null;

  const activeCategoryLabel =
    CORE_CATEGORIES.find((c) => c.id === category)?.label.split(' (')[0] || category;

  const resetForm = () => {
    setBrand('');
    setItemName('');
    setOpeningQty('');
    setBaseUom('sheet');
    setMrp('');
    setCustomCategory('');
    setIsAddingCategory(false);
    setShowLayer2(false);
    setTrackShade(false);
    setInitialShade('Shade A');
    setAltUom('');
    setConvFactor('');
    setMsp('');
    setHsnCode('');
    setGstRate('18');
    setSlangInput('');
    setSlangTags([]);
  };

  const applyTemplate = (m: MasterCatalogItem) => {
    const specs = (m.specs || {}) as Record<string, unknown>;
    setBrand(m.brand);
    setItemName(m.item_name);
    setBaseUom(m.base_uom);
    setHsnCode(m.hsn_code || '');
    setGstRate(String(m.gst_rate ?? 18));
    if (typeof specs.mrp === 'number') setMrp(String(specs.mrp));
    if (typeof specs.alt_uom === 'string') setAltUom(specs.alt_uom);
    if (typeof specs.conversion_factor === 'number') {
      setConvFactor(String(specs.conversion_factor));
    }
    setTrackShade(
      typeof specs.track_batch_shade === 'boolean'
        ? specs.track_batch_shade
        : m.category === 'tiles' || m.category === 'laminates' || m.category === 'panels'
    );
    if (Array.isArray(specs.aliases)) {
      setSlangTags(specs.aliases.map(String));
    }
  };

  const addSlangTag = () => {
    const val = slangInput.trim();
    if (val && !slangTags.includes(val)) {
      setSlangTags((prev) => [...prev, val]);
    }
    setSlangInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowser();
    if (!supabase || !itemName.trim()) return;

    const finalCategory = isAddingCategory
      ? customCategory.trim().toLowerCase()
      : category.trim().toLowerCase();

    if (!finalCategory) {
      showToast('Enter a category name first', 'warning');
      return;
    }

    setSaving(true);
    const payload = {
      category: finalCategory,
      brand: brand.trim() || null,
      item_name: itemName.trim(),
      base_uom: baseUom.trim() || 'unit',
      mrp: mrp !== '' ? Number(mrp) : null,
      track_batch_shade: trackShade,
      alt_uom: altUom.trim() || null,
      conversion_factor: convFactor ? Number(convFactor) : null,
      min_selling_price: msp !== '' ? Number(msp) : null,
      hsn_code: hsnCode.trim() || null,
      gst_rate: Number(gstRate) || 18,
      ai_aliases: slangTags,
    };

    if (editingItem) {
      const { error } = await supabase
        .from('client_items')
        .update(payload)
        .eq('id', editingItem.id)
        .eq('client_id', staff.client_id);

      setSaving(false);
      if (error) {
        showToast(error.message || 'Could not update SKU', 'error');
        return;
      }
      showToast(`Updated ${itemName.trim()}`, 'success');
      await onSaved();
      onClose();
      return;
    }

    const { data: created, error } = await supabase
      .from('client_items')
      .insert({
        client_id: staff.client_id,
        ...payload,
      })
      .select('id')
      .single();

    if (error || !created) {
      setSaving(false);
      showToast(error?.message || 'Could not save SKU', 'error');
      return;
    }

    let stockWarning = false;
    if (Number(openingQty) > 0) {
      try {
        await apiFetch('/stock/in', {
          method: 'POST',
          body: JSON.stringify({
            item_id: created.id,
            batch_shade_code: trackShade ? initialShade.trim() || 'DEFAULT' : 'DEFAULT',
            qty: Number(openingQty),
            note: 'Opening Stock',
          }),
        });
      } catch {
        stockWarning = true;
      }
    }

    setSaving(false);
    if (stockWarning) {
      showToast(`Saved ${itemName.trim()}, but opening stock failed — tap + In to retry`, 'warning');
    } else {
      showToast(`Added ${itemName.trim()} under ${finalCategory}`, 'success');
    }
    resetForm();
    await onSaved();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200/80 bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isEditing ? 'Edit SKU' : 'Add New SKU'}
            </h2>
            <p className="text-xs text-slate-500">
              {isEditing
                ? 'Update name, category, brand, unit, or slang aliases'
                : 'Pick category first to filter Master Catalog templates'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Step 1: Category First (with + Add New Category option) */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-600">
                1. Category *
              </label>
              <button
                type="button"
                onClick={() => {
                  setIsAddingCategory((prev) => !prev);
                  setCustomCategory('');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <Plus className="h-3 w-3" />
                {isAddingCategory ? 'Choose existing' : 'New category'}
              </button>
            </div>

            {isAddingCategory ? (
              <input
                required
                autoFocus
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Type new category (e.g. False Ceiling, Glass, Decking)"
                className="w-full rounded-xl border border-indigo-300 bg-indigo-50/40 px-3 py-2.5 text-sm font-medium focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            ) : (
              <select
                value={category}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    setIsAddingCategory(true);
                  } else {
                    setCategory(e.target.value);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                {CORE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
                {customExistingCategories.length > 0 && (
                  <optgroup label="Your Custom Categories">
                    {customExistingCategories.map((c) => (
                      <option key={c} value={c} className="capitalize">
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__new__">+ Add New Category...</option>
              </select>
            )}
          </div>

          {/* Step 2: Filtered Master Catalog Templates for Selected Category */}
          {!isEditing && !isAddingCategory && filteredMasterTemplates.length > 0 && (
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3">
              <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                Quick-Fill from {activeCategoryLabel} ({filteredMasterTemplates.length} templates)
              </label>
              <select
                key={category}
                defaultValue=""
                onChange={(e) => {
                  const found = filteredMasterTemplates.find((m) => m.id === e.target.value);
                  if (found) applyTemplate(found);
                }}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="">
                  -- Pick a {activeCategoryLabel} template (optional) --
                </option>
                {filteredMasterTemplates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.brand} — {m.item_name} ({m.base_uom} • {m.gst_rate ?? 18}% GST)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Layer 1 Fields */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">Brand</label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. CenturyPly, Kajaria"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Base Unit *
              </label>
              <input
                required
                value={baseUom}
                onChange={(e) => setBaseUom(e.target.value)}
                placeholder="sheet / box / piece / roll"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Item Name *</label>
            <input
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Sainik 710 Marine 18mm 8x4"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
            />
          </div>

          {(!isEditing || pricingEnabled) && (
            <div className={`grid gap-2.5 ${!isEditing && pricingEnabled ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {!isEditing && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    Opening Qty
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={openingQty}
                    onChange={(e) => setOpeningQty(e.target.value)}
                    placeholder="50"
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
                  />
                </div>
              )}
              {pricingEnabled && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    MRP (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    placeholder="2400"
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>
          )}

          {/* Advanced Options Accordion */}
          <button
            type="button"
            onClick={() => setShowLayer2(!showLayer2)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700"
          >
            <span>
              {pricingEnabled
                ? 'More Options: Shade Lock, GST %, Units & AI Slang'
                : 'More Options: Shade Lock, HSN, Units & AI Slang'}
            </span>
            {showLayer2 ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showLayer2 && (
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Enable Shade / Batch Lock (Tiles, Laminates &amp; Louvers)</span>
                <input
                  type="checkbox"
                  checked={trackShade}
                  onChange={(e) => setTrackShade(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
              </label>
              {trackShade && (
                <input
                  value={initialShade}
                  onChange={(e) => setInitialShade(e.target.value)}
                  placeholder="Opening Shade Code (e.g. Shade A)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              )}

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={altUom}
                  onChange={(e) => setAltUom(e.target.value)}
                  placeholder="Alt Unit (e.g. sqft)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  step="any"
                  value={convFactor}
                  onChange={(e) => setConvFactor(e.target.value)}
                  placeholder="Conv. Factor (e.g. 15.5)"
                  className="tabular-nums rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className={`grid gap-2 ${pricingEnabled ? 'grid-cols-3' : 'grid-cols-1'}`}>
                {pricingEnabled && (
                  <input
                    type="number"
                    value={msp}
                    onChange={(e) => setMsp(e.target.value)}
                    placeholder="MSP Floor ₹"
                    className="tabular-nums rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                )}
                <input
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  placeholder="HSN Code"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                {pricingEnabled && (
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    aria-label="GST Rate"
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="0">0% GST</option>
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                    <option value="28">28% GST</option>
                  </select>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  WhatsApp AI Slang Tags (type + press Enter)
                </label>
                <div className="flex gap-2">
                  <input
                    value={slangInput}
                    onChange={(e) => setSlangInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSlangTag();
                      }
                    }}
                    placeholder="e.g. balti, 18mm sainik, farshi"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={addSlangTag}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    Add
                  </button>
                </div>
                {slangTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {slangTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => setSlangTags((prev) => prev.filter((t) => t !== tag))}
                          className="text-indigo-400 hover:text-indigo-800"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/25 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Save SKU'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
