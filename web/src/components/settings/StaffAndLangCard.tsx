'use client';

import { useCallback, useEffect, useState } from 'react';
import { Shield, Globe, UserPlus, X } from 'lucide-react';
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
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<StaffRow['role']>('godown');
  const [newPin, setNewPin] = useState('1234');
  const [saving, setSaving] = useState(false);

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

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/settings/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          phone_number: newPhone.trim(),
          role: newRole,
          pin: newPin.trim() || '1234',
        }),
      });
      showToast(`${newName.trim()} added as ${newRole}!`, 'success');
      setNewName('');
      setNewPhone('');
      setNewPin('1234');
      setAddOpen(false);
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add staff', 'error');
    } finally {
      setSaving(false);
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
            <Shield className="w-4 h-4 text-[#C85A32]" /> Staff &amp; CA Access
          </div>
          {me.role === 'owner' && (
            <button
              type="button"
              onClick={() => setAddOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C85A32]"
            >
              {addOpen ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
              {addOpen ? 'Cancel' : '+ Add Staff / Invite CA'}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500">
          <strong>Godown Boy Mode</strong> hides ALL prices, cash, banks, and commissions. <strong>CA Read-Only</strong> sees strictly GST / Pakka book.
        </p>

        {addOpen && (
          <form onSubmit={handleAddStaff} className="space-y-2.5 rounded-xl border border-[#F2D5C8] bg-[#FBF1EC] p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                required
                placeholder="Staff / CA Name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-lg border border-[#E7E4DC] bg-white px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="10-digit Mobile"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="rounded-lg border border-[#E7E4DC] bg-white px-3 py-2 text-xs"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StaffRow['role'])}
                className="rounded-lg border border-[#E7E4DC] bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="godown">Godown Boy (No ₹)</option>
                <option value="counter">Counter Staff</option>
                <option value="salesman">Salesman</option>
                <option value="ca_readonly">CA (GST Read-Only)</option>
                <option value="owner">Owner</option>
              </select>
              <input
                required
                minLength={4}
                placeholder="Initial PIN (min 4)"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="rounded-lg border border-[#E7E4DC] bg-white px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#C85A32] py-2 text-xs font-bold text-white hover:bg-[#B24D28] disabled:opacity-50"
            >
              {saving ? 'Adding…' : 'Create Staff Login'}
            </button>
          </form>
        )}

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
          Numbers and GST codes (GST, HSN, DC, UPI) always stay crisp in standard format.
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
