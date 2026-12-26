import { Router, Response } from 'express';
import { z } from 'zod';
import { AuthedRequest, requireStaffAuth } from '../middleware/auth';
import { getSupabaseAdmin } from '../lib/supabase';
import {
  calculateLinePricing,
  calculateCommissionAmount,
  checkEInvoiceGuard,
  PricingRule,
} from '../services/pricingEngine';
import { generateDocumentPdfBuffer } from '../services/pdfGenerator';
import { sendStaffWhatsAppLink } from './whatsapp';
import { isMissingSchemaError } from '../lib/dbErrors';
import { checkGstPeriodLock } from '../lib/gstLock';
import crypto from 'crypto';

export const ordersRouter = Router();

const checkDuplicateSchema = z.object({
  party_id: z.string().uuid(),
  items: z.array(z.object({ item_id: z.string().uuid(), qty: z.number().positive() })).min(1),
});

const createOrderSchema = z.object({
  party_id: z.string().uuid(),
  referrer_party_id: z.string().uuid().nullable().optional(),
  doc_type: z.enum(['challan', 'invoice']),
  idempotency_key: z.string().uuid(),
  wa_draft_id: z.string().uuid().nullable().optional(),
  allow_msp_override: z.boolean().optional(),
  tax_inclusive: z.boolean().optional(),
  extra_charges: z
    .object({
      freight: z.number().nonnegative().optional(),
      hamali: z.number().nonnegative().optional(),
      cutting: z.number().nonnegative().optional(),
      round_off: z.number().optional(),
    })
    .optional(),
  items: z
    .array(
      z.object({
        item_id: z.string().uuid(),
        batch_id: z.string().uuid().nullable().optional(),
        shade_code: z.string().nullable().optional(),
        qty: z.number().positive(),
        uom: z.string().min(1),
        manual_discount_pct: z.number().min(0).max(100).nullable().optional(),
        manual_unit_rate: z.number().nonnegative().nullable().optional(),
      })
    )
    .min(1),
  commissions: z
    .array(
      z.object({
        beneficiary_party_id: z.string().uuid(),
        beneficiary_role: z.enum(['buyer', 'referrer']),
        calc_mode: z.enum(['pct_taxable', 'flat_per_uom']),
        rate_value: z.number().nonnegative(),
      })
    )
    .optional(),
});

const approveSchema = z.object({
  document_id: z.string().uuid(),
  instant_cash: z
    .object({
      bank_account_id: z.string().uuid(),
      payment_mode: z.enum(['cash', 'upi', 'neft_rtgs', 'cheque', 'card']).default('cash'),
      reference_no: z.string().max(100).optional(),
    })
    .optional(),
});

const clubToInvoiceSchema = z.object({
  party_id: z.string().uuid(),
  invoice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(400).optional(),
  dc_items: z
    .array(
      z.object({
        dc_item_id: z.string().uuid(),
        qty: z.number().positive(),
        unit_rate: z.number().nonnegative().optional(),
      })
    )
    .min(1),
});

// POST /orders/check-duplicate — 30-min Soft Warning (Section 3.4b)
ordersRouter.post('/check-duplicate', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = checkDuplicateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid duplicate check payload' });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();

  const { data: recentDocs } = await supabase
    .from('documents')
    .select('id, doc_number, created_at, document_items(item_id, qty)')
    .eq('client_id', clientId)
    .eq('party_id', parsed.data.party_id)
    .eq('status', 'approved')
    .in('doc_type', ['challan', 'invoice'])
    .gte('created_at', since);

  const matches: Array<{ document_id: string; doc_number: string | null; item_id: string; qty: number }> = [];
  for (const doc of recentDocs || []) {
    const docItems = Array.isArray(doc.document_items) ? doc.document_items : [];
    for (const incoming of parsed.data.items) {
      const hit = docItems.find(
        (di: { item_id: string; qty: number }) =>
          di.item_id === incoming.item_id && Number(di.qty) === Number(incoming.qty)
      );
      if (hit) {
        matches.push({
          document_id: doc.id,
          doc_number: doc.doc_number,
          item_id: incoming.item_id,
          qty: incoming.qty,
        });
      }
    }
  }

  res.json({ hasDuplicateWarning: matches.length > 0, matches });
});

