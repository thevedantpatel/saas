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
  partyPhone?: string | null;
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

function formatIndianDate(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return isoDate;
}

function renderA5GodownChallan(
  doc: PDFKit.PDFDocument,
  input: DocumentPdfInput,
  cfg: Required<TemplateSettings>,
  copyLabel: string,
  offsetY: number,
  itemSlice: DocumentPdfInput['items'],
  startIndex: number
): void {
  // Each half is exact A5 Landscape (595.28 x 420.94 pt) stacked on 1 A4 Portrait sheet
  const marginX = 26;
  const pageW = 595.28;
  const boxW = pageW - marginX * 2; // 543.28 pt
  const borderColor = '#334155';
  const textDark = '#0f172a';
  const textMuted = '#334155';

  const pricingEnabled = cfg.pricing_enabled !== false;
  const showPrices = pricingEnabled && cfg.show_prices_on_dc === true;

  // 1. Centered Heading + Right Copy Label
  const heading = (cfg.dc_title || 'DELIVERY CHALLAN (OUT)').trim();
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .text(heading, marginX, offsetY + 16, { width: boxW, align: 'center', lineBreak: false });
  if (copyLabel) {
    doc
      .fillColor(textMuted)
      .font('Helvetica-Bold')
      .fontSize(7)
      .text(copyLabel, marginX, offsetY + 19, { width: boxW, align: 'right', lineBreak: false });
  }

  // 2. Top 2-Column Header Box (Shop Info Left | Challan No, Date, Godown Right)
  let y = offsetY + 35;
  const topBoxH = 74;
  const leftColW = 295;
  const rightColW = boxW - leftColW;

  doc.lineWidth(0.75).strokeColor(borderColor);
  doc.rect(marginX, y, boxW, topBoxH).stroke();
  doc.moveTo(marginX + leftColW, y).lineTo(marginX + leftColW, y + topBoxH).stroke();

  let leftTextX = marginX + 8;
  if (input.logoBuffer) {
    try {
      doc.image(input.logoBuffer, marginX + 7, y + 8, { fit: [42, 34] });
      leftTextX = marginX + 55;
    } catch {
      // Ignore corrupt logo
    }
  }
  const leftTextW = leftColW - (leftTextX - marginX) - 8;
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text(input.businessName.toUpperCase(), leftTextX, y + 8, { width: leftTextW });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(textMuted)
    .text((cfg.shop_address || input.businessCity || 'NAGPUR').toUpperCase(), leftTextX, doc.y + 3, {
      width: leftTextW,
    });
  if (cfg.shop_phone) {
    doc.text(cfg.shop_phone, leftTextX, doc.y + 3, { width: leftTextW });
  }

  // Right Header Box
  const rightTextX = marginX + leftColW + 8;
  const rightTextW = rightColW - 16;
  doc
    .fillColor(textDark)
    .font('Helvetica')
    .fontSize(8.5)
    .text('Delivery Challan No. ', rightTextX, y + 8, { continued: true, width: rightTextW })
    .font('Helvetica-Bold')
    .text(input.docNumber);
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .text('Date: ', rightTextX, doc.y + 3, { continued: true })
    .font('Helvetica-Bold')
    .text(formatIndianDate(input.docDate));
  if (cfg.dc_godown_location) {
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .text('At: ', rightTextX, doc.y + 3, { continued: true })
      .font('Helvetica-Bold')
      .text(cfg.dc_godown_location.toUpperCase());
  }

  // 3. Buyer / Party Row (M/s. PARTY NAME + PHONE)
  y += topBoxH;
  const partyRowH = 21;
  doc.rect(marginX, y, boxW, partyRowH).stroke();
  const partyLine = `${input.partyName.toUpperCase()}${input.partyPhone ? `  ${input.partyPhone}` : ''}`;
  doc
    .fillColor(textDark)
    .font('Helvetica')
    .fontSize(8.5)
    .text('M/s. ', marginX + 8, y + 6, { continued: true, width: boxW - 16 })
    .font('Helvetica-Bold')
    .text(partyLine);

  // 4. Vehicle No. & Driver Mobile No. Strip (blank for handwritten pen entry)
  y += partyRowH;
  const vehicleRowH = 28;
  const vehLeftW = boxW - 115;
  doc.rect(marginX, y, boxW, vehicleRowH).stroke();
  doc.moveTo(marginX + vehLeftW, y).lineTo(marginX + vehLeftW, y + vehicleRowH).stroke();
  doc.fillColor(textDark).font('Helvetica').fontSize(8.5).text('Vehicle No.', marginX + 8, y + 8, { lineBreak: false });
  doc.text('Mobile\nNo.', marginX + vehLeftW + 8, y + 4);

  // 5. Items Table (Boxed Grid — 3 columns quantity-only by default, or 5 columns if showPrices)
  y += vehicleRowH + 7;
  const cols = showPrices
    ? [
        { label: 'Sr. No.', w: 42 },
        { label: 'Job name / Description', w: 285 },
        { label: 'Quantity', w: 76 },
        { label: 'Rate', w: 66 },
        { label: 'Amount', w: boxW - 469 },
      ]
    : [
        { label: 'Sr. No.', w: 64 },
        { label: 'Job name / Description', w: 344 },
        { label: 'Quantity', w: boxW - 408 },
      ];

  const headerH = 20;
  const rowH = itemSlice.length > 5 ? 17 : 19;
  const drawRowBorders = (rowY: number, h: number) => {
    doc.rect(marginX, rowY, boxW, h).stroke();
    let cx = marginX;
    for (let i = 0; i < cols.length - 1; i++) {
      cx += cols[i].w;
      doc.moveTo(cx, rowY).lineTo(cx, rowY + h).stroke();
    }
  };

  // Table Header
  drawRowBorders(y, headerH);
  let cx = marginX;
  doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8.5);
  cols.forEach((col) => {
    doc.text(col.label, cx + 6, y + 6, { width: col.w - 12, lineBreak: false });
    cx += col.w;
  });
  y += headerH;

  // Render items + pad to at least 4 rows (like real Nagpur godown slips)
  const totalRows = Math.max(4, itemSlice.length);

  for (let i = 0; i < totalRows; i++) {
    drawRowBorders(y, rowH);
    const item = itemSlice[i];
    if (item) {
      const hasRealShade =
        Boolean(item.shadeCode) && item.shadeCode!.trim().toUpperCase() !== 'DEFAULT';
      const shadePart = cfg.show_shade && hasRealShade ? ` [${item.shadeCode}]` : '';
      const hsnPart = cfg.show_hsn && item.hsnCode ? ` (HSN ${item.hsnCode})` : '';
      const desc = `${item.itemName}${shadePart}${hsnPart}`.toUpperCase();
      const qtyText = `${item.qty} ${item.uom.toUpperCase()}`;

      let rcx = marginX;
      doc.fillColor(textDark).font('Helvetica').fontSize(8);
      doc.text(String(startIndex + i + 1), rcx + 6, y + 5, { width: cols[0].w - 12, lineBreak: false });
      rcx += cols[0].w;

      doc.font('Helvetica-Bold').fontSize(8).text(desc, rcx + 6, y + 5, {
        width: cols[1].w - 12,
        height: rowH - 5,
        ellipsis: true,
      });
      rcx += cols[1].w;

      doc.font('Helvetica-Bold').fontSize(8.5).text(qtyText, rcx + 6, y + 5, {
        width: cols[2].w - 12,
        lineBreak: false,
      });
      rcx += cols[2].w;

      if (showPrices) {
        doc.font('Helvetica').fontSize(8).text(item.unitRate.toFixed(2), rcx + 6, y + 5, {
          width: cols[3].w - 12,
          align: 'right',
          lineBreak: false,
        });
        rcx += cols[3].w;
        doc.font('Helvetica-Bold').fontSize(8).text(item.lineTotal.toFixed(2), rcx + 6, y + 5, {
          width: cols[4].w - 12,
          align: 'right',
          lineBreak: false,
        });
      }
    }
    y += rowH;
  }

  // Optional financial total strip if showPrices is ON
  if (showPrices) {
    doc.rect(marginX, y, boxW, 18).stroke();
    doc
      .fillColor(textDark)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`Grand Total (incl. GST): Rs ${input.totalAmount.toFixed(2)}`, marginX + 8, y + 5, {
        width: boxW - 16,
        align: 'right',
        lineBreak: false,
      });
    y += 18;
  }

  // 6. Declaration & "For, BUSINESS NAME" line
  const footerY = Math.max(y + 7, offsetY + 332);
  const declaration =
    cfg.dc_receiver_declaration ||
    'We have received the above mentioned goods in good order and condition.';
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(7.5)
    .text(declaration, marginX + 2, footerY, { width: 340, lineBreak: false });
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(`For, ${input.businessName.toUpperCase()}`, marginX + 345, footerY, {
      width: boxW - 347,
      align: 'right',
      lineBreak: false,
    });

  // 7. Bottom 2-Column Receiver Signature & Note Box
  const sigBoxY = footerY + 12;
  const sigBoxH = 52;
  const sigLeftW = 242;
  doc.rect(marginX, sigBoxY, boxW, sigBoxH).stroke();
  doc.moveTo(marginX + sigLeftW, sigBoxY).lineTo(marginX + sigLeftW, sigBoxY + sigBoxH).stroke();

  if (input.signatureBuffer) {
    try {
      doc.image(input.signatureBuffer, marginX + 100, sigBoxY + 5, { fit: [120, 36] });
    } catch {
      // Ignore corrupt signature
    }
  }
  doc
    .fillColor(textDark)
    .font('Helvetica')
    .fontSize(8.5)
    .text('Receiver signature', marginX + 8, sigBoxY + sigBoxH - 15, { lineBreak: false });

  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text('Note.', marginX + sigLeftW + 8, sigBoxY + 7, { lineBreak: false });
  if (cfg.dc_terms) {
    doc
      .fillColor(textMuted)
      .font('Helvetica')
      .fontSize(7.5)
      .text(cfg.dc_terms, marginX + sigLeftW + 8, sigBoxY + 19, {
        width: boxW - sigLeftW - 16,
        height: sigBoxH - 22,
      });
  }
}

