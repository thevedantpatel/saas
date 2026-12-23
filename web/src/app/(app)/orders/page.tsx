'use client';

import { useState } from 'react';
import { MessageSquare, FileText, Share2, ShieldAlert } from 'lucide-react';
import { QuickPartyDrawer } from '@/components/QuickPartyDrawer';

export default function OrdersPage() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedParty, setSelectedParty] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            WhatsApp Draft Queue
          </h2>
          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            Party Mandatory
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquare className="h-4 w-4 text-emerald-600" />
              <span>Sample Forwarded Draft</span>
            </div>
            <span className="text-[11px] text-slate-400">2m ago</span>
          </div>
          <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
            &ldquo;20 sh century 18mm sainik, 10 box kajaria statuario shade A2&rdquo;
          </p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {selectedParty ? `Party: ${selectedParty}` : 'Pick / Create Party'}
            </button>
            <button
              type="button"
              disabled={!selectedParty}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              Approve &amp; Deduct
            </button>
          </div>

          {!selectedParty && (
            <p className="mt-2 flex items-center gap-1 text-[11px] text-amber-700">
              <ShieldAlert className="h-3.5 w-3.5" />
              Approval stays disabled until a party is selected.
            </p>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Completed Challans &amp; Invoices
        </h2>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-500" />
              <div>
                <p className="text-sm font-medium text-slate-900">No documents approved yet</p>
                <p className="text-xs text-slate-500">
                  Connect Supabase &amp; approve your first order to generate a PDF.
                </p>
              </div>
            </div>
            <Share2 className="h-4 w-4 text-slate-300" />
          </div>
        </div>
      </section>

      <QuickPartyDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={(party) => setSelectedParty(party.name)}
      />
    </div>
  );
}
