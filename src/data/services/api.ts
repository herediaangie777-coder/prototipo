function getApiBaseUrl() {
  const raw = import.meta.env.VITE_API_URL ?? 'http://localhost:3003'
  // Strip accidental markdown link syntax [text](url), surrounding quotes, and whitespace,
  // then remove any trailing slash so paths concatenate cleanly.
  const stripped = raw
    .trim()
    .replace(/^\[.*?\]\(/, '')  // remove [label]( prefix
    .replace(/\)$/, '')          // remove ) suffix
    .replace(/^["'`]+|["'`]+$/g, '') // remove surrounding quotes
    .trim()
    .replace(/\/$/, '')          // remove trailing slash
  return stripped || 'http://localhost:3003'
}

export const isApiMode = true

export const INVALID_CREDENTIALS = 'Credenciales de acceso inválidas. Por favor verifique e intente de nuevo.'
export const INACTIVE_ACCOUNT = 'Su cuenta se encuentra inactiva. Contacte al administrador del sistema.'

type ApiResponse<T> = { data: T }

interface RequestOptions extends RequestInit {
  retries?: number
  retryDelay?: number
}

const READ_CACHE_TTL_MS = 15_000
const READ_CACHE_MAX_ENTRIES = 128
const readCache = new Map<string, { value: unknown; expiresAt: number }>()
const pendingReads = new Map<string, Promise<unknown>>()
let readCacheGeneration = 0

export function clearApiCache() {
  readCacheGeneration += 1
  readCache.clear()
  pendingReads.clear()
}

function getReadCacheKey(path: string) {
  const token = typeof sessionStorage === 'undefined' ? '' : sessionStorage.getItem('fresas-api-token') ?? ''
  return `${getApiBaseUrl()}|${token}|${path}`
}

function cachedRead<T>(path: string, load: () => Promise<T>): Promise<T> {
  const key = getReadCacheKey(path)
  const cached = readCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value as T)
  if (cached) readCache.delete(key)

  const pending = pendingReads.get(key)
  if (pending) return pending as Promise<T>

  const generation = readCacheGeneration
  let requestPromise: Promise<T>
  requestPromise = load()
    .then(value => {
      if (generation === readCacheGeneration && pendingReads.get(key) === requestPromise) {
        readCache.set(key, { value, expiresAt: Date.now() + READ_CACHE_TTL_MS })
        if (readCache.size > READ_CACHE_MAX_ENTRIES) {
          const oldest = readCache.keys().next()
          if (!oldest.done) readCache.delete(oldest.value)
        }
      }
      return value
    })
    .finally(() => {
      if (pendingReads.get(key) === requestPromise) pendingReads.delete(key)
    })
  pendingReads.set(key, requestPromise)
  return requestPromise
}

function refreshedRead<T>(path: string, load: () => Promise<T>): Promise<T> {
  const key = getReadCacheKey(path)
  readCache.delete(key)
  pendingReads.delete(key)
  return cachedRead(path, load)
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { retries = 2, retryDelay = 1000, ...fetchOptions } = options
  const url = `${getApiBaseUrl()}/api${path}`

  let lastError: Error | null = null

  for (let attempt = 0; attempt <= retries; attempt++) {
    let response: Response
    try {
      const token = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem('fresas-api-token')
      response = await fetch(url, {
        ...fetchOptions,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...fetchOptions.headers,
        },
      })
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Error desconocido')
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)))
        continue
      }
      throw lastError
    }

    if (!response.ok) {
      let errorMessage = `La API respondió con estado ${response.status}.`
      try {
        const errorData = await response.json()
        if (errorData.error) errorMessage = errorData.error
        if (errorData.detail) errorMessage += ` ${errorData.detail}`
      } catch {}
      throw new Error(errorMessage)
    }

    const contentType = response.headers.get('content-type')
    if (contentType?.includes('application/json')) {
      return response.json() as Promise<T>
    }
    return {} as T
  }

  throw lastError
}

