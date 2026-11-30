import { describe, expect, it } from 'vitest'
import { hasAdministrativeProductionFinishAccess } from './authContext'

describe('administrative production finish access', () => {
  it.each(['Administrador', ' Super   Administrador '])('allows %s to finalize production', role => {
    expect(hasAdministrativeProductionFinishAccess(role, 'Producción', 'Congelar')).toBe(true)
  })

  it('does not grant the administrative override to other roles or actions', () => {
    expect(hasAdministrativeProductionFinishAccess('Operario', 'Producción', 'Congelar')).toBe(false)
    expect(hasAdministrativeProductionFinishAccess('Administrador', 'Producción', 'Anular')).toBe(false)
    expect(hasAdministrativeProductionFinishAccess('Administrador', 'Ventas', 'Congelar')).toBe(false)
  })
})
