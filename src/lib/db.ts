/**
 * Dexie (IndexedDB) database for board persistence.
 *
 * Schema (v1):
 *   boards: { id: string, shapeMap: ShapeMap, shapeIds: string[], savedAt: number }
 *
 * Only a single board ('default') is stored for now.
 * The module exports pure save/load helpers that can be tested with fake-indexeddb.
 */

import Dexie, { type Table } from 'dexie'
import type { ShapeMap } from './types'

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export interface BoardRecord {
  id: string
  shapeMap: ShapeMap
  shapeIds: string[]
  savedAt: number
}

export const DEFAULT_BOARD_ID = 'default'

// ---------------------------------------------------------------------------
// Database class
// ---------------------------------------------------------------------------

export class WhiteboardDB extends Dexie {
  boards!: Table<BoardRecord, string>

  constructor() {
    super('whiteboard26')
    this.version(1).stores({
      boards: 'id',
    })
  }
}

// Singleton — the app always uses this instance.
// Tests create their own instance with a fresh fake-indexeddb.
export const db = new WhiteboardDB()

// ---------------------------------------------------------------------------
// Pure helpers — accept a db instance so tests can inject fake-indexeddb
// ---------------------------------------------------------------------------

/** Persist the current board state. Overwrites any existing record. */
export async function saveBoard(
  instance: WhiteboardDB,
  shapeMap: ShapeMap,
  shapeIds: string[],
): Promise<void> {
  await instance.boards.put({
    id: DEFAULT_BOARD_ID,
    shapeMap,
    shapeIds,
    savedAt: Date.now(),
  })
}

/** Load the board record. Returns null if nothing has been saved yet. */
export async function loadBoard(
  instance: WhiteboardDB,
): Promise<BoardRecord | null> {
  const record = await instance.boards.get(DEFAULT_BOARD_ID)
  return record ?? null
}
