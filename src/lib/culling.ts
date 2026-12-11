/**
 * Viewport culling helpers — pure functions, no React.
 *
 * A shape is "visible" if its world-space bounding box intersects the
 * world-space rectangle currently shown on screen.
 *
 * We add a small padding so shapes just off-screen aren't popped in
 * abruptly when the user pans slightly.
 */

import type { Viewport } from './types'

/** Extra world-space padding beyond the viewport edges */
const CULL_PADDING = 64

export interface ScreenSize {
  width: number
  height: number
}

/** The world-space rectangle currently visible on screen (with padding). */
export function visibleWorldRect(viewport: Viewport, screen: ScreenSize) {
  const pad = CULL_PADDING / viewport.zoom
  return {
    left:   viewport.x - pad,
    top:    viewport.y - pad,
    right:  viewport.x + screen.width  / viewport.zoom + pad,
    bottom: viewport.y + screen.height / viewport.zoom + pad,
  }
}

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Returns true if the shape's bounding box intersects the visible world rect.
 * Connectors (no fixed bbox) are always considered visible.
 */
export function isVisible(
  bounds: Bounds | null,
  viewport: Viewport,
  screen: ScreenSize,
): boolean {
  if (!bounds) return true   // connectors etc.
  const vr = visibleWorldRect(viewport, screen)
  return (
    bounds.x          < vr.right  &&
    bounds.x + bounds.width  > vr.left   &&
    bounds.y          < vr.bottom &&
    bounds.y + bounds.height > vr.top
  )
}

/**
 * Filter a list of shape ids down to only those visible on screen.
 * Connectors always pass through.
 */
export function visibleShapeIds(
  ids: string[],
  shapeMap: Record<string, { x?: number; y?: number; width?: number; height?: number; type: string } | undefined>,
  viewport: Viewport,
  screen: ScreenSize,
): string[] {
  const vr = visibleWorldRect(viewport, screen)
  return ids.filter((id) => {
    const s = shapeMap[id]
    if (!s) return false
    if (s.type === 'connector') return true   // always render connectors
    const x = s.x ?? 0; const y = s.y ?? 0
    const w = s.width ?? 0; const h = s.height ?? 0
    return x < vr.right && x + w > vr.left && y < vr.bottom && y + h > vr.top
  })
}