export const api = {
  clearCache: clearApiCache,

  health: () => request<{ status: string; database: string }>('/health'),

  login: (correo: string, contrasenia: string) => {
    clearApiCache()
    return request<{
      usuario: {
        id_usuario: number
        id_rol: number
        nombre: string
        apellido: string
        correo: string
        telefono: string | null
        estado: boolean
      }
      rol: string
      permisos: Array<{ modulo: string; privilegio: string }>
      token: string | null
      expiresIn: number | null
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ correo: correo.toLowerCase(), contrasenia }),
    })
  },

  list: <T>(resource: string, params?: Record<string, string>) => {
    const entries = Object.entries(params ?? {}).sort(([a], [b]) => a.localeCompare(b))
    const query = entries.length ? '?' + new URLSearchParams(entries).toString() : ''
    const path = `/${resource}${query}`
    return cachedRead(path, () => request<ApiResponse<T[]>>(path).then(({ data }) => data))
  },

  getById: <T>(resource: string, id: string | number) => {
    const path = `/${resource}/${encodeURIComponent(String(id))}`
    return cachedRead(path, () => request<ApiResponse<T>>(path).then(({ data }) => data))
  },

  create: <T>(resource: string, data: Record<string, unknown>) =>
    request<ApiResponse<T>>(`/${resource}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }).then(({ data: result }) => {
      clearApiCache()
      return result
    }),

  update: <T>(resource: string, id: string | number, data: Record<string, unknown>) =>
    request<ApiResponse<T>>(`/${resource}/${encodeURIComponent(String(id))}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }).then(({ data: result }) => {
      clearApiCache()
      return result
    }),

  remove: (resource: string, id: string | number) =>
    request<{ message: string }>(`/${resource}/${encodeURIComponent(String(id))}`, {
      method: 'DELETE',
    }).then(result => {
      clearApiCache()
      return result
    }),

  // Custom endpoints
  getRolePermisos: (id: number) => {
    const path = `/roles/${id}/permisos`
    return cachedRead(path, () =>
      request<ApiResponse<Array<{ id_permiso: number; id_privilegio: number }>>>(path).then(({ data }) => data),
    )
  },

  putRolePermisos: (id: number, permisos: Array<{ id_permiso: number; id_privilegio: number }>) =>
    request<ApiResponse<Array<{ id_permiso: number; id_privilegio: number }>>>(`/roles/${id}/permisos`, {
      method: 'PUT',
      body: JSON.stringify({ permisos }),
    }).then(({ data }) => {
      clearApiCache()
      return data
    }),

  deleteRole: (id: number) =>
    request<{ message: string }>(`/roles/${id}`, { method: 'DELETE' }).then(result => {
      clearApiCache()
      return result
    }),

  cancelPurchase: (id: number) =>
    request<{ data: { compra: { id_compra: number; estado: boolean }; lotes_anulados: number } }>(`/compras/${id}/anular`, {
      method: 'POST',
    }).then(({ data }) => {
      clearApiCache()
      return data
    }),

  getVStockProducto: <T = Record<string, unknown>>(params?: Record<string, string>) => {
    const entries = Object.entries(params ?? {}).sort(([a], [b]) => a.localeCompare(b))
    const query = entries.length ? '?' + new URLSearchParams(entries).toString() : ''
    const path = `/v_stock_producto${query}`
    return cachedRead(path, () => request<ApiResponse<T[]>>(path).then(({ data }) => data))
  },

  getVLotes: <T = Record<string, unknown>>(
    params?: Record<string, string>,
    options?: { refresh?: boolean },
  ) => {
    const entries = Object.entries(params ?? {}).sort(([a], [b]) => a.localeCompare(b))
    const query = entries.length ? '?' + new URLSearchParams(entries).toString() : ''
    const path = `/v_lotes${query}`
    const load = () => request<ApiResponse<T[]>>(path).then(({ data }) => data)
    return options?.refresh ? refreshedRead(path, load) : cachedRead(path, load)
  },

  getProductLots: <T = Record<string, unknown>>(id: number) => {
    const path = `/productos/${id}/lotes`
    return cachedRead(path, () => request<ApiResponse<T[]>>(path).then(({ data }) => data))
  },
}

export type { ApiResponse }