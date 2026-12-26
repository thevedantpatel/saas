import { Router, Response } from 'express';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { ramUpload } from '../middleware/upload';
import { getSupabaseAdmin } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/dbErrors';
import { buildEwayBillJsonV103 } from '../services/ewayBillJson';
import { buildNicEInvoiceJsonV11, resolveGstStateCode } from '../services/einvoiceJson';
import { Gstr2bInvoice, reconcileGstr2b } from '../services/gstr2bMatcher';
import { classifyAskIntent } from '../services/askBusiness';

export const phase4Router = Router();

function istToday(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// GET /ops/dashboard/today — Single aggregated Morning Trade Desk pulse
phase4Router.get('/dashboard/today', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const today = istToday();
  const dayStart = `${today}T00:00:00+05:30`;

  const [docsRes, draftsRes, itemsRes, vchRes, pendingRes] = await Promise.all([
    supabase
      .from('documents')
      .select('total_amount, paid_amount, doc_type, status')
      .eq('client_id', clientId)
      .eq('status', 'approved')
      .gte('created_at', dayStart),
    supabase
      .from('whatsapp_drafts')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId)
      .in('status', ['pending', 'needs_review']),
    supabase
      .from('client_items')
      .select('id, min_stock_alert, item_batches(qty_available)')
      .eq('client_id', clientId)
      .eq('is_active', true),
    supabase
      .from('vouchers')
      .select('amount, voucher_type, approval_status')
      .eq('client_id', clientId)
      .eq('voucher_date', today)
      .eq('approval_status', 'approved'),
    supabase
      .from('vouchers')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', clientId)
      .eq('approval_status', 'pending_handover'),
  ]);

  const todaySales = (docsRes.data || [])
    .filter((d) => d.doc_type !== 'return')
    .reduce((s, d) => s + Number(d.total_amount || 0), 0);

  const moneyInToday = isMissingSchemaError(vchRes.error)
    ? 0
    : (vchRes.data || [])
        .filter((v) => v.voucher_type === 'receipt')
        .reduce((s, v) => s + Number(v.amount || 0), 0);

  let lowStockCount = 0;
  for (const it of itemsRes.data || []) {
    const qty = (Array.isArray(it.item_batches) ? it.item_batches : []).reduce(
      (s: number, b: { qty_available?: number }) => s + Number(b.qty_available || 0),
      0
    );
    if (qty <= Number(it.min_stock_alert || 5)) lowStockCount += 1;
  }

  res.json({
    ok: true,
    today,
    todaySales: Math.round(todaySales * 100) / 100,
    moneyInToday: Math.round(moneyInToday * 100) / 100,
    pendingDrafts: draftsRes.count || 0,
    pendingHandovers: isMissingSchemaError(pendingRes.error) ? 0 : pendingRes.count || 0,
    lowStockCount,
  });
});

