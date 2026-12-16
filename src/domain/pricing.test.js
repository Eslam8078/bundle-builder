import { describe, it, expect } from 'vitest'
import { getUnitPricing, hasDiscount } from './pricing'
import { PRODUCTS_BY_ID } from '../data/catalog'

describe('getUnitPricing', () => {
  it('falls back to the product price when the variant has no override', () => {
    const cam = PRODUCTS_BY_ID['cam-v4']
    expect(getUnitPricing(cam, 'white')).toEqual({ price: cam.price, compareAtPrice: cam.compareAtPrice })
    expect(getUnitPricing(cam, 'white').price).toBe(27.98)
  })

  it('uses the per-variant override for storage capacity cards', () => {
    const microsd = PRODUCTS_BY_ID.microsd
    expect(getUnitPricing(microsd, '64gb').price).toBe(12.98)
    expect(getUnitPricing(microsd, '128gb').price).toBe(16.98)
    expect(getUnitPricing(microsd, '256gb').price).toBe(20.98)
  })

  it('reports no compare-at price when the override clears it', () => {
    expect(getUnitPricing(PRODUCTS_BY_ID.microsd, '128gb')).toEqual({
      price: 16.98,
      compareAtPrice: null,
    })
  })

  it('does not invent a price for a variant that is not in the override table', () => {
    const microsd = PRODUCTS_BY_ID.microsd
    expect(getUnitPricing(microsd, '1tb')).toEqual({
      price: microsd.price,
      compareAtPrice: microsd.compareAtPrice,
    })
  })

  it('treats a zero-priced required product as priced at zero, not as missing', () => {
    const hub = PRODUCTS_BY_ID['sense-hub']
    expect(getUnitPricing(hub, 'default')).toEqual({ price: 0, compareAtPrice: 29.92 })
  })
})

describe('hasDiscount', () => {
  it('is true only when the compare-at price is strictly higher', () => {
    expect(hasDiscount(27.98, 35.98)).toBe(true)
  })

  it('is false when the two prices match', () => {
    expect(hasDiscount(20.98, 20.98)).toBe(false)
  })

  it('is false when the compare-at price is lower than the price', () => {
    expect(hasDiscount(20.98, 12.98)).toBe(false)
  })

  it('is false when there is no compare-at price', () => {
    expect(hasDiscount(20.98, null)).toBe(false)
    expect(hasDiscount(20.98, undefined)).toBe(false)
  })
})
