'use client';

import { useState } from 'react';
import {
  Check,
  Lock,
  Printer,
  ShieldCheck,
  MessageSquare,
  Wallet,
  Boxes,
  Truck,
} from 'lucide-react';

type ShowcaseTab = 'whatsapp' | 'khata' | 'privacy';
type BookMode = 'combined' | 'gst' | 'memo';

const PRESETS = [
  {
    id: 'tiles',
    label: 'Tiles & Adhesive',
    sender: 'Ar. Rohit Deshmukh · Sharma Site',
    raw: '20 box kajaria 2x2 ivory shade B4 + 4 balti fevicol for Sharma site',
    party: 'Sharma Interiors',
    docNo: 'DC/26-27/0142',
    commission: '₹1,480 hidden architect comm. (never printed)',
    lines: [
      { sku: 'Kajaria 2×2 GVT Ivory', batch: 'Shade B4 · Locked', qty: '20 Boxes', rate: '₹1,180', total: '₹23,600' },
      { sku: 'Fevicol Marine 20kg', batch: 'Standard Lot', qty: '4 Buckets', rate: '₹3,250', total: '₹13,000' },
    ],
    total: '₹36,600',
  },
  {
    id: 'ply',
    label: 'Plywood & Tape',
    sender: 'Patel Builders LLP · Baner Tower',
    raw: '18mm marine ply 25 sheet + 2 roll edge band — Patel Builders',
    party: 'Patel Builders LLP',
    docNo: 'DC/26-27/0143',
    commission: '₹920 hidden contractor comm. (never printed)',
    lines: [
      { sku: 'CenturyPly 18mm Marine', batch: 'Batch M-19 · Locked', qty: '25 Sheets', rate: '₹1,640', total: '₹41,000' },
      { sku: 'REHAU PVC Edge Band 22mm', batch: 'Teak Finish', qty: '2 Rolls', rate: '₹850', total: '₹1,700' },
    ],
    total: '₹42,700',
  },
  {
    id: 'pipes',
    label: 'CPVC & Fittings',
    sender: 'Mehta Ceramics & Plumbing',
    raw: '40 length ashirvad 1 inch cpvc + 6 tin solvent',
    party: 'Mehta Ceramics',
    docNo: 'DC/26-27/0144',
    commission: 'No referrer commission on this buyer',
    lines: [
      { sku: 'Ashirvad CPVC SDR-11 1"', batch: 'Length 3m', qty: '40 Lengths', rate: '₹410', total: '₹16,400' },
      { sku: 'CPVC Solvent Cement 250ml', batch: 'Lot S-08', qty: '6 Tins', rate: '₹290', total: '₹1,740' },
    ],
    total: '₹18,140',
  },
];

const BOOK_DATA: Record<
  BookMode,
  {
    badge: string;
    partyDue: string;
    partyFormula: string;
    gstPart: string;
    memoPart: string;
    note: string;
    rows: Array<{ ref: string; desc: string; book: 'GST' | 'Memo'; amt: string; tone: string }>;
  }
> = {
  combined: {
    badge: 'Owner Full View',
    partyDue: '₹39,000',
    partyFormula: '₹59,000 GST Invoice − ₹20,000 Memo Advance = ₹39,000',
    gstPart: '₹59,000',
    memoPart: '−₹20,000',
    note: 'DC ₹50,000 was converted to GST Bill ₹59,000 — automatically offset so you never double-count.',
    rows: [
      { ref: 'DC/26-27/0118', desc: 'Original Memo DC (converted out)', book: 'Memo', amt: '₹0 net', tone: 'text-[#5C6470]' },
      { ref: 'RCP/26-27/0041', desc: 'Cash collected against Memo', book: 'Memo', amt: '−₹20,000', tone: 'text-emerald-700' },
      { ref: 'INV/26-27/0042', desc: 'GST Tax Invoice (Clubbed DC)', book: 'GST', amt: '+₹59,000', tone: 'text-[#111827]' },
    ],
  },
  gst: {
    badge: 'CA / Tally Export View',
    partyDue: '₹59,000',
    partyFormula: 'Strictly Pakka GST invoices & receipts only',
    gstPart: '₹59,000',
    memoPart: 'Hidden',
    note: 'Tally Prime XML v2 exports strictly GST entries with zero-sum verification. Memo rows never leak to your CA.',
    rows: [
      { ref: 'INV/26-27/0042', desc: 'GST Tax Invoice @ 18% (CGST + SGST)', book: 'GST', amt: '+₹59,000', tone: 'text-[#111827]' },
    ],
  },
  memo: {
    badge: 'Unbilled DC / Advance View',
    partyDue: '−₹20,000',
    partyFormula: 'DC offset cleanly; ₹20,000 advance noted',
    gstPart: 'Hidden',
    memoPart: '−₹20,000',
    note: 'Pending unbilled deliveries and cash advances remain completely separated until you club them into a GST bill.',
    rows: [
      { ref: 'DC/26-27/0118', desc: 'Original Memo DC (offset on bill)', book: 'Memo', amt: 'Offset', tone: 'text-[#5C6470]' },
      { ref: 'RCP/26-27/0041', desc: 'Cash received in Galla', book: 'Memo', amt: '−₹20,000', tone: 'text-emerald-700' },
    ],
  },
};