// POST /ops/ask — Safe allowlisted 8-intent "Ask Your Business" bar (NO raw LLM SQL!)
phase4Router.post('/ask', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, role } = req.staff!;
  const query = String(req.body?.query || '');
  const { intent, keyword } = classifyAskIntent(query);

  if (role === 'godown' && ['overdue_parties', 'party_due', 'commission_pending', 'brand_sales_month'].includes(intent)) {
    res.json({ ok: true, intent, title: 'Restricted in Godown Mode', rows: [], ctaRoute: '/stock' });
    return;
  }

  switch (intent) {
    case 'overdue_parties': {
      const { data } = await supabase
        .from('documents')
        .select('party_id, total_amount, paid_amount, parties!documents_party_id_fkey(name)')
        .eq('client_id', clientId)
        .eq('status', 'approved')
        .in('doc_type', ['invoice', 'challan']);
      const map = new Map<string, number>();
      for (const d of data || []) {
        const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
        const due = Math.max(0, Number(d.total_amount || 0) - Number(d.paid_amount || 0));
        if (due > 0.01) map.set(p?.name || 'Party', (map.get(p?.name || 'Party') || 0) + due);
      }
      const rows = Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([label, value]) => ({ label, value: `₹${Math.round(value).toLocaleString('en-IN')}` }));
      res.json({ ok: true, intent, title: 'Top Pending Receivables', rows, ctaRoute: '/money' });
      return;
    }
    case 'low_stock': {
      const { data } = await supabase
        .from('client_items')
        .select('item_name, base_uom, min_stock_alert, item_batches(qty_available)')
        .eq('client_id', clientId)
        .eq('is_active', true);
      const rows = (data || [])
        .map((it) => {
          const qty = (Array.isArray(it.item_batches) ? it.item_batches : []).reduce(
            (s: number, b: { qty_available?: number }) => s + Number(b.qty_available || 0),
            0
          );
          return { label: it.item_name, qty, min: Number(it.min_stock_alert || 5), uom: it.base_uom };
        })
        .filter((x) => x.qty <= x.min)
        .slice(0, 8)
        .map((x) => ({ label: x.label, value: `${x.qty} ${x.uom} (min ${x.min})` }));
      res.json({ ok: true, intent, title: 'Low Stock Alerts', rows, ctaRoute: '/stock' });
      return;
    }
    case 'item_stock': {
      const { data } = await supabase
        .from('client_items')
        .select('item_name, base_uom, item_batches(qty_available)')
        .eq('client_id', clientId)
        .eq('is_active', true)
        .ilike('item_name', `%${keyword}%`)
        .limit(8);
      const rows = (data || []).map((it) => {
        const qty = (Array.isArray(it.item_batches) ? it.item_batches : []).reduce(
          (s: number, b: { qty_available?: number }) => s + Number(b.qty_available || 0),
          0
        );
        return { label: it.item_name, value: `${qty} ${it.base_uom}` };
      });
      res.json({ ok: true, intent, title: `Stock for "${keyword || 'all'}"`, rows, ctaRoute: '/stock' });
      return;
    }
    case 'commission_pending': {
      const { data } = await supabase
        .from('commission_ledger')
        .select('commission_amount, parties(name)')
        .eq('client_id', clientId)
        .eq('payout_status', 'pending');
      const map = new Map<string, number>();
      for (const c of data || []) {
        const p = Array.isArray(c.parties) ? c.parties[0] : c.parties;
        map.set(p?.name || 'Partner', (map.get(p?.name || 'Partner') || 0) + Number(c.commission_amount || 0));
      }
      const rows = Array.from(map.entries()).map(([label, val]) => ({
        label,
        value: `₹${Math.round(val).toLocaleString('en-IN')}`,
      }));
      res.json({ ok: true, intent, title: 'Pending Commissions', rows, ctaRoute: '/parties' });
      return;
    }
    case 'dead_stock': {
      const cutoff = new Date(Date.now() - 90 * 86400000).toISOString();
      const [itemsRes, soldRes] = await Promise.all([
        supabase.from('client_items').select('id, item_name, base_uom, created_at, item_batches(qty_available)').eq('client_id', clientId).eq('is_active', true),
        supabase.from('document_items').select('item_id, documents!inner(status, created_at)').eq('client_id', clientId).gte('documents.created_at', cutoff),
      ]);
      const activeIds = new Set((soldRes.data || []).map((s) => s.item_id));
      const rows = (itemsRes.data || [])
        .filter((it) => !activeIds.has(it.id) && String(it.created_at || '') <= cutoff)
        .map((it) => {
          const qty = (Array.isArray(it.item_batches) ? it.item_batches : []).reduce(
            (s: number, b: { qty_available?: number }) => s + Number(b.qty_available || 0),
            0
          );
          return { label: it.item_name, value: `${qty} ${it.base_uom} idle 90d+`, qty };
        })
        .filter((r) => r.qty > 0)
        .slice(0, 8);
      res.json({ ok: true, intent, title: 'Dead Stock (90+ Days)', rows, ctaRoute: '/stock' });
      return;
    }
    case 'brand_sales_month': {
      const monthStart = `${istToday().slice(0, 7)}-01T00:00:00+05:30`;
      const { data } = await supabase
        .from('document_items')
        .select('line_total, client_items(brand), documents!inner(status, doc_type, created_at)')
        .eq('client_id', clientId)
        .eq('documents.status', 'approved')
        .gte('documents.created_at', monthStart);
      const map = new Map<string, number>();
      for (const r of data || []) {
        const ci = Array.isArray(r.client_items) ? r.client_items[0] : r.client_items;
        const brand = ci?.brand || 'Unbranded';
        map.set(brand, (map.get(brand) || 0) + Number(r.line_total || 0));
      }
      const rows = Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([label, val]) => ({ label, value: `₹${Math.round(val).toLocaleString('en-IN')}` }));
      res.json({ ok: true, intent, title: 'Top Brands This Month', rows, ctaRoute: '/history' });
      return;
    }
    case 'party_due': {
      const { data } = await supabase
        .from('documents')
        .select('total_amount, paid_amount, parties!documents_party_id_fkey(name)')
        .eq('client_id', clientId)
        .eq('status', 'approved');
      const map = new Map<string, number>();
      for (const d of data || []) {
        const p = Array.isArray(d.parties) ? d.parties[0] : d.parties;
        const name = p?.name || 'Party';
        if (keyword && !name.toLowerCase().includes(keyword)) continue;
        const due = Math.max(0, Number(d.total_amount || 0) - Number(d.paid_amount || 0));
        map.set(name, (map.get(name) || 0) + due);
      }
      const rows = Array.from(map.entries()).slice(0, 6).map(([label, v]) => ({
        label,
        value: `₹${Math.round(v).toLocaleString('en-IN')}`,
      }));
      res.json({ ok: true, intent, title: `Party Due (${keyword || 'all'})`, rows, ctaRoute: '/money' });
      return;
    }
    default: {
      const today = istToday();
      const { data } = await supabase
        .from('documents')
        .select('total_amount')
        .eq('client_id', clientId)
        .eq('status', 'approved')
        .gte('created_at', `${today}T00:00:00+05:30`);
      const sum = (data || []).reduce((s, d) => s + Number(d.total_amount || 0), 0);
      res.json({
        ok: true,
        intent: 'today_pulse',
        title: intent === 'unknown' ? 'Try: "overdue parties", "low stock", "dead stock", "brand sales"' : "Today's Pulse",
        rows: [
          { label: "Today's Dispatched Value", value: `₹${Math.round(sum).toLocaleString('en-IN')}` },
          { label: 'Bills / DCs Issued Today', value: String((data || []).length) },
        ],
        ctaRoute: '/money',
      });
    }
  }
});