// POST /orders — Creates a draft document using Pricing Waterfall + Hidden Commissions
ordersRouter.post('/', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const body = parsed.data;
  const orderBook = body.doc_type === 'challan' ? 'memo' : 'gst';
  const lockCheck = await checkGstPeriodLock(supabase, clientId, orderBook, new Date().toISOString().slice(0, 10));
  if (lockCheck.locked) {
    res.status(403).json({
      error: `GST period is locked until ${lockCheck.lockUntil}. Unlock in Settings → CA & GST to create GST bills.`,
      code: 'GST_PERIOD_LOCKED',
    });
    return;
  }

  // Check idempotency hard block first
  const { data: existingDoc } = await supabase
    .from('documents')
    .select('id, doc_number, status, total_amount')
    .eq('client_id', clientId)
    .eq('idempotency_key', body.idempotency_key)
    .maybeSingle();

  if (existingDoc) {
    res.json({ ok: true, idempotentHit: true, document: existingDoc });
    return;
  }

  const [{ data: client }, { data: party }, { data: rules }, { data: catalogItems }] =
    await Promise.all([
      supabase.from('clients').select('*').eq('id', clientId).single(),
      supabase.from('parties').select('*').eq('id', body.party_id).eq('client_id', clientId).single(),
      supabase
        .from('party_pricing_rules')
        .select('scope_type, item_id, brand, category, discount_pct')
        .eq('client_id', clientId)
        .eq('party_id', body.party_id),
      supabase
        .from('client_items')
        .select('id, item_name, brand, category, mrp, min_selling_price, gst_rate')
        .eq('client_id', clientId)
        .in(
          'id',
          body.items.map((i) => i.item_id)
        ),
    ]);

  if (!client || !party) {
    res.status(404).json({ error: 'Client or Party not found' });
    return;
  }

  const clientTpl = (client.template_settings as Record<string, unknown> | null) || {};
  const pricingEnabled = clientTpl.pricing_enabled !== false;

  if (!pricingEnabled && body.doc_type === 'invoice') {
    res.status(422).json({
      error:
        'Inventory Pricing is turned off. Issue a Delivery Challan instead, or enable pricing in Settings.',
      code: 'PRICING_DISABLED',
    });
    return;
  }

  // Over-5 Cr E-Invoice Safeguard
  const guard = checkEInvoiceGuard({
    einvoiceRequired: Boolean(client.einvoice_required),
    docType: body.doc_type,
    partyGstin: party.gstin,
  });
  if (!guard.allowed) {
    res.status(422).json({ error: guard.reason, code: 'E_INVOICE_BLOCK' });
    return;
  }

  const isInterstate =
    Boolean(party.state && client.state) &&
    party.state.trim().toLowerCase() !== client.state.trim().toLowerCase();

  const itemMap = new Map((catalogItems || []).map((c) => [c.id, c]));
  const computedLines = [];
  let subtotalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  let totalAmount = 0;
  let totalQty = 0;

  for (const line of body.items) {
    const sku = itemMap.get(line.item_id);
    if (!sku) {
      res.status(400).json({ error: `Item not found: ${line.item_id}` });
      return;
    }

    if (!pricingEnabled) {
      totalQty += line.qty;
      computedLines.push({
        client_id: clientId,
        item_id: sku.id,
        batch_id: line.batch_id || null,
        shade_code: line.shade_code || null,
        qty: line.qty,
        uom: line.uom,
        mrp: 0,
        discount_pct: 0,
        unit_rate: 0,
        taxable_value: 0,
        gst_rate: Number(sku.gst_rate ?? 0),
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        line_total: 0,
      });
      continue;
    }

    const pricing = calculateLinePricing({
      item_id: sku.id,
      brand: sku.brand,
      category: sku.category,
      mrp: Number(sku.mrp ?? 0),
      min_selling_price: sku.min_selling_price != null ? Number(sku.min_selling_price) : null,
      gst_rate: Number(sku.gst_rate ?? 18),
      qty: line.qty,
      party_default_discount_pct: Number(party.default_discount_pct ?? 0),
      party_rules: (rules || []) as PricingRule[],
      manual_discount_pct: line.manual_discount_pct,
      manual_unit_rate: line.manual_unit_rate,
      is_interstate: isInterstate,
      tax_inclusive: body.tax_inclusive,
    });

    if (pricing.msp_violation && !body.allow_msp_override) {
      res.status(422).json({
        error: `Unit rate Rs ${pricing.unit_rate} is below MSP floor Rs ${sku.min_selling_price} for ${sku.item_name}`,
        code: 'MSP_VIOLATION',
      });
      return;
    }

    subtotalTaxable += pricing.taxable_value;
    totalCgst += pricing.cgst_amount;
    totalSgst += pricing.sgst_amount;
    totalIgst += pricing.igst_amount;
    totalAmount += pricing.line_total;
    totalQty += line.qty;

    computedLines.push({
      client_id: clientId,
      item_id: sku.id,
      batch_id: line.batch_id || null,
      shade_code: line.shade_code || null,
      qty: line.qty,
      uom: line.uom,
      mrp: pricing.mrp,
      discount_pct: pricing.discount_pct,
      unit_rate: pricing.unit_rate,
      taxable_value: pricing.taxable_value,
      gst_rate: Number(sku.gst_rate ?? 18),
      cgst_amount: pricing.cgst_amount,
      sgst_amount: pricing.sgst_amount,
      igst_amount: pricing.igst_amount,
      line_total: pricing.line_total,
    });
  }

  const ec = body.extra_charges || {};
  const freight = Math.max(0, Number(ec.freight || 0));
  const hamali = Math.max(0, Number(ec.hamali || 0));
  const cutting = Math.max(0, Number(ec.cutting || 0));
  const roundOff = Number(ec.round_off || 0);
  const chargesSum = freight + hamali + cutting + roundOff;
  const chargeParts: string[] = [];
  if (freight > 0) chargeParts.push(`Freight ₹${freight}`);
  if (hamali > 0) chargeParts.push(`Hamali ₹${hamali}`);
  if (cutting > 0) chargeParts.push(`Cutting ₹${cutting}`);
  if (Math.abs(roundOff) >= 0.01) chargeParts.push(`Round-off ₹${roundOff}`);

  const { data: doc, error: docErr } = await supabase
    .from('documents')
    .insert({
      client_id: clientId,
      doc_type: body.doc_type,
      book_type: body.doc_type === 'challan' ? 'memo' : 'gst',
      status: 'draft',
      party_id: body.party_id,
      referrer_party_id: body.referrer_party_id || null,
      idempotency_key: body.idempotency_key,
      wa_draft_id: body.wa_draft_id || null,
      subtotal_taxable: Math.round(subtotalTaxable * 100) / 100,
      total_cgst: Math.round(totalCgst * 100) / 100,
      total_sgst: Math.round(totalSgst * 100) / 100,
      total_igst: Math.round(totalIgst * 100) / 100,
      total_amount: Math.round((totalAmount + chargesSum) * 100) / 100,
      return_note: chargeParts.length > 0 ? chargeParts.join(' · ') : null,
      created_by: staffUserId,
    })
    .select('*')
    .single();

  if (docErr || !doc) {
    res.status(500).json({ error: docErr?.message || 'Failed to create document' });
    return;
  }

  await supabase
    .from('document_items')
    .insert(computedLines.map((l) => ({ ...l, document_id: doc.id })));

  // Hidden commission ledger entries (never shown on customer bill)
  if (body.commissions && body.commissions.length > 0) {
    const ledgerRows = body.commissions
      .filter((c) => c.rate_value > 0)
      .map((c) => ({
        client_id: clientId,
        document_id: doc.id,
        beneficiary_party_id: c.beneficiary_party_id,
        beneficiary_role: c.beneficiary_role,
        calc_mode: c.calc_mode,
        rate_value: c.rate_value,
        commission_amount: calculateCommissionAmount({
          ...c,
          taxable_value: subtotalTaxable,
          total_qty: totalQty,
        }),
      }));

    if (ledgerRows.length > 0) {
      await supabase.from('commission_ledger').insert(ledgerRows);
    }
  }

  res.status(201).json({ ok: true, document: doc });
});

