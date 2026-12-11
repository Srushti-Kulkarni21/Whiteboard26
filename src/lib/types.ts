// ---------------------------------------------------------------------------
// Core domain types
// All coordinates are in WORLD space unless explicitly named "screen".
// ---------------------------------------------------------------------------

export type ToolName =
  | 'select' | 'connector'
  | 'rect' | 'rounded-rect' | 'ellipse' | 'diamond'
  | 'parallelogram' | 'cylinder' | 'document' | 'pill'
  | 'text' | 'sticky'

export type TextAlign = 'left' | 'center' | 'right'

// ---------------------------------------------------------------------------
// Geometry primitives
// ---------------------------------------------------------------------------

export interface Rect {
  x: number; y: number; width: number; height: number
}

export interface Point {
  x: number; y: number
}

// ---------------------------------------------------------------------------
// Viewport
// ---------------------------------------------------------------------------

export interface Viewport {
  x: number   // world-x of the top-left screen pixel
  y: number   // world-y of the top-left screen pixel
  zoom: number
}

// ---------------------------------------------------------------------------
// Connector types
// ---------------------------------------------------------------------------

export type AnchorSide = 'top' | 'right' | 'bottom' | 'left' | 'auto'
export type ConnectorRouting = 'straight' | 'elbow' | 'curved'
export type ArrowheadStyle = 'none' | 'arrow' | 'filled-arrow' | 'dot' | 'diamond'
export type LineStyle = 'solid' | 'dashed'

/** One end of a connector — either attached to a shape anchor or a free point. */
export interface ConnectorEndpoint {
  /** null = free endpoint (world coords used) */
  shapeId: string | null
  anchor: AnchorSide
  /** World-space position. For attached endpoints this is the last known
   *  computed position (kept in sync so free-end fallback works seamlessly). */
  x: number
  y: number
}

// ---------------------------------------------------------------------------
// Shape types
// ---------------------------------------------------------------------------

interface BaseShape {
  id: string
  x: number; y: number; width: number; height: number
}

/** Shared text props for shapes that always carry text. */
export interface TextProps {
  text: string
  fontSize: number
  align: TextAlign
}

// All flowchart shapes share the same visual fields.
// "text" is optional so shapes can start label-free.
interface FlowchartBase extends BaseShape {
  fill: string
  stroke: string
  text?: string
  fontSize?: number
  align?: TextAlign
}

export interface RectShape        extends FlowchartBase { type: 'rect' }
export interface RoundedRectShape extends FlowchartBase { type: 'rounded-rect' }
export interface EllipseShape     extends FlowchartBase { type: 'ellipse' }
export interface DiamondShape     extends FlowchartBase { type: 'diamond' }
export interface ParallelogramShape extends FlowchartBase { type: 'parallelogram' }
export interface CylinderShape    extends FlowchartBase { type: 'cylinder' }
export interface DocumentShape    extends FlowchartBase { type: 'document' }
export interface PillShape        extends FlowchartBase { type: 'pill' }

export interface TextShape extends BaseShape, TextProps {
  type: 'text'
  fill: string
}

export interface StickyShape extends BaseShape, TextProps {
  type: 'sticky'
  fill: string
}

export interface ConnectorShape {
  id: string
  type: 'connector'
  from: ConnectorEndpoint
  to: ConnectorEndpoint
  routing: ConnectorRouting
  arrowStart: ArrowheadStyle
  arrowEnd: ArrowheadStyle
  lineStyle: LineStyle
  strokeColor: string
  strokeWidth: number
  label?: string
  labelFontSize?: number
}

export type FlowShape =
  | RectShape | RoundedRectShape | EllipseShape | DiamondShape
  | ParallelogramShape | CylinderShape | DocumentShape | PillShape
  | TextShape | StickyShape

export type Shape = FlowShape | ConnectorShape

// ---------------------------------------------------------------------------
// Store state types
// ---------------------------------------------------------------------------

export interface ShapeMap {
  [id: string]: Shape
}

/**
 * A patch applicable to any shape via updateShape().
 * We use a loose record type here — strict field-level checking happens
 * at call sites via the commit* helpers.
 */
export type ShapePatch = Partial<
  Omit<RectShape, 'id' | 'type'>
  & Omit<RoundedRectShape, 'id' | 'type'>
  & Omit<EllipseShape, 'id' | 'type'>
  & Omit<DiamondShape, 'id' | 'type'>
  & Omit<ParallelogramShape, 'id' | 'type'>
  & Omit<CylinderShape, 'id' | 'type'>
  & Omit<DocumentShape, 'id' | 'type'>
  & Omit<PillShape, 'id' | 'type'>
  & Omit<TextShape, 'id' | 'type'>
  & Omit<StickyShape, 'id' | 'type'>
  & Omit<ConnectorShape, 'id' | 'type'>
>

export type HandleIndex =
  | 'nw' | 'n' | 'ne'
  | 'e'
  | 'se' | 's' | 'sw'
  | 'w'

export interface SelectionState {
  id: string | null
  handle: HandleIndex | null
}
