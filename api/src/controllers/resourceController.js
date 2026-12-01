import { pool } from '../config/db.js'
import { resources } from '../resources.js'
import bcrypt from 'bcryptjs'

function getResource(name) {
  return resources[name]
}

function resourceNotFound(response) {
  response.status(404).json({ error: 'Recurso no encontrado.' })
}

function recordNotFound(response) {
  response.status(404).json({ error: 'Registro no encontrado.' })
}

function validateUserPassword(resource, payload, isCreate) {
  if (resource.table !== 'usuarios' || !payload.columns.includes('contrasenia')) return null

  const password = payload.values[payload.columns.indexOf('contrasenia')]
  if (typeof password !== 'string' || password.trim() === '') {
    return isCreate ? 'La contraseña es obligatoria.' : 'La contraseña no puede estar vacía.'
  }
  if (Array.from(password).length > 20) {
    return 'La contraseña no puede superar 20 caracteres.'
  }
  return null
}

function validateCustomerPassword(resource, payload, isCreate) {
  if (resource.table !== 'clientes') return null
  const index = payload.columns.indexOf('contrasenia')
  if (index === -1) return null

  const password = payload.values[index]
  if (password === null || password === undefined || (typeof password === 'string' && password.trim() === '')) {
    if (isCreate) {
      payload.values[index] = null
    } else {
      payload.columns.splice(index, 1)
      payload.values.splice(index, 1)
    }
    return null
  }
  if (typeof password !== 'string') return 'La contraseña debe ser texto.'
  if (Array.from(password).length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'La contraseña debe tener al menos 8 caracteres e incluir letras y números.'
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'La contraseña no puede superar 72 bytes.'
  }
  return null
}

async function hashCustomerPassword(resource, payload) {
  if (resource.table !== 'clientes') return
  const index = payload.columns.indexOf('contrasenia')
  if (index === -1 || typeof payload.values[index] !== 'string') return
  payload.values[index] = await bcrypt.hash(payload.values[index], 10)
}

function getPayload(resource, body, includeKey) {
  if (!body || Array.isArray(body) || typeof body !== 'object') {
    return { error: 'El cuerpo de la solicitud debe ser un objeto JSON.' }
  }
  const allowedColumns = includeKey
    ? resource.columns
    : resource.columns.filter((column) => column !== resource.key)
  const unsupportedColumns = Object.keys(body).filter((column) => !allowedColumns.includes(column))
  if (unsupportedColumns.length > 0) {
    return { error: `Campos no permitidos: ${unsupportedColumns.join(', ')}.` }
  }
  const columns = allowedColumns.filter((column) => Object.hasOwn(body, column))
  if (columns.length === 0) {
    return { error: 'Debe enviar al menos un campo válido.' }
  }
  return { columns, values: columns.map((column) => body[column]) }
}

function buildFilterWhere(resource, query, tableAlias) {
  const conditions = []
  const values = []
  let paramIndex = 1

  for (const [key, value] of Object.entries(query)) {
    if (key === 'orden' || key === 'dir') continue
    if (!resource.filterColumns.includes(key)) continue
    if (value === undefined || value === '') continue

    conditions.push(`${tableAlias ? `${tableAlias}.` : ''}${key} = $${paramIndex}`)
    values.push(value)
    paramIndex++
  }

  return { conditions, values, paramIndex }
}

function buildOrderBy(resource, query, tableAlias) {
  const orden = query.orden
  const dir = query.dir?.toLowerCase()

  if (orden && resource.orderColumns.includes(orden) && (dir === 'asc' || dir === 'desc')) {
    return `ORDER BY ${tableAlias ? `${tableAlias}.` : ''}${orden} ${dir.toUpperCase()}`
  }

  const defaultOrder = tableAlias
    ? resource.defaultOrder.replace(/^([a-z_]+)/i, `${tableAlias}.$1`)
    : resource.defaultOrder
  return `ORDER BY ${defaultOrder}`
}

function getReadProjection(resource, tableAlias) {
  if (resource.table !== 'produccion') return resource.readColumns.join(', ')
  return `pr.*, (
    SELECT dp.id_producto
    FROM public.detalle_produccion dp
    WHERE dp.id_produccion = pr.id_produccion
    ORDER BY dp.id_detalle_produccion
    LIMIT 1
  ) AS id_producto_resultado`
}

