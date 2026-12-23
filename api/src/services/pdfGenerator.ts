export interface DocumentPdfInput {
  docType: 'challan' | 'invoice';
  docNumber: string;
  businessName: string;
  partyName: string;
  partyGstin?: string | null;
  items: Array<{
    itemName: string;
    shadeCode?: string | null;
    qty: number;
    uom: string;
    mrp: number;
    discountPct: number;
    unitRate: number;
    lineTotal: number;
  }>;
  totalAmount: number;
}

/**
 * Single reusable HTML template toggled between Delivery Challan and GST Tax Invoice.
 * Ready to render via browser print or lightweight PDF library.
 */
export function renderDocumentHtml(input: DocumentPdfInput): string {
  const title = input.docType === 'invoice' ? 'TAX INVOICE' : 'DELIVERY CHALLAN';
  const rows = input.items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${item.itemName}${item.shadeCode ? ` <small>(Shade: ${item.shadeCode})</small>` : ''}</td>
        <td style="text-align:right">${item.qty} ${item.uom}</td>
        <td style="text-align:right">${item.mrp.toFixed(2)}</td>
        <td style="text-align:right">${item.discountPct}%</td>
        <td style="text-align:right">${item.unitRate.toFixed(2)}</td>
        <td style="text-align:right">${item.lineTotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title} - ${input.docNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .meta { display: flex; justify-content: space-between; margin: 16px 0; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #d1d5db; padding: 8px; }
    th { background: #f3f4f6; text-align: left; }
    .total { text-align: right; font-weight: bold; font-size: 14px; margin-top: 12px; }
  </style>
</head>
<body>
  <h1>${input.businessName}</h1>
  <div><strong>${title}</strong> &mdash; ${input.docNumber}</div>
  <div class="meta">
    <div><strong>Party:</strong> ${input.partyName}</div>
    <div><strong>GSTIN:</strong> ${input.partyGstin || 'Unregistered / Walk-in'}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Item</th><th>Qty</th><th>MRP</th><th>Disc</th><th>Rate</th><th>Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="total">Grand Total: Rs ${input.totalAmount.toFixed(2)}</div>
</body>
</html>`;
}