const assetCache = new Map<string, { buf: Buffer; expiresAt: number }>();

async function downloadCachedAsset(
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  path: unknown
): Promise<Buffer | null> {
  if (!path || typeof path !== 'string') return null;
  const hit = assetCache.get(path);
  if (hit && Date.now() < hit.expiresAt) return hit.buf;
  const { data: blob } = await supabase.storage.from('documents').download(path);
  if (!blob) return null;
  const buf = Buffer.from(await blob.arrayBuffer());
  assetCache.set(path, { buf, expiresAt: Date.now() + 5 * 60 * 1000 });
  return buf;
}

// POST /orders/approve — Atomic stock deduction + PDF generation + Storage upload + Staff WA link
ordersRouter.post('/approve', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = approveSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid approve payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const { document_id } = parsed.data;

  const { data: docMeta } = await supabase
    .from('documents')
    .select('doc_type, book_type, created_at')
    .eq('id', document_id)
    .eq('client_id', clientId)
    .maybeSingle();

  if (docMeta) {
    const docBook = docMeta.doc_type === 'challan' || docMeta.book_type === 'memo' ? 'memo' : 'gst';
    const lockCheck = await checkGstPeriodLock(supabase, clientId, docBook, String(docMeta.created_at || ''));
    if (lockCheck.locked) {
      res.status(403).json({
        error: `GST period is locked until ${lockCheck.lockUntil}. Unlock in Settings → CA & GST to approve this GST bill.`,
        code: 'GST_PERIOD_LOCKED',
      });
      return;
    }
  }

  const { data: rpcResult, error: rpcErr } = await supabase.rpc('deduct_stock_atomic', {
    p_client_id: clientId,
    p_document_id: document_id,
    p_staff_user_id: staffUserId,
  });

  if (rpcErr) {
    res.status(409).json({ error: rpcErr.message });
    return;
  }

  // Fetch full approved document for PDF generation
  const { data: fullDoc } = await supabase
    .from('documents')
    .select(
      '*, clients(business_name, gstin, city, template_settings), parties!documents_party_id_fkey(name, phone, gstin, address), document_items(*, client_items(item_name, hsn_code))'
    )
    .eq('id', document_id)
    .eq('client_id', clientId)
    .single();

  let signedPdfUrl: string | null = null;
  if (fullDoc) {
    const clientInfo = Array.isArray(fullDoc.clients) ? fullDoc.clients[0] : fullDoc.clients;
    const partyInfo = Array.isArray(fullDoc.parties) ? fullDoc.parties[0] : fullDoc.parties;
    const lines = Array.isArray(fullDoc.document_items) ? fullDoc.document_items : [];
    const tpl = (clientInfo?.template_settings as Record<string, unknown> | null) || null;

    // Fetch logo & signature in parallel using 5-minute in-memory cache
    const [logoBuffer, signatureBuffer] = await Promise.all([
      downloadCachedAsset(supabase, tpl?.logo_path),
      downloadCachedAsset(supabase, tpl?.signature_path),
    ]);

    const pdfBuffer = await generateDocumentPdfBuffer({
      docType: fullDoc.doc_type,
      docNumber: fullDoc.doc_number || 'DRAFT',
      docDate: String(fullDoc.created_at).slice(0, 10),
      businessName: clientInfo?.business_name || 'Distributor',
      businessGstin: clientInfo?.gstin,
      businessCity: clientInfo?.city,
      partyName: partyInfo?.name || 'Walk-in',
      partyPhone: partyInfo?.phone || null,
      partyGstin: partyInfo?.gstin,
      partyAddress: partyInfo?.address,
      templateSettings: tpl,
      logoBuffer,
      signatureBuffer,
      items: lines.map((l: Record<string, unknown>) => {
        const ci = Array.isArray(l.client_items) ? l.client_items[0] : (l.client_items as Record<string, unknown> | null);
        return {
          itemName: String(ci?.item_name || 'Item'),
          hsnCode: ci?.hsn_code ? String(ci.hsn_code) : null,
          shadeCode: l.shade_code ? String(l.shade_code) : null,
          qty: Number(l.qty),
          uom: String(l.uom),
          mrp: Number(l.mrp),
          discountPct: Number(l.discount_pct),
          unitRate: Number(l.unit_rate),
          gstRate: Number(l.gst_rate),
          lineTotal: Number(l.line_total),
        };
      }),
      subtotalTaxable: Number(fullDoc.subtotal_taxable),
      totalCgst: Number(fullDoc.total_cgst),
      totalSgst: Number(fullDoc.total_sgst),
      totalIgst: Number(fullDoc.total_igst),
      totalAmount: Number(fullDoc.total_amount),
    });

    const storagePath = `${clientId}/${document_id}.pdf`;
    const { error: uploadErr } = await supabase.storage
      .from('documents')
      .upload(storagePath, pdfBuffer, { contentType: 'application/pdf', upsert: true });

    // Parallelize pdf_path DB save, signed URL creation, and WhatsApp draft status update
    const [, signedRes, draftRes] = await Promise.all([
      !uploadErr
        ? supabase.from('documents').update({ pdf_path: storagePath }).eq('id', document_id)
        : Promise.resolve(null),
      !uploadErr
        ? supabase.storage.from('documents').createSignedUrl(storagePath, 60 * 60 * 24 * 7)
        : Promise.resolve({ data: null }),
      fullDoc.wa_draft_id
        ? supabase
            .from('whatsapp_drafts')
            .update({ status: 'approved', linked_document_id: document_id })
            .eq('id', fullDoc.wa_draft_id)
            .select('sender_phone')
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    signedPdfUrl = signedRes?.data?.signedUrl || null;

    // Fire-and-forget WhatsApp confirmation so Meta Graph API latency never slows down the counter UI
    const draftPhone = draftRes?.data?.sender_phone;
    if (draftPhone && signedPdfUrl) {
      const showAmt =
        tpl?.pricing_enabled !== false &&
        (fullDoc.doc_type === 'invoice' || tpl?.show_prices_on_dc !== false) &&
        Number(fullDoc.total_amount) > 0;
      const amtSuffix = showAmt ? ` (Rs ${Number(fullDoc.total_amount).toFixed(2)})` : '';
      void sendStaffWhatsAppLink(
        draftPhone,
        `Approved ${fullDoc.doc_number} for ${partyInfo?.name || 'Party'}${amtSuffix}.\nPDF Link: ${signedPdfUrl}`
      );
    }
  }

  let instantCashVoucher: Record<string, unknown> | null = null;
  if (parsed.data.instant_cash && fullDoc && Number(fullDoc.total_amount || 0) > 0) {
    const bookType = fullDoc.doc_type === 'challan' ? 'memo' : 'gst';
    const { data: vchData, error: vchErr } = await supabase.rpc('record_voucher_atomic', {
      p_client_id: clientId,
      p_voucher_type: 'receipt',
      p_book_type: bookType,
      p_voucher_date: new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10),
      p_party_id: fullDoc.party_id,
      p_bank_account_id: parsed.data.instant_cash.bank_account_id,
      p_contra_to_account_id: null,
      p_payment_mode: parsed.data.instant_cash.payment_mode,
      p_reference_no: parsed.data.instant_cash.reference_no || null,
      p_expense_category: null,
      p_amount: Number(fullDoc.total_amount),
      p_narration: `Instant counter payment for ${fullDoc.doc_number || 'order'}`,
      p_idempotency_key: crypto.randomUUID(),
      p_created_by: staffUserId,
      p_pending_handover: false,
      p_allocations: [{ document_id: fullDoc.id, amount: Number(fullDoc.total_amount) }],
    });
    if (!vchErr && vchData) {
      instantCashVoucher = vchData as Record<string, unknown>;
    }
  }

  res.json({ ok: true, result: rpcResult, pdf_url: signedPdfUrl, instant_cash_voucher: instantCashVoucher });
});

