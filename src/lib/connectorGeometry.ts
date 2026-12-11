/**
 * Pure connector-geometry helpers.
 *
 * Nothing here touches React, Zustand, or the DOM.
 * All inputs and outputs are plain numbers / objects.
 *
 * Coordinate convention: everything in world space.
 */

import type {
  ConnectorEndpoint, ConnectorShape, AnchorSide, Point, Shape, ConnectorRouting,
} from './types'

// ---------------------------------------------------------------------------
// Anchor-point math
// ---------------------------------------------------------------------------

/** Bounding box in world space for any non-connector shape. */
export interface BBox {
  x: number; y: number; w: number; h: number
}

/**
 * Returns the world-space position of an anchor on a shape's bounding box.
 * 'auto' resolves to 'right' as a sensible default when no direction is known.
 */
export function getAnchorPoint(bbox: BBox, side: AnchorSide): Point {
  const cx = bbox.x + bbox.w / 2
  const cy = bbox.y + bbox.h / 2
  switch (side) {
    case 'top':    return { x: cx,          y: bbox.y }
    case 'bottom': return { x: cx,          y: bbox.y + bbox.h }
    case 'left':   return { x: bbox.x,      y: cy }
    case 'right':  return { x: bbox.x + bbox.w, y: cy }
    case 'auto':   return { x: bbox.x + bbox.w, y: cy }   // default to right
  }
}

/**
 * Finds which side of `bbox` the point `p` is closest to.
 * Used when anchor is 'auto' to pick the nearest side automatically.
 */
export function nearestAnchor(bbox: BBox, p: Point): AnchorSide {
  const cx = bbox.x + bbox.w / 2
  const cy = bbox.y + bbox.h / 2
  const dx = p.x - cx
  const dy = p.y - cy
  // Normalise by half-dimensions so the shape's aspect ratio doesn't bias
  const nx = dx / (bbox.w / 2)
  const ny = dy / (bbox.h / 2)
  if (Math.abs(nx) >= Math.abs(ny)) {
    return nx >= 0 ? 'right' : 'left'
  }
  return ny >= 0 ? 'bottom' : 'top'
}

/**
 * Resolve an endpoint to a world-space point.
 * If the endpoint is attached to a shape, computes its anchor position from
 * the shape's current bounding box. Otherwise returns the stored free point.
 */
export function resolveEndpoint(
  ep: ConnectorEndpoint,
  shapeMap: Record<string, Shape>,
): Point {
  if (!ep.shapeId) return { x: ep.x, y: ep.y }

  const shape = shapeMap[ep.shapeId]
  if (!shape || shape.type === 'connector') return { x: ep.x, y: ep.y }

  const bbox: BBox = { x: shape.x, y: shape.y, w: shape.width, h: shape.height }
  const side = ep.anchor === 'auto'
    ? nearestAnchor(bbox, { x: ep.x, y: ep.y })
    : ep.anchor

  return getAnchorPoint(bbox, side)
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

export interface RouteResult {
  /** Flat [x0,y0, x1,y1, ...] array — ready for Konva <Line points={...}> */
  points: number[]
  /** Midpoint of the connector (for label placement). */
  mid: Point
}

export function routeStraight(from: Point, to: Point): RouteResult {
  const points = [from.x, from.y, to.x, to.y]
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  return { points, mid }
}

/**
 * Orthogonal (elbow) routing.
 *
 * Uses a simple two-bend L/Z path:
 *   from → (midX, from.y) → (midX, to.y) → to
 *
 * This keeps the path readable without full obstacle avoidance
 * (which would require a grid search and is out of scope here).
 */
export function routeElbow(from: Point, to: Point): RouteResult {
  const midX = (from.x + to.x) / 2
  const points = [
    from.x, from.y,
    midX,   from.y,
    midX,   to.y,
    to.x,   to.y,
  ]
  const mid = { x: midX, y: (from.y + to.y) / 2 }
  return { points, mid }
}

/**
 * Curved routing using a cubic Bézier approximated as a polyline.
 * The control points are offset along the outgoing/incoming directions,
 * giving a natural S-curve for most layouts.
 */
export function routeCurved(from: Point, to: Point): RouteResult {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const tension = Math.min(Math.abs(dx), Math.abs(dy), 80) + Math.max(Math.abs(dx), Math.abs(dy)) * 0.4

  const cp1x = from.x + Math.sign(dx) * tension
  const cp1y = from.y
  const cp2x = to.x - Math.sign(dx) * tension
  const cp2y = to.y

  // Approximate Bézier as 20-segment polyline
  const SEGMENTS = 20
  const pts: number[] = []
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS
    const mt = 1 - t
    const x = mt*mt*mt*from.x + 3*mt*mt*t*cp1x + 3*mt*t*t*cp2x + t*t*t*to.x
    const y = mt*mt*mt*from.y + 3*mt*mt*t*cp1y + 3*mt*t*t*cp2y + t*t*t*to.y
    pts.push(x, y)
  }

  // Midpoint at t=0.5
  const t = 0.5; const mt = 0.5
  const mx = mt*mt*mt*from.x + 3*mt*mt*t*cp1x + 3*mt*t*t*cp2x + t*t*t*to.x
  const my = mt*mt*mt*from.y + 3*mt*mt*t*cp1y + 3*mt*t*t*cp2y + t*t*t*to.y

  return { points: pts, mid: { x: mx, y: my } }
}

