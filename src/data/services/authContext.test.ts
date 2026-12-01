import { describe, expect, it } from 'vitest'
import { hasAdministrativeActionAccess } from './authContext'

describe('administrative action access', () => {
  it.each(['Administrador', 'Super Administrador'])('allows %s to edit sales', role => {
    expect(hasAdministrativeActionAccess(role, 'Ventas', 'Editar')).toBe(true)
  })

  it('allows administrators to finalize production and rejects unrelated overrides', () => {
    expect(hasAdministrativeActionAccess(' Super   Administrador ', 'Producción', 'Congelar')).toBe(true)
    expect(hasAdministrativeActionAccess('Operario', 'Producción', 'Congelar')).toBe(false)
    expect(hasAdministrativeActionAccess('Administrador', 'Producción', 'Anular')).toBe(false)
    expect(hasAdministrativeActionAccess('Administrador', 'Ventas', 'Exportar')).toBe(false)
  })
})