// ── GODOWNS & INTER-GODOWN TRANSFERS ──────────────────────────────────────────
phase4Router.get('/godowns', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('godowns')
    .select('*')
    .eq('client_id', req.staff!.clientId)
    .eq('is_active', true)
    .order('is_default', { ascending: false });
  if (isMissingSchemaError(error)) {
    res.json({ ok: true, migrationPending: true, godowns: [] });
    return;
  }
  res.json({ ok: true, godowns: data || [] });
});

phase4Router.post('/godowns', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'Godown name required' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('godowns')
    .insert({ client_id: req.staff!.clientId, name, address: req.body?.address || null })
    .select('*')
    .single();
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.status(201).json({ ok: true, godown: data });
});

phase4Router.post('/godowns/transfer', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase.rpc('transfer_stock_atomic', {
    p_client_id: req.staff!.clientId,
    p_from_batch_id: req.body?.from_batch_id,
    p_to_godown_id: req.body?.to_godown_id,
    p_qty: Number(req.body?.qty || 0),
    p_note: req.body?.note || null,
    p_staff_id: req.staff!.staffUserId,
  });
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(409).json({ error: error.message });
    return;
  }
  res.json({ ok: true, result: data });
});

// ── DEAD STOCK RADAR ──────────────────────────────────────────────────────────
phase4Router.get('/stock/dead-stock', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const days = Math.max(30, Number(req.query.days || 90));
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const supabase = getSupabaseAdmin()!;
  const [itemsRes, soldRes] = await Promise.all([
    supabase
      .from('client_items')
      .select('id, item_name, brand, category, base_uom, mrp, created_at, item_batches(qty_available)')
      .eq('client_id', req.staff!.clientId)
      .eq('is_active', true),
    supabase
      .from('document_items')
      .select('item_id, documents!inner(created_at, status)')
      .eq('client_id', req.staff!.clientId)
      .gte('documents.created_at', cutoff),
  ]);
  const soldSet = new Set((soldRes.data || []).map((s) => s.item_id));
  const dead = (itemsRes.data || [])
    .filter((it) => !soldSet.has(it.id) && String(it.created_at || '') <= cutoff)
    .map((it) => {
      const qty = (Array.isArray(it.item_batches) ? it.item_batches : []).reduce(
        (s: number, b: { qty_available?: number }) => s + Number(b.qty_available || 0),
        0
      );
      return {
        id: it.id,
        item_name: it.item_name,
        brand: it.brand,
        category: it.category,
        uom: it.base_uom,
        qty,
        est_value: Math.round(qty * Number(it.mrp || 0)),
      };
    })
    .filter((x) => x.qty > 0)
    .sort((a, b) => b.est_value - a.est_value);

  res.json({ ok: true, days, items: dead });
});

