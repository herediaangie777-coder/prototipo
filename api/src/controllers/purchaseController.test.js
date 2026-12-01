import { beforeEach, describe, expect, it, vi } from 'vitest'

const { pool } = vi.hoisted(() => ({ pool: { connect: vi.fn() } }))

vi.mock('../config/db.js', () => ({ pool }))

import { cancelPurchase } from './purchaseController.js'

function createResponse() {
  const response = {
    status: vi.fn(() => response),
    json: vi.fn(() => response),
  }
  return response
}

describe('cancelPurchase', () => {
  let client

  beforeEach(() => {
    client = { query: vi.fn(), release: vi.fn() }
    pool.connect.mockReset().mockResolvedValue(client)
  })

  it('annuls a purchase and deactivates its lots in one transaction', async () => {
    client.query.mockImplementation(async sql => {
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rowCount: null, rows: [] }
      if (sql.includes('FROM public.roles_x_permisos')) return { rowCount: 1, rows: [{ '?column?': 1 }] }
      if (sql.includes('FROM public.compras WHERE')) {
        return { rowCount: 1, rows: [{ id_compra: 17, estado: true }] }
      }
      if (sql.includes('SELECT l.id_lote')) return { rowCount: 1, rows: [{ id_lote: 23 }] }
      if (sql.includes('AS has_movements')) return { rowCount: 1, rows: [{ has_movements: false }] }
      if (sql.includes('UPDATE public.lotes')) return { rowCount: 1, rows: [{ id_lote: 23 }] }
      if (sql.includes('UPDATE public.compras')) {
        return { rowCount: 1, rows: [{ id_compra: 17, estado: false }] }
      }
      throw new Error(`Unexpected SQL: ${sql}`)
    })
    const response = createResponse()

    await cancelPurchase({ params: { id: '17' }, user: { id_rol: 1 } }, response, vi.fn())

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('SET estado = FALSE, cantidad_disponible = 0'),
      [17]
    )
    expect(client.query).toHaveBeenCalledWith('COMMIT')
    expect(response.status).toHaveBeenCalledWith(200)
    expect(response.json).toHaveBeenCalledWith({
      data: {
        compra: { id_compra: 17, estado: false },
        lotes_anulados: 1,
      },
    })
    expect(client.release).toHaveBeenCalledOnce()
  })

  it('rejects cancellation after inventory has been consumed or sold', async () => {
    client.query
      .mockResolvedValueOnce({ rowCount: null, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id_compra: 17, estado: true }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id_lote: 23 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ has_movements: true }] })
      .mockResolvedValueOnce({ rowCount: null, rows: [] })
    const response = createResponse()

    await cancelPurchase({ params: { id: '17' }, user: { id_rol: 1 } }, response, vi.fn())

    expect(response.status).toHaveBeenCalledWith(409)
    expect(response.json).toHaveBeenCalledWith({
      error: 'No es posible anular la compra porque parte del inventario ingresado ya fue consumido o vendido.',
    })
    expect(client.query.mock.calls.some(([sql]) => sql.includes('UPDATE public.lotes'))).toBe(false)
    expect(client.query).toHaveBeenCalledWith('ROLLBACK')
  })

  it('rejects a second cancellation without changing lot stock again', async () => {
    client.query
      .mockResolvedValueOnce({ rowCount: null, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id_compra: 17, estado: false }] })
      .mockResolvedValueOnce({ rowCount: null, rows: [] })
    const response = createResponse()

    await cancelPurchase({ params: { id: '17' }, user: { id_rol: 1 } }, response, vi.fn())

    expect(response.status).toHaveBeenCalledWith(409)
    expect(client.query.mock.calls.some(([sql]) => sql.includes('UPDATE public.lotes'))).toBe(false)
    expect(client.query).toHaveBeenCalledWith('ROLLBACK')
  })

  it('rejects invalid identifiers before connecting to the database', async () => {
    const response = createResponse()

    await cancelPurchase({ params: { id: '0' } }, response, vi.fn())

    expect(response.status).toHaveBeenCalledWith(400)
    expect(pool.connect).not.toHaveBeenCalled()
  })

  it('requires the distinct Anular privilege', async () => {
    client.query
      .mockResolvedValueOnce({ rowCount: null, rows: [] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] })
      .mockResolvedValueOnce({ rowCount: null, rows: [] })
    const response = createResponse()

    await cancelPurchase({ params: { id: '17' }, user: { id_rol: 4 } }, response, vi.fn())

    expect(response.status).toHaveBeenCalledWith(403)
    expect(response.json).toHaveBeenCalledWith({ error: 'No tiene permiso para anular compras.' })
    expect(client.query.mock.calls.some(([sql]) => sql.includes('FROM public.compras WHERE'))).toBe(false)
  })
})
