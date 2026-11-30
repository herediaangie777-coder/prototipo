import { describe, expect, it } from 'vitest'
import { buildSaleReceiptHtml } from './saleReceipt'

describe('buildSaleReceiptHtml', () => {
  it('renders sale identity, customer, item, totals, and status in a self-contained print document', () => {
    const html = buildSaleReceiptHtml({
      businessName: 'Fresas del Oriente',
      saleNumber: 'V-0042',
      date: '30/11/2026',
      customer: 'Ana Pérez',
      customerDocument: '123456',
      status: 'Registrada',
      subtotal: '$ 20.000',
      discount: '$ 1.000',
      tax: '$ 500',
      total: '$ 19.500',
      items: [{ product: 'Fresa Jumbo', lot: 'Lote 12', quantity: '2', unit: 'kg', unitPrice: '$ 10.000', subtotal: '$ 20.000' }],
      payments: [{ method: 'Efectivo', amount: '$ 19.500', reference: '—' }],
    })

    expect(html).toContain('Fresas del Oriente')
    expect(html).toContain('V-0042')
    expect(html).toContain('Ana Pérez')
    expect(html).toContain('Fresa Jumbo')
    expect(html).toContain('Lote 12')
    expect(html).toContain('$ 19.500')
    expect(html).toContain('<strong>Estado</strong><span>Registrada</span>')
    expect(html).toContain('@page')
    expect(html).toContain('break-inside: avoid')
  })

  it('escapes dynamic receipt values before adding them to HTML', () => {
    const html = buildSaleReceiptHtml({
      businessName: '<script>alert(1)</script>',
      saleNumber: 'V-1',
      date: 'Hoy',
      customer: 'A & B',
      customerDocument: '1',
      status: 'Registrada',
      subtotal: '$ 1',
      discount: '$ 0',
      tax: '$ 0',
      total: '$ 1',
      items: [],
      payments: [],
    })

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('A &amp; B')
    expect(html).not.toContain('<script>alert(1)</script>')
  })
})
