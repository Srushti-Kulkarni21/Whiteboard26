/**
 * Zustand store for the entire canvas state.
 *
 * Shape storage:
 *   shapeMap: Record<id, Shape>   — O(1) lookup
 *   shapeIds: string[]            — ordered array controlling z-order (back → front)
 *
 * Connectors live in the same map as shapes (uniform element store).
 *
 * Undo/redo:
 *   Every user-visible mutation goes through a Command pushed onto `history`.
 *   Live drag/resize updates use `updateShape` (silent, no history entry).
 *   Commits (pointer-up, text blur) call `commitShape` / `commitAdd` /
 *   `commitDelete` which push to history.
 *
 * Shape deletion policy for connectors: when a shape is deleted, any
 *   connector whose endpoint references that shape has its `shapeId` cleared
 *   to null and the last known world position preserved. The connector
 *   becomes free-ended rather than deleted. See docs/DECISIONS.md #2.
 */

import { create } from 'zustand'
import { History } from '../lib/history'
import type {
  Shape, ShapeMap, ShapePatch, Viewport, ToolName, SelectionState, HandleIndex,
  RectShape, RoundedRectShape, EllipseShape, DiamondShape,
  ParallelogramShape, CylinderShape, DocumentShape, PillShape,
  TextShape, StickyShape, TextAlign,
  ConnectorShape, ConnectorEndpoint,
} from '../lib/types'
import { DEFAULT_SHAPE_FONT_SIZE, DEFAULT_TEXT_FONT_SIZE, DEFAULT_STICKY_FONT_SIZE } from '../lib/textHelpers'
import { resolveEndpoint } from '../lib/connectorGeometry'

export function nanoid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

