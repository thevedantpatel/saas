'use client';

import { useCallback, useEffect, useState } from 'react';
import { Shield, Globe } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { SupportedLang, useI18n } from '@/lib/i18n';

interface StaffRow {
  id: string;
  name: string;
  phone_number: string;
  role: 'owner' | 'counter' | 'godown' | 'salesman' | 'ca_readonly';
  is_active: boolean;
}

const LANG_OPTIONS: Array<{ code: SupportedLang; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'mr', label: 'मराठी (Marathi)' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)' },
];

export function StaffAndLangCard() {
  const { staff: me } = useStaff();
  const { showToast } = useToast();
  const { lang, setLang } = useI18n();
  const [rows, setRows] = useState<StaffRow[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ ok: boolean; staff: StaffRow[] }>('/settings/staff');
      setRows(res.staff || []);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRoleChange = async (id: string, role: StaffRow['role']) => {
    try {
      await apiFetch(`/settings/staff/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      showToast('Role updated — active immediately', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Role update failed', 'error');
    }
  };

  const handleLangChange = async (next: SupportedLang) => {
    setLang(next);
    try {
      await apiFetch('/settings/lang', {
        method: 'PATCH',
        body: JSON.stringify({ preferred_lang: next }),
      });
      showToast('Language updated', 'success');
    } catch {
      // localStorage already updated
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
          <Shield className="w-4 h-4 text-[#C85A32]" /> Staff Role Lock
        </div>
        <p className="text-xs text-slate-500">
          <strong>Godown Boy Mode</strong> hides ALL prices, cash, banks, and commissions. <strong>CA Read-Only</strong> sees strictly GST / Pakka book.
        </p>
        <div className="divide-y divide-[#F0EDE6]">
          {rows.map((s) => (
            <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111827] truncate">{s.name}</div>
                <div className="text-xs text-slate-500">{s.phone_number}</div>
              </div>
              <select
                disabled={me.role !== 'owner' || s.id === me.id}
                value={s.role}
                onChange={(e) => void handleRoleChange(s.id, e.target.value as StaffRow['role'])}
                className="rounded-lg border border-[#E7E4DC] px-2.5 py-1.5 text-xs font-semibold bg-[#FAF9F6] disabled:opacity-60"
              >
                <option value="owner">Owner</option>
                <option value="counter">Counter Staff</option>
                <option value="godown">Godown Boy (No ₹)</option>
                <option value="salesman">Salesman</option>
                <option value="ca_readonly">CA (GST Read-Only)</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-[#E7E4DC] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
          <Globe className="w-4 h-4 text-[#C85A32]" /> App Language (Regional)
        </div>
        <p className="text-xs text-slate-500">
          Numbers and GST codes (`GST`, `HSN`, `DC`, `UPI`) always stay crisp in standard format.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => void handleLangChange(opt.code)}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                lang === opt.code
                  ? 'border-[#C85A32] bg-[#FBF1EC] text-[#C85A32]'
                  : 'border-[#E7E4DC] bg-white text-slate-700 hover:bg-[#FAF9F6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
