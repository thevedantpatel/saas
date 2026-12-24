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
  role: 'owner' | 'counter' | 'godown';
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
}
