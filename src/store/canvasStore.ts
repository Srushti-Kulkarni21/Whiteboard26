/**
 * Zustand store for the entire canvas state.
 *
 * Shapes are stored as:
 *   shapeMap: Record<id, Shape>   — O(1) lookup
 *   shapeIds: string[]            — ordered array controlling z-order (back → front)
 *
 * Viewport and active tool live here too so any component can read them.
 */

import { create } from 'zustand'
import type {
  Shape, ShapeMap, ShapePatch, Viewport, ToolName, SelectionState, HandleIndex,
  RectShape, EllipseShape, TextShape, StickyShape, TextAlign,
} from '../lib/types'
import { DEFAULT_SHAPE_FONT_SIZE, DEFAULT_TEXT_FONT_SIZE, DEFAULT_STICKY_FONT_SIZE } from '../lib/textHelpers'

function nanoid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

// ---------------------------------------------------------------------------
// Default shape styles
// ---------------------------------------------------------------------------

const DEFAULTS = {
  rect:    { fill: '#ffffff', stroke: '#1a1a2e' },
  ellipse: { fill: '#ffffff', stroke: '#1a1a2e' },
  text:    { fill: '#1a1a2e' },
  sticky:  { fill: '#fef08a' },
} as const

// ---------------------------------------------------------------------------
// Store shape
// ---------------------------------------------------------------------------

export interface CanvasState {
  // Shapes
  shapeMap: ShapeMap
  shapeIds: string[]

  // Viewport
  viewport: Viewport

  // Tool
  activeTool: ToolName

  // Selection
  selection: SelectionState

  // Text editing — separate from selection so the handle field stays clean
  isEditing: boolean
  /** If non-null, the editor is pre-filled with this string instead of the
   *  shape's current text. Used when typing a char starts editing. */
  editingInitialValue: string | null

  // Actions — shapes
  addShape: (shape: Omit<Shape, 'id'>) => string
  updateShape: (id: string, patch: ShapePatch) => void
  deleteShape: (id: string) => void
  bringToFront: (id: string) => void

  // Actions — viewport
  setViewport: (vp: Partial<Viewport>) => void

  // Actions — tool
  setActiveTool: (tool: ToolName) => void

  // Actions — selection
  setSelection: (id: string | null, handle?: HandleIndex | null) => void

  // Actions — text editing
  startEditing: (id: string, initialValue?: string) => void
  stopEditing: () => void
}

export const useCanvasStore = create<CanvasState>()((set) => ({
  shapeMap: {},
  shapeIds: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  activeTool: 'select',
  selection: { id: null, handle: null },
  isEditing: false,
  editingInitialValue: null,

  // -------------------------------------------------------------------------
  // Shape actions
  // -------------------------------------------------------------------------

  addShape: (shapeWithoutId) => {
    const id = nanoid()
    const shape = { ...shapeWithoutId, id } as Shape
    set((s) => ({
      shapeMap: { ...s.shapeMap, [id]: shape },
      shapeIds: [...s.shapeIds, id],
    }))
    return id
  },

  updateShape: (id, patch) => {
    set((s) => {
      const existing = s.shapeMap[id]
      if (!existing) return s
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const merged = { ...existing, ...(patch as Record<string, unknown>) } as Shape
      return { shapeMap: { ...s.shapeMap, [id]: merged } }
    })
  },

  deleteShape: (id) => {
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

  bringToFront: (id) => {
    set((s) => ({
      shapeIds: [...s.shapeIds.filter((sid) => sid !== id), id],
    }))
  },

  // -------------------------------------------------------------------------
  // Viewport actions
  // -------------------------------------------------------------------------

  setViewport: (vp) => {
    set((s) => ({ viewport: { ...s.viewport, ...vp } }))
  },

  // -------------------------------------------------------------------------
  // Tool actions
  // -------------------------------------------------------------------------

  setActiveTool: (tool) => {
    set({ activeTool: tool, selection: { id: null, handle: null }, isEditing: false, editingInitialValue: null })
  },

  // -------------------------------------------------------------------------
  // Selection actions
  // -------------------------------------------------------------------------

  setSelection: (id, handle = null) => {
    set((s) => ({
      selection: { id, handle },
      // Changing selection while editing commits implicitly (the textarea
      // blur fires first anyway, but guard here to be safe)
      isEditing: s.isEditing && s.selection.id === id ? s.isEditing : false,
      editingInitialValue: null,
    }))
  },

  // -------------------------------------------------------------------------
  // Text-editing actions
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
}))

// ---------------------------------------------------------------------------
// Shape payload factories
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

// Not exported — used internally. Kept here to co-locate defaults.
export const SHAPE_LABEL_DEFAULTS: { fontSize: number; align: TextAlign } = {
  fontSize: DEFAULT_SHAPE_FONT_SIZE,
  align: 'center',
}