// ── SALES ORDERS (PARTIAL DISPATCHES) ─────────────────────────────────────────
phase4Router.get('/sales-orders', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('sales_orders')
    .select('*, parties(name), sales_order_items(*)')
    .eq('client_id', req.staff!.clientId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (isMissingSchemaError(error)) {
    res.json({ ok: true, migrationPending: true, salesOrders: [] });
    return;
  }
  res.json({ ok: true, salesOrders: data || [] });
});

phase4Router.post('/sales-orders', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const partyId = String(req.body?.party_id || '');
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!partyId || items.length === 0) {
    res.status(400).json({ error: 'Party and at least 1 item required' });
    return;
  }
  const { count, error: countErr } = await supabase
    .from('sales_orders')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', clientId);
  if (isMissingSchemaError(countErr)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  const soNumber = `SO/${String((count || 0) + 1).padStart(4, '0')}`;
  const { data: so, error } = await supabase
    .from('sales_orders')
    .insert({
      client_id: clientId,
      so_number: soNumber,
      party_id: partyId,
      site_name: req.body?.site_name || null,
      notes: req.body?.notes || null,
      created_by: staffUserId,
    })
    .select('*')
    .single();
  if (error || !so) {
    res.status(500).json({ error: error?.message || 'Failed to create sales order' });
    return;
  }
  await supabase.from('sales_order_items').insert(
    items.map((i: { client_item_id: string; item_name: string; uom?: string; ordered_qty: number; unit_rate?: number }) => ({
      client_id: clientId,
      sales_order_id: so.id,
      client_item_id: i.client_item_id,
      item_name: i.item_name,
      uom: i.uom || 'Nos',
      ordered_qty: Number(i.ordered_qty),
      unit_rate: Number(i.unit_rate || 0),
    }))
  );
  res.status(201).json({ ok: true, salesOrder: so });
});

phase4Router.post('/sales-orders/:id/dispatch', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const soId = String(req.params.id);
  const dispatchQty = Number(req.body?.qty || 0);
  const itemId = String(req.body?.sales_order_item_id || '');
  if (!itemId || dispatchQty <= 0) {
    res.status(400).json({ error: 'Valid item and quantity required' });
    return;
  }
  const { data: soi } = await supabase
    .from('sales_order_items')
    .select('*')
    .eq('id', itemId)
    .eq('client_id', req.staff!.clientId)
    .single();
  if (!soi) {
    res.status(404).json({ error: 'Sales order item not found' });
    return;
  }
  const nextDisp = Math.min(Number(soi.ordered_qty), Number(soi.dispatched_qty || 0) + dispatchQty);
  await supabase.from('sales_order_items').update({ dispatched_qty: nextDisp }).eq('id', itemId);

  const { data: allItems } = await supabase.from('sales_order_items').select('ordered_qty, dispatched_qty').eq('sales_order_id', soId);
  const allDone = (allItems || []).every((i) => Number(i.dispatched_qty) >= Number(i.ordered_qty) - 0.001);
  await supabase.from('sales_orders').update({ status: allDone ? 'completed' : 'partial' }).eq('id', soId);

  res.json({ ok: true, dispatched_qty: nextDisp, status: allDone ? 'completed' : 'partial' });
});

