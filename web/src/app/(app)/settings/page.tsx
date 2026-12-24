'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Upload, Save, FileCheck2, ShieldCheck, Palette, Hash } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStaff } from '@/components/AuthGate';
import { useToast } from '@/components/ui/ToastContext';
import { formatINR } from '@/lib/format';

interface TemplateSettingsState {
  shop_address: string;
  shop_phone: string;
  bank_details: string;
  dc_title: string;
  dc_godown_location: string;
  dc_receiver_declaration: string;
  dc_terms: string;
  invoice_terms: string;
  pricing_enabled: boolean;
  show_prices_on_dc: boolean;
  show_mrp_on_dc: boolean;
  show_discount_on_dc: boolean;
  show_hsn: boolean;
  show_shade: boolean;
  auto_print_on_approve: boolean;
  accent_color: string;
  dc_prefix: string;
  inv_prefix: string;
  ret_prefix: string;
}

const ACCENT_PRESETS = [
  { label: 'Indigo', hex: '#4F46E5' },
  { label: 'Midnight', hex: '#0B1221' },
  { label: 'Emerald', hex: '#059669' },
  { label: 'Royal Blue', hex: '#2563EB' },
];

function getCurrentFyLabel(): string {
  const now = new Date();
  const y = now.getFullYear() % 100;
  const start = now.getMonth() >= 3 ? y : y - 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(start)}-${pad((start + 1) % 100)}`;
}

export default function SettingsTemplatePage() {
  const { client, refreshProfile, toggleEinvoiceRequired, togglePricingEnabled } = useStaff();
  const { showToast } = useToast();

  const [businessName, setBusinessName] = useState(client.business_name);
  const [gstin, setGstin] = useState(client.gstin || '');
  const [settings, setSettings] = useState<TemplateSettingsState>({
    shop_address: '',
    shop_phone: '',
    bank_details: '',
    dc_title: 'DELIVERY CHALLAN (OUT)',
    dc_godown_location: 'GODOWN (A)',
    dc_receiver_declaration: 'We have received the above mentioned goods in good order and condition.',
    dc_terms: '',
    invoice_terms: 'E. & O.E.',
    pricing_enabled: true,
    show_prices_on_dc: false,
    show_mrp_on_dc: false,
    show_discount_on_dc: false,
    show_hsn: true,
    show_shade: true,
    auto_print_on_approve: true,
    accent_color: '#4F46E5',
    dc_prefix: 'DC',
    inv_prefix: 'INV',
    ret_prefix: 'RET',
  });
  const [nextDcNumber, setNextDcNumber] = useState(1);
  const [nextInvNumber, setNextInvNumber] = useState(1);
  const [nextRetNumber, setNextRetNumber] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<'challan' | 'invoice'>('challan');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'logo' | 'signature' | null>(null);

  const fy = useMemo(() => getCurrentFyLabel(), []);

  const loadTemplate = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        business_name?: string;
        gstin?: string | null;
        settings: TemplateSettingsState;
        numbering?: {
          next_dc_number: number;
          next_inv_number: number;
          next_ret_number: number;
        };
        logo_url: string | null;
        signature_url: string | null;
      }>('/settings/template');
      if (res.business_name) setBusinessName(res.business_name);
      if (res.gstin !== undefined) setGstin(res.gstin || '');
      if (res.settings) setSettings((prev) => ({ ...prev, ...res.settings }));
      if (res.numbering) {
        setNextDcNumber(res.numbering.next_dc_number);
        setNextInvNumber(res.numbering.next_inv_number);
        setNextRetNumber(res.numbering.next_ret_number);
      }
      setLogoUrl(res.logo_url);
      setSignatureUrl(res.signature_url);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load saved template settings');
    }
  }, []);

  useEffect(() => {
    loadTemplate();
  }, [loadTemplate]);

  const handleUploadAsset = async (kind: 'logo' | 'signature', file: File | null) => {
    if (!file) return;
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ ok: boolean; url: string | null }>(
        `/settings/upload-asset?kind=${kind}`,
        { method: 'POST', body: fd }
      );
      if (kind === 'logo') setLogoUrl(res.url);
      else setSignatureUrl(res.url);
      showToast(`${kind === 'logo' ? 'Company logo' : 'Signature / stamp'} uploaded!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/settings/template', {
        method: 'PUT',
        body: JSON.stringify({
          business_name: businessName,
          gstin: gstin || null,
          ...settings,
          next_dc_number: Math.max(1, Number(nextDcNumber) || 1),
          next_inv_number: Math.max(1, Number(nextInvNumber) || 1),
          next_ret_number: Math.max(1, Number(nextRetNumber) || 1),
        }),
      });
      await refreshProfile();
      showToast('Template & Document Series saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const cleanPrefix = (p: string, fallback: string) =>
    p.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 5) || fallback;

  const previewDcNumber = `${cleanPrefix(settings.dc_prefix, 'DC')}/${fy}/${String(
    Math.max(1, nextDcNumber)
  ).padStart(4, '0')}`;
  const previewInvNumber = `${cleanPrefix(settings.inv_prefix, 'INV')}/${fy}/${String(
    Math.max(1, nextInvNumber)
  ).padStart(4, '0')}`;
  const previewRetNumber = `${cleanPrefix(settings.ret_prefix, 'RET')}/${fy}/${String(
    Math.max(1, nextRetNumber)
  ).padStart(4, '0')}`;

  const effectivePreviewType = settings.pricing_enabled ? previewType : 'challan';
  const showPricesInPreview =
    settings.pricing_enabled &&
    (effectivePreviewType === 'invoice' || settings.show_prices_on_dc);
  const showMrp =
    showPricesInPreview && (effectivePreviewType === 'invoice' || settings.show_mrp_on_dc);
  const showDisc =
    showPricesInPreview && (effectivePreviewType === 'invoice' || settings.show_discount_on_dc);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Template & Series Editor */}
      <form onSubmit={handleSave} className="space-y-4 lg:col-span-7">
        {/* Pricing & Challan Mode */}
        <section className="space-y-3 rounded-3xl border border-indigo-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Inventory Pricing &amp; Challan Mode
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Don&apos;t want to maintain prices in inventory (e.g. billing is handled in Tally)?
              Turn off pricing to run in clean Stock &amp; Quantity-Only Challan mode.
            </p>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-indigo-300">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Enable Inventory Pricing &amp; GST Billing
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                {settings.pricing_enabled
                  ? 'ON — MRP, party discounts, rates & GST invoices are active.'
                  : 'OFF — Stock & A5 Delivery Challan-only mode. Existing prices stay safely stored.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.pricing_enabled}
              onClick={async () => {
                const next = !settings.pricing_enabled;
                setSettings((prev) => ({ ...prev, pricing_enabled: next }));
                if (!next) setPreviewType('challan');
                await togglePricingEnabled();
              }}
              className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
                settings.pricing_enabled ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  settings.pricing_enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-indigo-300">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Turnover &gt; ₹5 Crore (B2B e-Invoice Guard)
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                {client.einvoice_required
                  ? 'ON — Automatically locks GST-registered B2B orders to Delivery Challan Only (prevents non-IRN invoice fines).'
                  : 'OFF — Both A5 Delivery Challans and GST Tax Invoices are enabled (<₹5 Cr turnover).'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={client.einvoice_required}
              onClick={toggleEinvoiceRequired}
              className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
                client.einvoice_required ? 'bg-amber-500' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  client.einvoice_required ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {settings.pricing_enabled && (
            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-indigo-300">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Show Rates &amp; Totals on A5 Delivery Challan PDF
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  Keep OFF for classic quantity-only A5 godown challans (zero prices shown to
                  drivers or site supervisors).
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.show_prices_on_dc}
                onChange={(e) =>
                  setSettings({ ...settings, show_prices_on_dc: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-indigo-600"
              />
            </label>
          )}

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-indigo-300">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Auto-Print DC / GST Bill Immediately on Order Approval
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Automatically opens your printer dialog the instant an order is approved so godown
                slips print in 1 click.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.auto_print_on_approve}
              onChange={(e) =>
                setSettings({ ...settings, auto_print_on_approve: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-indigo-600"
            />
          </label>
        </section>

        {/* Document Numbering & Tally Series Continuity */}
        <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Hash className="h-4 w-4 text-indigo-600" />
                1. Document Series &amp; Tally Continuity
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Already billed up to #300 in Tally? Set Next GST Bill # to <strong>301</strong> —
                or use a separate prefix (e.g. <code>APP</code>) to avoid Tally collisions.
              </p>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              settings.pricing_enabled ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            {/* DC Series */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Delivery Challan
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400">Prefix</label>
                  <input
                    maxLength={5}
                    value={settings.dc_prefix}
                    onChange={(e) =>
                      setSettings({ ...settings, dc_prefix: e.target.value.toUpperCase() })
                    }
                    className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400">Next #</label>
                  <input
                    type="number"
                    min={1}
                    value={nextDcNumber}
                    onChange={(e) => setNextDcNumber(Math.max(1, Number(e.target.value) || 1))}
                    className="tabular-nums mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold"
                  />
                </div>
              </div>
              <p className="tabular-nums mt-2 text-[11px] font-semibold text-indigo-700">
                Next: {previewDcNumber}
              </p>
            </div>

            {/* GST Invoice Series */}
            {settings.pricing_enabled && (
              <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                  GST Bill / Invoice
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500">Prefix</label>
                    <input
                      maxLength={5}
                      value={settings.inv_prefix}
                      onChange={(e) =>
                        setSettings({ ...settings, inv_prefix: e.target.value.toUpperCase() })
                      }
                      className="mt-0.5 w-full rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500">Next #</label>
                    <input
                      type="number"
                      min={1}
                      value={nextInvNumber}
                      onChange={(e) => setNextInvNumber(Math.max(1, Number(e.target.value) || 1))}
                      className="tabular-nums mt-0.5 w-full rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs font-bold"
                    />
                  </div>
                </div>
                <p className="tabular-nums mt-2 text-[11px] font-semibold text-indigo-700">
                  Next: {previewInvNumber}{' '}
                  <span className="text-[10px] text-slate-400">({previewInvNumber.length}/16)</span>
                </p>
              </div>
            )}

            {/* Return Series */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Return / Credit
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400">Prefix</label>
                  <input
                    maxLength={5}
                    value={settings.ret_prefix}
                    onChange={(e) =>
                      setSettings({ ...settings, ret_prefix: e.target.value.toUpperCase() })
                    }
                    className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400">Next #</label>
                  <input
                    type="number"
                    min={1}
                    value={nextRetNumber}
                    onChange={(e) => setNextRetNumber(Math.max(1, Number(e.target.value) || 1))}
                    className="tabular-nums mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold"
                  />
                </div>
              </div>
              <p className="tabular-nums mt-2 text-[11px] font-semibold text-indigo-700">
                Next: {previewRetNumber}
              </p>
            </div>
          </div>
        </section>

        {/* Logo & Signature Upload */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <h2 className="text-sm font-bold text-slate-900">2. Brand Logo &amp; Stamp / Signature</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Printed directly on every generated Delivery Challan &amp; GST Tax Invoice PDF.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="Logo" className="mb-2 h-12 object-contain" />
              ) : (
                <Upload className="mb-2 h-5 w-5 text-slate-400" />
              )}
              <span className="text-xs font-semibold text-slate-800">
                {uploading === 'logo' ? 'Uploading Logo...' : 'Upload Company Logo'}
              </span>
              <span className="mt-0.5 text-[10px] text-slate-400">PNG or JPG (max 3 MB)</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => handleUploadAsset('logo', e.target.files?.[0] || null)}
              />
            </label>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40">
              {signatureUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={signatureUrl} alt="Signature" className="mb-2 h-12 object-contain" />
              ) : (
                <Upload className="mb-2 h-5 w-5 text-slate-400" />
              )}
              <span className="text-xs font-semibold text-slate-800">
                {uploading === 'signature' ? 'Uploading Stamp...' : 'Upload Signature / Stamp'}
              </span>
              <span className="mt-0.5 text-[10px] text-slate-400">PNG with white/clear bg</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(e) => handleUploadAsset('signature', e.target.files?.[0] || null)}
              />
            </label>
          </div>
        </section>

        {/* Shop Header & Bank Details */}
        <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <h2 className="text-sm font-bold text-slate-900">3. Header, Bank &amp; Terms</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Business Name
              </label>
              <input
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="27XXXXX0000X1Z5"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Shop / Godown Address
              </label>
              <input
                value={settings.shop_address}
                onChange={(e) => setSettings({ ...settings, shop_address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Contact Phone
              </label>
              <input
                value={settings.shop_phone}
                onChange={(e) => setSettings({ ...settings, shop_phone: e.target.value })}
                placeholder="+91 98220 XXXXX"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Bank / UPI Details (printed on footer)
            </label>
            <textarea
              rows={2}
              value={settings.bank_details}
              onChange={(e) => setSettings({ ...settings, bank_details: e.target.value })}
              placeholder="HDFC Bank • A/C 50200012345678 • IFSC HDFC0000123 • UPI: shop@hdfcbank"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                A5 Challan Heading
              </label>
              <input
                value={settings.dc_title}
                onChange={(e) => setSettings({ ...settings, dc_title: e.target.value })}
                placeholder="DELIVERY CHALLAN (OUT)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                Godown / Dispatch Location (At:)
              </label>
              <input
                value={settings.dc_godown_location}
                onChange={(e) => setSettings({ ...settings, dc_godown_location: e.target.value })}
                placeholder="GODOWN (A)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              A5 Receiver Declaration Line
            </label>
            <input
              value={settings.dc_receiver_declaration}
              onChange={(e) =>
                setSettings({ ...settings, dc_receiver_declaration: e.target.value })
              }
              placeholder="We have received the above mentioned goods in good order and condition."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                A5 Challan Note (Optional)
              </label>
              <textarea
                rows={2}
                value={settings.dc_terms}
                onChange={(e) => setSettings({ ...settings, dc_terms: e.target.value })}
                placeholder="Leave blank for handwritten note at godown..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                GST Invoice Terms
              </label>
              <textarea
                rows={2}
                value={settings.invoice_terms}
                onChange={(e) => setSettings({ ...settings, invoice_terms: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs"
              />
            </div>
          </div>
        </section>

        {/* Column Visibility & Accent Color */}
        <section className="space-y-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <h2 className="text-sm font-bold text-slate-900">4. Columns &amp; Accent Color</h2>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              ...(settings.pricing_enabled && settings.show_prices_on_dc
                ? [
                    { key: 'show_mrp_on_dc', label: 'Show MRP column on Delivery Challan' },
                    { key: 'show_discount_on_dc', label: 'Show Discount % on Delivery Challan' },
                  ]
                : []),
              { key: 'show_hsn', label: 'Show HSN codes on line items' },
              { key: 'show_shade', label: 'Show Tile Shade / Batch lot codes' },
            ].map(({ key, label }) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 text-xs font-medium text-slate-700"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key as keyof TemplateSettingsState])}
                  onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
                  className="h-4 w-4 rounded"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Palette className="h-3.5 w-3.5" /> Accent:
            </span>
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.hex}
                type="button"
                onClick={() => setSettings({ ...settings, accent_color: p.hex })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  settings.accent_color === p.hex
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.hex }} />
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/25 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving Template & Series...' : 'Save Bill & DC Template'}
          </button>
        </section>
      </form>

      {/* Right: Live Branded PDF Preview */}
      <div className="space-y-3 lg:col-span-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <FileCheck2 className="h-4 w-4 text-indigo-600" /> Live Branded PDF Preview
          </span>
          <div className="inline-flex shrink-0 rounded-full border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setPreviewType('challan')}
              className={`whitespace-nowrap rounded-full px-3 py-1 ${
                effectivePreviewType === 'challan' ? 'bg-[#0B1221] text-white' : 'text-slate-600'
              }`}
            >
              Challan
            </button>
            {settings.pricing_enabled && (
              <button
                type="button"
                onClick={() => setPreviewType('invoice')}
                className={`whitespace-nowrap rounded-full px-3 py-1 ${
                  effectivePreviewType === 'invoice' ? 'bg-[#0B1221] text-white' : 'text-slate-600'
                }`}
              >
                GST Invoice
              </button>
            )}
          </div>
        </div>

        <div className="sticky top-20 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.06)]">
          {effectivePreviewType === 'challan' ? (
            <div className="p-4 text-slate-900">
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  A5 Landscape • Paper-Saving Print
                </span>
                <span className="text-[10px] font-semibold text-emerald-700">
                  {showPricesInPreview ? 'With Rates' : 'Quantity-Only'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-300 bg-white p-3.5 text-[10px] leading-snug">
                <p className="mb-2 text-center text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  {settings.dc_title || 'DELIVERY CHALLAN (OUT)'}
                </p>

                {/* Header 2-col box */}
                <div className="grid grid-cols-12 border border-slate-700">
                  <div className="col-span-7 border-r border-slate-700 p-2">
                    <div className="flex items-start gap-2">
                      {logoUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={logoUrl} alt="Logo" className="h-7 w-7 shrink-0 object-contain" />
                      )}
                      <div className="min-w-0">
                        <p className="font-extrabold uppercase text-slate-900">{businessName}</p>
                        <p className="mt-0.5 uppercase text-slate-600">
                          {settings.shop_address || 'NAGPUR, MAHARASHTRA'}
                        </p>
                        {settings.shop_phone && (
                          <p className="mt-0.5 font-semibold text-slate-800">{settings.shop_phone}</p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="col-span-5 space-y-0.5 p-2">
                    <p className="tabular-nums">
                      Delivery Challan No. <strong className="text-slate-950">{previewDcNumber}</strong>
                    </p>
                    <p className="tabular-nums">
                      Date: <strong>{new Date().toLocaleDateString('en-IN')}</strong>
                    </p>
                    {settings.dc_godown_location && (
                      <p>
                        At: <strong className="uppercase">{settings.dc_godown_location}</strong>
                      </p>
                    )}
                  </div>
                </div>

                {/* Party Row */}
                <div className="border-x border-b border-slate-700 px-2 py-1.5">
                  M/s. <strong>SHARMA INTERIORS (SAMPLE) 98XXX XXXXX</strong>
                </div>

                {/* Vehicle & Mobile Row */}
                <div className="grid grid-cols-12 border-x border-b border-slate-700">
                  <div className="col-span-9 border-r border-slate-700 px-2 py-2 text-slate-700">
                    Vehicle No.
                  </div>
                  <div className="col-span-3 px-2 py-1 text-slate-700">Mobile No.</div>
                </div>

                {/* Items Table */}
                <table className="mt-2 w-full border-collapse border border-slate-700 text-[9.5px]">
                  <thead>
                    <tr className="border-b border-slate-700 font-bold">
                      <th className="w-10 border-r border-slate-700 px-1.5 py-1 text-left">Sr. No.</th>
                      <th className="border-r border-slate-700 px-1.5 py-1 text-left">
                        Job name / Description
                      </th>
                      <th className="w-20 px-1.5 py-1 text-left">Quantity</th>
                      {showPricesInPreview && (
                        <th className="w-16 border-l border-slate-700 px-1.5 py-1 text-right">
                          Amount
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-700">
                      <td className="border-r border-slate-700 px-1.5 py-1">1</td>
                      <td className="border-r border-slate-700 px-1.5 py-1 font-bold uppercase">
                        CENTURYPLY SAINIK 710 18MM{settings.show_hsn ? ' (HSN 4412)' : ''}
                      </td>
                      <td className="tabular-nums px-1.5 py-1 font-bold">20 SHEET</td>
                      {showPricesInPreview && (
                        <td className="tabular-nums border-l border-slate-700 px-1.5 py-1 text-right font-bold">
                          {formatINR(43200)}
                        </td>
                      )}
                    </tr>
                    <tr className="border-b border-slate-700">
                      <td className="border-r border-slate-700 px-1.5 py-1">2</td>
                      <td className="border-r border-slate-700 px-1.5 py-1 font-bold uppercase">
                        KAJARIA GVT STATUARIO 2X4{settings.show_shade ? ' [A2]' : ''}
                      </td>
                      <td className="tabular-nums px-1.5 py-1 font-bold">10 BOX</td>
                      {showPricesInPreview && (
                        <td className="tabular-nums border-l border-slate-700 px-1.5 py-1 text-right font-bold">
                          {formatINR(18500)}
                        </td>
                      )}
                    </tr>
                    <tr className="h-5 border-b border-slate-700">
                      <td className="border-r border-slate-700" />
                      <td className="border-r border-slate-700" />
                      <td />
                      {showPricesInPreview && <td className="border-l border-slate-700" />}
                    </tr>
                    <tr className="h-5">
                      <td className="border-r border-slate-700" />
                      <td className="border-r border-slate-700" />
                      <td />
                      {showPricesInPreview && <td className="border-l border-slate-700" />}
                    </tr>
                  </tbody>
                </table>

                {/* Declaration & For, Business */}
                <div className="mt-2 flex items-end justify-between gap-2 text-[8.5px]">
                  <p className="text-slate-600">
                    {settings.dc_receiver_declaration ||
                      'We have received the above mentioned goods in good order and condition.'}
                  </p>
                  <p className="shrink-0 text-right">
                    For, <strong className="uppercase">{businessName}</strong>
                  </p>
                </div>

                {/* Receiver Signature & Note Box */}
                <div className="mt-1 grid grid-cols-12 border border-slate-700">
                  <div className="col-span-5 flex h-12 flex-col justify-end border-r border-slate-700 p-1.5">
                    {signatureUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={signatureUrl} alt="Sign" className="mb-0.5 h-6 object-contain" />
                    )}
                    <span className="text-[9px] text-slate-700">Receiver signature</span>
                  </div>
                  <div className="col-span-7 p-1.5">
                    <p className="text-[9px] font-bold text-slate-900">Note.</p>
                    {settings.dc_terms && (
                      <p className="mt-0.5 line-clamp-2 text-[8.5px] text-slate-600">
                        {settings.dc_terms}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="h-2 w-full" style={{ backgroundColor: settings.accent_color }} />

              <div className="p-5">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-start gap-3">
                    {logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logoUrl} alt="Logo" className="h-11 w-11 rounded-lg object-contain" />
                    )}
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">{businessName}</h3>
                      <p className="text-[11px] text-slate-500">
                        {settings.shop_address}
                        {settings.shop_phone ? ` • ${settings.shop_phone}` : ''}
                      </p>
                      {gstin && <p className="text-[11px] font-medium text-slate-600">GSTIN: {gstin}</p>}
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase text-white"
                    style={{ backgroundColor: settings.accent_color }}
                  >
                    TAX INVOICE
                  </span>
                </div>

                <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <p className="font-bold text-slate-900">Party: Sharma Interiors (Nagpur)</p>
                  <p
                    className="tabular-nums text-[11px] font-semibold"
                    style={{ color: settings.accent_color }}
                  >
                    Doc: {previewInvNumber}
                  </p>
                </div>

                <div className="mt-3 space-y-2 border-b border-slate-100 pb-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">
                        CenturyPly Sainik 710 18mm
                        {settings.show_hsn ? ' (HSN 4412)' : ''}
                      </p>
                      <p className="tabular-nums text-[11px] text-slate-500">
                        20 sheet {showMrp ? `• MRP ${formatINR(2400)}` : ''}
                        {showDisc ? ' • 10% off' : ''}
                      </p>
                    </div>
                    <span className="tabular-nums font-bold text-slate-900">{formatINR(43200)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">
                        Kajaria GVT Statuario
                        {settings.show_shade ? ' [Shade: A2]' : ''}
                      </p>
                      <p className="tabular-nums text-[11px] text-slate-500">
                        10 box {showMrp ? `• MRP ${formatINR(1850)}` : ''}
                      </p>
                    </div>
                    <span className="tabular-nums font-bold text-slate-900">{formatINR(18500)}</span>
                  </div>
                </div>

                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="space-y-1 text-[10px] text-slate-500">
                    {settings.bank_details && (
                      <p className="max-w-[200px] leading-snug">
                        <strong className="text-slate-700">Bank:</strong> {settings.bank_details}
                      </p>
                    )}
                    <p className="max-w-[210px] leading-snug">
                      <strong className="text-slate-700">Terms:</strong> {settings.invoice_terms}
                    </p>
                  </div>

                  <div className="text-right">
                    {signatureUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={signatureUrl}
                        alt="Sign"
                        className="ml-auto mb-1 h-9 object-contain"
                      />
                    )}
                    <p className="text-[10px] font-bold text-slate-900">For {businessName}</p>
                    <p className="text-[9px] text-slate-400">Authorized Signatory</p>
                  </div>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Internal referral commissions always hidden from PDF
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
