'use client';

import { useCallback, useEffect, useState } from 'react';
import { X, Download, MapPin, Plus, Trash2, Mic, Send, Users, Lock, AlertCircle } from 'lucide-react';
import { apiFetch, apiDownloadFile } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useToast } from '@/components/ui/ToastContext';

interface Party360Payload {
  ok: boolean;
  migrationPending?: boolean;
  party: {
    id: string;
    name: string;
    party_type: string;
    phone: string | null;
    gstin: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    default_discount_pct: number;
  };
  summary: {
    gstDue: number;
    memoDue: number;
    combinedDue: number;
    gstBilled: number;
    memoBilled: number;
  };
  timeline: Array<{ id: string; kind: string; title: string; subtitle: string; amount?: number; ts: string }>;
  sites: Array<{ id: string; site_name: string; address: string | null; contact_name: string | null; contact_phone: string | null }>;
  notes: Array<{ id: string; note_text: string; follow_up_date: string | null; source: string; created_at: string }>;
  rules: Array<{ id: string; scope_type: string; brand: string | null; category: string | null; discount_pct: number; client_items?: { item_name: string } | null }>;
  referredParties: Array<{ id: string; name: string; party_type: string; phone: string | null }>;
}

export function Party360Drawer({
  partyId,
  onClose,
}: {
  partyId: string | null;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'timeline' | 'khata' | 'rates' | 'sites'>('timeline');
  const [data, setData] = useState<Party360Payload | null>(null);
  const [loading, setLoading] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [khataBook, setKhataBook] = useState<'combined' | 'gst' | 'memo'>('combined');
  const [recordingMemo, setRecordingMemo] = useState(false);

  const load = useCallback(async () => {
    if (!partyId) return;
    setLoading(true);
    try {
      const res = await apiFetch<Party360Payload>(`/parties/${partyId}/360`);
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load 360° card', 'error');
    } finally {
      setLoading(false);
    }
  }, [partyId, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!partyId) return null;

  const handleAddNote = async (source: 'typed' | 'voice_memo' = 'typed', text = noteText) => {
    if (!text.trim()) return;
    try {
      await apiFetch(`/parties/${partyId}/notes`, {
        method: 'POST',
        body: JSON.stringify({
          note_text: text.trim(),
          follow_up_date: followUp || null,
          source,
        }),
      });
      setNoteText('');
      setFollowUp('');
      showToast('Note saved', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save note', 'error');
    }
  };

  const handleVoiceMemoUpload = async (file: File | null) => {
    if (!file) return;
    setRecordingMemo(true);
    try {
      const fd = new FormData();
      fd.append('audio', file);
      const res = await apiFetch<{ ok: boolean; transcript: string; follow_up_date?: string | null }>(
        '/ai/voice-memo',
        { method: 'POST', body: fd }
      );
      if (res.transcript) {
        setNoteText(res.transcript);
        if (res.follow_up_date) setFollowUp(res.follow_up_date);
        await handleAddNote('voice_memo', res.transcript);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Voice memo transcription unavailable', 'warning');
    } finally {
      setRecordingMemo(false);
    }
  };

  const handleAddSite = async () => {
    if (!siteName.trim()) return;
    try {
      await apiFetch(`/parties/${partyId}/sites`, {
        method: 'POST',
        body: JSON.stringify({ site_name: siteName.trim(), address: siteAddress.trim() || null }),
      });
      setSiteName('');
      setSiteAddress('');
      showToast('Site added', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add site', 'error');
    }
  };

  const handleDeleteSite = async (siteId: string) => {
    try {
      await apiFetch(`/parties/${partyId}/sites/${siteId}`, { method: 'DELETE' });
      void load();
    } catch {
      showToast('Could not remove site', 'error');
    }
  };

  const handleDownloadKhata = async () => {
    try {
      await apiDownloadFile(
        `/khata/party/${partyId}/pdf?book=${khataBook}`,
        `khata-${(data?.party.name || 'party').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`
      );
      showToast('Khata PDF downloaded', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
      <div className="w-full max-w-xl bg-[#FAF9F6] h-full overflow-y-auto shadow-2xl flex flex-col">
        <div className="sticky top-0 bg-white border-b border-[#E7E4DC] px-5 py-4 flex items-center justify-between z-10">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#111827] truncate">{data?.party.name || 'Party 360°'}</h2>
            <p className="text-xs text-slate-500 capitalize">
              {data?.party.party_type || ''} {data?.party.phone ? `· ${data.party.phone}` : ''}
              {data?.party.gstin ? ` · ${data.party.gstin}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {data?.party.phone && (
              <button
                type="button"
                onClick={() => {
                  const clean = String(data.party.phone || '').replace(/\D/g, '').slice(-10);
                  const msg = `Namaste ${data.party.name}, your current balance summary — Combined Due: ${formatINR(data.summary.combinedDue)} (GST: ${formatINR(data.summary.gstDue)}, Memo/DC: ${formatINR(data.summary.memoDue)}). Thank you!`;
                  window.open(`https://wa.me/91${clean}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
                }}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              >
                WhatsApp
              </button>
            )}
            <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading 360° Party Card…</div>
        ) : (
          <div className="p-5 space-y-4 flex-1">
            {data.migrationPending && (
              <div className="rounded-xl border border-[#C85A32]/30 bg-[#FBF1EC] p-3 text-xs text-slate-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#C85A32] shrink-0" />
                Run <code className="bg-white px-1 rounded">ALL_PHASE2A_TO_4_MASTER.sql</code> in Supabase to enable Sites & Notes.
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[#E7E4DC] bg-white p-3">
                <div className="text-[11px] text-slate-500">Combined Due</div>
                <div className="text-sm font-bold text-[#111827] mt-0.5">{formatINR(data.summary.combinedDue)}</div>
              </div>
              <div className="rounded-xl border border-[#E7E4DC] bg-white p-3">
                <div className="text-[11px] text-slate-500">GST / Pakka</div>
                <div className="text-sm font-bold text-[#111827] mt-0.5">{formatINR(data.summary.gstDue)}</div>
              </div>
              <div className="rounded-xl border border-[#E7E4DC] bg-white p-3">
                <div className="text-[11px] text-slate-500">Memo / DC</div>
                <div className="text-sm font-bold text-[#C85A32] mt-0.5">{formatINR(data.summary.memoDue)}</div>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  ['timeline', 'Timeline & Notes'],
                  ['khata', 'Khata PDF'],
                  ['rates', 'Rates & Comm.'],
                  ['sites', `Sites & Refs (${data.sites.length})`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    tab === k
                      ? 'border-[#F0D2C5] bg-[#FBF1EC] text-[#C85A32]'
                      : 'border-[#E7E4DC] bg-white text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'timeline' && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E7E4DC] bg-white p-3 space-y-2">
                  <textarea
                    rows={2}
                    placeholder="Add quick follow-up note…"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    className="w-full text-sm outline-none resize-none"
                  />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={followUp}
                        onChange={(e) => setFollowUp(e.target.value)}
                        className="rounded-lg border border-[#E7E4DC] px-2 py-1 text-xs"
                      />
                      <label className="inline-flex items-center gap-1 rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer">
                        <Mic className="w-3.5 h-3.5 text-[#C85A32]" />
                        {recordingMemo ? 'Transcribing…' : 'Voice Memo'}
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={(e) => void handleVoiceMemoUpload(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAddNote('typed')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#111827] text-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <Send className="w-3 h-3" /> Save
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E7E4DC] bg-white divide-y divide-[#F0EDE6]">
                  {data.timeline.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">No activity yet.</div>
                  ) : (
                    data.timeline.map((t) => (
                      <div key={t.id} className="p-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#111827] truncate">{t.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{t.subtitle}</div>
                          <div className="text-[10px] text-slate-400 mt-1">{String(t.ts).slice(0, 10)}</div>
                        </div>
                        {typeof t.amount === 'number' && (
                          <div className="text-sm font-bold text-[#111827] shrink-0">{formatINR(t.amount)}</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'khata' && (
              <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-4">
                <div className="flex gap-2">
                  {(['combined', 'gst', 'memo'] as const).map((bk) => (
                    <button
                      key={bk}
                      type="button"
                      onClick={() => setKhataBook(bk)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                        khataBook === bk
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-white text-slate-600 border-[#E7E4DC]'
                      }`}
                    >
                      {bk === 'gst' ? 'GST Only' : bk === 'memo' ? 'Memo Only' : 'Combined'}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-600">
                  Generates a clean A4 Account Confirmation Statement PDF ready to share with the buyer or CA.
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownloadKhata()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] text-white px-4 py-2.5 text-sm font-semibold"
                >
                  <Download className="w-4 h-4" /> Download Khata PDF
                </button>
              </div>
            )}

            {tab === 'rates' && (
              <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-[#111827]">
                    Default Discount: {data.party.default_discount_pct}%
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#C85A32] bg-[#FBF1EC] px-2 py-0.5 rounded-full">
                    <Lock className="w-3 h-3" /> Owner Protected
                  </span>
                </div>
                {data.rules.length === 0 ? (
                  <p className="text-xs text-slate-500">No custom category/brand/SKU rules configured yet.</p>
                ) : (
                  <div className="divide-y divide-[#F0EDE6]">
                    {data.rules.map((r) => (
                      <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                        <span className="text-slate-700 capitalize">
                          {r.scope_type}: {r.client_items?.item_name || r.brand || r.category}
                        </span>
                        <span className="font-bold text-[#111827]">{r.discount_pct}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'sites' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-2.5">
                  <div className="text-xs font-bold text-[#111827] uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C85A32]" /> Sites / Projects
                  </div>
                  <div className="flex gap-2">
                    <input
                      placeholder="Site name (e.g. Baner Tower B)"
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                      className="flex-1 rounded-lg border border-[#E7E4DC] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      placeholder="Address"
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      className="flex-1 rounded-lg border border-[#E7E4DC] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddSite()}
                      className="rounded-lg bg-[#111827] text-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="divide-y divide-[#F0EDE6]">
                    {data.sites.map((s) => (
                      <div key={s.id} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-[#111827]">{s.site_name}</div>
                          {s.address && <div className="text-slate-500">{s.address}</div>}
                        </div>
                        <button type="button" onClick={() => void handleDeleteSite(s.id)} className="text-slate-400 hover:text-rose-500">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E7E4DC] bg-white p-4 space-y-2">
                  <div className="text-xs font-bold text-[#111827] uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#C85A32]" /> Referred Parties ({data.referredParties.length})
                  </div>
                  {data.referredParties.length === 0 ? (
                    <p className="text-xs text-slate-500">No parties linked as referred by {data.party.name}.</p>
                  ) : (
                    data.referredParties.map((rp) => (
                      <div key={rp.id} className="text-xs py-1 flex justify-between">
                        <span className="font-medium text-[#111827]">{rp.name}</span>
                        <span className="text-slate-500 capitalize">{rp.party_type}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