// ── POD & LR/BILTY ────────────────────────────────────────────────────────────
phase4Router.post('/documents/:id/pod', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { error } = await supabase
    .from('documents')
    .update({
      lr_number: req.body?.lr_number || null,
      transporter_name: req.body?.transporter_name || null,
      pod_image_data: req.body?.pod_image_data || null,
    })
    .eq('id', String(req.params.id))
    .eq('client_id', req.staff!.clientId);
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

// ── FACTORY BREAKAGE CLAIM SHEET ──────────────────────────────────────────────
phase4Router.get('/returns/breakage-claims', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data } = await supabase
    .from('client_items')
    .select('id, item_name, brand, category, base_uom, mrp, item_batches(qty_damaged, batch_shade_code)')
    .eq('client_id', req.staff!.clientId)
    .eq('is_active', true);

  const brandMap = new Map<string, { brand: string; totalQty: number; estValue: number; items: Array<{ item_name: string; qty: number; uom: string; shade: string }> }>();
  for (const it of data || []) {
    for (const b of (Array.isArray(it.item_batches) ? it.item_batches : []) as Array<{ qty_damaged?: number; batch_shade_code?: string }>) {
      const dmg = Number(b.qty_damaged || 0);
      if (dmg <= 0) continue;
      const brand = it.brand || 'Unbranded';
      const cur: { brand: string; totalQty: number; estValue: number; items: Array<{ item_name: string; qty: number; uom: string; shade: string }> } =
        brandMap.get(brand) || { brand, totalQty: 0, estValue: 0, items: [] };
      cur.totalQty += dmg;
      cur.estValue += Math.round(dmg * Number(it.mrp || 0));
      cur.items.push({ item_name: String(it.item_name), qty: dmg, uom: String(it.base_uom), shade: b.batch_shade_code || '-' });
      brandMap.set(brand, cur);
    }
  }
  res.json({ ok: true, claims: Array.from(brandMap.values()).sort((a, b) => b.estValue - a.estValue) });
});

