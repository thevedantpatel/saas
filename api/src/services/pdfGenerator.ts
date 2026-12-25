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

function formatIndianMoney(n: number): string {
  const num = Number(n) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTallyDate(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mo = months[Math.max(0, Math.min(11, Number(m[2]) - 1))];
  return `${m[3]}-${mo}-${m[1]}`;
}

function numberToIndianWords(amount: number): string {
  const whole = Math.round(Math.abs(amount));
  if (whole === 0) return 'INR Zero Only';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${tens[t]}${o ? `-${ones[o]}` : ''}`;
  };
  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return `${h ? `${ones[h]} Hundred${rem ? ' ' : ''}` : ''}${rem ? twoDigits(rem) : ''}`;
  };

  let n = whole;
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const rest = n;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return `INR ${parts.join(' ')} Only`;
}

function renderTallyTaxInvoice(
  doc: PDFKit.PDFDocument,
  input: DocumentPdfInput,
  cfg: Required<TemplateSettings>
): void {
  // Authentic Tally-Style A4 Portrait GST Tax Invoice (595.28 x 841.89 pt)
  const marginX = 32;
  const pageW = 595.28;
  const boxW = pageW - marginX * 2; // 531.28 pt
  const borderColor = '#334155';
  const mutedBorder = '#94a3b8';
  const textDark = '#0f172a';
  const textMuted = '#334155';

  // 1. Centered Tally Heading
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(13)
    .text('TAX INVOICE', marginX, 24, { width: boxW, align: 'center', lineBreak: false });

  // 2. Top 2-Column Seller + Invoice Meta Box
  let y = 44;
  const topH = 88;
  const leftW = 290;
  const rightW = boxW - leftW;

  doc.lineWidth(0.75).strokeColor(borderColor);
  doc.rect(marginX, y, boxW, topH).stroke();
  doc.moveTo(marginX + leftW, y).lineTo(marginX + leftW, y + topH).stroke();

  // Left: Seller
  let sx = marginX + 8;
  if (input.logoBuffer) {
    try {
      doc.image(input.logoBuffer, marginX + 7, y + 8, { fit: [44, 36] });
      sx = marginX + 56;
    } catch {
      // Ignore corrupt logo
    }
  }
  const sw = leftW - (sx - marginX) - 8;
  const sellerStateCode = input.businessGstin?.match(/^(\d{2})/)?.[1] || '27';
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(10)
    .text(input.businessName.toUpperCase(), sx, y + 8, { width: sw });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(textMuted)
    .text(cfg.shop_address || input.businessCity || 'Nagpur, Maharashtra', sx, doc.y + 2, {
      width: sw,
    });
  if (input.businessGstin) {
    doc.text(`GSTIN/UIN: ${input.businessGstin}`, sx, doc.y + 2, { width: sw });
  }
  doc.text(`State: Maharashtra (Code: ${sellerStateCode})`, sx, doc.y + 2, { width: sw });
  if (cfg.shop_phone) {
    doc.text(`Ph: ${cfg.shop_phone}`, sx, doc.y + 2, { width: sw });
  }

  // Right: Invoice Meta (2x2 clean grid like Tally)
  const rx = marginX + leftW;
  const midRightX = rx + rightW / 2;
  const row1H = 44;
  doc.moveTo(rx, y + row1H).lineTo(marginX + boxW, y + row1H).stroke();
  doc.moveTo(midRightX, y).lineTo(midRightX, y + topH).stroke();

  const drawMetaCell = (cx: number, cy: number, cw: number, label: string, val: string) => {
    doc.fillColor(textMuted).font('Helvetica').fontSize(7.5).text(label, cx + 6, cy + 6, { width: cw - 12 });
    doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8.5).text(val, cx + 6, cy + 19, { width: cw - 12 });
  };
  drawMetaCell(rx, y, rightW / 2, 'Invoice No.', input.docNumber);
  drawMetaCell(midRightX, y, rightW / 2, 'Dated', formatTallyDate(input.docDate));
  drawMetaCell(rx, y + row1H, rightW / 2, 'E-Way Bill / Ref.', '—');
  drawMetaCell(midRightX, y + row1H, rightW / 2, 'Terms of Payment', cfg.invoice_terms || 'Net 15 / Cash');

  // 3. Buyer (Bill To) & Consignee (Ship To) 2-Column Box
  y += topH;
  const buyerH = 68;
  doc.rect(marginX, y, boxW, buyerH).stroke();
  doc.moveTo(marginX + leftW, y).lineTo(marginX + leftW, y + buyerH).stroke();

  const buyerStateCode = input.partyGstin?.match(/^(\d{2})/)?.[1] || '27';
  doc.fillColor(textMuted).font('Helvetica').fontSize(7.5).text('Buyer (Bill To)', marginX + 8, y + 6);
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(9)
    .text(input.partyName.toUpperCase(), marginX + 8, y + 17, { width: leftW - 16 });
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(8)
    .text(input.partyAddress || 'Nagpur, Maharashtra', marginX + 8, doc.y + 2, { width: leftW - 16 });
  doc.text(
    `State: Maharashtra (Code: ${buyerStateCode})${input.partyPhone ? `  |  Ph: ${input.partyPhone}` : ''}`,
    marginX + 8,
    doc.y + 2,
    { width: leftW - 16 }
  );

  doc.fillColor(textMuted).font('Helvetica').fontSize(7.5).text('Consignee (Ship To)', rx + 8, y + 6);
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(9)
    .text(input.partyName.toUpperCase(), rx + 8, y + 17, { width: rightW - 16 });
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(8)
    .text(input.partyAddress || 'Same as Buyer Address', rx + 8, doc.y + 2, { width: rightW - 16 });
  doc.text(`GSTIN/UIN: ${input.partyGstin || 'Unregistered'}`, rx + 8, doc.y + 2, { width: rightW - 16 });

  // 4. Main Boxed Items Table
  y += buyerH + 8;
  const cols = [
    { label: 'Sl.', w: 28, align: 'left' as const },
    { label: 'Description of Goods', w: 233, align: 'left' as const },
    { label: 'HSN/SAC', w: 62, align: 'center' as const },
    { label: 'Qty', w: 58, align: 'right' as const },
    { label: 'Rate', w: 70, align: 'right' as const },
    { label: 'Amount', w: boxW - 451, align: 'right' as const },
  ];

  const drawCols = (rowY: number, h: number, strokeCol = borderColor) => {
    doc.strokeColor(strokeCol).rect(marginX, rowY, boxW, h).stroke();
    let cx = marginX;
    for (let i = 0; i < cols.length - 1; i++) {
      cx += cols[i].w;
      doc.moveTo(cx, rowY).lineTo(cx, rowY + h).stroke();
    }
  };

  // Header row
  const headerH = 22;
  doc.rect(marginX, y, boxW, headerH).fill('#f1f5f9');
  drawCols(y, headerH);
  let cx = marginX;
  doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8);
  cols.forEach((col) => {
    doc.text(col.label, cx + 5, y + 7, { width: col.w - 10, align: col.align, lineBreak: false });
    cx += col.w;
  });
  y += headerH;

  // Item rows (pad to min 5 rows for classic Tally visual balance)
  const rowH = 20;
  const totalRows = Math.max(5, input.items.length);
  for (let i = 0; i < totalRows; i++) {
    if (y + rowH > 590) {
      doc.addPage({ size: 'A4', layout: 'portrait', margin: 0 });
      y = 32;
      doc.rect(marginX, y, boxW, headerH).fill('#f1f5f9');
      drawCols(y, headerH);
      let hcx = marginX;
      doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8);
      cols.forEach((col) => {
        doc.text(col.label, hcx + 5, y + 7, { width: col.w - 10, align: col.align, lineBreak: false });
        hcx += col.w;
      });
      y += headerH;
    }

    drawCols(y, rowH, mutedBorder);
    const item = input.items[i];
    if (item) {
      const hasRealShade =
        Boolean(item.shadeCode) && item.shadeCode!.trim().toUpperCase() !== 'DEFAULT';
      const shadePart = cfg.show_shade && hasRealShade ? ` [${item.shadeCode}]` : '';
      const discPart = item.discountPct > 0 ? ` (${item.discountPct}% off)` : '';
      const desc = `${item.itemName}${shadePart}${discPart}`;
      const taxableAmt = Math.round(item.unitRate * item.qty * 100) / 100;

      let rcx = marginX;
      doc.fillColor(textDark).font('Helvetica').fontSize(8);
      doc.text(`${i + 1}.`, rcx + 5, y + 6, { width: cols[0].w - 10, lineBreak: false });
      rcx += cols[0].w;

      doc.font('Helvetica-Bold').fontSize(8).text(desc, rcx + 5, y + 6, {
        width: cols[1].w - 10,
        height: rowH - 5,
        ellipsis: true,
      });
      rcx += cols[1].w;

      doc.font('Helvetica').fontSize(8).text(item.hsnCode || '—', rcx + 4, y + 6, {
        width: cols[2].w - 8,
        align: 'center',
        lineBreak: false,
      });
      rcx += cols[2].w;

      doc.text(`${item.qty} ${item.uom}`, rcx + 4, y + 6, {
        width: cols[3].w - 8,
        align: 'right',
        lineBreak: false,
      });
      rcx += cols[3].w;

      doc.text(formatIndianMoney(item.unitRate), rcx + 4, y + 6, {
        width: cols[4].w - 8,
        align: 'right',
        lineBreak: false,
      });
      rcx += cols[4].w;

      doc.font('Helvetica-Bold').text(formatIndianMoney(taxableAmt), rcx + 4, y + 6, {
        width: cols[5].w - 8,
        align: 'right',
        lineBreak: false,
      });
    }
    y += rowH;
  }

  // 5. Tally Totals Block (Subtotal, CGST/SGST or IGST, Round Off, TOTAL INR)
  const rawTotal = input.totalAmount;
  const roundedTotal = Math.round(rawTotal);
  const roundOff = Math.round((roundedTotal - rawTotal) * 100) / 100;
  const isInterstate = input.totalIgst > 0;

  // Derive representative GST % label
  const distinctRates = Array.from(new Set(input.items.map((it) => Number(it.gstRate) || 18)));
  const rateLabel = distinctRates.length === 1 ? distinctRates[0] : null;

  const summaryRows: Array<{ label: string; value: string; bold?: boolean; shaded?: boolean }> = [
    { label: 'Subtotal (Taxable)', value: formatIndianMoney(input.subtotalTaxable) },
  ];
  if (isInterstate) {
    summaryRows.push({
      label: `Add: IGST${rateLabel !== null ? ` @ ${rateLabel}%` : ''}`,
      value: formatIndianMoney(input.totalIgst),
    });
  } else {
    summaryRows.push({
      label: `Add: CGST${rateLabel !== null ? ` @ ${rateLabel / 2}%` : ''}`,
      value: formatIndianMoney(input.totalCgst),
    });
    summaryRows.push({
      label: `Add: SGST${rateLabel !== null ? ` @ ${rateLabel / 2}%` : ''}`,
      value: formatIndianMoney(input.totalSgst),
    });
  }
  summaryRows.push({
    label: roundOff < 0 ? 'Less: Round Off' : 'Add: Round Off',
    value: formatIndianMoney(Math.abs(roundOff)),
  });
  summaryRows.push({
    label: 'TOTAL (INR)',
    value: formatIndianMoney(roundedTotal),
    bold: true,
    shaded: true,
  });

  const labelColW = boxW - cols[5].w;
  for (const sr of summaryRows) {
    const sh = sr.bold ? 22 : 17;
    if (sr.shaded) {
      doc.rect(marginX, y, boxW, sh).fill('#f1f5f9');
    }
    doc.strokeColor(borderColor).rect(marginX, y, boxW, sh).stroke();
    doc.moveTo(marginX + labelColW, y).lineTo(marginX + labelColW, y + sh).stroke();
    doc
      .fillColor(textDark)
      .font(sr.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(sr.bold ? 9 : 8)
      .text(sr.label, marginX + 8, y + (sr.bold ? 6 : 5), {
        width: labelColW - 16,
        align: 'right',
        lineBreak: false,
      });
    doc
      .font(sr.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(sr.bold ? 9.5 : 8)
      .text(sr.value, marginX + labelColW + 4, y + (sr.bold ? 6 : 5), {
        width: cols[5].w - 8,
        align: 'right',
        lineBreak: false,
      });
    y += sh;
  }

  // 6. Amount Chargeable (in words)
  const wordsH = 26;
  doc.strokeColor(borderColor).rect(marginX, y, boxW, wordsH).stroke();
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(7.5)
    .text('Amount Chargeable (in words):', marginX + 8, y + 4, { lineBreak: false });
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(numberToIndianWords(roundedTotal), marginX + 8, y + 14, { width: boxW - 16, lineBreak: false });
  y += wordsH + 8;

  // 7. Tax Summary (HSN/SAC) Boxed Table
  const hsnMap = new Map<
    string,
    { hsn: string; gstRate: number; taxable: number; cgst: number; sgst: number; igst: number }
  >();
  for (const it of input.items) {
    const code = (it.hsnCode || 'N/A').trim();
    const rate = Number(it.gstRate) || 18;
    const key = `${code}|${rate}`;
    const taxable = Math.round(it.unitRate * it.qty * 100) / 100;
    const taxAmt = Math.round(((taxable * rate) / 100) * 100) / 100;
    const curr = hsnMap.get(key) || { hsn: code, gstRate: rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    curr.taxable += taxable;
    if (isInterstate) {
      curr.igst += taxAmt;
    } else {
      curr.cgst += taxAmt / 2;
      curr.sgst += taxAmt / 2;
    }
    hsnMap.set(key, curr);
  }
  const hsnRows = Array.from(hsnMap.values());

  doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8).text('Tax Summary (HSN/SAC)', marginX, y);
  y += 12;

  const hCols = isInterstate
    ? [
        { label: 'HSN/SAC', w: 110, align: 'left' as const },
        { label: 'Taxable Value', w: 140, align: 'right' as const },
        { label: 'IGST Rate', w: 80, align: 'right' as const },
        { label: 'IGST Amt', w: 100, align: 'right' as const },
        { label: 'Total Tax', w: boxW - 430, align: 'right' as const },
      ]
    : [
        { label: 'HSN/SAC', w: 86, align: 'left' as const },
        { label: 'Taxable Value', w: 115, align: 'right' as const },
        { label: 'CGST', w: 110, align: 'right' as const },
        { label: 'SGST', w: 110, align: 'right' as const },
        { label: 'Total Tax', w: boxW - 421, align: 'right' as const },
      ];

  const drawHsnCols = (ry: number, rh: number) => {
    doc.strokeColor(borderColor).rect(marginX, ry, boxW, rh).stroke();
    let x = marginX;
    for (let i = 0; i < hCols.length - 1; i++) {
      x += hCols[i].w;
      doc.moveTo(x, ry).lineTo(x, ry + rh).stroke();
    }
  };

  doc.rect(marginX, y, boxW, 18).fill('#f1f5f9');
  drawHsnCols(y, 18);
  let hx = marginX;
  doc.fillColor(textDark).font('Helvetica-Bold').fontSize(7.5);
  hCols.forEach((c) => {
    doc.text(c.label, hx + 5, y + 5, { width: c.w - 10, align: c.align, lineBreak: false });
    hx += c.w;
  });
  y += 18;

  for (const hr of hsnRows) {
    drawHsnCols(y, 17);
    let rx2 = marginX;
    doc.fillColor(textDark).font('Helvetica').fontSize(7.5);
    const totalTax = isInterstate ? hr.igst : hr.cgst + hr.sgst;
    const vals = isInterstate
      ? [hr.hsn, formatIndianMoney(hr.taxable), `${hr.gstRate}%`, formatIndianMoney(hr.igst), formatIndianMoney(totalTax)]
      : [
          hr.hsn,
          formatIndianMoney(hr.taxable),
          `${hr.gstRate / 2}% · ${formatIndianMoney(hr.cgst)}`,
          `${hr.gstRate / 2}% · ${formatIndianMoney(hr.sgst)}`,
          formatIndianMoney(totalTax),
        ];
    hCols.forEach((c, idx) => {
      doc.text(vals[idx], rx2 + 5, y + 5, { width: c.w - 10, align: c.align, lineBreak: false });
      rx2 += c.w;
    });
    y += 17;
  }

  // 8. Bottom 2-Column Bank Details + Declaration (Left) & Authorised Signatory (Right)
  y = Math.max(y + 10, 680);
  const footH = 112;
  const footLeftW = 335;
  doc.strokeColor(borderColor).rect(marginX, y, boxW, footH).stroke();
  doc.moveTo(marginX + footLeftW, y).lineTo(marginX + footLeftW, y + footH).stroke();

  doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8).text("Company's Bank Details", marginX + 8, y + 7);
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(7.5)
    .text(cfg.bank_details || 'Add Bank Name, A/c No. & IFSC in Business Profile / Settings', marginX + 8, y + 19, {
      width: footLeftW - 16,
      height: 36,
    });

  doc.fillColor(textDark).font('Helvetica-Bold').fontSize(8).text('Declaration', marginX + 8, y + 60);
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(7.5)
    .text(
      'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
      marginX + 8,
      y + 72,
      { width: footLeftW - 16 }
    );

  // Right: for BUSINESS NAME + Signature + Authorised Signatory
  const sigX = marginX + footLeftW;
  const sigW = boxW - footLeftW;
  doc
    .fillColor(textDark)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(`for ${input.businessName.toUpperCase()}`, sigX + 8, y + 10, {
      width: sigW - 16,
      align: 'right',
      lineBreak: false,
    });
  if (input.signatureBuffer) {
    try {
      doc.image(input.signatureBuffer, sigX + sigW - 120, y + 32, { fit: [110, 42] });
    } catch {
      // Ignore corrupt signature
    }
  }
  doc
    .fillColor(textMuted)
    .font('Helvetica')
    .fontSize(8)
    .text('Authorised Signatory', sigX + 8, y + footH - 18, {
      width: sigW - 16,
      align: 'right',
      lineBreak: false,
    });
}

/**
 * Generates a branded binary PDF Buffer using PDFKit honoring each distributor's
 * custom logo, signature, shop address/phone, bank details, terms, and DC/Invoice column toggles.
 * Delivery Challans render as a 1-page A4 Portrait tear-sheet (Top: Customer/Delivery Copy,
 * Middle: Dashed Cut/Tear Line, Bottom: Office/Billing Copy) ready for any standard A4 printer.
 * GST Tax Invoices render in classic Tally-style A4 boxed format with HSN/SAC tax summary & words.
 */
export function generateDocumentPdfBuffer(input: DocumentPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const cfg = { ...DEFAULT_TEMPLATE_SETTINGS, ...(input.templateSettings || {}) };
    const isChallan = input.docType === 'challan';
    const isInvoice = input.docType === 'invoice';
    const doc =
      isChallan || isInvoice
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

    if (isInvoice) {
      renderTallyTaxInvoice(doc, input, cfg);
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