// POST /orders/club-to-invoice — Club or partially convert approved DCs -> 1 GST Tax Invoice
ordersRouter.post('/club-to-invoice', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = clubToInvoiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid club-to-invoice payload', details: parsed.error.flatten() });
    return;
  }

  const supabase = getSupabaseAdmin()!;
  const { clientId, staffUserId } = req.staff!;
  const b = parsed.data;

  const { data, error } = await supabase.rpc('club_or_convert_dcs_to_invoice_atomic', {
    p_client_id: clientId,
    p_party_id: b.party_id,
    p_dc_items: b.dc_items,
    p_invoice_date: b.invoice_date || null,
    p_notes: b.notes || null,
    p_created_by: staffUserId,
  });

  if (isMissingSchemaError(error)) {
    res.status(409).json({
      error: 'Please run migration 005_phase2b_khata_quotes_clubbing.sql in Supabase SQL Editor first.',
      migrationPending: true,
    });
    return;
  }

  if (error) {
    res.status(409).json({ error: error.message });
    return;
  }

  res.status(201).json({ ok: true, result: data });
});

// GET /orders/:id/pdf — Returns fresh signed PDF URL for staff sharing
ordersRouter.get('/:id/pdf', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const docId = String(req.params.id);

  const { data: doc } = await supabase
    .from('documents')
    .select('pdf_path, doc_number')
    .eq('id', docId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (!doc?.pdf_path) {
    res.status(404).json({ error: 'PDF not generated for this document yet' });
    return;
  }

  const { data: signed, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(doc.pdf_path, 60 * 60);

  if (error || !signed) {
    res.status(500).json({ error: error?.message || 'Failed to sign PDF URL' });
    return;
  }

  res.json({ ok: true, doc_number: doc.doc_number, pdf_url: signed.signedUrl });
});

// POST /orders/:id/cancel — Owner cancels an approved bill/DC, restores batch stock, and clears pending commission
ordersRouter.post('/:id/cancel', requireStaffAuth, async (req: AuthedRequest, res: Response) => {
  if (req.staff!.role !== 'owner') {
    res.status(403).json({ error: 'Only Owner can cancel an approved bill or challan' });
    return;
  }
  const supabase = getSupabaseAdmin()!;
  const { clientId } = req.staff!;
  const docId = String(req.params.id);

  const { data: doc, error: fetchErr } = await supabase
    .from('documents')
    .select('id, doc_type, book_type, status, created_at, document_items(item_id, batch_id, qty)')
    .eq('id', docId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (fetchErr || !doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  if (doc.status === 'cancelled') {
    res.status(400).json({ error: 'Document is already cancelled' });
    return;
  }

  const docBook = doc.doc_type === 'challan' || doc.book_type === 'memo' ? 'memo' : 'gst';
  const lockCheck = await checkGstPeriodLock(supabase, clientId, docBook, String(doc.created_at || ''));
  if (lockCheck.locked) {
    res.status(403).json({
      error: `GST period is locked until ${lockCheck.lockUntil}. Cannot cancel locked GST bill.`,
      code: 'GST_PERIOD_LOCKED',
    });
    return;
  }

  // Restore stock for approved sales/challans
  if (doc.status === 'approved' && (doc.doc_type === 'invoice' || doc.doc_type === 'challan')) {
    const items = Array.isArray(doc.document_items) ? doc.document_items : [];
    for (const line of items as Array<{ item_id: string; batch_id: string | null; qty: number }>) {
      if (line.batch_id) {
        const { data: b } = await supabase
          .from('item_batches')
          .select('id, qty_available')
          .eq('id', line.batch_id)
          .eq('client_id', clientId)
          .maybeSingle();
        if (b) {
          await supabase
            .from('item_batches')
            .update({ qty_available: Math.round((Number(b.qty_available || 0) + Number(line.qty || 0)) * 1000) / 1000 })
            .eq('id', b.id);
        }
      }
    }
  }

  // Delete unpaid pending commissions linked to this cancelled bill
  await supabase
    .from('commission_ledger')
    .delete()
    .eq('client_id', clientId)
    .eq('document_id', docId)
    .eq('payout_status', 'pending');

  const { error: updErr } = await supabase
    .from('documents')
    .update({ status: 'cancelled' })
    .eq('id', docId)
    .eq('client_id', clientId);

  if (updErr) {
    res.status(500).json({ error: updErr.message });
    return;
  }

  res.json({ ok: true, cancelledId: docId });
});
