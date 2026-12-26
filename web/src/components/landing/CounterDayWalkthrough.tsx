'use client';

import { useState } from 'react';
import { Check, Lock, Printer } from 'lucide-react';

type ChapterId = 'morning' | 'afternoon' | 'evening' | 'night';
type BookMode = 'combined' | 'gst' | 'memo';

const CHAPTERS: Array<{ id: ChapterId; time: string; title: string; summary: string }> = [
  {
    id: 'morning',
    time: '10:30 AM',
    title: 'The tempo rush',
    summary:
      'A carpenter forwards a Hinglish message from the site. One tap locks the exact shade, prepares a 2-copy A4 challan, and waits until you click Print.',
  },
  {
    id: 'afternoon',
    time: '2:15 PM',
    title: 'The private rate',
    summary:
      'Architects expect 8% on laminates, 3% on plywood, and zero mention of it on the client bill. Set it once per category, brand, or SKU — kept off every PDF.',
  },
  {
    id: 'evening',
    time: '6:00 PM',
    title: 'Pakka meets kaccha',
    summary:
      'Five unbilled DCs from the week become one GST invoice. The memo side offsets automatically so your party due is never counted twice.',
  },
  {
    id: 'night',
    time: '8:45 PM',
    title: 'Closing the galla',
    summary:
      'Match counted notes against cash receipts, hamali payouts, and salesman handovers. Lock the godown boy’s phone to zero rupee figures before locking the shutter.',
  },
];

const WA_PRESETS = [
  {
    id: 'tiles',
    label: 'Tiles',
    sender: 'Ar. Rohit Deshmukh · Sharma Site',
    raw: '20 box kajaria 2x2 ivory shade B4 + 4 balti fevicol for Sharma site',
    docNo: 'DC/26-27/0142',
    party: 'Sharma Interiors',
    lines: [
      { item: 'Kajaria 2×2 GVT Ivory', meta: 'Shade B4 · Locked · Rack 3', qty: '20 Box' },
      { item: 'Fevicol Marine 20kg', meta: 'Standard Lot · Bay B', qty: '4 Bucket' },
    ],
    total: '₹36,600',
    comm: '₹1,480 hidden comm.',
  },
  {
    id: 'ply',
    label: 'Plywood',
    sender: 'Patel Builders LLP · Baner Tower',
    raw: '18mm marine ply 25 sheet + 2 roll teak edge band — Patel site',
    docNo: 'DC/26-27/0143',
    party: 'Patel Builders LLP',
    lines: [
      { item: 'CenturyPly 18mm Marine', meta: 'Batch M-19 · Locked', qty: '25 Sheet' },
      { item: 'REHAU PVC Edge Band 22mm', meta: 'Teak Finish', qty: '2 Roll' },
    ],
    total: '₹42,700',
    comm: '₹920 hidden comm.',
  },
  {
    id: 'cpvc',
    label: 'CPVC Pipes',
    sender: 'Mehta Ceramics & Plumbing',
    raw: '40 length ashirvad 1 inch cpvc + 6 tin solvent',
    docNo: 'DC/26-27/0144',
    party: 'Mehta Ceramics',
    lines: [
      { item: 'Ashirvad CPVC SDR-11 1"', meta: '3m Length · Rack P2', qty: '40 Length' },
      { item: 'CPVC Solvent Cement 250ml', meta: 'Lot S-08', qty: '6 Tin' },
    ],
    total: '₹18,140',
    comm: 'No referrer on this buyer',
  },
];

const BOOK_VIEW: Record<
  BookMode,
  {
    label: string;
    due: string;
    explain: string;
    lines: Array<{ ref: string; note: string; tag: string; amt: string; cls: string }>;
  }
