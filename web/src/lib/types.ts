export interface ClientTemplateSettings {
  pricing_enabled?: boolean;
  show_prices_on_dc?: boolean;
  show_mrp_on_dc?: boolean;
  show_discount_on_dc?: boolean;
  show_hsn?: boolean;
  show_shade?: boolean;
  dc_title?: string;
  dc_godown_location?: string;
  dc_receiver_declaration?: string;
  auto_print_on_approve?: boolean;
  [key: string]: unknown;
}

export interface ClientRecord {
  id: string;
  business_name: string;
  gstin: string | null;
  city: string;
  state: string;
  einvoice_required: boolean;
  template_settings?: ClientTemplateSettings | null;
}

export interface StaffProfile {
  id: string;
  client_id: string;
  name: string;
  phone_number: string;
  role: 'owner' | 'counter' | 'godown' | 'salesman' | 'ca_readonly';
  clients?: ClientRecord | ClientRecord[] | null;
}

export interface MasterCatalogItem {
  id: string;
  category: string;
  brand: string;
  item_name: string;
  hsn_code: string | null;
  gst_rate: number | null;
  base_uom: string;
  specs?: Record<string, unknown> | null;
}

export interface ItemBatch {
  id: string;
  item_id: string;
  batch_shade_code: string;
  rack_location: string | null;
  qty_available: number;
  qty_damaged: number;
}

export interface ClientItem {
  id: string;
  client_id: string;
  tally_item_name: string | null;
  item_name: string;
  category: string;
  brand: string | null;
  hsn_code: string | null;
  gst_rate: number;
  mrp: number | null;
  base_uom: string;
  alt_uom: string | null;
  conversion_factor: number | null;
  track_batch_shade: boolean;
  min_selling_price: number | null;
  default_discount_pct: number;
  min_stock_alert: number;
  default_rack: string | null;
  ai_aliases: string[];
  item_batches?: ItemBatch[];
}

export interface Party {
  id: string;
  client_id: string;
  name: string;
  party_type: 'dealer' | 'contractor' | 'walk_in' | 'architect' | 'carpenter';
  phone: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  default_discount_pct: number;
}

export interface PartyPricingRule {
  id: string;
  party_id: string;
  scope_type: 'item' | 'brand' | 'category';
  item_id: string | null;
  brand: string | null;
  category: string | null;
  discount_pct: number;
}

export interface WhatsAppDraft {
  id: string;
  sender_phone: string;
  raw_text: string | null;
  party_id: string | null;
  status: string;
  created_at: string;
  parsed_json: {
    party_hint?: string | null;
    items?: Array<{
      matched_item_id: string | null;
      raw_text: string;
      qty: number;
      uom: string;
      shade_hint: string | null;
      confidence: number;
    }>;
  };
}

export interface DocumentRow {
  id: string;
  doc_number: string | null;
  doc_type: 'challan' | 'invoice' | 'return';
  status: string;
  party_id: string;
  subtotal_taxable: number;
  total_cgst: number;
  total_sgst: number;
  total_igst: number;
  total_amount: number;
  pdf_path: string | null;
  return_note: string | null;
  created_at: string;
  parties?: { name: string; gstin: string | null; phone: string | null } | null;
  document_items?: Array<{
    id: string;
    item_id: string;
    batch_id: string | null;
    shade_code: string | null;
    qty: number;
    uom: string;
    unit_rate: number;
    gst_rate: number;
    line_total: number;
    client_items?: { item_name: string } | null;
  }>;
  book_type?: 'gst' | 'memo';
  due_date?: string | null;
  paid_amount?: number;
  payment_status?: 'unpaid' | 'partial' | 'paid' | 'na';
}

export interface BankAccount {
  id: string;
  client_id: string;
  account_name: string;
  account_type: 'cash' | 'bank' | 'upi';
  bank_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  upi_id: string | null;
  opening_balance: number;
  current_balance: number;
  is_default_print: boolean;
  is_active: boolean;
}

export interface VoucherRow {
  id: string;
  voucher_number: string;
  voucher_type: 'receipt' | 'payment' | 'expense' | 'contra';
  book_type: 'gst' | 'memo';
  voucher_date: string;
  party_id: string | null;
  bank_account_id: string;
  contra_to_account_id: string | null;
  payment_mode: 'cash' | 'upi' | 'neft_rtgs' | 'cheque' | 'card';
  reference_no: string | null;
  expense_category: string | null;
  amount: number;
  approval_status: 'approved' | 'pending_handover' | 'rejected' | 'cancelled';
  narration: string | null;
  created_at: string;
  parties?: { name: string; party_type?: string } | null;
  bank_accounts?: { account_name: string; account_type: string } | null;
  staff_users?: { name: string } | null;
}