// ── GOVT E-WAY BILL JSON v1.03 DOWNLOAD ───────────────────────────────────────
phase4Router.get('/exports/eway-bill/:docId', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data: doc } = await supabase
    .from('documents')
    .select('*, clients(business_name, gstin, city, state, template_settings), parties!documents_party_id_fkey(name, gstin, address, city, state), document_items(*, client_items(item_name, hsn_code))')
    .eq('id', String(req.params.docId))
    .eq('client_id', req.staff!.clientId)
    .maybeSingle();

  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  const client = Array.isArray(doc.clients) ? doc.clients[0] : doc.clients;
  const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
  const items = Array.isArray(doc.document_items) ? doc.document_items : [];
  const interstate = Number(doc.total_igst || 0) > 0;

  const fromStateCode = Number(resolveGstStateCode(client?.gstin, client?.state, '27'));
  const toStateCode = Number(resolveGstStateCode(party?.gstin, party?.state, String(fromStateCode)));

  const json = buildEwayBillJsonV103({
    docNumber: doc.doc_number || 'INV',
    docType: doc.doc_type === 'challan' ? 'CHL' : 'INV',
    docDateIso: String(doc.created_at).slice(0, 10),
    fromGstin: client?.gstin || 'URP',
    fromTrdName: client?.business_name || 'Distributor',
    fromPlace: client?.city || '',
    fromStateCode,
    toGstin: party?.gstin || 'URP',
    toTrdName: party?.name || 'Buyer',
    toAddr1: party?.address || '',
    toPlace: party?.city || '',
    toStateCode,
    transporterName: (doc as { transporter_name?: string }).transporter_name || '',
    items: items.map((l: Record<string, unknown>) => {
      const ci = Array.isArray(l.client_items) ? l.client_items[0] : (l.client_items as Record<string, unknown> | null);
      const gst = Number(l.gst_rate || 18);
      return {
        productName: String(ci?.item_name || 'Material'),
        hsnCode: String(ci?.hsn_code || '0'),
        quantity: Number(l.qty || 1),
        qtyUnit: String(l.uom || 'NOS'),
        taxableAmount: Number(l.taxable_value || 0),
        cgstRate: interstate ? 0 : gst / 2,
        sgstRate: interstate ? 0 : gst / 2,
        igstRate: interstate ? gst : 0,
      };
    }),
  });

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="eway-${(doc.doc_number || 'doc').replace(/[^a-z0-9]/gi, '-')}.json"`);
  res.send(JSON.stringify(json, null, 2));
});

// ── FREE OFFICIAL NIC E-INVOICE v1.1 JSON DOWNLOAD (Upload at einvoice1.gst.gov.in) ─
phase4Router.get('/exports/einvoice-json/:docId', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data: doc } = await supabase
    .from('documents')
    .select('*, clients(business_name, gstin, city, state, template_settings), parties!documents_party_id_fkey(name, gstin, address, city, state), document_items(*, client_items(item_name, hsn_code))')
    .eq('id', String(req.params.docId))
    .eq('client_id', req.staff!.clientId)
    .maybeSingle();

  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const client = Array.isArray(doc.clients) ? doc.clients[0] : doc.clients;
  const party = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
  if (!party?.gstin) {
    res.status(400).json({ error: 'E-Invoice JSON applies only to B2B invoices with a buyer GSTIN.' });
    return;
  }
  const tpl = (client?.template_settings || {}) as Record<string, unknown>;
  const sellerStateCode = resolveGstStateCode(client?.gstin, client?.state, '27');
  const buyerStateCode = resolveGstStateCode(party?.gstin, party?.state, sellerStateCode);
  const items = Array.isArray(doc.document_items) ? doc.document_items : [];

  const payload = buildNicEInvoiceJsonV11({
    docNumber: doc.doc_number || 'INV',
    docType: doc.doc_type === 'return' ? 'CRN' : 'INV',
    docDateIso: String(doc.created_at).slice(0, 10),
    sellerGstin: client?.gstin || '',
    sellerLegalName: client?.business_name || 'Distributor',
    sellerAddress: String(tpl.shop_address || client?.city || 'Main Road'),
    sellerLocation: client?.city || 'City',
    sellerPin: Number(tpl.shop_pincode || 400001) || 400001,
    sellerStateCode,
    buyerGstin: party.gstin,
    buyerLegalName: party.name || 'Buyer',
    buyerAddress: party.address || party.city || 'Market',
    buyerLocation: party.city || 'City',
    buyerPin: 400001,
    buyerStateCode,
    items: items.map((l: Record<string, unknown>) => {
      const ci = Array.isArray(l.client_items) ? l.client_items[0] : (l.client_items as Record<string, unknown> | null);
      return {
        itemName: String(ci?.item_name || 'Material'),
        hsnCode: String(ci?.hsn_code || '6907'),
        qty: Number(l.qty || 1),
        unit: String(l.uom || 'NOS'),
        unitPrice: Number(l.unit_rate || 0),
        discount: 0,
        taxableValue: Number(l.taxable_value || 0),
        gstRate: Number(l.gst_rate || 18),
        cgstAmount: Number(l.cgst_amount || 0),
        sgstAmount: Number(l.sgst_amount || 0),
        igstAmount: Number(l.igst_amount || 0),
        totalItemVal: Number(l.line_total || 0),
      };
    }),
  });

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="einvoice-${(doc.doc_number || 'doc').replace(/[^a-z0-9]/gi, '-')}.json"`);
  res.send(JSON.stringify([payload], null, 2));
});

