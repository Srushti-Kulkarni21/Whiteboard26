// ---------------------------------------------------------------------------
// Core domain types
// All coordinates are in WORLD space unless explicitly named "screen".
// ---------------------------------------------------------------------------

export type ToolName = 'select' | 'rect' | 'ellipse' | 'text' | 'sticky'

export type TextAlign = 'left' | 'center' | 'right'

// Shared geometry ----------------------------------------------------------------

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

// Viewport -----------------------------------------------------------------------

export interface Viewport {
  /** World-space x of the top-left screen pixel. */
  x: number
  /** World-space y of the top-left screen pixel. */
  y: number
  /** Current zoom level (1 = 100%). */
  zoom: number
}

// Shapes -------------------------------------------------------------------------

interface BaseShape {
  id: string
  x: number
  y: number
  width: number
  height: number
}

/**
 * Mixed in on every shape that can carry text.
 * Optional on rect/ellipse, required on text/sticky.
 */
export interface TextProps {
  text: string
  fontSize: number
  align: TextAlign
}

export interface RectShape extends BaseShape {
  type: 'rect'
  fill: string
  stroke: string
  // Optional label inside the shape
  text?: string
  fontSize?: number
  align?: TextAlign
}

export interface EllipseShape extends BaseShape {
  type: 'ellipse'
  fill: string
  stroke: string
  // Optional label inside the shape
  text?: string
  fontSize?: number
  align?: TextAlign
}

export interface TextShape extends BaseShape, TextProps {
  type: 'text'
  fill: string
}

export interface StickyShape extends BaseShape, TextProps {
  type: 'sticky'
  fill: string
}

export type Shape = RectShape | EllipseShape | TextShape | StickyShape

/** True for shapes that always have text (not just an optional label). */
export type TextShape_t = TextShape | StickyShape

// Store state types --------------------------------------------------------------

export interface ShapeMap {
  [id: string]: Shape
}

/**
 * A patch applicable to any shape via updateShape().
 * Intersection of partials for all variants so every field is reachable.
 */
export type ShapePatch =
  & Partial<Omit<RectShape,    'id' | 'type'>>
  & Partial<Omit<EllipseShape, 'id' | 'type'>>
  & Partial<Omit<TextShape,    'id' | 'type'>>
  & Partial<Omit<StickyShape,  'id' | 'type'>>

export type HandleIndex =
  | 'nw' | 'n' | 'ne'
  | 'e'
  | 'se' | 's' | 'sw'
  | 'w'

export interface SelectionState {
  id: string | null
  /** Which resize handle is being dragged, if any. */
  handle: HandleIndex | null
}
