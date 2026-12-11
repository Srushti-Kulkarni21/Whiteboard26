/**
 * Pure coordinate-transform and hit-test helpers.
 *
 * World ↔ screen conversions and shape bounding-box logic live here so they
 * can be tested in isolation without touching React or the store.
 *
 * Convention:
 *   screenX = (worldX - viewport.x) * viewport.zoom
 *   worldX  = screenX / viewport.zoom + viewport.x
 */

import type { Viewport, Shape, HandleIndex } from './types'

// ---------------------------------------------------------------------------
// Coordinate transforms
// ---------------------------------------------------------------------------

/** Convert a world-space point to screen (pixel) coordinates. */
export function worldToScreen(
  worldX: number,
  worldY: number,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: (worldX - viewport.x) * viewport.zoom,
    y: (worldY - viewport.y) * viewport.zoom,
  }
}

/** Convert a screen (pixel) point to world-space coordinates. */
export function screenToWorld(
  screenX: number,
  screenY: number,
  viewport: Viewport,
): { x: number; y: number } {
  return {
    x: screenX / viewport.zoom + viewport.x,
    y: screenY / viewport.zoom + viewport.y,
  }
}

/**
 * Compute the new viewport after zooming by `factor` around a fixed screen
 * point (e.g. the cursor position).
 *
 * The world point under the cursor must stay stationary:
 *   worldFixed = screenFixed / oldZoom + old.x
 *   newX       = worldFixed - screenFixed / newZoom
 */
export function zoomAroundPoint(
  viewport: Viewport,
  factor: number,
  screenFocusX: number,
  screenFocusY: number,
  minZoom = 0.1,
  maxZoom = 4,
): Viewport {
  const newZoom = Math.min(maxZoom, Math.max(minZoom, viewport.zoom * factor))
  const worldFocusX = screenFocusX / viewport.zoom + viewport.x
  const worldFocusY = screenFocusY / viewport.zoom + viewport.y
  return {
    zoom: newZoom,
    x: worldFocusX - screenFocusX / newZoom,
    y: worldFocusY - screenFocusY / newZoom,
  }
}

// ---------------------------------------------------------------------------
// Hit testing
// ---------------------------------------------------------------------------

const HIT_PADDING = 4 // extra px tolerance around shape edges (screen-space)

/** Returns true if the screen-space point (px, py) hits the shape. */
export function hitTestShape(
  shape: Shape,
  screenX: number,
  screenY: number,
  viewport: Viewport,
): boolean {
  if (shape.type === 'connector') return false   // connectors use hitTestConnector
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width * viewport.zoom
  const sh = shape.height * viewport.zoom
  const pad = HIT_PADDING

  if (shape.type === 'ellipse') {
    // Axis-aligned ellipse hit test
    const cx = sx + sw / 2
    const cy = sy + sh / 2
    const rx = sw / 2 + pad
    const ry = sh / 2 + pad
    const dx = screenX - cx
    const dy = screenY - cy
    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1
  }

  // Rect / text / sticky — AABB
  return (
    screenX >= sx - pad &&
    screenX <= sx + sw + pad &&
    screenY >= sy - pad &&
    screenY <= sy + sh + pad
  )
}

// ---------------------------------------------------------------------------
// Resize handles
// ---------------------------------------------------------------------------

const HANDLE_SIZE = 8 // screen-space pixels

export interface HandleInfo {
  key: HandleIndex
  /** Center x in screen space */
  cx: number
  /** Center y in screen space */
  cy: number
}

/** Returns the 8 resize handle positions for a shape in screen space. */
export function getHandles(shape: Shape, viewport: Viewport): HandleInfo[] {
  if (shape.type === 'connector') return []
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width * viewport.zoom
  const sh = shape.height * viewport.zoom

  const mx = sx + sw / 2
  const my = sy + sh / 2
  const ex = sx + sw
  const ey = sy + sh

  return [
    { key: 'nw', cx: sx, cy: sy },
    { key: 'n',  cx: mx, cy: sy },
    { key: 'ne', cx: ex, cy: sy },
    { key: 'e',  cx: ex, cy: my },
    { key: 'se', cx: ex, cy: ey },
    { key: 's',  cx: mx, cy: ey },
    { key: 'sw', cx: sx, cy: ey },
    { key: 'w',  cx: sx, cy: my },
  ]
}

/** Returns which handle (if any) the screen point lands on. */
export function hitTestHandle(
  shape: Shape,
  screenX: number,
  screenY: number,
  viewport: Viewport,
): HandleIndex | null {
  const half = HANDLE_SIZE / 2 + 2
  for (const h of getHandles(shape, viewport)) {
    if (
      screenX >= h.cx - half &&
      screenX <= h.cx + half &&
      screenY >= h.cy - half &&
      screenY <= h.cy + half
    ) {
      return h.key
    }
  }
  return null
}

/** Cursor style for a given resize handle. */
export function handleCursor(handle: HandleIndex): string {
  const map: Record<HandleIndex, string> = {
    nw: 'nw-resize', n: 'n-resize', ne: 'ne-resize',
    e: 'e-resize',
    se: 'se-resize', s: 's-resize', sw: 'sw-resize',
    w: 'w-resize',
  }
  return map[handle]
}

// ---------------------------------------------------------------------------
// Resize math
// ---------------------------------------------------------------------------

/**
 * Given a drag delta (in world space) and the original shape bounds, compute
 * the new x/y/width/height for the given handle.
 * Enforces a minimum size of 10×10 world units.
 */
export function applyHandleResize(
  original: { x: number; y: number; width: number; height: number },
  handle: HandleIndex,
  dxWorld: number,
  dyWorld: number,
): { x: number; y: number; width: number; height: number } {
  let { x, y, width, height } = original
  const MIN = 10

  switch (handle) {
    case 'nw': x += dxWorld; y += dyWorld; width -= dxWorld; height -= dyWorld; break
    case 'n':                y += dyWorld;                   height -= dyWorld; break
    case 'ne':               y += dyWorld; width += dxWorld; height -= dyWorld; break
    case 'e':                              width += dxWorld;                    break
    case 'se':                             width += dxWorld; height += dyWorld; break
    case 's':                                                height += dyWorld; break
    case 'sw': x += dxWorld;              width -= dxWorld; height += dyWorld; break
    case 'w':  x += dxWorld;              width -= dxWorld;                    break
  }

  // Flip and clamp so width/height never go negative
  if (width < MIN) {
    if (handle === 'nw' || handle === 'sw' || handle === 'w') x = original.x + original.width - MIN
    width = MIN
  }
  if (height < MIN) {
    if (handle === 'nw' || handle === 'ne' || handle === 'n') y = original.y + original.height - MIN
    height = MIN
  }

  return { x, y, width, height }
}