export async function listResources(request, response, next) {
  const resource = getResource(request.params.resource)
  if (!resource) return resourceNotFound(response)

  try {
    const tableAlias = resource.table === 'produccion' ? 'pr' : null
    const { conditions, values } = buildFilterWhere(resource, request.query, tableAlias)
    const orderBy = buildOrderBy(resource, request.query, tableAlias)

    const projection = getReadProjection(resource, tableAlias)
    const from = tableAlias ? `public.${resource.table} ${tableAlias}` : `public.${resource.table}`
    let sql = `SELECT ${projection} FROM ${from}`
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`
    }
    sql += ` ${orderBy}`

    const result = await pool.query(sql, values)
    response.status(200).json({ data: result.rows })
  } catch (error) {
    next(error)
  }
}

export async function getResourceById(request, response, next) {
  const resource = getResource(request.params.resource)
  if (!resource) return resourceNotFound(response)

  try {
    const tableAlias = resource.table === 'produccion' ? 'pr' : null
    const projection = getReadProjection(resource, tableAlias)
    const from = tableAlias ? `public.${resource.table} ${tableAlias}` : `public.${resource.table}`
    const keyColumn = tableAlias ? `${tableAlias}.${resource.key}` : resource.key
    const result = await pool.query(
      `SELECT ${projection} FROM ${from} WHERE ${keyColumn} = $1`,
      [request.params.id]
    )
    if (result.rowCount === 0) return recordNotFound(response)
    response.status(200).json({ data: result.rows[0] })
  } catch (error) {
    next(error)
  }
}

export async function createResource(request, response, next) {
  const resource = getResource(request.params.resource)
  if (!resource) return resourceNotFound(response)
  if (!resource.allowCreate) return response.status(405).json({ error: 'Operación no permitida en este recurso.' })

  const payload = getPayload(resource, request.body, true)
  if (payload.error) return response.status(400).json({ error: payload.error })

  const passwordError = validateUserPassword(resource, payload, true)
  if (passwordError) return response.status(400).json({ error: passwordError })
  const customerPasswordError = validateCustomerPassword(resource, payload, true)
  if (customerPasswordError) return response.status(400).json({ error: customerPasswordError })

  const placeholders = payload.columns.map((_, index) => `$${index + 1}`).join(', ')
  try {
    await hashCustomerPassword(resource, payload)
    const result = await pool.query(
      `INSERT INTO public.${resource.table} (${payload.columns.join(', ')}) VALUES (${placeholders}) RETURNING ${resource.readColumns.join(', ')}`,
      payload.values
    )
    response.status(201).json({ data: result.rows[0] })
  } catch (error) {
    next(error)
  }
}

export async function updateResource(request, response, next) {
  const resource = getResource(request.params.resource)
  if (!resource) return resourceNotFound(response)
  if (!resource.allowUpdate) return response.status(405).json({ error: 'Operación no permitida en este recurso.' })

  const payload = getPayload(resource, request.body, false)
  if (payload.error) return response.status(400).json({ error: payload.error })

  const passwordError = validateUserPassword(resource, payload, false)
  if (passwordError) return response.status(400).json({ error: passwordError })
  const customerPasswordError = validateCustomerPassword(resource, payload, false)
  if (customerPasswordError) return response.status(400).json({ error: customerPasswordError })
  if (payload.columns.length === 0) return response.status(400).json({ error: 'Debe enviar al menos un campo válido.' })

  const assignments = payload.columns.map((column, index) => `${column} = $${index + 1}`).join(', ')
  try {
    await hashCustomerPassword(resource, payload)
    const result = await pool.query(
      `UPDATE public.${resource.table} SET ${assignments} WHERE ${resource.key} = $${payload.values.length + 1} RETURNING ${resource.readColumns.join(', ')}`,
      [...payload.values, request.params.id]
    )
    if (result.rowCount === 0) return recordNotFound(response)
    response.status(200).json({ data: result.rows[0] })
  } catch (error) {
    next(error)
  }
}

export async function deleteResource(request, response, next) {
  const resource = getResource(request.params.resource)
  if (!resource) return resourceNotFound(response)
  if (!resource.allowDelete) return response.status(405).json({ error: 'Operación no permitida en este recurso.' })

  try {
    const result = await pool.query(
      `DELETE FROM public.${resource.table} WHERE ${resource.key} = $1 RETURNING ${resource.key}`,
      [request.params.id]
    )
    if (result.rowCount === 0) return recordNotFound(response)
    response.status(200).json({ message: 'Registro eliminado correctamente.' })
  } catch (error) {
    next(error)
  }
}