export function InteractiveProductShowcase() {
  const [tab, setTab] = useState<ShowcaseTab>('whatsapp');
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [book, setBook] = useState<BookMode>('combined');
  const [roleView, setRoleView] = useState<'owner' | 'godown'>('owner');

  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  const bookInfo = BOOK_DATA[book];
  const isGodown = roleView === 'godown';

  return (
    <div
      id="product"
      className="mx-auto max-w-5xl scroll-mt-24 overflow-hidden rounded-3xl border border-[#E7E4DC] bg-white shadow-[0_24px_60px_-28px_rgba(17,24,39,0.18)]"
    >
      {/* Top Product Window Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E4DC] bg-[#F3F1EB]/70 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'whatsapp', label: '1. WhatsApp AI → DC', icon: MessageSquare },
              { id: 'khata', label: '2. Dual-Book & Galla', icon: Wallet },
              { id: 'privacy', label: '3. Godown Role Lock', icon: ShieldCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-[13px] ${
                  active
                    ? 'bg-[#111827] text-white shadow-sm'
                    : 'text-[#5C6470] hover:bg-white hover:text-[#111827]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#C85A32]' : ''}`} />
                {item.label}
              </button>
            );
          })}
        </div>
        <span className="hidden text-[11px] font-medium tracking-wide text-[#5C6470] sm:inline">
          Interactive preview · sample trade data
        </span>
      </div>

      {/* Panel Body */}
      <div className="p-5 sm:p-8">
        {tab === 'whatsapp' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#5C6470]">Try a real counter message:</span>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPresetId(p.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    presetId === p.id
                      ? 'bg-[#FBF1EC] text-[#C85A32] ring-1 ring-inset ring-[#F0D2C5]'
                      : 'bg-[#FAF9F6] text-[#5C6470] ring-1 ring-inset ring-[#E7E4DC] hover:text-[#111827]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Incoming WhatsApp Message */}
              <div className="flex flex-col justify-between rounded-2xl bg-[#FAF9F6] p-5 lg:col-span-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C6470]">
                    Incoming WhatsApp Order
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#111827]">{preset.sender}</p>
                  <div className="mt-4 rounded-2xl rounded-tl-sm bg-white p-4 text-sm leading-relaxed text-[#111827] ring-1 ring-[#E7E4DC]">
                    &ldquo;{preset.raw}&rdquo;
                  </div>
                </div>
                <div className="mt-5 flex items-center gap-2 text-xs font-medium text-[#5C6470]">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  Parsed in RAM · learns your shop slang permanently
                </div>
              </div>

              {/* Right: Locked 2-Copy DC Output */}
              <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F1EB] pb-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#111827]">{preset.docNo} · {preset.party}</p>
                    <p className="text-xs text-[#5C6470]">Ready to dispatch — A4 2-copy tear sheet</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <Check className="h-3 w-3" /> Shade Locked
                  </span>
                </div>

                <div className="divide-y divide-[#F3F1EB] py-1">
                  {preset.lines.map((l) => (
                    <div key={l.sku} className="flex items-center justify-between gap-3 py-3 text-xs sm:text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#111827]">{l.sku}</p>
                        <p className="text-[11px] text-[#5C6470]">
                          {l.batch} · {l.qty} × {l.rate}
                        </p>
                      </div>
                      <span className="tabular-nums shrink-0 font-bold text-[#111827]">{l.total}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E4DC] pt-3.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C85A32]">
                    <Lock className="h-3.5 w-3.5" />
                    {preset.commission}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-base font-extrabold text-[#111827]">{preset.total}</span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white">
                      <Printer className="h-3.5 w-3.5 text-[#C85A32]" />
                      Print 2-Copy DC
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'khata' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-[#F3F1EB] p-1">
                {(
                  [
                    ['combined', 'Combined (Owner)'],
                    ['gst', 'GST / Pakka (CA)'],
                    ['memo', 'Unbilled DC / Memo'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBook(k)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      book === k ? 'bg-white text-[#111827] shadow-sm' : 'text-[#5C6470] hover:text-[#111827]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="rounded-full bg-[#FBF1EC] px-3 py-1 text-[11px] font-semibold text-[#C85A32]">
                {bookInfo.badge}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 lg:col-span-7">
                <p className="text-xs font-medium text-[#5C6470]">Sharma Interiors · Net Receivable</p>
                <p className="tabular-nums mt-1 text-3xl font-extrabold tracking-tight text-[#111827]">
                  {bookInfo.partyDue}
                </p>
                <p className="mt-1 text-xs font-medium text-[#5C6470]">{bookInfo.partyFormula}</p>

                <div className="mt-5 divide-y divide-[#F3F1EB] border-t border-[#F3F1EB]">
                  {bookInfo.rows.map((r) => (
                    <div key={r.ref} className="flex items-center justify-between gap-3 py-3 text-xs sm:text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827]">{r.ref}</p>
                        <p className="text-[11px] text-[#5C6470]">{r.desc}</p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="rounded bg-[#FAF9F6] px-2 py-0.5 text-[10px] font-bold uppercase text-[#5C6470]">
                          {r.book}
                        </span>
                        <span className={`tabular-nums font-bold ${r.tone}`}>{r.amt}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 rounded-xl bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#5C6470]">
                  {bookInfo.note}
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-2xl bg-[#111827] p-5 text-white lg:col-span-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C85A32]">
                    Evening Cash Drawer (Galla)
                  </p>
                  <p className="mt-1 text-sm text-slate-300">Auto-balanced before you shut the shutter</p>

                  <div className="mt-5 space-y-2.5 text-sm">
                    <div className="flex justify-between text-slate-300">
                      <span>Opening Cash</span>
                      <span className="tabular-nums font-semibold text-white">₹12,000</span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>+ Cash Receipts Today</span>
                      <span className="tabular-nums font-semibold text-emerald-400">+₹48,500</span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>− Hamali, Tea &amp; Tempo</span>
                      <span className="tabular-nums font-semibold text-rose-300">−₹2,150</span>
                    </div>
                    <div className="flex justify-between border-t border-white/15 pt-3 text-base font-bold">
                      <span>Expected in Drawer</span>
                      <span className="tabular-nums text-white">₹58,350</span>
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-300">Variance after count</span>
                  <span className="font-bold text-emerald-400">₹0 · Matched</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'privacy' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#111827]">
                  Switch roles to see what leaves the server
                </p>
                <p className="text-xs text-[#5C6470]">
                  Stripped at API &amp; database level — not just hidden with CSS.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[#F3F1EB] p-1">
                <button
                  type="button"
                  onClick={() => setRoleView('owner')}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                    !isGodown ? 'bg-white text-[#111827] shadow-sm' : 'text-[#5C6470]'
                  }`}
                >
                  Owner View
                </button>
                <button
                  type="button"
                  onClick={() => setRoleView('godown')}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                    isGodown ? 'bg-[#C85A32] text-white shadow-sm' : 'text-[#5C6470]'
                  }`}
                >
                  Godown Boy Mode
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E7E4DC] bg-[#FAF9F6] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E4DC] pb-4">
                <div>
                  <p className="text-sm font-bold text-[#111827]">DC/26-27/0142 · Sharma Interiors</p>
                  <p className="text-xs text-[#5C6470]">Bay A · Rack 3 · Shade B4</p>
                </div>
                {!isGodown ? (
                  <div className="text-right">
                    <p className="tabular-nums text-lg font-extrabold text-[#111827]">₹36,600</p>
                    <p className="text-[11px] font-semibold text-[#C85A32]">
                      Margin 14.2% · Comm ₹1,480
                    </p>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#111827] ring-1 ring-[#E7E4DC]">
                    <Lock className="h-3 w-3 text-[#C85A32]" />
                    Zero ₹ values visible
                  </span>
                )}
              </div>

              <div className="mt-4 divide-y divide-[#E7E4DC] rounded-xl bg-white px-4">
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="font-semibold text-[#111827]">Kajaria 2×2 GVT Ivory (Shade B4)</span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="font-semibold text-[#111827]">20 Boxes</span>
                    {!isGodown && <span className="text-[#5C6470]">₹23,600</span>}
                  </div>
                </div>
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="font-semibold text-[#111827]">Fevicol Marine 20kg</span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="font-semibold text-[#111827]">4 Buckets</span>
                    {!isGodown && <span className="text-[#5C6470]">₹13,000</span>}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {isGodown ? (
                  <>
                    <div className="flex-1 rounded-xl bg-[#111827] py-3 text-center text-xs font-bold text-white flex items-center justify-center gap-2">
                      <Truck className="h-4 w-4 text-[#C85A32]" /> To Dispatch
                    </div>
                    <div className="flex-1 rounded-xl bg-white border border-[#E7E4DC] py-3 text-center text-xs font-bold text-[#111827] flex items-center justify-center gap-2">
                      <Boxes className="h-4 w-4 text-[#5C6470]" /> Stock &amp; Breakage
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#5C6470]">
                    Owner sees full 5-tab bar (`Inbox · New · Money · Stock · History`), margins, bank balances, and secret commissions.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