> = {
  combined: {
    label: 'Owner Combined Khata',
    due: '₹39,000',
    explain: '₹59,000 GST bill minus ₹20,000 cash received on memo. Zero double-counting.',
    lines: [
      { ref: 'DC/26-27/0118', note: 'Original ₹50k memo DC (converted out)', tag: 'Memo', amt: '₹0 net', cls: 'text-[#5C6470]' },
      { ref: 'RCP/26-27/0041', note: 'Cash advance in galla', tag: 'Memo', amt: '−₹20,000', cls: 'text-emerald-700' },
      { ref: 'INV/26-27/0042', note: 'Clubbed GST invoice @ 18%', tag: 'GST', amt: '+₹59,000', cls: 'text-[#111827]' },
    ],
  },
  gst: {
    label: 'CA / Tally XML v2 View',
    due: '₹59,000',
    explain: 'Only pakka GST vouchers leave this view. Your memo entries never enter Tally.',
    lines: [
      { ref: 'INV/26-27/0042', note: 'CGST + SGST included · zero-sum verified', tag: 'GST', amt: '+₹59,000', cls: 'text-[#111827]' },
    ],
  },
  memo: {
    label: 'Unbilled DC / Advance',
    due: '₹20,000 Advance (Cr)',
    explain: 'DC offset cleanly after billing; ₹20,000 advance sits clearly on record.',
    lines: [
      { ref: 'DC/26-27/0118', note: 'Moved into GST invoice #0042', tag: 'Offset', amt: 'Settled', cls: 'text-[#5C6470]' },
      { ref: 'RCP/26-27/0041', note: 'Cash received in drawer', tag: 'Memo', amt: '₹20,000 Cr', cls: 'text-emerald-700' },
    ],
  },
};