export interface GallaClosing {
  id: string;
  closing_date: string;
  cash_account_id: string;
  opening_cash: number;
  cash_in: number;
  cash_out_expenses: number;
  cash_out_payments: number;
  cash_to_bank_contra: number;
  expected_closing: number;
  counted_closing: number;
  variance: number;
  note: string | null;
  closed_at: string;
}

export interface GallaSnapshot {
  cashAccountId: string;
  cashAccountName: string;
  openingCash: number;
  cashIn: number;
  cashOutExpenses: number;
  cashOutPayments: number;
  cashToBankContra: number;
  expectedClosing: number;
  closing: GallaClosing | null;
}

export interface AccountsSummaryResponse {
  ok: boolean;
  migrationPending?: boolean;
  message?: string;
  today?: string;
  book?: 'combined' | 'gst' | 'memo';
  accounts?: BankAccount[];
  totals?: {
    moneyInToday: number;
    banksBalance: number;
    cashBalance: number;
  };
  receivables?: {
    gstDue: number;
    memoDue: number;
    totalDue: number;
    activeDue?: number;
    unpaidCount: number;
  };
  galla?: GallaSnapshot;
  pendingHandovers?: VoucherRow[];
  recentVouchers?: VoucherRow[];
}

export interface PartyUnpaidBill {
  id: string;
  doc_number: string | null;
  doc_type: string;
  book_type: 'gst' | 'memo';
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  created_at: string;
}

export interface GstinLookupResponse {
  ok: boolean;
  source: 'cache' | 'live' | 'checksum_only';
  gstin: string;
  checksum_valid: boolean;
  pan: string | null;
  entity_type: string | null;
  legal_name: string | null;
  trade_name: string | null;
  status: string | null;
  taxpayer_type: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  state_code: string | null;
  pincode: string | null;
  note?: string;
}

export interface OutstandingBillRow {
  id: string;
  doc_number: string | null;
  doc_type: string;
  book_type: 'gst' | 'memo';
  party_id: string;
  party_name: string;
  party_phone: string | null;
  total_amount: number;
  paid_amount: number;
  converted_amount: number;
  balance_due: number;
  due_date: string;
  days_overdue: number;
  aging_bucket: 'current' | '0-15' | '16-30' | '31-60' | '60+';
  created_at: string;
}

export interface OutstandingPartyRow {
  party_id: string;
  party_name: string;
  party_phone: string | null;
  party_type: string | null;
  gst_due: number;
  memo_due: number;
  total_due: number;
  overdue_due: number;
  bill_count: number;
  max_days_overdue: number;
}

export interface OutstandingsResponse {
  ok: boolean;
  migrationPending?: boolean;
  book: 'combined' | 'gst' | 'memo';
  today?: string;
  buckets: {
    current: number;
    '0-15': number;
    '16-30': number;
    '31-60': number;
    '60+': number;
    total: number;
  };
  bills: OutstandingBillRow[];
  parties: OutstandingPartyRow[];
}

export interface DaybookResponse {
  ok: boolean;
  migrationPending?: boolean;
  date: string;
  book: 'combined' | 'gst' | 'memo';
  summary: {
    totalSales: number;
    totalReturns: number;
    totalReceipts: number;
    totalPayments: number;
    totalExpenses: number;
  };
  entries: Array<{
    id: string;
    kind: string;
    ref_number: string | null;
    book_type: 'gst' | 'memo';
    party_name: string;
    mode: string;
    debit: number;
    credit: number;
    narration?: string | null;
    created_at: string;
  }>;
}

export interface QuotationRow {
  id: string;
  quote_number: string;
  party_id: string;
  site_name: string | null;
  quote_date: string;
  valid_until: string | null;
  status: 'draft' | 'sent' | 'accepted' | 'converted' | 'expired';
  subtotal_taxable: number;
  total_gst: number;
  total_amount: number;
  notes: string | null;
  converted_document_id: string | null;
  parties?: { name: string; phone?: string | null; party_type?: string | null } | null;
  quotation_items?: Array<{
    id: string;
    client_item_id: string | null;
    item_name: string;
    quantity: number;
    uom: string;
    unit_rate: number;
    discount_pct: number;
    gst_rate: number;
    line_total: number;
  }>;
}