// ── E-INVOICE IRN ADAPTER (NEVER WRITE FAKE IRNs) ─────────────────────────────
phase4Router.post('/gst/einvoice/:docId', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const docId = String(req.params.docId);
  const { data: doc } = await supabase
    .from('documents')
    .select('id, doc_number, total_amount, irn, parties!documents_party_id_fkey(gstin)')
    .eq('id', docId)
    .eq('client_id', req.staff!.clientId)
    .maybeSingle();
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const p = Array.isArray(doc.parties) ? doc.parties[0] : doc.parties;
  if (!p?.gstin) {
    res.status(400).json({ error: 'IRN applies only to B2B invoices with a buyer GSTIN.' });
    return;
  }
  if (!process.env.GSP_API_KEY) {
    res.status(400).json({
      error:
        'Live 1-click IRN requires a GSP API key. Use "Download E-Invoice JSON" to upload free on einvoice1.gst.gov.in.',
      code: 'GSP_NOT_CONFIGURED',
    });
    return;
  }
  res.status(501).json({
    error: 'Live GSP adapter ready — configure your GSP endpoint URL to generate production IRNs.',
    code: 'GSP_ENDPOINT_PENDING',
  });
});

// ── GSTR-2B RECONCILIATION (RAM-only JSON) ────────────────────────────────────
phase4Router.post('/gst/gstr2b/reconcile', requireStaffAuth, ramUpload.single('file'), async (req: AuthedRequest, res: Response) => {
  if (!req.file?.buffer) {
    res.status(400).json({ error: 'Upload a Govt GSTR-2B JSON file' });
    return;
  }
  let portal: Gstr2bInvoice[] = [];
  try {
    const parsed = JSON.parse(req.file.buffer.toString('utf8'));
    const b2b = parsed?.data?.docdata?.b2b || parsed?.b2b || [];
    for (const sup of b2b) {
      for (const inv of sup.inv || []) {
        portal.push({
          supplier_gstin: sup.ctin || sup.gstin || '',
          inv_number: inv.inum || '',
          taxable_amount: Number(inv.txval || inv.val || 0),
          tax_amount: Number(inv.igst || 0) + Number(inv.cgst || 0) + Number(inv.sgst || 0),
          total_amount: Number(inv.val || 0),
        });
      }
    }
  } catch {
    res.status(400).json({ error: 'Invalid GSTR-2B JSON format' });
    return;
  } finally {
    (req.file as unknown as { buffer: Buffer | null }).buffer = null;
  }

  const supabase = getSupabaseAdmin()!;
  const { data: bills, error } = await supabase
    .from('purchase_bills')
    .select('supplier_gstin, supplier_inv_no, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount')
    .eq('client_id', req.staff!.clientId);

  const books: Gstr2bInvoice[] = isMissingSchemaError(error)
    ? []
    : (bills || []).map((b) => ({
        supplier_gstin: b.supplier_gstin || '',
        inv_number: b.supplier_inv_no,
        taxable_amount: Number(b.taxable_amount || 0),
        tax_amount: Number(b.cgst_amount || 0) + Number(b.sgst_amount || 0) + Number(b.igst_amount || 0),
        total_amount: Number(b.total_amount || 0),
      }));

  const out = reconcileGstr2b(books, portal);
  res.json({ ok: true, ...out, portalCount: portal.length, booksCount: books.length });
});

// ── PDC CHEQUES LIFECYCLE ─────────────────────────────────────────────────────
phase4Router.get('/pdc', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('pdc_cheques')
    .select('*, parties(name), bank_accounts(account_name)')
    .eq('client_id', req.staff!.clientId)
    .order('cheque_date', { ascending: true });
  if (isMissingSchemaError(error)) {
    res.json({ ok: true, migrationPending: true, pdcs: [] });
    return;
  }
  res.json({ ok: true, pdcs: data || [] });
});

phase4Router.post('/pdc', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('pdc_cheques')
    .insert({
      client_id: req.staff!.clientId,
      party_id: req.body?.party_id,
      bank_account_id: req.body?.bank_account_id || null,
      cheque_number: String(req.body?.cheque_number || '').trim(),
      drawer_bank: req.body?.drawer_bank || null,
      cheque_date: req.body?.cheque_date || istToday(),
      amount: Number(req.body?.amount || 0),
      book_type: req.body?.book_type === 'memo' ? 'memo' : 'gst',
      note: req.body?.note || null,
    })
    .select('*')
    .single();
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.status(201).json({ ok: true, pdc: data });
});

