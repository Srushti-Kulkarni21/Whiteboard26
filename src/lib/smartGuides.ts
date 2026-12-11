/**
 * Smart alignment guides and snap helpers.
 *
 * All inputs/outputs are in world-space coordinates.
 * Pure functions — no React, no store access.
 */

import type { Shape, Point } from './types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type GuideAxis = 'x' | 'y'

export interface Guide {
  axis: GuideAxis
  /** The world-space coordinate of the guide line. */
  value: number
  /** Which edges triggered this guide (for rendering). */
  source: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'
}

export interface SnapResult {
  dx: number   // how much to shift x to snap
  dy: number   // how much to shift y to snap
  guides: Guide[]
}

// ---------------------------------------------------------------------------
// Grid snap
// ---------------------------------------------------------------------------

const GRID_SIZE = 20

export function snapToGrid(x: number, y: number): Point {
  return {
    x: (Math.round(x / GRID_SIZE) * GRID_SIZE) || 0,
    y: (Math.round(y / GRID_SIZE) * GRID_SIZE) || 0,
  }
}

// ---------------------------------------------------------------------------
// Alignment guide detection
// ---------------------------------------------------------------------------

const SNAP_THRESHOLD = 6  // world-space pixels

interface BBox {
  left: number; right: number; top: number; bottom: number
  cx: number; cy: number
}

function shapeBBox(s: Shape): BBox | null {
  if (s.type === 'connector') return null
  return {
    left: s.x, right: s.x + s.width,
    top: s.y,  bottom: s.y + s.height,
    cx: s.x + s.width / 2,
    cy: s.y + s.height / 2,
  }
}

/**
 * Find alignment guides and snap deltas while dragging a shape.
 *
 * @param dragging  The shape being dragged (current, possibly mid-drag position)
 * @param others    All other shapes to align against
 * @param gridSnap  Whether to also snap to the nearest grid line
 */
export function findGuides(
  dragging: Shape,
  others: Shape[],
  gridSnap = false,
): SnapResult {
  if (dragging.type === 'connector') return { dx: 0, dy: 0, guides: [] }

  const me = shapeBBox(dragging)!
  const guides: Guide[] = []
  let bestDx = 0; let bestDy = 0
  let minDx = Infinity; let minDy = Infinity

  // The edge positions of the dragging shape
  const myEdges = {
    left: me.left, cx: me.cx, right: me.right,
    top: me.top,   cy: me.cy, bottom: me.bottom,
  }

  for (const other of others) {
    const ob = shapeBBox(other)
    if (!ob) continue

    // X-axis alignment: compare all 3 source edges against all 3 target edges
    const xPairs: Array<[number, Guide['source'], number]> = [
      [myEdges.left,  'left',     ob.left],
      [myEdges.left,  'left',     ob.cx],
      [myEdges.left,  'left',     ob.right],
      [myEdges.cx,    'center-x', ob.left],
      [myEdges.cx,    'center-x', ob.cx],
      [myEdges.cx,    'center-x', ob.right],
      [myEdges.right, 'right',    ob.left],
      [myEdges.right, 'right',    ob.cx],
      [myEdges.right, 'right',    ob.right],
    ]

    for (const [myVal, src, otherVal] of xPairs) {
      const diff = otherVal - myVal
      if (Math.abs(diff) < SNAP_THRESHOLD && Math.abs(diff) < Math.abs(minDx)) {
        minDx = Math.abs(diff)
        bestDx = diff
        // Replace any existing guide for this axis
        const existing = guides.findIndex((g) => g.axis === 'x' && g.source === src)
        const g: Guide = { axis: 'x', value: otherVal, source: src }
        if (existing >= 0) guides[existing] = g; else guides.push(g)
      }
    }

    // Y-axis alignment
    const yPairs: Array<[number, Guide['source'], number]> = [
      [myEdges.top,    'top',      ob.top],
      [myEdges.top,    'top',      ob.cy],
      [myEdges.top,    'top',      ob.bottom],
      [myEdges.cy,     'center-y', ob.top],
      [myEdges.cy,     'center-y', ob.cy],
      [myEdges.cy,     'center-y', ob.bottom],
      [myEdges.bottom, 'bottom',   ob.top],
      [myEdges.bottom, 'bottom',   ob.cy],
      [myEdges.bottom, 'bottom',   ob.bottom],
    ]

    for (const [myVal, src, otherVal] of yPairs) {
      const diff = otherVal - myVal
      if (Math.abs(diff) < SNAP_THRESHOLD && Math.abs(diff) < Math.abs(minDy)) {
        minDy = Math.abs(diff)
        bestDy = diff
        const existing = guides.findIndex((g) => g.axis === 'y' && g.source === src)
        const g: Guide = { axis: 'y', value: otherVal, source: src }
        if (existing >= 0) guides[existing] = g; else guides.push(g)
      }
    }
  }

  // Grid snap overrides alignment snap when enabled
  if (gridSnap) {
    const snapped = snapToGrid(dragging.x + bestDx, dragging.y + bestDy)
    return {
      dx: snapped.x - dragging.x,
      dy: snapped.y - dragging.y,
      guides: [],
    }
  }

  return { dx: bestDx, dy: bestDy, guides }
}

// ---------------------------------------------------------------------------
// Equal-spacing guides (shows when gaps between shapes are equal)
// ---------------------------------------------------------------------------

/**
 * Returns the gap between two bounding boxes along an axis.
 * Negative = overlapping.
 */
export function horizontalGap(a: BBox, b: BBox): number {
  if (a.right <= b.left) return b.left - a.right
  if (b.right <= a.left) return a.left - b.right
  return -1  // overlapping
}

export function verticalGap(a: BBox, b: BBox): number {
  if (a.bottom <= b.top) return b.top - a.bottom
  if (b.bottom <= a.top) return a.top - b.bottom
  return -1
}