export function CounterDayWalkthrough() {
  const [active, setActive] = useState<ChapterId>('morning');
  const [presetId, setPresetId] = useState(WA_PRESETS[0].id);
  const [book, setBook] = useState<BookMode>('combined');
  const [godownMode, setGodownMode] = useState(false);

  const preset = WA_PRESETS.find((p) => p.id === presetId) || WA_PRESETS[0];
  const bk = BOOK_VIEW[book];

  return (
    <section id="day" className="scroll-mt-20 border-t border-[#E7E4DC] bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-xl">
          <p className="font-ledger text-[11px] font-medium uppercase tracking-[0.2em] text-[#C85A32]">
            A day at a real counter
          </p>
          <h2 className="font-editorial mt-3 text-4xl leading-[1.06] tracking-[-0.02em] text-[#111827] sm:text-5xl">
            Four moments every distributor already knows by heart.
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Clickable Timeline Spine */}
          <div className="divide-y divide-[#E7E4DC] border-y border-[#E7E4DC] lg:col-span-5">
            {CHAPTERS.map((ch) => {
              const isSelected = active === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActive(ch.id)}
                  className={`group flex w-full gap-4 py-5 text-left transition ${
                    isSelected ? 'opacity-100' : 'opacity-55 hover:opacity-85'
                  }`}
                >
                  <span
                    className={`font-ledger mt-1 shrink-0 text-xs font-semibold ${
                      isSelected ? 'text-[#C85A32]' : 'text-[#5C6470]'
                    }`}
                  >
                    {ch.time}
                  </span>
                  <div>
                    <h3 className="text-lg font-bold tracking-tight text-[#111827]">{ch.title}</h3>
                    {isSelected && (
                      <p className="mt-1.5 text-sm leading-relaxed text-[#5C6470]">{ch.summary}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Live Interactive Artifact */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#DEDAD0] bg-[#FAF9F6] p-5 sm:p-7 lg:min-h-[420px] flex flex-col justify-between">
              {active === 'morning' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-ledger text-[11px] uppercase tracking-[0.14em] text-[#5C6470]">
                      Try a real message
                    </span>
                    <div className="flex gap-1.5">
                      {WA_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPresetId(p.id)}
                          className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                            presetId === p.id
                              ? 'bg-[#111827] text-white'
                              : 'bg-white text-[#5C6470] ring-1 ring-[#E7E4DC] hover:text-[#111827]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl rounded-tl-sm border border-[#E7E4DC] bg-white px-4 py-3.5">
                    <p className="font-ledger text-[10px] uppercase tracking-wider text-[#5C6470]">
                      WhatsApp · {preset.sender}
                    </p>
                    <p className="mt-1 text-sm font-medium text-[#111827]">
                      &ldquo;{preset.raw}&rdquo;
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#DEDAD0] bg-white p-4">
                    <div className="flex items-center justify-between gap-2 border-b border-[#F0EDE6] pb-3">
                      <div>
                        <p className="font-ledger text-xs font-semibold text-[#111827]">{preset.docNo}</p>
                        <p className="text-xs text-[#5C6470]">{preset.party} · A4 2-copy sheet ready</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-emerald-700">
                        <Check className="h-3.5 w-3.5" /> {preset.id === 'tiles' ? 'Shade locked' : 'Batch / Stock locked'}
                      </span>
                    </div>

                    <div className="divide-y divide-[#F0EDE6] py-1">
                      {preset.lines.map((l) => (
                        <div key={l.item} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111827]">{l.item}</p>
                            <p className="text-[11px] text-[#5C6470]">{l.meta}</p>
                          </div>
                          <span className="font-ledger shrink-0 whitespace-nowrap text-xs font-semibold text-[#111827]">{l.qty}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E4DC] pt-3">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C85A32]">
                        <Lock className="h-3 w-3" /> {preset.comm}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-ledger text-sm font-semibold text-[#111827]">{preset.total}</span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3F1EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#111827]">
                          <Printer className="h-3 w-3 text-[#C85A32]" /> Ready for A4 print
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {active === 'afternoon' && (
                <div className="space-y-4">
                  <div className="flex items-start justify-between border-b border-[#DEDAD0] pb-4">
                    <div>
                      <p className="font-ledger text-[10px] uppercase tracking-[0.16em] text-[#5C6470]">
                        Party 360° Card · Architect
                      </p>
                      <h4 className="font-editorial mt-1 text-3xl text-[#111827]">Ar. Rohit Deshmukh</h4>
                      <p className="text-xs text-[#5C6470]">3 active sites · referred 4 builders this year</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FBF1EC] px-2.5 py-1 text-[11px] font-semibold text-[#C85A32]">
                      <Lock className="h-3 w-3" /> Owner eyes only
                    </span>
                  </div>

                  <div className="divide-y divide-[#E7E4DC] rounded-xl border border-[#DEDAD0] bg-white px-4">
                    <div className="flex items-center justify-between py-3 text-sm">
                      <span className="text-[#111827]">Brand · Merino Laminates</span>
                      <span className="font-ledger text-xs font-semibold text-[#111827]">12% disc · 8% comm.</span>
                    </div>
                    <div className="flex items-center justify-between py-3 text-sm">
                      <span className="text-[#111827]">Category · Plywood &amp; HDHMR</span>
                      <span className="font-ledger text-xs font-semibold text-[#111827]">6% disc · 3% comm.</span>
                    </div>
                    <div className="flex items-center justify-between py-3 text-sm">
                      <span className="text-[#111827]">SKU · Fevicol Marine 20kg</span>
                      <span className="font-ledger text-xs font-semibold text-[#111827]">₹150 / bucket flat</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#DEDAD0] bg-white px-4 py-3 text-xs text-[#5C6470]">
                    <span className="font-semibold text-[#111827]">Voice memo · 2 days ago:</span>{' '}
                    &ldquo;Call before Saturday for Baner Tower B laminate shade confirmation.&rdquo;
                  </div>
                </div>
              )}

              {active === 'evening' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg border border-[#E7E4DC] bg-white p-1">
                      {(
                        [
                          ['combined', 'Combined'],
                          ['gst', 'GST / Pakka'],
                          ['memo', 'Memo / DC'],
                        ] as const
                      ).map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setBook(k)}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                            book === k ? 'bg-[#111827] text-white' : 'text-[#5C6470] hover:text-[#111827]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="font-ledger text-[11px] font-medium text-[#C85A32]">{bk.label}</span>
                  </div>

                  <div className="rounded-xl border border-[#DEDAD0] bg-white p-5">
                    <p className="text-xs text-[#5C6470]">Sharma Interiors · Net balance</p>
                    <p className="font-ledger mt-1 text-4xl font-semibold tracking-tight text-[#111827]">
                      {bk.due}
                    </p>
                    <p className="mt-1.5 text-xs text-[#5C6470]">{bk.explain}</p>

                    <div className="mt-4 divide-y divide-[#F0EDE6] border-t border-[#F0EDE6]">
                      {bk.lines.map((r) => (
                        <div key={r.ref} className="flex items-center justify-between gap-3 py-2.5 text-xs sm:text-sm">
                          <div className="min-w-0">
                            <p className="font-ledger text-xs font-semibold text-[#111827]">{r.ref}</p>
                            <p className="text-[11px] text-[#5C6470]">{r.note}</p>
                          </div>
                          <span className={`font-ledger shrink-0 text-xs font-semibold ${r.cls}`}>{r.amt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {active === 'night' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-ledger text-[11px] uppercase tracking-[0.14em] text-[#5C6470]">
                      {godownMode ? 'Godown Dispatch View · Live Role Preview' : 'Evening Drawer · Live Role Preview'}
                    </span>
                    <div className="inline-flex rounded-lg border border-[#E7E4DC] bg-white p-1">
                      <button
                        type="button"
                        onClick={() => setGodownMode(false)}
                        className={`rounded-md px-3 py-1 text-xs font-semibold ${
                          !godownMode ? 'bg-[#111827] text-white' : 'text-[#5C6470]'
                        }`}
                      >
                        Owner
                      </button>
                      <button
                        type="button"
                        onClick={() => setGodownMode(true)}
                        className={`rounded-md px-3 py-1 text-xs font-semibold ${
                          godownMode ? 'bg-[#C85A32] text-white' : 'text-[#5C6470]'
                        }`}
                      >
                        Godown Boy
                      </button>
                    </div>
                  </div>

                  {!godownMode ? (
                    <div className="rounded-xl bg-[#111827] p-5 text-white">
                      <div className="flex items-baseline justify-between border-b border-white/15 pb-3">
                        <span className="text-xs uppercase tracking-wider text-slate-400">Cash Counter (Galla)</span>
                        <span className="font-ledger text-xs text-emerald-400">Variance ₹0</span>
                      </div>
                      <div className="mt-4 space-y-2 text-sm">
                        <div className="flex justify-between text-slate-300">
                          <span>Opening cash</span>
                          <span className="font-ledger text-white">₹12,000</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>+ Cash collected</span>
                          <span className="font-ledger text-emerald-400">+₹48,500</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>− Hamali, tea &amp; tempo</span>
                          <span className="font-ledger text-rose-300">−₹2,150</span>
                        </div>
                        <div className="flex justify-between border-t border-white/15 pt-3 font-bold">
                          <span>Counted closing cash</span>
                          <span className="font-ledger text-lg text-white">₹58,350</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-xl border border-[#DEDAD0] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#111827]">Godown Dispatch Queue</p>
                        <span className="inline-flex items-center gap-1 font-ledger text-[11px] font-semibold text-[#C85A32]">
                          <Lock className="h-3 w-3" /> Zero prices or margins visible
                        </span>
                      </div>
                      <div className="divide-y divide-[#F0EDE6] text-sm">
                        <div className="flex justify-between gap-3 py-2.5">
                          <span className="font-medium text-[#111827]">DC/26-27/0142 · Kajaria 2×2 B4</span>
                          <span className="font-ledger shrink-0 whitespace-nowrap font-semibold text-[#111827]">20 Box</span>
                        </div>
                        <div className="flex justify-between gap-3 py-2.5">
                          <span className="font-medium text-[#111827]">DC/26-27/0143 · 18mm Marine Ply</span>
                          <span className="font-ledger shrink-0 whitespace-nowrap font-semibold text-[#111827]">25 Sheet</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold">
                        <span className="rounded-full bg-[#FBF1EC] px-3 py-1 text-[#C85A32]">
                          Locked to 2 tabs: Orders &amp; Stock
                        </span>
                        <span className="rounded-full bg-[#F3F1EB] px-3 py-1 text-[#5C6470]">
                          Cash, banks &amp; commissions hidden
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
