'use client';

import { useEffect, useState } from 'react';
import { Radar, Phone, FileText } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatINR } from '@/lib/format';

interface RadarData {
  silentBuyers: Array<{
    party_id: string;
    party_name: string;
    phone: string | null;
    party_type: string;
    days_since_order: number;
    total_orders: number;
  }>;
  stalledQuotes: Array<{
    id: string;
    quote_number: string;
    party_name: string;
    total_amount: number;
    days_open: number;
  }>;
}

export function CrmRadarPanel({ onOpenParty }: { onOpenParty: (partyId: string) => void }) {
  const [data, setData] = useState<RadarData>({ silentBuyers: [], stalledQuotes: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ ok: boolean } & RadarData>('/ai/crm-radar')
      .then((res) => setData({ silentBuyers: res.silentBuyers || [], stalledQuotes: res.stalledQuotes || [] }))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">Scanning CRM Radar…</div>;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
          <Radar className="w-4 h-4 text-[#C85A32]" /> Silent Buyers (30+ days)
        </div>
        {data.silentBuyers.length === 0 ? (
          <p className="text-xs text-slate-500">No silent repeat buyers detected right now.</p>
        ) : (
          <div className="divide-y divide-[#F0EDE6]">
            {data.silentBuyers.map((b) => (
              <div key={b.party_id} className="py-2.5 flex items-center justify-between gap-2">
                <button type="button" onClick={() => onOpenParty(b.party_id)} className="text-left min-w-0">
                  <div className="text-sm font-semibold text-[#111827] truncate">{b.party_name}</div>
                  <div className="text-xs text-slate-500">{b.days_since_order}d since last order · {b.total_orders} orders</div>
                </button>
                {b.phone && (
                  <a href={`tel:${b.phone}`} className="inline-flex items-center gap-1 rounded-lg bg-[#FBF1EC] text-[#C85A32] px-2.5 py-1 text-xs font-semibold shrink-0">
                    <Phone className="w-3 h-3" /> Call
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
          <FileText className="w-4 h-4 text-amber-600" /> Stalled Quotations (3+ days)
        </div>
        {data.stalledQuotes.length === 0 ? (
          <p className="text-xs text-slate-500">All quotations are moving smoothly.</p>
        ) : (
          <div className="divide-y divide-[#F0EDE6]">
            {data.stalledQuotes.map((q) => (
              <div key={q.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-[#111827]">{q.quote_number} · {q.party_name}</div>
                  <div className="text-xs text-slate-500">Open for {q.days_open} days</div>
                </div>
                <span className="text-sm font-bold text-[#111827]">{formatINR(q.total_amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
