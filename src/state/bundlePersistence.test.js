import { describe, it, expect, beforeEach, vi } from 'vitest'
import { STORAGE_KEY } from '../domain/constants'

function createLocalStorageStub() {
  const data = new Map()
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
    _data: data,
  }
}

let storage

beforeEach(() => {
  vi.resetModules()
  storage = createLocalStorageStub()
  globalThis.localStorage = storage
})

const load = async () => (await import('./bundlePersistence')).loadSavedBundle()
const save = async (state) => (await import('./bundlePersistence')).saveBundle(state)

describe('saveBundle / loadSavedBundle', () => {
  it('round-trips a saved system', async () => {
    const state = {
      selections: { 'cam-v4': { black: 2 }, microsd: { '128gb': 1 } },
      activeVariants: { 'cam-v4': 'black', microsd: '128gb' },
      expandedStep: 3,
    }
    await save(state)
    expect(await load()).toEqual(state)
  })

  it('stores only the three persisted keys, not the whole reducer state', async () => {
    await save({ selections: {}, activeVariants: {}, expandedStep: 1, transient: 'nope' })
    const stored = JSON.parse(storage._data.get(STORAGE_KEY))
    expect(Object.keys(stored).sort()).toEqual(['activeVariants', 'expandedStep', 'selections'])
  })

  it('returns null when nothing has been saved', async () => {
    expect(await load()).toBeNull()
  })
})

describe('loadSavedBundle sanitising', () => {
  it('drops a product that no longer exists in the catalog', async () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selections: { 'cam-v4': { black: 1 }, 'discontinued-cam': { white: 4 } },
        activeVariants: {},
        expandedStep: 1,
      })
    )
    const loaded = await load()
    expect(loaded.selections).toEqual({ 'cam-v4': { black: 1 } })
  })

  it('drops a variant that no longer exists for a valid product', async () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selections: { 'cam-v4': { black: 1, purple: 2 } },
        activeVariants: { 'cam-v4': 'purple' },
        expandedStep: 1,
      })
    )
    const loaded = await load()
    expect(loaded.selections['cam-v4']).toEqual({ black: 1 })
    expect(loaded.activeVariants['cam-v4']).toBeUndefined()
  })

  it('drops negative and non-numeric quantities', async () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selections: { 'cam-v4': { black: -2, white: 'lots', grey: 3 } },
        activeVariants: {},
        expandedStep: 1,
      })
    )
    const loaded = await load()
    expect(loaded.selections['cam-v4']).toEqual({ grey: 3 })
  })

  it('drops a product entry once all of its variants are invalid', async () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ selections: { 'cam-v4': { purple: 1 } }, activeVariants: {}, expandedStep: 1 })
    )
    expect((await load()).selections).toEqual({})
  })

  it('treats a corrupt stored value as nothing saved', async () => {
    storage.setItem(STORAGE_KEY, '{not json')
    expect(await load()).toBeNull()
  })

  it('survives a stored payload with the wrong shape', async () => {
    storage.setItem(STORAGE_KEY, JSON.stringify({ selections: 'nope', activeVariants: 5 }))
    const loaded = await load()
    expect(loaded.selections).toEqual({})
    expect(loaded.activeVariants).toEqual({})
    expect(loaded.expandedStep).toBeNull()
  })
})
