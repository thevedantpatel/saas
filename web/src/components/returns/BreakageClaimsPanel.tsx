'use client';

import { useEffect, useState } from 'react';
import { PackageX } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';

interface ClaimGroup {
  brand: string;
  totalQty: number;
  estValue: number;
  items: Array<{ item_name: string; qty: number; uom: string; shade: string }>;
}

export function BreakageClaimsPanel() {
  const [claims, setClaims] = useState<ClaimGroup[]>([]);

  useEffect(() => {
    apiFetch<{ ok: boolean; claims: ClaimGroup[] }>('/ops/returns/breakage-claims')
      .then((res) => setClaims(res.claims || []))
      .catch(() => {});
  }, []);

  if (claims.length === 0) return null;

  return (
    <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-3 mt-6">
      <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
        <PackageX className="w-4 h-4 text-rose-600" /> Factory Breakage Claim Sheet (Grouped by Brand)
      </div>
      <div className="space-y-3">
        {claims.map((g) => (
          <div key={g.brand} className="rounded-xl border border-[#F0EDE6] bg-[#FAF9F6] p-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#111827]">
              <span>{g.brand}</span>
              <span>{g.totalQty} damaged · Est. Claim {formatINR(g.estValue)}</span>
            </div>
            <div className="mt-1.5 space-y-1">
              {g.items.map((it, idx) => (
                <div key={idx} className="text-[11px] text-slate-600 flex justify-between">
                  <span>{it.item_name} (Shade: {it.shade})</span>
                  <span>{it.qty} {it.uom}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
