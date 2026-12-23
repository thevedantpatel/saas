'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';

export default function ReturnsPage() {
  const [condition, setCondition] = useState<'good' | 'damaged'>('good');
  const [note, setNote] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Returns</h2>
        <p className="text-xs text-slate-500">
          Log returned quantities as Good Stock or Damaged via atomic stock RPC.
        </p>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
          <RotateCcw className="h-4 w-4 text-slate-500" />
          <span>Return Condition</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setCondition('good')}
            className={`rounded-lg border py-2 text-xs font-medium ${
              condition === 'good'
                ? 'border-emerald-700 bg-emerald-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Good Stock (+available)
          </button>
          <button
            type="button"
            onClick={() => setCondition('damaged')}
            className={`rounded-lg border py-2 text-xs font-medium ${
              condition === 'damaged'
                ? 'border-rose-700 bg-rose-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Damaged (+damaged)
          </button>
        </div>

        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder='Return note (e.g. "Damaged in tempo", "Wrong shade")'
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />

        <button
          type="button"
          disabled={!note.trim()}
          className="w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          Process Return
        </button>
      </div>
    </div>
  );
}
