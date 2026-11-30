import { describe, expect, it } from 'vitest'
import {
  estimateFrozenBags,
  isActiveValue,
  isFrozenPresentation,
  resolveCaliberId,
  resolveCaliberName,
  sameCaliberName,
  validateProductionSourceLot,
} from './production'

describe('estimateFrozenBags', () => {
  it('estimates whole packs from net kilos and the selected presentation weight', () => {
    expect(estimateFrozenBags(10, 1, 0.5)).toBe(18)
    expect(estimateFrozenBags(10, 1, 1)).toBe(9)
  })

  describe('validateProductionSourceLot', () => {
    const categories = new Set([2])
    const validLot = {
      id_lote: 5,
      numero_lote: 'L-005',
      id_detalle_compra: 8,
      id_detalle_produccion: null,
      id_producto: 3,
      id_categoria: 2,
      tipo_producto: 'Fresca',
      unidad_medida: 'kg',
      cantidad_disponible: 10,
      fecha_vencimiento: '2027-01-31',
      es_transformable: true,
      estado: true,
    }

    it('accepts only an active, transformable purchase lot with real fresh-product caliber data', () => {
      expect(validateProductionSourceLot(validLot, categories, '2026-12-01')).toEqual({ eligible: true })
      expect(validateProductionSourceLot({ ...validLot, id_producto: null }, categories, '2026-12-01').dataIssue)
        .toContain('no está asociado a un producto')
      expect(validateProductionSourceLot({ ...validLot, id_categoria: 99 }, categories, '2026-12-01').dataIssue)
        .toContain('no tiene un calibre válido')
    })

    describe('sameCaliberName', () => {
      it('matches category names regardless of case and repeated surrounding or internal whitespace', () => {
        expect(sameCaliberName('  Calibre   2 ', 'calibre 2')).toBe(true)
        expect(sameCaliberName('Calibre 2', 'Calibre 3')).toBe(false)
        expect(sameCaliberName('', '')).toBe(false)
      })
    })

    it('rejects unavailable, expired, malformed-date, and non-purchase lots', () => {
      expect(validateProductionSourceLot({ ...validLot, estado: false }, categories, '2026-12-01').eligible).toBe(false)
      expect(validateProductionSourceLot({ ...validLot, fecha_vencimiento: '2026-11-30' }, categories, '2026-12-01').eligible).toBe(false)
      expect(validateProductionSourceLot({ ...validLot, fecha_vencimiento: '2026-02-31' }, categories, '2026-01-01').dataIssue)
        .toContain('fecha de vencimiento inválida')
      expect(validateProductionSourceLot({ ...validLot, id_detalle_compra: null, id_detalle_produccion: 7 }, categories, '2026-12-01').eligible)
        .toBe(false)
    })
  })

  describe('production presentation options', () => {
    it('recognizes active frozen products with normalized or nested type data', () => {
      expect(isFrozenPresentation({
        tipo_producto: { nombre: ' CONGELADA ' },
        peso_unidad_kg: '1.000',
      })).toBe(true)
      expect(isFrozenPresentation({
        tipo_producto: 'Fresa Congelada',
        peso_unidad_kg: 0.5,
      })).toBe(true)
      expect(isFrozenPresentation({ tipo_producto: 'Fresca', peso_unidad_kg: null })).toBe(false)
      expect(isActiveValue({ estado: ' ACTIVO ' })).toBe(true)
      expect(isActiveValue('false')).toBe(false)
    })

    it('resolves a nested category by ID or normalized caliber name', () => {
      const categories = [{ id_categoria: 4, nombre_categoria: 'Jumbo' }]
      const byId = { category: { id: '4', name: ' Jumbo ' } }
      const byName = { categoria: ' jumbo ' }

      expect(resolveCaliberId(byId, categories)).toBe(4)
      expect(resolveCaliberId(byName, categories)).toBe(4)
      expect(resolveCaliberName(byId, categories)).toBe(' Jumbo ')
      expect(sameCaliberName(resolveCaliberName(byName, categories), 'Jumbo')).toBe(true)
    })
  })

  it('returns zero when net kilos do not make a whole pack and null for invalid inputs', () => {
    expect(estimateFrozenBags(0.9, 0, 1)).toBe(0)
    expect(estimateFrozenBags(2, 3, 0.5)).toBeNull()
    expect(estimateFrozenBags(2, 0, 0)).toBeNull()
  })
})
