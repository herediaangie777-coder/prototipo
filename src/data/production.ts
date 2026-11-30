export interface ProductionSourceLotValidation {
  eligible: boolean
  dataIssue?: string
}

export function normalizeCaliberName(value: unknown): string {
  if (value !== null && typeof value === 'object') {
    const category = value as Record<string, unknown>
    value = category.nombre_categoria ?? category.nombre_calibre ?? category.nombre ?? category.name ?? category.label ?? category.value
  }
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function sameCaliberName(source: unknown, output: unknown): boolean {
  const sourceName = normalizeCaliberName(source)
  return sourceName !== '' && sourceName === normalizeCaliberName(output)
}

export function normalizeProductType(value: unknown): string {
  if (value !== null && typeof value === 'object') {
    const productType = value as Record<string, unknown>
    value = productType.tipo_producto ?? productType.tipo ?? productType.nombre_tipo
      ?? productType.nombre ?? productType.name ?? productType.label ?? productType.value
  }
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function isFrozenPresentation(product: Record<string, unknown>): boolean {
  const type = normalizeProductType(product.tipo_producto ?? product.tipoProducto ?? product.tipo)
  const weight = Number(product.peso_unidad_kg ?? product.pesoUnidadKg)
  return ['congelada', 'congelado', 'fresa congelada', 'fresa congelado', 'frozen'].includes(type)
    && Number.isFinite(weight) && weight > 0
}

export function isActiveValue(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return isActiveValue(record.estado ?? record.active ?? record.status ?? record.value ?? record.label)
  }
  const normalized = String(value ?? '').trim().toLowerCase()
  return ['true', 't', '1', 'activo', 'active'].includes(normalized)
}

function nestedCategory(row: Record<string, unknown>): Record<string, unknown> | null {
  const value = row.categoria ?? row.category ?? row.calibre
  return value !== null && typeof value === 'object'
    ? value as Record<string, unknown>
    : null
}

export function resolveCaliberId(
  row: Record<string, unknown>,
  categories: Array<Record<string, unknown>> = [],
): number | null {
  const relation = nestedCategory(row)
  const rawId = row.id_categoria ?? row.categoria_id ?? relation?.id_categoria ?? relation?.id
  const id = Number(rawId)
  if (Number.isSafeInteger(id) && id > 0) return id

  const name = row.nombre_categoria ?? row.nombre_calibre ?? row.calibre ?? row.categoria ?? row.category
  if (!name) return null
  const match = categories.find(category => sameCaliberName(
    name,
    category.nombre_categoria ?? category.nombre_calibre ?? category.nombre ?? category.name,
  ))
  const categoryId = Number(match?.id_categoria ?? match?.id)
  return Number.isSafeInteger(categoryId) && categoryId > 0 ? categoryId : null
}

export function resolveCaliberName(
  row: Record<string, unknown>,
  categories: Array<Record<string, unknown>>,
): string | undefined {
  const relation = nestedCategory(row)
  const directName = row.nombre_categoria ?? row.nombre_calibre
    ?? (typeof row.calibre === 'string' ? row.calibre : undefined)
    ?? (typeof row.categoria === 'string' ? row.categoria : undefined)
    ?? (typeof row.category === 'string' ? row.category : undefined)
    ?? relation?.nombre_categoria ?? relation?.nombre_calibre ?? relation?.nombre ?? relation?.name ?? relation?.label
  if (directName !== null && directName !== undefined && String(directName).trim()) return String(directName)

  const id = resolveCaliberId(row, categories)
  const category = categories.find(candidate => Number(candidate.id_categoria ?? candidate.id) === id)
  const name = category?.nombre_categoria ?? category?.nombre_calibre ?? category?.nombre ?? category?.name
  return name === null || name === undefined ? undefined : String(name)
}

function isPositiveInteger(value: unknown): boolean {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0
}

function getIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const date = value
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day
    ? date
    : null
}

export function validateProductionSourceLot(
  lot: Record<string, unknown>,
  validCategoryIds: ReadonlySet<number>,
  today: string,
): ProductionSourceLotValidation {
  const lotName = String(lot.numero_lote ?? lot.id_lote ?? 'sin número')
  const unavailable = { eligible: false }

  if (lot.estado !== true || lot.es_transformable !== true || !Number.isFinite(Number(lot.cantidad_disponible))
    || Number(lot.cantidad_disponible) <= 0) {
    return unavailable
  }

  const expiry = getIsoDate(lot.fecha_vencimiento)
  if (!expiry) {
    return { eligible: false, dataIssue: `El lote ${lotName} tiene una fecha de vencimiento inválida.` }
  }
  if (expiry < today) return unavailable

  const hasPurchaseDetail = isPositiveInteger(lot.id_detalle_compra)
  const hasProductionDetail = isPositiveInteger(lot.id_detalle_produccion)
  if (!hasPurchaseDetail) {
    if (!hasProductionDetail) {
      return { eligible: false, dataIssue: `El lote ${lotName} no tiene un detalle de origen válido.` }
    }
    return unavailable
  }
  if (hasProductionDetail) {
    return { eligible: false, dataIssue: `El lote ${lotName} tiene más de un origen registrado.` }
  }
  if (!isPositiveInteger(lot.id_producto)) {
    return { eligible: false, dataIssue: `El lote ${lotName} no está asociado a un producto de origen.` }
  }
  if (lot.tipo_producto !== 'Fresca' || lot.unidad_medida !== 'kg') {
    return { eligible: false, dataIssue: `El producto asociado al lote ${lotName} no es fresa fresca por kilogramo.` }
  }
  const categoryId = Number(lot.id_categoria)
  if (!Number.isInteger(categoryId) || !validCategoryIds.has(categoryId)) {
    return { eligible: false, dataIssue: `El producto asociado al lote ${lotName} no tiene un calibre válido.` }
  }

  return { eligible: true }
}

export function estimateFrozenBags(
  quantityKg: number | string,
  estimatedLossKg: number | string,
  packWeightKg: number | string,
): number | null {
  const quantity = Number(quantityKg)
  const loss = Number(estimatedLossKg)
  const packWeight = Number(packWeightKg)
  if (!Number.isFinite(quantity) || quantity <= 0
    || !Number.isFinite(loss) || loss < 0 || loss > quantity
    || !Number.isFinite(packWeight) || packWeight <= 0) {
    return null
  }
  const netMilliKg = Math.round((quantity - loss) * 1000)
  const packMilliKg = Math.round(packWeight * 1000)
  return packMilliKg > 0 ? Math.floor(netMilliKg / packMilliKg) : null
}
