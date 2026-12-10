/**
 * Zustand store for the entire canvas state.
 *
 * Shape storage:
 *   shapeMap: Record<id, Shape>   — O(1) lookup
 *   shapeIds: string[]            — ordered array controlling z-order (back → front)
 *
 * Undo/redo:
 *   Every user-visible mutation goes through a Command pushed onto `history`.
 *   Live drag/resize updates use `updateShape` (silent, no history entry).
 *   Commits (pointer-up, text blur) call `commitShape` / `commitAdd` /
 *   `commitDelete` which push to history.
 */

import { create } from 'zustand'
import { History } from '../lib/history'
import type {
  Shape, ShapeMap, ShapePatch, Viewport, ToolName, SelectionState, HandleIndex,
  RectShape, EllipseShape, TextShape, StickyShape, TextAlign,
} from '../lib/types'
import { DEFAULT_SHAPE_FONT_SIZE, DEFAULT_TEXT_FONT_SIZE, DEFAULT_STICKY_FONT_SIZE } from '../lib/textHelpers'

function nanoid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

const DEFAULTS = {
  rect:    { fill: '#ffffff', stroke: '#1a1a2e' },
  ellipse: { fill: '#ffffff', stroke: '#1a1a2e' },
  text:    { fill: '#1a1a2e' },
  sticky:  { fill: '#fef08a' },
} as const

// ---------------------------------------------------------------------------
// Store interface
// ---------------------------------------------------------------------------

export interface CanvasState {
  shapeMap: ShapeMap
  shapeIds: string[]
  viewport: Viewport
  activeTool: ToolName
  selection: SelectionState
  isEditing: boolean
  editingInitialValue: string | null
  history: History

  // ---- Silent updates (no history) ----------------------------------------
  /** Live-update during drag/resize. Never pushed to history. */
  updateShape: (id: string, patch: ShapePatch) => void
  setViewport: (vp: Partial<Viewport>) => void
  setActiveTool: (tool: ToolName) => void
  setSelection: (id: string | null, handle?: HandleIndex | null) => void
  startEditing: (id: string, initialValue?: string) => void
  stopEditing: () => void

  // ---- Committed mutations (push to history) -------------------------------
  /** Add a shape and push an undoable command. Returns the new id. */
  commitAdd: (shape: Omit<Shape, 'id'>) => string
  /** Commit the final state of a shape after a drag/resize/text-edit. */
  commitShape: (id: string, patch: ShapePatch) => void
  /** Delete a shape and push an undoable command. */
  commitDelete: (id: string) => void

  // ---- Undo / redo ---------------------------------------------------------
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean

  // ---- Internal (used by history commands) ---------------------------------
  _addShapeRaw: (shape: Shape) => void
  _removeShapeRaw: (id: string) => void
  _updateShapeRaw: (id: string, patch: ShapePatch) => void
}

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

