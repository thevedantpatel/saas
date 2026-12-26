import PDFDocument from 'pdfkit';

export interface KhataPdfLine {
  date: string;
  ref_number: string;
  narration: string;
  debit: number;
  credit: number;
  running_balance: number;
}

export async function generateKhataPdfBuffer(opts: {
  businessName: string;
  businessCity?: string | null;
  businessGstin?: string | null;
  partyName: string;
  partyAddress?: string | null;
  partyGstin?: string | null;
  bookLabel: string;
  openingBalance: number;
  closingBalance: number;
  entries: KhataPdfLine[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fontSize(15).fillColor('#111827').font('Helvetica-Bold').text(opts.businessName, 36, 36, { width: 340 });
    doc.fontSize(8.5).fillColor('#5C6470').font('Helvetica');
    if (opts.businessCity) doc.text(opts.businessCity, 36, 56);
    if (opts.businessGstin) doc.text(`GSTIN: ${opts.businessGstin}`, 36, 68);

    doc.fontSize(12).fillColor('#C85A32').font('Helvetica-Bold').text('ACCOUNT STATEMENT', 380, 36, { width: 179, align: 'right' });
    doc.fontSize(8.5).fillColor('#111827').font('Helvetica').text(opts.bookLabel, 380, 54, { width: 179, align: 'right' });

    doc.moveTo(36, 86).lineTo(559, 86).strokeColor('#E7E4DC').stroke();

    // Party box
    doc.fontSize(9.5).fillColor('#111827').font('Helvetica-Bold').text(`Party: ${opts.partyName}`, 36, 98, { width: 340 });
    doc.fontSize(8).fillColor('#5C6470').font('Helvetica');
    if (opts.partyAddress) doc.text(opts.partyAddress, 36, 112, { width: 340 });
    if (opts.partyGstin) doc.text(`GSTIN: ${opts.partyGstin}`, 36, 124);

    doc.fontSize(8.5).fillColor('#111827').font('Helvetica-Bold')
      .text(`Opening: Rs ${opts.openingBalance.toFixed(2)}`, 380, 98, { width: 179, align: 'right' });
    doc.fontSize(9.5).fillColor('#C85A32')
      .text(`Closing Due: Rs ${opts.closingBalance.toFixed(2)}`, 380, 114, { width: 179, align: 'right' });

    // Table header
    let y = 148;
    doc.rect(36, y, 523, 20).fill('#111827');
    doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold');
    doc.text('Date', 42, y + 6, { width: 62 });
    doc.text('Ref #', 106, y + 6, { width: 78 });
    doc.text('Particulars', 186, y + 6, { width: 174 });
    doc.text('Debit', 362, y + 6, { width: 62, align: 'right' });
    doc.text('Credit', 426, y + 6, { width: 62, align: 'right' });
    doc.text('Balance', 490, y + 6, { width: 63, align: 'right' });
    y += 22;

    doc.font('Helvetica').fontSize(7.8).fillColor('#111827');
    for (const row of opts.entries) {
      if (y > 740) {
        doc.addPage();
        y = 40;
      }
      doc.text(row.date, 42, y + 3, { width: 62 });
      doc.text(row.ref_number || '-', 106, y + 3, { width: 78, ellipsis: true });
      doc.text(row.narration || '-', 186, y + 3, { width: 174, ellipsis: true });
      doc.text(row.debit > 0 ? row.debit.toFixed(2) : '-', 362, y + 3, { width: 62, align: 'right' });
      doc.text(row.credit > 0 ? row.credit.toFixed(2) : '-', 426, y + 3, { width: 62, align: 'right' });
      doc.text(row.running_balance.toFixed(2), 490, y + 3, { width: 63, align: 'right' });
      y += 16;
      doc.moveTo(36, y).lineTo(559, y).strokeColor('#F0EDE6').stroke();
    }

    // Footer Signature Box (anti-overlap right-aligned)
    const sigY = Math.max(y + 32, 720);
    if (sigY > 770) {
      doc.addPage();
    }
    const finalY = sigY > 770 ? 60 : sigY;
    doc.fontSize(8).fillColor('#5C6470').font('Helvetica').text('Confirmed by Party', 36, finalY + 26, { width: 180 });
    doc.fontSize(8.5).fillColor('#111827').font('Helvetica-Bold').text(`for ${opts.businessName}`, 359, finalY, { width: 200, align: 'right' });
    doc.fontSize(8).fillColor('#5C6470').font('Helvetica').text('Authorised Signatory', 359, finalY + 26, { width: 200, align: 'right' });

    doc.end();
  });
}
