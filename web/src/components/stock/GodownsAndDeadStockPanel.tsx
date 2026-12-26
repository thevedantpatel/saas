'use client';

import { useCallback, useEffect, useState } from 'react';
import { Warehouse, AlertTriangle, Plus } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useToast } from '@/components/ui/ToastContext';

interface Godown {
  id: string;
  name: string;
  address: string | null;
  is_default: boolean;
}

interface DeadItem {
  id: string;
  item_name: string;
  brand: string | null;
  uom: string;
  qty: number;
  est_value: number;
}

export function GodownsAndDeadStockPanel() {
  const { showToast } = useToast();
  const [godowns, setGodowns] = useState<Godown[]>([]);
  const [deadItems, setDeadItems] = useState<DeadItem[]>([]);
  const [newName, setNewName] = useState('');
  const [openSection, setOpenSection] = useState<'none' | 'godowns' | 'dead'>('none');

  const load = useCallback(async () => {
    apiFetch<{ ok: boolean; godowns: Godown[] }>('/ops/godowns').then((r) => setGodowns(r.godowns || [])).catch(() => {});
    apiFetch<{ ok: boolean; items: DeadItem[] }>('/ops/stock/dead-stock?days=90').then((r) => setDeadItems(r.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddGodown = async () => {
    if (!newName.trim()) return;
    try {
      await apiFetch('/ops/godowns', { method: 'POST', body: JSON.stringify({ name: newName.trim() }) });
      setNewName('');
      showToast('Godown added', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add godown', 'error');
    }
  };

  return (
    <div className="space-y-3 mb-4">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === 'godowns' ? 'none' : 'godowns'))}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
            openSection === 'godowns' ? 'border-[#C85A32] bg-[#FBF1EC] text-[#C85A32]' : 'border-[#E7E4DC] bg-white text-[#111827]'
          }`}
        >
          <Warehouse className="w-3.5 h-3.5" /> Godowns ({godowns.length})
        </button>
        <button
          type="button"
          onClick={() => setOpenSection((s) => (s === 'dead' ? 'none' : 'dead'))}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
            openSection === 'dead' ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-[#E7E4DC] bg-white text-[#111827]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" /> Dead Stock Radar ({deadItems.length})
        </button>
      </div>

      {openSection === 'godowns' && (
        <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-3">
          <div className="flex gap-2">
            <input
              placeholder="New godown name (e.g. Ring Road Yard)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 rounded-xl border border-[#E7E4DC] px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleAddGodown()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#111827] text-white px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {godowns.map((g) => (
              <span key={g.id} className="rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#111827]">
                {g.name} {g.is_default ? '· Main' : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {openSection === 'dead' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-900">Items with zero sales in the last 90 days (capital stuck in racks):</p>
          {deadItems.length === 0 ? (
            <p className="text-xs text-slate-600">Great — all stock is moving!</p>
          ) : (
            <div className="divide-y divide-amber-200/70">
              {deadItems.slice(0, 10).map((it) => (
                <div key={it.id} className="py-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#111827]">{it.item_name} ({it.qty} {it.uom})</span>
                  <span className="font-bold text-amber-900">{formatINR(it.est_value)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
