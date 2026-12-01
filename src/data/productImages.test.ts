import { describe, expect, it } from 'vitest'
import { getProductImage } from './productImages'

describe('getProductImage', () => {
  it('uses the tray image for a tray presentation', () => {
    expect(getProductImage({ tipo_producto: 'Fresca', presentacion: 'Bandeja 500 g' }))
      .toBe('/images/fresa-bandeja.png')
    expect(getProductImage({ tipo_producto: 'Congelada', presentacion: 'Bandeja' }))
      .toBe('/images/fresa-bandeja.png')
  })

  it('uses the frozen image when the type or category is frozen', () => {
    expect(getProductImage({ tipo_producto: 'Congelada', presentacion: 'Bolsa 1 kg' }))
      .toBe('/images/fresa-congelada.png')
    expect(getProductImage({ presentacion: 'Bolsa', categoria: 'Fresa congelada' }))
      .toBe('/images/fresa-congelada.png')
  })

  it('uses the fresh image for fresh strawberries that are not in trays', () => {
    expect(getProductImage({ tipo_producto: 'Fresca', presentacion: 'Granel' }))
      .toBe('/images/fresa-fresca.png')
  })

  it('prefers a valid custom image and replaces old placeholders with the default', () => {
    expect(getProductImage({
      tipo_producto: 'Fresca',
      imagen_url: 'https://cdn.example.org/custom/strawberry.jpg',
    })).toBe('https://cdn.example.org/custom/strawberry.jpg')
    expect(getProductImage({
      tipo_producto: 'Fresca',
      imagen_url: 'https://via.placeholder.com/300',
    })).toBe('/images/fresa-fresca.png')
  })
})
