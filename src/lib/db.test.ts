/**
 * Tests for the Dexie save/load helpers.
 *
 * Uses fake-indexeddb so no real browser storage is touched.
 * Each test gets a fresh database instance to stay isolated.
 */

import { describe, it, expect, beforeEach } from 'vitest'
// fake-indexeddb patches globalThis.indexedDB before Dexie is instantiated
import 'fake-indexeddb/auto'
import { WhiteboardDB, saveBoard, loadBoard, DEFAULT_BOARD_ID } from './db'
import type { ShapeMap } from './types'

// A fresh DB instance per test — Dexie v4 accepts an IDBFactory option
// through the third constructor arg, but the simplest approach with
// fake-indexeddb/auto is to vary the database name so each test gets
// its own store.
let testDb: WhiteboardDB

let dbCounter = 0
beforeEach(() => {
  // Subclass with a unique name to get a fresh store each test
  testDb = new (class extends WhiteboardDB {
    constructor() {
      super()
      // @ts-expect-error — accessing private Dexie property to rename
      this.name = `whiteboard26-test-${dbCounter++}`
    }
  })()
})

// ---------------------------------------------------------------------------
// loadBoard — empty database
// ---------------------------------------------------------------------------

describe('loadBoard', () => {
  it('returns null when nothing has been saved', async () => {
    const result = await loadBoard(testDb)
    expect(result).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// saveBoard + loadBoard round trip
// ---------------------------------------------------------------------------

describe('save/load round trip', () => {
  it('saves and reloads a simple board', async () => {
    const shapeMap: ShapeMap = {
      abc: {
        id: 'abc', type: 'rect',
        x: 10, y: 20, width: 100, height: 80,
        fill: '#ffffff', stroke: '#000000',
      },
    }
    const shapeIds = ['abc']

    await saveBoard(testDb, shapeMap, shapeIds)
    const loaded = await loadBoard(testDb)

    expect(loaded).not.toBeNull()
    expect(loaded!.id).toBe(DEFAULT_BOARD_ID)
    expect(loaded!.shapeIds).toEqual(['abc'])
    expect(loaded!.shapeMap['abc']).toMatchObject({ type: 'rect', x: 10 })
  })

  it('saves a board with multiple shape types', async () => {
    const shapeMap: ShapeMap = {
      r1: { id: 'r1', type: 'rect',    x: 0,   y: 0,   width: 100, height: 80,  fill: '#fff', stroke: '#000' },
      e1: { id: 'e1', type: 'ellipse', x: 200, y: 0,   width: 120, height: 120, fill: '#eee', stroke: '#333' },
      t1: { id: 't1', type: 'text',    x: 0,   y: 200, width: 160, height: 36,  fill: '#1a1a2e', text: 'hello', fontSize: 16, align: 'left' },
      s1: { id: 's1', type: 'sticky',  x: 200, y: 200, width: 200, height: 200, fill: '#fef08a', text: 'note',  fontSize: 14, align: 'center' },
    }
    const shapeIds = ['r1', 'e1', 't1', 's1']

    await saveBoard(testDb, shapeMap, shapeIds)
    const loaded = await loadBoard(testDb)

    expect(loaded!.shapeIds).toHaveLength(4)
    expect(loaded!.shapeMap['t1']).toMatchObject({ text: 'hello' })
    expect(loaded!.shapeMap['s1']).toMatchObject({ text: 'note', align: 'center' })
  })

  it('overwrites on second save (upsert)', async () => {
    await saveBoard(testDb, { a: { id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 100, fill: '#fff', stroke: '#000' } }, ['a'])
    await saveBoard(testDb, { b: { id: 'b', type: 'rect', x: 0, y: 0, width: 50,  height: 50,  fill: '#eee', stroke: '#111' } }, ['b'])

    const loaded = await loadBoard(testDb)
    expect(loaded!.shapeIds).toEqual(['b'])
    expect(loaded!.shapeMap['a']).toBeUndefined()
  })

  it('stores a savedAt timestamp', async () => {
    const before = Date.now()
    await saveBoard(testDb, {}, [])
    const after = Date.now()
    const loaded = await loadBoard(testDb)
    expect(loaded!.savedAt).toBeGreaterThanOrEqual(before)
    expect(loaded!.savedAt).toBeLessThanOrEqual(after)
  })

  it('round-trips optional rect text field', async () => {
    const shapeMap: ShapeMap = {
      r1: { id: 'r1', type: 'rect', x: 0, y: 0, width: 100, height: 100,
            fill: '#fff', stroke: '#000', text: 'label', fontSize: 14, align: 'center' },
    }
    await saveBoard(testDb, shapeMap, ['r1'])
    const loaded = await loadBoard(testDb)
    const rect = loaded!.shapeMap['r1'] as { text?: string; align?: string }
    expect(rect.text).toBe('label')
    expect(rect.align).toBe('center')
  })

  it('handles an empty board (no shapes)', async () => {
    await saveBoard(testDb, {}, [])
    const loaded = await loadBoard(testDb)
    expect(loaded!.shapeMap).toEqual({})
    expect(loaded!.shapeIds).toEqual([])
  })
})
