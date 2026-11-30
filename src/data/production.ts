export interface ProductionSourceLotValidation {
  eligible: boolean
  dataIssue?: string
}

export function normalizeCaliberName(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function sameCaliberName(source: unknown, output: unknown): boolean {
  const sourceName = normalizeCaliberName(source)
  return sourceName !== '' && sourceName === normalizeCaliberName(output)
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
