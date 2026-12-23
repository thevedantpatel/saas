import PDFDocument from 'pdfkit';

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
 * Generates a lightweight, real binary PDF Buffer using PDFKit (zero Chromium overhead on Railway).
 * Single reusable layout toggled between Delivery Challan, GST Tax Invoice, and Return Receipt.
 */
export function generateDocumentPdfBuffer(input: DocumentPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const title =
      input.docType === 'invoice'
        ? 'TAX INVOICE'
        : input.docType === 'return'
          ? 'RETURN RECEIPT / CREDIT NOTE'
          : 'DELIVERY CHALLAN';

    // Header
    doc.fontSize(16).font('Helvetica-Bold').text(input.businessName, { align: 'left' });
    doc
      .fontSize(9)
      .font('Helvetica')
      .fillColor('#475569')
      .text(
        `${input.businessCity || 'Nagpur, Maharashtra'}${
          input.businessGstin ? `  |  GSTIN: ${input.businessGstin}` : ''
        }`
      );

    doc.moveDown(0.6);
    doc
      .fontSize(13)
      .font('Helvetica-Bold')
      .fillColor('#0f172a')
      .text(`${title}  —  ${input.docNumber}`);
    doc.fontSize(9).font('Helvetica').text(`Date: ${input.docDate}`);

    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.5);

    // Party Block
    doc.fontSize(10).font('Helvetica-Bold').text(`Party: ${input.partyName}`);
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

    // Table Header
    const colX = { idx: 40, item: 62, qty: 270, mrp: 335, disc: 390, rate: 432, total: 492 };
    const headerY = doc.y;
    doc.rect(40, headerY - 4, 515, 18).fill('#f1f5f9');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
    doc.text('#', colX.idx, headerY);
    doc.text('Item / Shade', colX.item, headerY);
    doc.text('Qty', colX.qty, headerY);
    doc.text('MRP', colX.mrp, headerY);
    doc.text('Disc%', colX.disc, headerY);
    doc.text('Rate', colX.rate, headerY);
    doc.text('Total', colX.total, headerY);

    doc.moveDown(0.8);
    doc.font('Helvetica').fontSize(8.5);

    input.items.forEach((item, idx) => {
      const y = doc.y;
      const label = `${item.itemName}${item.shadeCode ? ` [Shade: ${item.shadeCode}]` : ''}${
        item.hsnCode ? ` (HSN ${item.hsnCode})` : ''
      }`;
      doc.text(String(idx + 1), colX.idx, y);
      doc.text(label, colX.item, y, { width: 200 });
      doc.text(`${item.qty} ${item.uom}`, colX.qty, y, { width: 60 });
      doc.text(item.mrp.toFixed(2), colX.mrp, y, { width: 50 });
      doc.text(`${item.discountPct}%`, colX.disc, y, { width: 38 });
      doc.text(item.unitRate.toFixed(2), colX.rate, y, { width: 55 });
      doc.text(item.lineTotal.toFixed(2), colX.total, y, { width: 63 });
      doc.moveDown(0.7);
    });

    doc.moveDown(0.4);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.6);

    // Totals
    const summaryX = 370;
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

    doc.moveDown(1.5);
    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text(
        input.docType === 'challan'
          ? 'Note: Delivery Challan for dispatch & stock verification. Tax Invoice raised separately in Tally if applicable.'
          : 'Computer generated document. Subject to Nagpur jurisdiction.',
        40
      );

    doc.end();
  });
}