const FLOW_DEFAULTS = { fill: '#ffffff', stroke: '#1a1a2e' } as const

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
  updateShape: (id: string, patch: ShapePatch) => void
  setViewport: (vp: Partial<Viewport>) => void
  setActiveTool: (tool: ToolName) => void
  setSelection: (id: string | null, handle?: HandleIndex | null) => void
  startEditing: (id: string, initialValue?: string) => void
  stopEditing: () => void

  // ---- Committed mutations (push to history) -------------------------------
  commitAdd: (shape: Omit<Shape, 'id'>) => string
  commitShape: (id: string, patch: ShapePatch) => void
  commitDelete: (id: string) => void
  /** Duplicate a shape at an offset. Returns the new id. */
  commitDuplicate: (id: string, dx?: number, dy?: number) => string | null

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
    // Internal raw mutations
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
        const merged = { ...existing, ...(patch as Record<string, unknown>) } as Shape
        return { shapeMap: { ...s.shapeMap, [id]: merged } }
      })
    },

    // -------------------------------------------------------------------------
    // Silent live update (drag/resize frames)
    // -------------------------------------------------------------------------

    updateShape: (id, patch) => {
      get()._updateShapeRaw(id, patch)
    },

    // -------------------------------------------------------------------------
    // Committed mutations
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

      // Snapshot any connectors that reference this shape so we can
      // restore them on undo (they'll be patched to free-ended on do).
      const connectorSnapshots: Array<{ cid: string; before: ConnectorShape }> = []
      for (const el of Object.values(get().shapeMap)) {
        if (el.type !== 'connector') continue
        if (el.from.shapeId === id || el.to.shapeId === id) {
          connectorSnapshots.push({ cid: el.id, before: { ...el } })
        }
      }

      const { _addShapeRaw, _removeShapeRaw, _updateShapeRaw } = get()

      history.push({
        label: `delete ${shape.type}`,
        do: () => {
          // Detach connectors (free-end them at last known world position)
          for (const { cid, before } of connectorSnapshots) {
            const liveConnector = get().shapeMap[cid] as ConnectorShape | undefined
            if (!liveConnector) continue
            const patchedFrom: ConnectorEndpoint = before.from.shapeId === id
              ? { ...before.from, shapeId: null, ...resolveEndpoint(before.from, get().shapeMap) }
              : before.from
            const patchedTo: ConnectorEndpoint = before.to.shapeId === id
              ? { ...before.to, shapeId: null, ...resolveEndpoint(before.to, get().shapeMap) }
              : before.to
            _updateShapeRaw(cid, { from: patchedFrom, to: patchedTo } as ShapePatch)
          }
          _removeShapeRaw(id)
        },
        undo: () => {
          _addShapeRaw(shape)
          // Restore original z-order
          set((s) => {
            const ids = s.shapeIds.filter((sid) => sid !== id)
            ids.splice(idx, 0, id)
            return { shapeIds: ids }
          })
          // Restore connectors to their original attached state
          for (const { cid, before } of connectorSnapshots) {
            _updateShapeRaw(cid, { from: before.from, to: before.to } as ShapePatch)
          }
        },
      })
    },

    commitShape: (id, patch) => {
      const before = get().shapeMap[id]
      if (!before) return
      const afterPatch = patch as Record<string, unknown>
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

    commitDuplicate: (id, dx = 20, dy = 20) => {
      const original = get().shapeMap[id]
      if (!original) return null
      const newId = nanoid()
      let copy: Shape
      if (original.type === 'connector') {
        copy = { ...original, id: newId }
      } else {
        copy = { ...original, id: newId, x: original.x + dx, y: original.y + dy }
      }
      const { _addShapeRaw, _removeShapeRaw } = get()
      history.push({
        label: `duplicate ${original.type}`,
        do:   () => { _addShapeRaw(copy) },
        undo: () => { _removeShapeRaw(newId) },
      })
      return newId
    },

    // -------------------------------------------------------------------------
    // Undo / redo    // -------------------------------------------------------------------------

    undo: () => { history.undo(); set({}) },
    redo: () => { history.redo(); set({}) },
    canUndo: () => history.canUndo,
    canRedo: () => history.canRedo,

    // -------------------------------------------------------------------------
    // Viewport / tool / selection / editing
    // -------------------------------------------------------------------------

    setViewport: (vp) => {
      set((s) => ({ viewport: { ...s.viewport, ...vp } }))
    },

    setActiveTool: (tool) => {
      set({ activeTool: tool, selection: { id: null, handle: null }, isEditing: false, editingInitialValue: null })
    },

    setSelection: (id, handle = null) => {
      set((s) => ({
        selection: { id, handle },
        isEditing: s.isEditing && s.selection.id === id ? s.isEditing : false,
        editingInitialValue: null,
      }))
    },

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
// Shape payload factories
// ---------------------------------------------------------------------------

function flowPayload<T extends { type: string }>(
  type: T['type'], x: number, y: number, w: number, h: number,
) {
  return { type, x, y, width: w, height: h, ...FLOW_DEFAULTS }
}

export const makeRectPayload      = (x: number, y: number, w: number, h: number): Omit<RectShape, 'id'>        => ({ ...flowPayload('rect',         x, y, w, h) } as Omit<RectShape, 'id'>)
export const makeRoundedRectPayload = (x: number, y: number, w: number, h: number): Omit<RoundedRectShape, 'id'> => ({ ...flowPayload('rounded-rect', x, y, w, h) } as Omit<RoundedRectShape, 'id'>)
export const makeEllipsePayload   = (x: number, y: number, w: number, h: number): Omit<EllipseShape, 'id'>     => ({ ...flowPayload('ellipse',       x, y, w, h) } as Omit<EllipseShape, 'id'>)
export const makeDiamondPayload   = (x: number, y: number, w: number, h: number): Omit<DiamondShape, 'id'>     => ({ ...flowPayload('diamond',       x, y, w, h) } as Omit<DiamondShape, 'id'>)
export const makeParallelogramPayload = (x: number, y: number, w: number, h: number): Omit<ParallelogramShape, 'id'> => ({ ...flowPayload('parallelogram', x, y, w, h) } as Omit<ParallelogramShape, 'id'>)
export const makeCylinderPayload  = (x: number, y: number, w: number, h: number): Omit<CylinderShape, 'id'>    => ({ ...flowPayload('cylinder',      x, y, w, h) } as Omit<CylinderShape, 'id'>)
export const makeDocumentPayload  = (x: number, y: number, w: number, h: number): Omit<DocumentShape, 'id'>    => ({ ...flowPayload('document',      x, y, w, h) } as Omit<DocumentShape, 'id'>)
export const makePillPayload      = (x: number, y: number, w: number, h: number): Omit<PillShape, 'id'>        => ({ ...flowPayload('pill',          x, y, w, h) } as Omit<PillShape, 'id'>)

export function makeTextPayload(x: number, y: number): Omit<TextShape, 'id'> {
  return { type: 'text', x, y, width: 160, height: 36, text: '', fontSize: DEFAULT_TEXT_FONT_SIZE, align: 'left', fill: '#1a1a2e' }
}

export function makeStickyPayload(x: number, y: number): Omit<StickyShape, 'id'> {
  return { type: 'sticky', x, y, width: 200, height: 200, text: '', fontSize: DEFAULT_STICKY_FONT_SIZE, align: 'center', fill: '#fef08a' }
}

export function makeConnectorPayload(
  from: ConnectorEndpoint,
  to: ConnectorEndpoint,
): Omit<ConnectorShape, 'id'> {
  return {
    type: 'connector',
    from, to,
    routing: 'straight',
    arrowStart: 'none',
    arrowEnd: 'filled-arrow',
    lineStyle: 'solid',
    strokeColor: '#1a1a2e',
    strokeWidth: 2,
  }
}

export const SHAPE_LABEL_DEFAULTS: { fontSize: number; align: TextAlign } = {
  fontSize: DEFAULT_SHAPE_FONT_SIZE,
  align: 'center',
}
