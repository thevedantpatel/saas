import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import { isMissingSchemaError } from '../lib/dbErrors';
import { computeDualBookSummary } from '../services/dualBook';

export const parties360Router = Router();

const siteSchema = z.object({
  site_name: z.string().min(1).max(120),
  address: z.string().max(300).optional().nullable(),
  contact_name: z.string().max(120).optional().nullable(),
  contact_phone: z.string().max(30).optional().nullable(),
});

const noteSchema = z.object({
  note_text: z.string().min(1).max(1000),
  follow_up_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  source: z.enum(['typed', 'voice_memo']).default('typed'),
});

// GET /parties/:id/360
parties360Router.get('/:id/360', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId, role } = req.staff!;
  const partyId = String(req.params.id);

  const [partyRes, docsRes, vchRes, rulesRes, sitesRes, notesRes, referredRes] = await Promise.all([
    supabase.from('parties').select('*').eq('id', partyId).eq('client_id', clientId).maybeSingle(),
    supabase
      .from('documents')
      .select('id, doc_number, doc_type, book_type, total_amount, paid_amount, status, created_at, return_note')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('vouchers')
      .select('id, voucher_number, voucher_type, book_type, payment_mode, amount, voucher_date, narration, approval_status, created_at')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('party_pricing_rules')
      .select('*, client_items(item_name)')
      .eq('client_id', clientId)
      .eq('party_id', partyId),
    supabase
      .from('party_sites')
      .select('*')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('party_notes')
      .select('*, staff_users(name)')
      .eq('client_id', clientId)
      .eq('party_id', partyId)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('parties')
      .select('id, name, party_type, phone')
      .eq('client_id', clientId)
      .eq('referred_by_party_id', partyId),
  ]);

  if (!partyRes.data) {
    res.status(404).json({ error: 'Party not found' });
    return;
  }

  const party = partyRes.data;
  const docs = isMissingSchemaError(docsRes.error) ? [] : docsRes.data || [];
  const vouchers = isMissingSchemaError(vchRes.error) ? [] : vchRes.data || [];
  const sites = isMissingSchemaError(sitesRes.error) ? [] : sitesRes.data || [];
  const notes = isMissingSchemaError(notesRes.error) ? [] : notesRes.data || [];
  const referredParties = isMissingSchemaError(referredRes.error) ? [] : referredRes.data || [];

  const dcIds = docs.filter((d) => d.doc_type === 'challan').map((d) => d.id);
  let dcLinks: Array<{ dc_document_id: string; invoice_document_id: string; converted_amount: number }> = [];
  if (dcIds.length > 0) {
    const lnkRes = await supabase
      .from('dc_invoice_links')
      .select('dc_document_id, invoice_document_id, converted_amount')
      .eq('client_id', clientId)
      .in('dc_document_id', dcIds);
    if (!isMissingSchemaError(lnkRes.error) && lnkRes.data) {
      dcLinks = lnkRes.data as Array<{
        dc_document_id: string;
        invoice_document_id: string;
        converted_amount: number;
      }>;
    }
  }

  const summary = computeDualBookSummary(
    docs.map((d) => ({
      id: d.id,
      doc_type: d.doc_type as 'challan' | 'invoice' | 'return',
      book_type: d.doc_type === 'challan' || d.book_type === 'memo' ? 'memo' : 'gst',
      total_amount: Number(d.total_amount || 0),
    })),
    vouchers.map((v) => ({
      voucher_type: v.voucher_type as 'receipt' | 'payment' | 'expense' | 'contra',
      book_type: v.book_type === 'memo' ? 'memo' : 'gst',
      amount: Number(v.amount || 0),
      approval_status: v.approval_status,
    })),
    dcLinks,
    Number(party.opening_balance || 0)
  );

  // Build unified chronological timeline
  const timeline: Array<{ id: string; kind: string; title: string; subtitle: string; amount?: number; ts: string }> = [];
  for (const d of docs) {
    timeline.push({
      id: `doc-${d.id}`,
      kind: d.doc_type,
      title: `${d.doc_number || d.doc_type}`,
      subtitle: d.doc_type === 'invoice' ? 'GST Tax Invoice' : d.doc_type === 'return' ? 'Return / Credit Note' : 'Delivery Challan (Memo)',
      amount: Number(d.total_amount || 0),
      ts: String(d.created_at),
    });
  }
  for (const v of vouchers) {
    timeline.push({
      id: `vch-${v.id}`,
      kind: v.voucher_type,
      title: `${v.voucher_number} (${String(v.payment_mode || '').toUpperCase()})`,
      subtitle: v.narration || v.voucher_type,
      amount: Number(v.amount || 0),
      ts: String(v.created_at),
    });
  }
  for (const n of notes) {
    const sObj = Array.isArray(n.staff_users) ? n.staff_users[0] : n.staff_users;
    timeline.push({
      id: `note-${n.id}`,
      kind: n.source === 'voice_memo' ? 'voice_memo' : 'note',
      title: n.source === 'voice_memo' ? 'Voice Memo' : 'Note',
      subtitle: `${n.note_text}${sObj?.name ? ` — ${sObj.name}` : ''}`,
      ts: String(n.created_at),
    });
  }
  timeline.sort((a, b) => b.ts.localeCompare(a.ts));

  // Hide commission rules from non-owner roles
  const rules = (rulesRes.data || []).filter((r) => {
    if (role === 'owner') return true;
    return (r as { rule_kind?: string }).rule_kind !== 'commission';
  });

  res.json({
    ok: true,
    migrationPending: isMissingSchemaError(sitesRes.error) || isMissingSchemaError(notesRes.error),
    party,
    summary,
    timeline: timeline.slice(0, 50),
    sites,
    notes,
    rules,
    referredParties,
  });
});

// POST /parties/:id/sites
parties360Router.post('/:id/sites', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = siteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid site payload' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const { data, error } = await supabase
    .from('party_sites')
    .insert({ client_id: clientId, party_id: String(req.params.id), ...parsed.data })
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
  res.status(201).json({ ok: true, site: data });
});

// DELETE /parties/:id/sites/:siteId
parties360Router.delete('/:id/sites/:siteId', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  await supabase
    .from('party_sites')
    .update({ is_active: false })
    .eq('id', String(req.params.siteId))
    .eq('client_id', clientId);
  res.json({ ok: true });
});

// POST /parties/:id/notes
parties360Router.post('/:id/notes', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = noteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid note payload' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const { data, error } = await supabase
    .from('party_notes')
    .insert({
      client_id: clientId,
      party_id: String(req.params.id),
      ...parsed.data,
      created_by: staffUserId,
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
  res.status(201).json({ ok: true, note: data });
});
