import { beforeEach, describe, expect, it, vi } from 'vitest'
import bcrypt from 'bcryptjs'

const { pool } = vi.hoisted(() => ({ pool: { query: vi.fn() } }))

vi.mock('../config/db.js', () => ({ pool }))

import { createResource, listResources, updateResource } from './resourceController.js'

function createResponse() {
  const response = {
    status: vi.fn(() => response),
    json: vi.fn(() => response),
  }
  return response
}

describe('resource controller', () => {
  beforeEach(() => {
    pool.query.mockReset()
  })

  describe('customer password writes', () => {
    beforeEach(() => {
      pool.query.mockReset()
    })

    it('hashes an optional customer password before creating the customer', async () => {
      pool.query.mockResolvedValue({ rowCount: 1, rows: [{ numero_documento: '1012345678' }] })
      const response = createResponse()

      await createResource({
        params: { resource: 'clientes' },
        body: {
          tipo_documento: 'CC',
          numero_documento: '1012345678',
          nombre_cliente: 'Cliente de prueba',
          contrasenia: 'Cliente123',
        },
      }, response, vi.fn())

      const [sql, values] = pool.query.mock.calls[0]
      const passwordHash = values[3]
      expect(sql).toContain('INSERT INTO public.clientes')
      expect(sql).toContain('contrasenia')
      expect(passwordHash).not.toBe('Cliente123')
      expect(await bcrypt.compare('Cliente123', passwordHash)).toBe(true)
      expect(response.status).toHaveBeenCalledWith(201)
    })

    it('omits a blank customer password during updates so the existing hash is preserved', async () => {
      pool.query.mockResolvedValue({ rowCount: 1, rows: [{ numero_documento: '1012345678' }] })
      const response = createResponse()

      await updateResource({
        params: { resource: 'clientes', id: '1012345678' },
        body: { nombre_cliente: 'Nombre actualizado', contrasenia: '' },
      }, response, vi.fn())

      const [sql, values] = pool.query.mock.calls[0]
      expect(sql).toContain('UPDATE public.clientes SET nombre_cliente = $1')
      expect(sql).not.toContain('contrasenia')
      expect(values).toEqual(['Nombre actualizado', '1012345678'])
      expect(response.status).toHaveBeenCalledWith(200)
    })

    it('rejects the customer document in update bodies and updates editable fields by URL key', async () => {
      const rejectedResponse = createResponse()
      await updateResource({
        params: { resource: 'clientes', id: '1012345678' },
        body: { numero_documento: '1012345678', nombre_cliente: 'Nombre actualizado' },
      }, rejectedResponse, vi.fn())

      expect(rejectedResponse.status).toHaveBeenCalledWith(400)
      expect(rejectedResponse.json).toHaveBeenCalledWith({ error: 'Campos no permitidos: numero_documento.' })
      expect(pool.query).not.toHaveBeenCalled()

      pool.query.mockResolvedValue({ rowCount: 1, rows: [{ numero_documento: '1012345678', nombre_cliente: 'Nombre actualizado' }] })
      const response = createResponse()
      await updateResource({
        params: { resource: 'clientes', id: '1012345678' },
        body: { nombre_cliente: 'Nombre actualizado', telefono: '3001234567' },
      }, response, vi.fn())

      const [sql, values] = pool.query.mock.calls[0]
      expect(sql).toContain('UPDATE public.clientes SET nombre_cliente = $1, telefono = $2 WHERE numero_documento = $3')
      expect(values).toEqual(['Nombre actualizado', '3001234567', '1012345678'])
      expect(response.status).toHaveBeenCalledWith(200)
      expect(response.json).toHaveBeenCalledWith({ data: { numero_documento: '1012345678', nombre_cliente: 'Nombre actualizado' } })
    })

    it('hashes a new customer password when one is provided during an update', async () => {
      pool.query.mockResolvedValue({ rowCount: 1, rows: [{ numero_documento: '1012345678' }] })
      const response = createResponse()

      await updateResource({
        params: { resource: 'clientes', id: '1012345678' },
        body: { contrasenia: 'Updated123' },
      }, response, vi.fn())

      const [sql, values] = pool.query.mock.calls[0]
      expect(sql).toContain('contrasenia = $1')
      expect(values[0]).not.toBe('Updated123')
      expect(await bcrypt.compare('Updated123', values[0])).toBe(true)
      expect(response.status).toHaveBeenCalledWith(200)
    })

    it('keeps customer passwords optional on create', async () => {
      pool.query.mockResolvedValue({ rowCount: 1, rows: [{ numero_documento: '1012345678' }] })
      const response = createResponse()

      await createResource({
        params: { resource: 'clientes' },
        body: {
          tipo_documento: 'CC',
          numero_documento: '1012345678',
          nombre_cliente: 'Cliente sin acceso',
          contrasenia: '',
        },
      }, response, vi.fn())

      expect(pool.query.mock.calls[0][1]).toContain(null)
      expect(response.status).toHaveBeenCalledWith(201)
    })
  })

  describe('resource reads for lots and production', () => {
    beforeEach(() => {
      pool.query.mockReset()
    })

    it('lists lots by purchase detail without selecting id_producto from lotes', async () => {
      pool.query.mockResolvedValue({ rowCount: 0, rows: [] })
      const response = createResponse()

      await listResources({
        params: { resource: 'lotes' },
        query: { id_detalle_compra: '8' },
      }, response, vi.fn())

      const [sql, values] = pool.query.mock.calls[0]
      expect(sql).toContain('SELECT id_lote, numero_lote, id_detalle_compra')
      expect(sql).toContain('FROM public.lotes')
      expect(sql).not.toContain('id_producto')
      expect(values).toEqual(['8'])
      expect(response.status).toHaveBeenCalledWith(200)
    })

    it('derives production output product from detalle_produccion on reads', async () => {
      pool.query.mockResolvedValue({ rowCount: 0, rows: [] })
      const response = createResponse()

      await listResources({ params: { resource: 'produccion' }, query: {} }, response, vi.fn())

      const [sql] = pool.query.mock.calls[0]
      expect(sql).toContain('FROM public.produccion pr')
      expect(sql).toContain('FROM public.detalle_produccion dp')
      expect(sql).toContain('AS id_producto_resultado')
      expect(sql).not.toContain('pr.id_producto_resultado')
      expect(response.status).toHaveBeenCalledWith(200)
    })
  })

  it('stores a 20-character password directly when creating a user', async () => {
    const password = '12345678901234567890'
    pool.query.mockResolvedValue({ rowCount: 1, rows: [{ id_usuario: 1 }] })
    const response = createResponse()

    await createResource({
      params: { resource: 'usuarios' },
      body: {
        id_rol: 1,
        nombre: 'Test',
        apellido: 'User',
        correo: 'test@example.com',
        contrasenia: password,
      },
    }, response, vi.fn())

    expect(pool.query.mock.calls[0][1]).toEqual([1, 'Test', 'User', 'test@example.com', password])
    expect(response.status).toHaveBeenCalledWith(201)
  })

  it('stores a new password directly when updating a user', async () => {
    const password = 'NewPass123'
    pool.query.mockResolvedValue({ rowCount: 1, rows: [{ id_usuario: 1 }] })
    const response = createResponse()

    await updateResource({
      params: { resource: 'usuarios', id: '1' },
      body: { contrasenia: password },
    }, response, vi.fn())

    expect(pool.query.mock.calls[0][1]).toEqual([password, '1'])
    expect(response.status).toHaveBeenCalledWith(200)
  })

  it.each([
    ['create', createResource],
    ['update', updateResource],
  ])('rejects passwords longer than 20 characters on %s', async (operation, handler) => {
    const response = createResponse()
    await handler({
      params: { resource: 'usuarios', id: '1' },
      body: { contrasenia: '123456789012345678901' },
    }, response, vi.fn())

    expect(response.status).toHaveBeenCalledWith(400)
    expect(response.json).toHaveBeenCalledWith({ error: 'La contraseña no puede superar 20 caracteres.' })
    expect(pool.query).not.toHaveBeenCalled()
  })
})
