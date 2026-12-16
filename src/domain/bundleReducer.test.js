import { describe, it, expect } from 'vitest'
import { bundleReducer, createInitialBundleState, BundleActionType } from './bundleReducer'

const initial = () => createInitialBundleState()
const act = (state, type, payload) => bundleReducer(state, { type, payload })

describe('createInitialBundleState', () => {
  it('seeds the same system the source design shows', () => {
    const state = initial()
    expect(state.selections).toEqual({
      'cam-v4': { black: 1 },
      'cam-pan-v3': { white: 2 },
      'plan-unlimited': { default: 1 },
      'sense-motion': { default: 2 },
      'sense-hub': { default: 1 },
      microsd: { '256gb': 2 },
    })
    expect(state.activeVariants['cam-v4']).toBe('black')
    expect(state.expandedStep).toBe(1)
  })

  it('returns a fresh object each call so two mounts never share selections', () => {
    const a = initial()
    a.selections['cam-v4'].black = 9
    expect(initial().selections['cam-v4'].black).toBe(1)
  })
})

describe('SET_QUANTITY', () => {
  it('sets the quantity for one variant and leaves the others alone', () => {
    const next = act(initial(), BundleActionType.SET_QUANTITY, {
      productId: 'cam-v4',
      variantId: 'white',
      quantity: 3,
    })
    expect(next.selections['cam-v4']).toEqual({ black: 1, white: 3 })
    expect(next.selections['cam-pan-v3']).toEqual({ white: 2 })
  })

  it('clamps a locked product up to its minimum instead of letting it be removed', () => {
    const next = act(initial(), BundleActionType.SET_QUANTITY, {
      productId: 'sense-hub',
      variantId: 'default',
      quantity: 0,
    })
    expect(next.selections['sense-hub']).toEqual({ default: 1 })
  })

  it('lets a locked product go above its minimum', () => {
    const next = act(initial(), BundleActionType.SET_QUANTITY, {
      productId: 'sense-hub',
      variantId: 'default',
      quantity: 2,
    })
    expect(next.selections['sense-hub']).toEqual({ default: 2 })
  })

  it('ignores an unknown product id rather than throwing', () => {
    const state = initial()
    const next = act(state, BundleActionType.SET_QUANTITY, {
      productId: 'not-a-product',
      variantId: 'default',
      quantity: 1,
    })
    expect(next).toBe(state)
  })

  it('keeps plans mutually exclusive: choosing one clears its siblings', () => {
    const next = act(initial(), BundleActionType.SET_QUANTITY, {
      productId: 'plan-basic',
      variantId: 'default',
      quantity: 1,
    })
    expect(next.selections['plan-basic']).toEqual({ default: 1 })
    expect(next.selections['plan-unlimited']).toEqual({})
  })

  it('does not clear the other plans when a plan is set to zero', () => {
    const next = act(initial(), BundleActionType.SET_QUANTITY, {
      productId: 'plan-basic',
      variantId: 'default',
      quantity: 0,
    })
    expect(next.selections['plan-basic']).toEqual({ default: 0 })
    expect(next.selections['plan-unlimited']).toEqual({ default: 1 })
  })

  it('does not mutate the previous state', () => {
    const state = initial()
    const snapshot = JSON.parse(JSON.stringify(state.selections))
    act(state, BundleActionType.SET_QUANTITY, { productId: 'cam-v4', variantId: 'black', quantity: 4 })
    expect(state.selections).toEqual(snapshot)
  })
})

describe('SET_ACTIVE_VARIANT', () => {
  it('switches the swatch in view without touching quantities', () => {
    const state = initial()
    const next = act(state, BundleActionType.SET_ACTIVE_VARIANT, {
      productId: 'cam-v4',
      variantId: 'grey',
    })
    expect(next.activeVariants['cam-v4']).toBe('grey')
    expect(next.selections).toBe(state.selections)
  })
})

describe('step navigation', () => {
  it('collapses the open step when its header is clicked again', () => {
    const next = act(initial(), BundleActionType.TOGGLE_STEP, { stepId: 1 })
    expect(next.expandedStep).toBeNull()
  })

  it('opens a different step when that header is clicked', () => {
    const next = act(initial(), BundleActionType.TOGGLE_STEP, { stepId: 3 })
    expect(next.expandedStep).toBe(3)
  })

  it('jumps straight to a step from the review panel', () => {
    const next = act(initial(), BundleActionType.GO_TO_STEP, { stepId: 4 })
    expect(next.expandedStep).toBe(4)
  })
})

describe('HYDRATE', () => {
  it('replaces the saved parts and keeps anything the payload omits', () => {
    const state = initial()
    const next = act(state, BundleActionType.HYDRATE, {
      selections: { microsd: { '128gb': 1 } },
    })
    expect(next.selections).toEqual({ microsd: { '128gb': 1 } })
    expect(next.activeVariants).toEqual(state.activeVariants)
    expect(next.expandedStep).toBe(1)
  })

  it('accepts a null expanded step from a saved system', () => {
    const next = act(initial(), BundleActionType.HYDRATE, { expandedStep: null })
    expect(next.expandedStep).toBeNull()
  })
})

describe('unknown actions', () => {
  it('returns the same state for an action the reducer does not know', () => {
    const state = initial()
    expect(bundleReducer(state, { type: 'SOMETHING_ELSE' })).toBe(state)
  })
})
