'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, User, Save, FileText, ArrowRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { GstinLookupResponse } from '@/lib/types';

export default function ProfileSettingsPage() {
  const { staff, client, refreshProfile } = useStaff();
  const { showToast } = useToast();

  const tpl = (client.template_settings || {}) as Record<string, unknown>;

  const [staffName, setStaffName] = useState(staff.name || '');
  const [staffPhone, setStaffPhone] = useState(staff.phone_number || '');
  const [businessName, setBusinessName] = useState(client.business_name || '');
  const [gstin, setGstin] = useState(client.gstin || '');
  const [city, setCity] = useState(client.city || 'Nagpur');
  const [stateName, setStateName] = useState(client.state || 'Maharashtra');
  const [shopPhone, setShopPhone] = useState(String(tpl.shop_phone || ''));
  const [shopAddress, setShopAddress] = useState(String(tpl.shop_address || ''));
  const [bankDetails, setBankDetails] = useState(String(tpl.bank_details || ''));
  const [saving, setSaving] = useState(false);
  const [fetchingGst, setFetchingGst] = useState(false);
  const [gstMeta, setGstMeta] = useState<{ status: string; tone: 'green' | 'amber' | 'red'; detail?: string } | null>(null);

  useEffect(() => {
    const t = (client.template_settings || {}) as Record<string, unknown>;
    setStaffName(staff.name || '');
    setStaffPhone(staff.phone_number || '');
    setBusinessName(client.business_name || '');
    setGstin(client.gstin || '');
    setCity(client.city || 'Nagpur');
    setStateName(client.state || 'Maharashtra');
    setShopPhone(String(t.shop_phone || ''));
    setShopAddress(String(t.shop_address || ''));
    setBankDetails(String(t.bank_details || ''));
  }, [staff, client]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !staffName.trim()) {
      showToast('Business name and your name are required', 'warning');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/settings/profile', {
        method: 'PUT',
        body: JSON.stringify({
          staff_name: staffName.trim(),
          staff_phone: staffPhone.trim(),
          business_name: businessName.trim(),
          gstin: gstin.trim() ? gstin.trim().toUpperCase() : null,
          city: city.trim(),
          state: stateName.trim(),
          shop_phone: shopPhone.trim(),
          shop_address: shopAddress.trim(),
          bank_details: bankDetails.trim(),
        }),
      });
      await refreshProfile();
      showToast('Profile & business details saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFetchGst = async () => {
    const clean = gstin.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length !== 15) {
      showToast('Enter full 15-character GSTIN first', 'warning');
      return;
    }
    setFetchingGst(true);
    setGstMeta(null);
    try {
      const res = await apiFetch<GstinLookupResponse>(`/gst/lookup/${encodeURIComponent(clean)}`);
      setGstin(res.gstin);
      if (res.trade_name || res.legal_name) setBusinessName(res.trade_name || res.legal_name || businessName);
      if (res.address) setShopAddress(res.address);
      if (res.city) setCity(res.city);
      if (res.state) setStateName(res.state);
      const isCancelled = (res.status || '').toLowerCase().includes('cancel');
      setGstMeta({
        status: res.status || 'Verified',
        tone: isCancelled || !res.checksum_valid ? 'red' : res.source === 'checksum_only' ? 'amber' : 'green',
        detail: [res.state, res.entity_type].filter(Boolean).join(' · '),
      });
      showToast(
        res.trade_name || res.legal_name
          ? `Fetched GST details for ${res.trade_name || res.legal_name}`
          : res.checksum_valid
            ? `Valid GSTIN (${res.state || 'India'})`
            : 'Warning: GSTIN checksum digit looks invalid',
        !res.checksum_valid || isCancelled ? 'warning' : 'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not check GSTIN', 'error');
    } finally {
      setFetchingGst(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        {/* Personal Profile Card */}
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <User className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Your Personal Profile</h2>
                <p className="text-xs text-slate-500">Account name &amp; linked WhatsApp number</p>
              </div>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-600">
              {staff.role}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Your Name *</label>
              <input
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="e.g. Vedant Patel"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                WhatsApp / Mobile Number *
              </label>
              <input
                required
                type="tel"
                inputMode="tel"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="9198XXXXXXXX"
                className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Messages sent from this WhatsApp number automatically appear in your Inbox.
              </p>
            </div>
          </div>
        </section>

        {/* Business Details Card */}
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Business Details</h2>
              <p className="text-xs text-slate-500">
                Printed automatically on your A5 Delivery Challans &amp; GST Bills
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Business / Shop Name *
              </label>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Plyworld Trading"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Shop Phone (Printed on DC / Bill)
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                placeholder="e.g. 98220 XXXXX"
                className="tabular-nums w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Shop / Godown Address</label>
            <input
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              placeholder="e.g. Near Lakadganj Police Station, Nagpur"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Nagpur"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">State</label>
              <input
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="Maharashtra"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">GSTIN (Optional)</label>
              <div className="flex gap-1.5">
                <input
                  value={gstin}
                  onChange={(e) => {
                    setGstin(e.target.value.toUpperCase());
                    setGstMeta(null);
                  }}
                  maxLength={15}
                  placeholder="27AAAAA0000A1Z5"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm uppercase text-slate-900 focus:border-[#C85A32] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={fetchingGst || gstin.trim().length < 15}
                  onClick={() => void handleFetchGst()}
                  className="shrink-0 rounded-xl bg-[#111827] px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
                >
                  {fetchingGst ? '...' : 'Fetch'}
                </button>
              </div>
              {gstMeta && (
                <p
                  className={`mt-1 text-[11px] font-semibold ${
                    gstMeta.tone === 'green'
                      ? 'text-[#0D7A52]'
                      : gstMeta.tone === 'red'
                        ? 'text-[#B91C1C]'
                        : 'text-[#B45309]'
                  }`}
                >
                  {gstMeta.status}
                  {gstMeta.detail ? ` · ${gstMeta.detail}` : ''}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Bank / UPI Details (Optional — shown on GST Bills)
            </label>
            <textarea
              rows={2}
              value={bankDetails}
              onChange={(e) => setBankDetails(e.target.value)}
              placeholder="e.g. HDFC Bank • A/C 502000... • IFSC HDFC0000123 • UPI: shop@hdfcbank"
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/settings"
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-indigo-600"
          >
            <FileText className="h-3.5 w-3.5" />
            Customize A5 DC Logo, Stamp &amp; Pricing Mode
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Profile & Business'}
          </button>
        </div>
      </form>
    </div>
  );
}
