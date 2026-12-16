import { describe, it, expect } from 'vitest'
import {
  getActiveVariantId,
  getQuantity,
  getProductTotalQuantity,
  getStepSelectedCount,
  buildReviewLines,
  groupReviewLinesByCategory,
  calculateTotals,
} from './selectors'
import { createInitialBundleState } from './bundleReducer'
import { FINANCING_MONTHS_DIVISOR, REVIEW_GROUP_ORDER } from './constants'

const initial = () => createInitialBundleState()

describe('quantity lookups', () => {
  it('reads a variant quantity straight out of state', () => {
    expect(getQuantity(initial(), 'cam-pan-v3', 'white')).toBe(2)
  })

  it('reports zero for a product or variant that is not selected', () => {
    expect(getQuantity(initial(), 'cam-v4', 'grey')).toBe(0)
    expect(getQuantity(initial(), 'floodlight-v2', 'white')).toBe(0)
  })

  it('sums every variant of a product into one total', () => {
    const state = initial()
    state.selections['cam-v4'] = { black: 1, white: 2 }
    expect(getProductTotalQuantity(state, 'cam-v4')).toBe(3)
  })

  it('falls back to the default variant id for products without swatches', () => {
    expect(getActiveVariantId(initial(), 'sense-hub')).toBe('default')
  })

  it('counts distinct selected products in a step, not units', () => {
    // Step 1 has cam-v4 (1 unit) and cam-pan-v3 (2 units) selected: two products.
    expect(getStepSelectedCount(initial(), 1)).toBe(2)
    expect(getStepSelectedCount(initial(), 4)).toBe(1)
  })
})

describe('buildReviewLines', () => {
  it('produces one line per selected product and variant', () => {
    const lines = buildReviewLines(initial())
    expect(lines.map((line) => line.key)).toEqual([
      'cam-v4:black',
      'cam-pan-v3:white',
      'plan-unlimited:default',
      'sense-motion:default',
      'sense-hub:default',
      'microsd:256gb',
    ])
  })

  it('prices each line from the variant override and multiplies by quantity', () => {
    const lines = buildReviewLines(initial())
    const microsd = lines.find((line) => line.key === 'microsd:256gb')
    expect(microsd.unitPrice).toBe(20.98)
    expect(microsd.quantity).toBe(2)
    expect(microsd.lineTotal).toBe(41.96)
  })

  it('skips variants that are not selected', () => {
    const lines = buildReviewLines(initial())
    expect(lines.some((line) => line.key === 'cam-v4:white')).toBe(false)
  })

  it('drops lines whose quantity fell to zero', () => {
    const state = initial()
    state.selections.microsd = { '256gb': 0 }
    const lines = buildReviewLines(state)
    expect(lines.some((line) => line.productId === 'microsd')).toBe(false)
  })

  it('carries the variant label, category and locked flag through for the UI', () => {
    const lines = buildReviewLines(initial())
    expect(lines.find((line) => line.key === 'cam-v4:black').variantLabel).toBe('Black')
    expect(lines.find((line) => line.key === 'cam-v4:black').category).toBe('Cameras')
    const hub = lines.find((line) => line.key === 'sense-hub:default')
    expect(hub.locked).toBe(true)
    expect(hub.minQuantity).toBe(1)
    expect(hub.unitLabel).toBeNull()
  })

  it('labels a monthly plan with its per-month suffix', () => {
    const line = buildReviewLines(initial()).find((l) => l.key === 'plan-unlimited:default')
    expect(line.unitLabel).toBe('/mo')
  })
})

describe('groupReviewLinesByCategory', () => {
  it('returns every review category in display order, even when empty', () => {
    const groups = groupReviewLinesByCategory(buildReviewLines(initial()))
    expect(Object.keys(groups)).toEqual(REVIEW_GROUP_ORDER)
  })

  it('puts each line in its own category bucket', () => {
    const groups = groupReviewLinesByCategory(buildReviewLines(initial()))
    expect(groups.Cameras.map((l) => l.key)).toEqual(['cam-v4:black', 'cam-pan-v3:white'])
    expect(groups.Plan.map((l) => l.key)).toEqual(['plan-unlimited:default'])
    expect(groups.Sensors.map((l) => l.key)).toEqual(['sense-motion:default', 'sense-hub:default'])
    expect(groups.Accessories.map((l) => l.key)).toEqual(['microsd:256gb'])
  })
})

describe('calculateTotals', () => {
  it('adds up the seeded system', () => {
    const totals = calculateTotals(buildReviewLines(initial()))
    // 27.98 + (2 x 23.99) + 9.99 + (2 x 29.99) + 0 + (2 x 20.98)
    expect(totals.total).toBeCloseTo(187.89, 2)
    expect(totals.savings).toBeGreaterThan(0)
    expect(totals.financingPerMonth).toBeCloseTo(187.89 / FINANCING_MONTHS_DIVISOR, 6)
    expect(totals.financingPerMonth).toBeCloseTo(19.19, 2)
  })

  it('reports the compare-at total as what the same basket would have cost', () => {
    const lines = buildReviewLines(initial())
    const totals = calculateTotals(lines)
    expect(totals.compareTotal).toBeGreaterThan(totals.total)
    expect(totals.savings).toBeCloseTo(totals.compareTotal - totals.total, 6)
  })

  it('never reports negative savings', () => {
    const totals = calculateTotals([
      { lineTotal: 50, lineCompareAtTotal: 40 },
    ])
    expect(totals.savings).toBe(0)
    expect(totals.total).toBe(50)
  })

  it('handles an empty basket without dividing by zero or returning NaN', () => {
    const totals = calculateTotals([])
    expect(totals).toEqual({ total: 0, compareTotal: 0, savings: 0, financingPerMonth: 0 })
  })
})
