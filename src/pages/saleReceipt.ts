export interface SaleReceiptItem {
  product: string
  lot: string
  quantity: string
  unit: string
  unitPrice: string
  subtotal: string
}

export interface SaleReceiptPayment {
  method: string
  amount: string
  reference: string
}

export interface SaleReceiptData {
  businessName: string
  saleNumber: string
  date: string
  customer: string
  customerDocument: string
  status: string
  subtotal: string
  discount: string
  tax: string
  total: string
  cancellationReason?: string
  items: SaleReceiptItem[]
  payments: SaleReceiptPayment[]
}

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

export function buildSaleReceiptHtml(receipt: SaleReceiptData): string {
  const text = (value: string) => escapeHtml(value)
  const items = receipt.items.map(item => `
    <tr>
      <td>${text(item.product)}<small>${text(item.lot)}</small></td>
      <td>${text(item.quantity)} ${text(item.unit)}</td>
      <td>${text(item.unitPrice)}</td>
      <td>${text(item.subtotal)}</td>
    </tr>`).join('')
  const payments = receipt.payments.map(payment => `
    <tr>
      <td>${text(payment.method)}</td>
      <td>${text(payment.amount)}</td>
      <td>${text(payment.reference)}</td>
    </tr>`).join('')
  const cancellation = receipt.cancellationReason
    ? `<p class="cancel-reason"><strong>Motivo de anulación:</strong> ${text(receipt.cancellationReason)}</p>`
    : ''

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Comprobante ${text(receipt.saleNumber)}</title>
  <style>
    @page { margin: 12mm; }
    * { box-sizing: border-box; }
    html, body { width: 100%; min-height: 0; margin: 0; padding: 0; overflow: visible; }
    body { color: #172033; font: 13px Arial, sans-serif; }
    main { width: 100%; max-width: 760px; margin: 0 auto; }
    header { padding-bottom: 14px; margin-bottom: 14px; border-bottom: 1px solid #d6dae2; text-align: center; }
    header h1 { margin: 0 0 6px; font-size: 20px; }
    header p { margin: 3px 0; color: #4b5565; }
    .metadata { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 20px; margin-bottom: 18px; }
    .metadata p, .summary p { display: flex; justify-content: space-between; gap: 12px; margin: 0; padding: 4px 0; }
    h2 { margin: 18px 0 8px; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 7px 6px; border-bottom: 1px solid #e1e4e9; text-align: left; vertical-align: top; }
    th { background: #f3f5f8; font-size: 11px; }
    td small { display: block; margin-top: 3px; color: #596273; }
    .summary { width: 100%; max-width: 360px; margin: 14px 0 0 auto; }
    .summary .total { border-top: 1px solid #9aa2b1; font-size: 16px; font-weight: 700; }
    .cancel-reason { margin-top: 12px; }
    tr, .summary, .cancel-reason { break-inside: avoid; page-break-inside: avoid; }
    @media print {
      html, body { height: auto !important; overflow: visible !important; }
      main { max-width: none; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${text(receipt.businessName)}</h1>
      <p>Comprobante de venta ${text(receipt.saleNumber)}</p>
      <p>${text(receipt.date)}</p>
    </header>
    <section class="metadata">
      <p><strong>Cliente</strong><span>${text(receipt.customer)}</span></p>
      <p><strong>Documento</strong><span>${text(receipt.customerDocument)}</span></p>
      <p><strong>Estado</strong><span>${text(receipt.status)}</span></p>
    </section>
    <h2>Productos</h2>
    <table>
      <thead><tr><th>Producto / lote</th><th>Cantidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead>
      <tbody>${items}</tbody>
    </table>
    <section class="summary">
      <p><span>Subtotal</span><strong>${text(receipt.subtotal)}</strong></p>
      <p><span>Descuento</span><strong>${text(receipt.discount)}</strong></p>
      <p><span>IVA</span><strong>${text(receipt.tax)}</strong></p>
      <p class="total"><span>Total</span><strong>${text(receipt.total)}</strong></p>
    </section>
    <h2>Pagos</h2>
    <table>
      <thead><tr><th>Método</th><th>Monto</th><th>Referencia</th></tr></thead>
      <tbody>${payments}</tbody>
    </table>
    ${cancellation}
  </main>
</body>
</html>`
}
