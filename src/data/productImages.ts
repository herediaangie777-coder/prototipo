const defaultProductImages = {
  tray: '/images/fresa-bandeja.png',
  fresh: '/images/fresa-fresca.png',
  frozen: '/images/fresa-congelada.png',
} as const

const defaultImagePaths = new Set<string>(Object.values(defaultProductImages))
const placeholderPattern = /placeholder|placehold|picsum|dummyimage|placekitten|example\.com/i

export function safeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

export function safeProductImageSource(value: unknown): string | null {
  const imageUrl = safeImageUrl(value)
  if (imageUrl) return imageUrl
  return typeof value === 'string' && defaultImagePaths.has(value.trim()) ? value.trim() : null
}

function textValues(value: unknown): string[] {
  if (typeof value === 'string' || typeof value === 'number') return [String(value)]
  if (value === null || typeof value !== 'object') return []
  const record = value as Record<string, unknown>
  return [
    record.nombre_categoria,
    record.nombre,
    record.name,
    record.label,
    record.tipo_producto,
    record.tipo,
    record.presentacion,
    record.empaque,
  ].flatMap(textValues)
}

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
}

function isPlaceholderUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return placeholderPattern.test(`${url.hostname}${url.pathname}`)
  } catch {
    return true
  }
}

export function getProductImage(product: unknown, category?: unknown): string | null {
  if (product === null || typeof product !== 'object' || Array.isArray(product)) return null
  const row = product as Record<string, unknown>
  const customImage = [
    row.imagen_url,
    row.image_url,
    row.url_imagen,
    row.imageUrl,
    row.imagen,
  ]
    .map(safeImageUrl)
    .find((url): url is string => url !== null && !isPlaceholderUrl(url))

  if (customImage) return customImage

  const values = [
    row.nombre_producto,
    row.producto_nombre,
    row.nombre,
    row.name,
    row.descripcion,
    row.presentacion,
    row.empaque,
    row.tipo_empaque,
    row.tipo_producto,
    row.nombre_categoria,
    row.categoria,
    row.category,
    category,
  ].flatMap(textValues).map(normalizeText)
  const trayValues = [row.presentacion, row.empaque, row.tipo_empaque].flatMap(textValues).map(normalizeText)
  const isFrozen = values.some(value => value.includes('congelad'))
  const isTrayPresentation = trayValues.some(value => value.includes('bandeja'))
  const mentionsTray = values.some(value => value.includes('bandeja'))

  if (isTrayPresentation || (mentionsTray && !isFrozen)) return defaultProductImages.tray
  if (isFrozen) return defaultProductImages.frozen
  if (values.some(value => value.includes('fresc') || value.includes('fresa') || value.includes('fresh'))) {
    return defaultProductImages.fresh
  }
  return null
}
