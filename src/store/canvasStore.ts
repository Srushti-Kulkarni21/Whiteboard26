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
import type { Shape, ShapeMap, ShapePatch, Viewport, ToolName, SelectionState, HandleIndex, RectShape, EllipseShape, TextShape, StickyShape } from '../lib/types'

function nanoid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

// ---------------------------------------------------------------------------
// Default shape styles
// ---------------------------------------------------------------------------

const DEFAULTS = {
  rect:    { fill: '#ffffff', stroke: '#1a1a2e' },
  ellipse: { fill: '#ffffff', stroke: '#1a1a2e' },
  text:    { fill: '#1a1a2e', fontSize: 16 },
  sticky:  { fill: '#fef08a', fontSize: 14 },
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
}

export const useCanvasStore = create<CanvasState>()((set) => ({
  shapeMap: {},
  shapeIds: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  activeTool: 'select',
  selection: { id: null, handle: null },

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
      return {
        shapeMap: {
          ...s.shapeMap,
          [id]: merged,
        },
      }
    })
  },

  deleteShape: (id) => {
    set((s) => {
      const { [id]: _removed, ...rest } = s.shapeMap
      return {
        shapeMap: rest,
        shapeIds: s.shapeIds.filter((sid) => sid !== id),
        selection:
          s.selection.id === id ? { id: null, handle: null } : s.selection,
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
    set({ activeTool: tool, selection: { id: null, handle: null } })
  },

  // -------------------------------------------------------------------------
  // Selection actions
  // -------------------------------------------------------------------------

  setSelection: (id, handle = null) => {
    set({ selection: { id, handle } })
  },
}))

// ---------------------------------------------------------------------------
// Helpers for creating shape payloads with defaults applied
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
    width: 160, height: 32,
    text: 'Text',
    ...DEFAULTS.text,
  }
}

export function makeStickyPayload(x: number, y: number): Omit<StickyShape, 'id'> {
  return {
    type: 'sticky', x, y,
    width: 200, height: 200,
    text: 'Note',
    ...DEFAULTS.sticky,
  }
}