export const useCanvasStore = create<CanvasState>()((set, get) => {
  const history = new History()

  return {
    shapeMap: {},
    shapeIds: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    activeTool: 'select',
    selection: { id: null, handle: null },
    isEditing: false,
    editingInitialValue: null,
    history,

    // -------------------------------------------------------------------------
    // Internal raw mutations — called by history commands directly
    // -------------------------------------------------------------------------

    _addShapeRaw: (shape) => {
      set((s) => ({
        shapeMap: { ...s.shapeMap, [shape.id]: shape },
        shapeIds: [...s.shapeIds, shape.id],
      }))
    },

    _removeShapeRaw: (id) => {
      set((s) => {
        const { [id]: _removed, ...rest } = s.shapeMap
        return {
          shapeMap: rest,
          shapeIds: s.shapeIds.filter((sid) => sid !== id),
          selection: s.selection.id === id ? { id: null, handle: null } : s.selection,
          isEditing: s.selection.id === id ? false : s.isEditing,
          editingInitialValue: s.selection.id === id ? null : s.editingInitialValue,
        }
      })
    },

    _updateShapeRaw: (id, patch) => {
      set((s) => {
        const existing = s.shapeMap[id]
        if (!existing) return s
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const merged = { ...existing, ...(patch as Record<string, unknown>) } as Shape
        return { shapeMap: { ...s.shapeMap, [id]: merged } }
      })
    },

    // -------------------------------------------------------------------------
    // Silent live update (drag/resize frames) — no history
    // -------------------------------------------------------------------------

    updateShape: (id, patch) => {
      get()._updateShapeRaw(id, patch)
    },

    // -------------------------------------------------------------------------
    // Committed mutations — push undoable commands
    // -------------------------------------------------------------------------

    commitAdd: (shapeWithoutId) => {
      const id = nanoid()
      const shape = { ...shapeWithoutId, id } as Shape
      const { _addShapeRaw, _removeShapeRaw } = get()
      history.push({
        label: `add ${shape.type}`,
        do:   () => { _addShapeRaw(shape) },
        undo: () => { _removeShapeRaw(id) },
      })
      return id
    },

    commitDelete: (id) => {
      const shape = get().shapeMap[id]
      if (!shape) return
      const { shapeIds } = get()
      const idx = shapeIds.indexOf(id)
      const { _addShapeRaw, _removeShapeRaw } = get()
      history.push({
        label: `delete ${shape.type}`,
        do:   () => { _removeShapeRaw(id) },
        undo: () => {
          _addShapeRaw(shape)
          // Restore original z-order position
          set((s) => {
            const ids = s.shapeIds.filter((sid) => sid !== id)
            ids.splice(idx, 0, id)
            return { shapeIds: ids }
          })
        },
      })
    },

    commitShape: (id, patch) => {
      const before = get().shapeMap[id]
      if (!before) return
      const afterPatch = patch as Record<string, unknown>
      // Object.assign produces a plain object — avoids the discriminated-union
      // index-signature error that `before as Record<string,unknown>` causes
      // under strict builds (e.g. Vercel's tsc -b).
      const beforeFlat = Object.assign({}, before) as unknown as Record<string, unknown>
      const beforePatch: Record<string, unknown> = {}
      for (const key of Object.keys(afterPatch)) {
        beforePatch[key] = beforeFlat[key]
      }
      const { _updateShapeRaw } = get()
      history.push({
        label: `update ${before.type}`,
        do:   () => { _updateShapeRaw(id, afterPatch as ShapePatch) },
        undo: () => { _updateShapeRaw(id, beforePatch as ShapePatch) },
      })
    },

    // -------------------------------------------------------------------------
    // Undo / redo
    // -------------------------------------------------------------------------

    undo: () => { history.undo(); set({}) },   // set({}) triggers re-render
    redo: () => { history.redo(); set({}) },
    canUndo: () => history.canUndo,
    canRedo: () => history.canRedo,

    // -------------------------------------------------------------------------
    // Viewport
    // -------------------------------------------------------------------------

    setViewport: (vp) => {
      set((s) => ({ viewport: { ...s.viewport, ...vp } }))
    },

    // -------------------------------------------------------------------------
    // Tool
    // -------------------------------------------------------------------------

    setActiveTool: (tool) => {
      set({ activeTool: tool, selection: { id: null, handle: null }, isEditing: false, editingInitialValue: null })
    },

    // -------------------------------------------------------------------------
    // Selection
    // -------------------------------------------------------------------------

    setSelection: (id, handle = null) => {
      set((s) => ({
        selection: { id, handle },
        isEditing: s.isEditing && s.selection.id === id ? s.isEditing : false,
        editingInitialValue: null,
      }))
    },

    // -------------------------------------------------------------------------
    // Text editing
    // -------------------------------------------------------------------------

    startEditing: (id, initialValue) => {
      set((s) => ({
        selection: { id, handle: s.selection.id === id ? s.selection.handle : null },
        isEditing: true,
        editingInitialValue: initialValue ?? null,
      }))
    },

    stopEditing: () => {
      set({ isEditing: false, editingInitialValue: null })
    },
  }
})

// ---------------------------------------------------------------------------
// Payload factories
// ---------------------------------------------------------------------------

export function makeRectPayload(
  x: number, y: number, width: number, height: number,
): Omit<RectShape, 'id'> {
  return { type: 'rect', x, y, width, height, ...DEFAULTS.rect }
}

export function makeEllipsePayload(
  x: number, y: number, width: number, height: number,
): Omit<EllipseShape, 'id'> {
  return { type: 'ellipse', x, y, width, height, ...DEFAULTS.ellipse }
}

export function makeTextPayload(x: number, y: number): Omit<TextShape, 'id'> {
  return {
    type: 'text', x, y,
    width: 160, height: 36,
    text: '',
    fontSize: DEFAULT_TEXT_FONT_SIZE,
    align: 'left',
    ...DEFAULTS.text,
  }
}

export function makeStickyPayload(x: number, y: number): Omit<StickyShape, 'id'> {
  return {
    type: 'sticky', x, y,
    width: 200, height: 200,
    text: '',
    fontSize: DEFAULT_STICKY_FONT_SIZE,
    align: 'center',
    ...DEFAULTS.sticky,
  }
}

export const SHAPE_LABEL_DEFAULTS: { fontSize: number; align: TextAlign } = {
  fontSize: DEFAULT_SHAPE_FONT_SIZE,
  align: 'center',
}
