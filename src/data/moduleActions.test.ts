import { describe, expect, it } from 'vitest'
import { canModuleAction, moduleActions, toggleModulePermission } from './moduleActions'
import { hasPermission } from './selectors'
import { createDemoSeed } from './seed'

describe('role privilege definitions', () => {
  it('keeps the complete purchase privilege set aligned with the role editor', () => {
    const seed = createDemoSeed()
    const purchasePermission = seed.permisos.find(permission => permission.nombre_permiso === 'Compras')
    expect(purchasePermission).toBeDefined()
    const seededPrivileges = seed.permisos_privilegios
      .filter(pair => pair.id_permiso === purchasePermission?.id_permiso)
      .map(pair => seed.privilegios.find(privilege => privilege.id_privilegio === pair.id_privilegio)?.nombre_privilegio)

    expect(seededPrivileges).toEqual(moduleActions.Compras)
    expect(moduleActions.Compras).toEqual([
      'Consultar', 'Filtrar', 'Registrar', 'Ver detalle', 'Editar', 'Anular', 'Eliminar', 'Asociar lote',
    ])
    expect(moduleActions.Compras).not.toContain('Exportar')
    expect(seed.privilegios.find(privilege => privilege.nombre_privilegio === 'Anular')?.id_privilegio)
      .not.toBe(seed.privilegios.find(privilege => privilege.nombre_privilegio === 'Eliminar')?.id_privilegio)
  })

  it('grants Super Administrador edit access for every module with an edit action', () => {
    const seed = createDemoSeed()
    const superAdmin = seed.roles.find(role => role.nombre_rol === 'Super Administrador')
    const editPrivilege = seed.privilegios.find(privilege => privilege.nombre_privilegio === 'Editar')
    const editableModules = Object.entries(moduleActions)
      .filter(([, actions]) => (actions as readonly string[]).includes('Editar'))
      .map(([module]) => module)

    expect(superAdmin).toBeDefined()
    for (const module of editableModules) {
      expect(hasPermission(seed, superAdmin!.id_rol, module as keyof typeof moduleActions, 'Editar')).toBe(true)
    }
    expect(seed.roles_x_permisos.filter(pair => pair.id_rol === superAdmin?.id_rol))
      .toHaveLength(seed.permisos_privilegios.length)
    expect(seed.privilegios.map(privilege => privilege.nombre_privilegio)).not.toContain('Finalizar')
    expect(moduleActions.Producción).not.toContain('Finalizar')
    expect(hasPermission(seed, 1, 'Producción', 'Finalizar')).toBe(false)
  })

  it('grants the seeded operator purchase editing and production management actions', () => {
    const seed = createDemoSeed()

    expect(hasPermission(seed, 3, 'Compras', 'Editar')).toBe(true)
    expect(hasPermission(seed, 3, 'Compras', 'Asociar lote')).toBe(true)
    expect(hasPermission(seed, 3, 'Producción', 'Editar')).toBe(true)
    expect(hasPermission(seed, 3, 'Producción', 'Congelar')).toBe(true)
    expect(hasPermission(seed, 3, 'Producción', 'Anular')).toBe(true)
    expect(hasPermission(seed, 3, 'Producción', 'Eliminar')).toBe(true)
    expect(canModuleAction(seed, 3, 'Producción', 'Editar')).toBe(true)
    expect(canModuleAction(seed, 3, 'Producción', 'Congelar')).toBe(true)
    expect(canModuleAction(seed, 3, 'Producción', 'Anular')).toBe(true)
    expect(canModuleAction(seed, 3, 'Producción', 'Eliminar')).toBe(true)
    expect(moduleActions.Producción).toContain('Eliminar')
    expect(seed.privilegios.find(privilege => privilege.nombre_privilegio === 'Anular')?.id_privilegio)
      .not.toBe(seed.privilegios.find(privilege => privilege.nombre_privilegio === 'Eliminar')?.id_privilegio)
  })

  it('allows the seeded salesperson to edit active sales', () => {
    const seed = createDemoSeed()

    expect(moduleActions.Ventas).toContain('Editar')
    expect(hasPermission(seed, 2, 'Ventas', 'Editar')).toBe(true)
    expect(canModuleAction(seed, 2, 'Ventas', 'Editar')).toBe(true)
  })

  it('adds Consultar when enabling an operational privilege', () => {
    const validPairs = [
      { id_permiso: 3, id_privilegio: 1 },
      { id_permiso: 3, id_privilegio: 5 },
    ]

    expect(toggleModulePermission([], validPairs, 3, 5, 1)).toEqual([
      { id_permiso: 3, id_privilegio: 5 },
      { id_permiso: 3, id_privilegio: 1 },
    ])
  })

  it('removes all module privileges when disabling Consultar', () => {
    const selected = [
      { id_permiso: 3, id_privilegio: 1 },
      { id_permiso: 3, id_privilegio: 5 },
      { id_permiso: 4, id_privilegio: 1 },
    ]

    expect(toggleModulePermission(selected, selected, 3, 1, 1)).toEqual([
      { id_permiso: 4, id_privilegio: 1 },
    ])
  })

  it('keeps Consultar when the last operational privilege is disabled', () => {
    const validPairs = [
      { id_permiso: 3, id_privilegio: 1 },
      { id_permiso: 3, id_privilegio: 5 },
    ]
    const selected = validPairs.slice()

    expect(toggleModulePermission(selected, validPairs, 3, 5, 1)).toEqual([
      { id_permiso: 3, id_privilegio: 1 },
    ])
  })

  it('allows a Consultar-only role to access the module without operational privileges', () => {
    const seed = createDemoSeed()
    const purchasePermission = seed.permisos.find(permission => permission.nombre_permiso === 'Compras')!
    const consultPrivilege = seed.privilegios.find(privilege => privilege.nombre_privilegio === 'Consultar')!
    const readOnlyState = {
      ...seed,
      roles_x_permisos: [
        ...seed.roles_x_permisos,
        { id_rol: 4, id_permiso: purchasePermission.id_permiso, id_privilegio: consultPrivilege.id_privilegio },
      ],
    }

    expect(canModuleAction(readOnlyState, 4, 'Compras', 'Consultar')).toBe(true)
    expect(canModuleAction(readOnlyState, 4, 'Compras', 'Filtrar')).toBe(false)
    expect(canModuleAction(readOnlyState, 4, 'Compras', 'Ver detalle')).toBe(false)
    expect(canModuleAction(readOnlyState, 4, 'Compras', 'Editar')).toBe(false)
  })
})