phase4Router.post('/pdc/:id/status', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const id = String(req.params.id);
  const nextStatus = String(req.body?.status || '');
  if (!['deposited', 'cleared', 'bounced'].includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  if (nextStatus === 'bounced') {
    const { data, error } = await supabase.rpc('bounce_pdc_atomic', {
      p_client_id: req.staff!.clientId,
      p_pdc_id: id,
      p_bounce_charges: Number(req.body?.bounce_charges || 0),
      p_staff_id: req.staff!.staffUserId,
    });
    if (error) {
      res.status(409).json({ error: error.message });
      return;
    }
    res.json({ ok: true, result: data });
    return;
  }

  await supabase.from('pdc_cheques').update({ status: nextStatus }).eq('id', id).eq('client_id', req.staff!.clientId);
  res.json({ ok: true, status: nextStatus });
});

// ── SUPPLIER PURCHASE BILLS (UNLOCKS GSTR-2B & PAYABLES) ─────────────────────
phase4Router.get('/purchases', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from('purchase_bills')
    .select('*')
    .eq('client_id', req.staff!.clientId)
    .order('bill_date', { ascending: false })
    .limit(100);
  if (isMissingSchemaError(error)) {
    res.json({ ok: true, migrationPending: true, purchases: [] });
    return;
  }
  res.json({ ok: true, purchases: data || [] });
});

phase4Router.post('/purchases', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const supplierName = String(req.body?.supplier_name || '').trim();
  const invNo = String(req.body?.supplier_inv_no || '').trim();
  if (!supplierName || !invNo) {
    res.status(400).json({ error: 'Supplier name and bill/invoice number are required' });
    return;
  }
  const taxable = Number(req.body?.taxable_amount || 0);
  const cgst = Number(req.body?.cgst_amount || 0);
  const sgst = Number(req.body?.sgst_amount || 0);
  const igst = Number(req.body?.igst_amount || 0);
  const total = Number(req.body?.total_amount || taxable + cgst + sgst + igst);

  const { data, error } = await supabase
    .from('purchase_bills')
    .insert({
      client_id: req.staff!.clientId,
      supplier_party_id: req.body?.supplier_party_id || null,
      supplier_name: supplierName,
      supplier_gstin: req.body?.supplier_gstin ? String(req.body.supplier_gstin).trim().toUpperCase() : null,
      supplier_inv_no: invNo,
      bill_date: req.body?.bill_date || istToday(),
      taxable_amount: Math.round(taxable * 100) / 100,
      cgst_amount: Math.round(cgst * 100) / 100,
      sgst_amount: Math.round(sgst * 100) / 100,
      igst_amount: Math.round(igst * 100) / 100,
      total_amount: Math.round(total * 100) / 100,
      created_by: req.staff!.staffUserId,
    })
    .select('*')
    .single();
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.status(201).json({ ok: true, purchase: data });
});

// ── LR / TRANSPORTER / POD DISPATCH UPDATE ────────────────────────────────────
phase4Router.patch('/orders/:id/dispatch', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const docId = String(req.params.id);
  const update: Record<string, unknown> = {};
  if (req.body?.transporter_name !== undefined) update.transporter_name = String(req.body.transporter_name || '').trim() || null;
  if (req.body?.lr_number !== undefined) update.lr_number = String(req.body.lr_number || '').trim() || null;
  if (req.body?.vehicle_no !== undefined) update.return_note = `Vehicle: ${String(req.body.vehicle_no).trim()}`;
  const { data, error } = await supabase
    .from('documents')
    .update(update)
    .eq('id', docId)
    .eq('client_id', req.staff!.clientId)
    .select('id, lr_number, transporter_name')
    .single();
  if (isMissingSchemaError(error)) {
    res.status(409).json({ error: 'Run ALL_PHASE2A_TO_4_MASTER.sql in Supabase first.', migrationPending: true });
    return;
  }
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true, document: data });
});
