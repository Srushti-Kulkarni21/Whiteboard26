import { describe, it, expect } from 'vitest'
import { findGuides, snapToGrid, horizontalGap, verticalGap } from './smartGuides'
import type { RectShape } from './types'

function rect(id: string, x: number, y: number, w = 100, h = 80): RectShape {
  return { id, type: 'rect', x, y, width: w, height: h, fill: '#fff', stroke: '#000' }
}

// ---------------------------------------------------------------------------
// snapToGrid
// ---------------------------------------------------------------------------

describe('snapToGrid', () => {
  it('snaps to nearest 20px boundary', () => {
    expect(snapToGrid(23, 37)).toEqual({ x: 20, y: 40 })
  })

  it('already on grid stays put', () => {
    expect(snapToGrid(60, 80)).toEqual({ x: 60, y: 80 })
  })

  it('rounds half up', () => {
    expect(snapToGrid(10, 10)).toEqual({ x: 20, y: 20 })
  })

  it('handles negatives', () => {
    expect(snapToGrid(-3, -11)).toEqual({ x: 0, y: -20 })
  })
})

// ---------------------------------------------------------------------------
// findGuides — no snap
// ---------------------------------------------------------------------------

describe('findGuides — no snap needed', () => {
  it('returns zero delta when shapes are far apart', () => {
    const me = rect('me', 0, 0)
    const other = rect('other', 300, 300)
    const result = findGuides(me, [other])
    expect(result.dx).toBe(0)
    expect(result.dy).toBe(0)
    expect(result.guides).toHaveLength(0)
  })
})

describe('findGuides — left-edge alignment', () => {
  it('snaps left edge to left edge of neighbour', () => {
    // me.left = 100, other.left = 104 — diff = 4px, within threshold
    const me    = rect('me',    100, 50)
    const other = rect('other', 104, 200)
    const result = findGuides(me, [other])
    expect(result.dx).toBe(4)
    const guide = result.guides.find((g) => g.axis === 'x')
    expect(guide).toBeDefined()
    expect(guide!.value).toBe(104)
  })

  it('does not snap when gap exceeds threshold', () => {
    const me    = rect('me',    100, 50)
    const other = rect('other', 115, 200)   // 15px gap, > 6px threshold
    const result = findGuides(me, [other])
    expect(result.dx).toBe(0)
  })
})

describe('findGuides — center alignment', () => {
  it('snaps center-x', () => {
    // me cx = 100 + 50 = 150, other cx = 200 + 50 = 250 — too far
    // me cx = 150, other cx = 154
    const me    = rect('me',    100, 0, 100, 80)   // cx=150
    const other = rect('other', 104, 200, 100, 80) // cx=154
    const result = findGuides(me, [other])
    // cx diff = 154-150 = 4px
    expect(result.dx).toBe(4)
  })
})

describe('findGuides — top alignment', () => {
  it('snaps top edge', () => {
    const me    = rect('me',    0, 100)
    const other = rect('other', 300, 103) // top diff = 3px
    const result = findGuides(me, [other])
    expect(result.dy).toBe(3)
    const guide = result.guides.find((g) => g.axis === 'y')
    expect(guide!.source).toBe('top')
  })
})

describe('findGuides — grid snap overrides', () => {
  it('with gridSnap=true returns grid-snapped position and no guides', () => {
    const me    = rect('me', 23, 37)
    const other = rect('other', 24, 38) // very close — would normally snap
    const result = findGuides(me, [other], true)
    // Grid snaps 23 → 20, 37 → 40
    expect(result.dx).toBe(-3)
    expect(result.dy).toBe(3)
    expect(result.guides).toHaveLength(0)
  })
})

describe('findGuides — connector shapes skipped', () => {
  it('ignores connectors as reference shapes', () => {
    const me = rect('me', 100, 100)
    const connector = {
      id: 'c1', type: 'connector' as const,
      from: { shapeId: null, anchor: 'auto' as const, x: 0, y: 0 },
      to:   { shapeId: null, anchor: 'auto' as const, x: 100, y: 100 },
      routing: 'straight' as const,
      arrowStart: 'none' as const, arrowEnd: 'filled-arrow' as const,
      lineStyle: 'solid' as const, strokeColor: '#000', strokeWidth: 1,
    }
    const result = findGuides(me, [connector])
    expect(result.dx).toBe(0)
    expect(result.dy).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Gap helpers
// ---------------------------------------------------------------------------

describe('horizontalGap', () => {
  const a = { left: 0, right: 100, top: 0, bottom: 50, cx: 50, cy: 25 }
  const b = { left: 120, right: 220, top: 0, bottom: 50, cx: 170, cy: 25 }

  it('returns gap between non-overlapping boxes', () => {
    expect(horizontalGap(a, b)).toBe(20)
  })

  it('returns -1 for overlapping boxes', () => {
    const c = { ...b, left: 50, right: 150 }
    expect(horizontalGap(a, c)).toBe(-1)
  })
})

describe('verticalGap', () => {
  const a = { left: 0, right: 100, top: 0, bottom: 80, cx: 50, cy: 40 }
  const b = { left: 0, right: 100, top: 100, bottom: 180, cx: 50, cy: 140 }

  it('returns gap between boxes stacked vertically', () => {
    expect(verticalGap(a, b)).toBe(20)
  })
})