function drawA4TearLine(doc: PDFKit.PDFDocument): void {
  const midY = 420.94;
  doc.save();
  doc.lineWidth(0.75).strokeColor('#94a3b8').dash(4, { space: 4 });
  doc.moveTo(18, midY).lineTo(245, midY).stroke();
  doc.moveTo(350, midY).lineTo(577, midY).stroke();
  doc.undash();
  doc
    .fillColor('#64748b')
    .font('Helvetica-Bold')
    .fontSize(7)
    .text('CUT / TEAR HERE', 245, midY - 3.5, { width: 105, align: 'center', lineBreak: false });
  doc.restore();
}

/**
 * Generates a branded binary PDF Buffer using PDFKit honoring each distributor's
 * custom logo, signature, shop address/phone, bank details, terms, and DC/Invoice column toggles.
 * Delivery Challans render as a 1-page A4 Portrait tear-sheet (Top: Customer/Delivery Copy,
 * Middle: Dashed Cut/Tear Line, Bottom: Office/Billing Copy) ready for any standard A4 printer.
 */
export function generateDocumentPdfBuffer(input: DocumentPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const cfg = { ...DEFAULT_TEMPLATE_SETTINGS, ...(input.templateSettings || {}) };
    const isChallan = input.docType === 'challan';
    const doc = isChallan
      ? new PDFDocument({ size: 'A4', layout: 'portrait', margin: 0 })
      : new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (isChallan) {
      const chunkSize = 7;
      const totalChunks = Math.max(1, Math.ceil(input.items.length / chunkSize));
      for (let c = 0; c < totalChunks; c++) {
        if (c > 0) doc.addPage({ size: 'A4', layout: 'portrait', margin: 0 });
        const slice = input.items.slice(c * chunkSize, (c + 1) * chunkSize);
        const pageSuffix = totalChunks > 1 ? ` (${c + 1}/${totalChunks})` : '';
        renderA5GodownChallan(
          doc,
          input,
          cfg,
          `CUSTOMER / DELIVERY COPY${pageSuffix}`,
          0,
          slice,
          c * chunkSize
        );
        drawA4TearLine(doc);
        renderA5GodownChallan(
          doc,
          input,
          cfg,
          `OFFICE / BILLING COPY${pageSuffix}`,
          421,
          slice,
          c * chunkSize
        );
      }
      doc.end();
      return;
    }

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
