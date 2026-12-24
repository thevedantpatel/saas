import PDFDocument from 'pdfkit';
import { DEFAULT_TEMPLATE_SETTINGS, TemplateSettings } from '../routes/settings';

export interface DocumentPdfInput {
  docType: 'challan' | 'invoice' | 'return';
  docNumber: string;
  docDate: string;
  businessName: string;
  businessGstin?: string | null;
  businessCity?: string | null;
  partyName: string;
  partyGstin?: string | null;
  partyAddress?: string | null;
  returnNote?: string | null;
  templateSettings?: TemplateSettings | null;
  logoBuffer?: Buffer | null;
  signatureBuffer?: Buffer | null;
  items: Array<{
    itemName: string;
    hsnCode?: string | null;
    shadeCode?: string | null;
    qty: number;
    uom: string;
    mrp: number;
    discountPct: number;
    unitRate: number;
    gstRate: number;
    lineTotal: number;
  }>;
  subtotalTaxable: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalAmount: number;
}

/**
 * Generates a branded binary PDF Buffer using PDFKit honoring each distributor's
 * custom logo, signature, shop address/phone, bank details, terms, and DC/Invoice column toggles.
 */
export function generateDocumentPdfBuffer(input: DocumentPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const cfg = { ...DEFAULT_TEMPLATE_SETTINGS, ...(input.templateSettings || {}) };
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const accent = cfg.accent_color || '#4F46E5';
    const title =
      input.docType === 'invoice'
        ? 'TAX INVOICE'
        : input.docType === 'return'
          ? 'RETURN RECEIPT / CREDIT NOTE'
          : 'DELIVERY CHALLAN';

    // Top branded accent stripe
    doc.rect(0, 0, 595.28, 8).fill(accent);

    // Optional Logo + Business Header
    let textStartX = 40;
    if (input.logoBuffer) {
      try {
        doc.image(input.logoBuffer, 40, 26, { fit: [64, 48] });
        textStartX = 114;
      } catch {
        // Ignore corrupt image buffer
      }
    }

    doc
      .fillColor('#0f172a')
      .fontSize(16)
      .font('Helvetica-Bold')
      .text(input.businessName, textStartX, 26);
    doc
      .fontSize(9)
      .font('Helvetica')
      .fillColor('#475569')
      .text(
        `${cfg.shop_address || input.businessCity || 'Nagpur, Maharashtra'}${
          cfg.shop_phone ? `  |  Ph: ${cfg.shop_phone}` : ''
        }`,
        textStartX
      );
    if (input.businessGstin) {
      doc.text(`GSTIN: ${input.businessGstin}`, textStartX);
    }

    doc.y = Math.max(doc.y, 82);
    doc
      .fontSize(13)
      .font('Helvetica-Bold')
      .fillColor(accent)
      .text(`${title}  —  ${input.docNumber}`, 40);
    doc.fontSize(9).font('Helvetica').fillColor('#475569').text(`Date: ${input.docDate}`, 40);

    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.5);

    // Party Block
    doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold').text(`Party: ${input.partyName}`);
    if (input.partyGstin) {
      doc.fontSize(9).font('Helvetica').text(`GSTIN: ${input.partyGstin}`);
    }
    if (input.partyAddress) {
      doc.fontSize(9).font('Helvetica').text(`Address: ${input.partyAddress}`);
    }
    if (input.returnNote) {
      doc.moveDown(0.3);
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#b91c1c').text(`Return Note: ${input.returnNote}`);
      doc.fillColor('#0f172a');
    }

    doc.moveDown(0.8);

    const pricingEnabled = cfg.pricing_enabled !== false;
    const showPrices =
      pricingEnabled && (input.docType === 'invoice' || cfg.show_prices_on_dc !== false);
    const showMrp = showPrices && (input.docType === 'invoice' || cfg.show_mrp_on_dc);
    const showDisc = showPrices && (input.docType === 'invoice' || cfg.show_discount_on_dc);

    // Table Header
    const colX = showPrices
      ? { idx: 40, item: 62, qty: 270, mrp: 335, disc: 390, rate: 432, total: 492 }
      : { idx: 40, item: 62, qty: 455, mrp: 0, disc: 0, rate: 0, total: 0 };
    const headerY = doc.y;
    doc.rect(40, headerY - 4, 515, 18).fill('#f1f5f9');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
    doc.text('#', colX.idx, headerY);
    doc.text('Item Description', colX.item, headerY);
    doc.text('Qty', colX.qty, headerY, showPrices ? undefined : { width: 95, align: 'right' });
    if (showMrp) doc.text('MRP', colX.mrp, headerY);
    if (showDisc) doc.text('Disc%', colX.disc, headerY);
    if (showPrices) {
      doc.text('Rate', colX.rate, headerY);
      doc.text('Total', colX.total, headerY);
    }

    doc.moveDown(0.8);
    doc.font('Helvetica').fontSize(8.5);

    let totalQty = 0;
    input.items.forEach((item, idx) => {
      totalQty += Number(item.qty) || 0;
      const y = doc.y;
      const shadePart = cfg.show_shade && item.shadeCode ? ` [Shade: ${item.shadeCode}]` : '';
      const hsnPart = cfg.show_hsn && item.hsnCode ? ` (HSN ${item.hsnCode})` : '';
      const label = `${item.itemName}${shadePart}${hsnPart}`;

      doc.text(String(idx + 1), colX.idx, y);
      doc.text(label, colX.item, y, { width: showPrices ? 200 : 380 });
      doc.text(
        `${item.qty} ${item.uom}`,
        colX.qty,
        y,
        showPrices ? { width: 60 } : { width: 95, align: 'right' }
      );
      if (showMrp) doc.text(item.mrp.toFixed(2), colX.mrp, y, { width: 50 });
      if (showDisc) doc.text(`${item.discountPct}%`, colX.disc, y, { width: 38 });
      if (showPrices) {
        doc.text(item.unitRate.toFixed(2), colX.rate, y, { width: 55 });
        doc.text(item.lineTotal.toFixed(2), colX.total, y, { width: 63 });
      }
      doc.moveDown(0.7);
    });

    doc.moveDown(0.4);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.6);

    // Totals (financial summary when prices are shown, quantity summary otherwise)
    const summaryX = 370;
    if (showPrices) {
      doc.fontSize(9).font('Helvetica');
      doc.text(`Taxable Value: Rs ${input.subtotalTaxable.toFixed(2)}`, summaryX);
      if (input.totalIgst > 0) {
        doc.text(`IGST: Rs ${input.totalIgst.toFixed(2)}`, summaryX);
      } else {
        doc.text(`CGST: Rs ${input.totalCgst.toFixed(2)}`, summaryX);
        doc.text(`SGST: Rs ${input.totalSgst.toFixed(2)}`, summaryX);
      }
      doc.moveDown(0.3);
      doc
        .fontSize(11)
        .font('Helvetica-Bold')
        .text(`Grand Total: Rs ${input.totalAmount.toFixed(2)}`, summaryX);
    } else {
      doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#0f172a');
      doc.text(`Total Line Items: ${input.items.length}   |   Total Qty: ${totalQty}`, summaryX - 40, doc.y, {
        width: 225,
        align: 'right',
      });
    }

    // Bank details & Terms
    doc.moveDown(1.2);
    if (cfg.bank_details) {
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#0f172a').text('Bank / UPI Details:', 40);
      doc.fontSize(8).font('Helvetica').fillColor('#475569').text(cfg.bank_details, 40, doc.y, {
        width: 300,
      });
      doc.moveDown(0.6);
    }

    const termsText = input.docType === 'challan' ? cfg.dc_terms : cfg.invoice_terms;
    if (termsText) {
      doc.fontSize(8).font('Helvetica').fillColor('#64748b').text(`Terms: ${termsText}`, 40, doc.y, {
        width: 330,
      });
    }

    // Authorized Signature Block
    const sigY = Math.max(doc.y + 10, 680);
    if (input.signatureBuffer) {
      try {
        doc.image(input.signatureBuffer, 420, sigY - 36, { fit: [110, 40] });
      } catch {
        // Ignore corrupt signature buffer
      }
    }
    doc
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .fillColor('#0f172a')
      .text(`For ${input.businessName}`, 410, sigY + 6, { width: 145, align: 'center' });
    doc
      .fontSize(7.5)
      .font('Helvetica')
      .fillColor('#64748b')
      .text('Authorized Signatory', 410, sigY + 18, { width: 145, align: 'center' });

    doc.end();
  });
}
