import { describe, expect, it } from 'vitest'
import { moduleActions } from '@/data/moduleActions'
import { hasAdministrativeActionAccess } from './authContext'

describe('administrative action access', () => {
  it.each(Object.entries(moduleActions)
    .filter(([, actions]) => (actions as readonly string[]).includes('Editar'))
    .map(([module]) => module))(
    'lets Super Administrador edit %s',
    module => expect(hasAdministrativeActionAccess('Super Administrador', module, 'Editar')).toBe(true),
  )

  it('recognizes Actualizar as the equivalent edit action for Super Administrador', () => {
    expect(hasAdministrativeActionAccess('Super Administrador', 'Compras', 'Actualizar')).toBe(true)
    expect(hasAdministrativeActionAccess('Administrador', 'Productos', 'Editar')).toBe(false)
  })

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