/** Route a connector given a shape map. */
export function routeConnector(
  connector: ConnectorShape,
  shapeMap: Record<string, Shape>,
): RouteResult {
  const from = resolveEndpoint(connector.from, shapeMap)
  const to   = resolveEndpoint(connector.to,   shapeMap)
  switch (connector.routing as ConnectorRouting) {
    case 'elbow':   return routeElbow(from, to)
    case 'curved':  return routeCurved(from, to)
    default:        return routeStraight(from, to)
  }
}

// ---------------------------------------------------------------------------
// Anchor highlight positions (for the connector tool hover UI)
// ---------------------------------------------------------------------------

export const ANCHOR_SIDES: AnchorSide[] = ['top', 'right', 'bottom', 'left']

export function getAnchors(bbox: BBox): Array<{ side: AnchorSide; pt: Point }> {
  return ANCHOR_SIDES.map((side) => ({ side, pt: getAnchorPoint(bbox, side) }))
}

// ---------------------------------------------------------------------------
// Hit-test a connector line (for click-selection)
// ---------------------------------------------------------------------------

const HIT_DISTANCE = 6 // world-space pixels

/** Returns true if world point `p` is within HIT_DISTANCE of any segment. */
export function hitTestConnector(
  connector: ConnectorShape,
  shapeMap: Record<string, Shape>,
  p: Point,
): boolean {
  const { points } = routeConnector(connector, shapeMap)
  for (let i = 0; i < points.length - 2; i += 2) {
    const ax = points[i]!; const ay = points[i + 1]!
    const bx = points[i + 2]!; const by = points[i + 3]!
    if (distPointSegment(p, { x: ax, y: ay }, { x: bx, y: by }) <= HIT_DISTANCE) {
      return true
    }
  }
  return false
}

function distPointSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x; const dy = b.y - a.y
  const lenSq = dx*dx + dy*dy
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x)*dx + (p.y - a.y)*dy) / lenSq))
  return Math.hypot(p.x - (a.x + t*dx), p.y - (a.y + t*dy))
}

// ---------------------------------------------------------------------------
// Endpoint drag: given a world point, snap to nearest shape anchor if close
// ---------------------------------------------------------------------------

const SNAP_DISTANCE = 20 // world-space pixels

export interface SnapResult {
  snapped: boolean
  point: Point
  shapeId: string | null
  anchor: AnchorSide
}

export function snapToAnchor(
  worldPt: Point,
  shapeMap: Record<string, Shape>,
  excludeShapeId?: string,
): SnapResult {
  let best: SnapResult = { snapped: false, point: worldPt, shapeId: null, anchor: 'auto' }
  let bestDist = SNAP_DISTANCE

  for (const shape of Object.values(shapeMap)) {
    if (shape.type === 'connector') continue
    if (shape.id === excludeShapeId) continue
    const bbox: BBox = { x: shape.x, y: shape.y, w: shape.width, h: shape.height }
    for (const { side, pt } of getAnchors(bbox)) {
      const d = Math.hypot(worldPt.x - pt.x, worldPt.y - pt.y)
      if (d < bestDist) {
        bestDist = d
        best = { snapped: true, point: pt, shapeId: shape.id, anchor: side }
      }
    }
  }

  return best
}
