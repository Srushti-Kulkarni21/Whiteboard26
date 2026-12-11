import { describe, it, expect } from 'vitest'
import {
  getAnchorPoint, nearestAnchor,
  resolveEndpoint,
  routeStraight, routeElbow, routeCurved, routeConnector,
  hitTestConnector,
  snapToAnchor,
} from './connectorGeometry'
import type { BBox } from './connectorGeometry'
import type { ConnectorEndpoint, ConnectorShape, RectShape, ShapeMap } from './types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BOX: BBox = { x: 100, y: 100, w: 200, h: 100 }

function makeRect(id: string, x: number, y: number, w = 100, h = 80): RectShape {
  return { id, type: 'rect', x, y, width: w, height: h, fill: '#fff', stroke: '#000' }
}

function freeEp(x: number, y: number): ConnectorEndpoint {
  return { shapeId: null, anchor: 'auto', x, y }
}

function attachedEp(shapeId: string, anchor: ConnectorEndpoint['anchor'], x = 0, y = 0): ConnectorEndpoint {
  return { shapeId, anchor, x, y }
}

function makeConnector(
  from: ConnectorEndpoint,
  to: ConnectorEndpoint,
  routing: ConnectorShape['routing'] = 'straight',
): ConnectorShape {
  return {
    id: 'c1', type: 'connector',
    from, to, routing,
    arrowStart: 'none', arrowEnd: 'filled-arrow',
    lineStyle: 'solid',
    strokeColor: '#1a1a2e', strokeWidth: 2,
  }
}

// ---------------------------------------------------------------------------
// getAnchorPoint
// ---------------------------------------------------------------------------

describe('getAnchorPoint', () => {
  it('top anchor is center-top', () => {
    const p = getAnchorPoint(BOX, 'top')
    expect(p).toEqual({ x: 200, y: 100 })   // cx=100+200/2=200, y=100
  })

  it('bottom anchor is center-bottom', () => {
    const p = getAnchorPoint(BOX, 'bottom')
    expect(p).toEqual({ x: 200, y: 200 })
  })

  it('left anchor is left-middle', () => {
    const p = getAnchorPoint(BOX, 'left')
    expect(p).toEqual({ x: 100, y: 150 })
  })

  it('right anchor is right-middle', () => {
    const p = getAnchorPoint(BOX, 'right')
    expect(p).toEqual({ x: 300, y: 150 })
  })

  it('auto defaults to right', () => {
    const auto = getAnchorPoint(BOX, 'auto')
    const right = getAnchorPoint(BOX, 'right')
    expect(auto).toEqual(right)
  })
})

// ---------------------------------------------------------------------------
// nearestAnchor
// ---------------------------------------------------------------------------

describe('nearestAnchor', () => {
  const box: BBox = { x: 0, y: 0, w: 100, h: 100 }

  it('point to the right → right', () => {
    expect(nearestAnchor(box, { x: 200, y: 50 })).toBe('right')
  })

  it('point to the left → left', () => {
    expect(nearestAnchor(box, { x: -50, y: 50 })).toBe('left')
  })

  it('point above → top', () => {
    expect(nearestAnchor(box, { x: 50, y: -50 })).toBe('top')
  })

  it('point below → bottom', () => {
    expect(nearestAnchor(box, { x: 50, y: 200 })).toBe('bottom')
  })
})

// ---------------------------------------------------------------------------
// resolveEndpoint
// ---------------------------------------------------------------------------

describe('resolveEndpoint', () => {
  const shapeMap: ShapeMap = { r1: makeRect('r1', 0, 0, 100, 80) }

  it('free endpoint returns stored coords', () => {
    const ep = freeEp(42, 99)
    expect(resolveEndpoint(ep, shapeMap)).toEqual({ x: 42, y: 99 })
  })

  it('attached endpoint returns anchor on shape', () => {
    const ep = attachedEp('r1', 'right')
    const pt = resolveEndpoint(ep, shapeMap)
    // right anchor of rect(0,0,100,80) = (100, 40)
    expect(pt).toEqual({ x: 100, y: 40 })
  })

  it('attached endpoint with auto resolves to nearest', () => {
    // Stored position is to the right of the shape, so nearest = right
    const ep: ConnectorEndpoint = { shapeId: 'r1', anchor: 'auto', x: 200, y: 40 }
    const pt = resolveEndpoint(ep, shapeMap)
    expect(pt).toEqual({ x: 100, y: 40 })  // right anchor
  })

  it('missing shapeId falls back to stored coords', () => {
    const ep: ConnectorEndpoint = { shapeId: 'nonexistent', anchor: 'right', x: 7, y: 8 }
    expect(resolveEndpoint(ep, {})).toEqual({ x: 7, y: 8 })
  })
})

// ---------------------------------------------------------------------------
// routeStraight
// ---------------------------------------------------------------------------

describe('routeStraight', () => {
  it('produces two-point line', () => {
    const r = routeStraight({ x: 0, y: 0 }, { x: 100, y: 50 })
    expect(r.points).toEqual([0, 0, 100, 50])
  })

  it('mid is the geometric midpoint', () => {
    const r = routeStraight({ x: 0, y: 0 }, { x: 100, y: 100 })
    expect(r.mid).toEqual({ x: 50, y: 50 })
  })
})

// ---------------------------------------------------------------------------
// routeElbow
// ---------------------------------------------------------------------------

describe('routeElbow', () => {
  it('produces four-point orthogonal path', () => {
    const r = routeElbow({ x: 0, y: 0 }, { x: 100, y: 80 })
    expect(r.points).toHaveLength(8)
    // First point is from, last is to
    expect(r.points[0]).toBe(0)
    expect(r.points[1]).toBe(0)
    expect(r.points[6]).toBe(100)
    expect(r.points[7]).toBe(80)
  })

  it('all bends are axis-aligned (no diagonal segments)', () => {
    const r = routeElbow({ x: 10, y: 20 }, { x: 90, y: 70 })
    const pts = r.points
    // Each segment must be purely horizontal or vertical
    for (let i = 0; i < pts.length - 2; i += 2) {
      const dx = pts[i + 2]! - pts[i]!
      const dy = pts[i + 3]! - pts[i + 1]!
      expect(dx === 0 || dy === 0).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------
// routeCurved
// ---------------------------------------------------------------------------

describe('routeCurved', () => {
  it('produces many points (approximated Bézier)', () => {
    const r = routeCurved({ x: 0, y: 0 }, { x: 100, y: 50 })
    expect(r.points.length).toBeGreaterThan(4)
  })

  it('first and last points match from/to', () => {
    const r = routeCurved({ x: 5, y: 10 }, { x: 95, y: 60 })
    expect(r.points[0]).toBeCloseTo(5)
    expect(r.points[1]).toBeCloseTo(10)
    expect(r.points[r.points.length - 2]).toBeCloseTo(95)
    expect(r.points[r.points.length - 1]).toBeCloseTo(60)
  })
})

// ---------------------------------------------------------------------------
// routeConnector — integration
// ---------------------------------------------------------------------------

describe('routeConnector', () => {
  const shapeMap: ShapeMap = {
    r1: makeRect('r1', 0,   0, 100, 80),
    r2: makeRect('r2', 300, 0, 100, 80),
  }

  it('straight connector between two shapes', () => {
    const c = makeConnector(attachedEp('r1', 'right'), attachedEp('r2', 'left'))
    const r = routeConnector(c, shapeMap)
    // r1 right = (100,40), r2 left = (300,40)
    expect(r.points[0]).toBeCloseTo(100)
    expect(r.points[2]).toBeCloseTo(300)
  })

  it('re-routes when shape moves', () => {
    const moved = { ...shapeMap, r2: makeRect('r2', 500, 0, 100, 80) }
    const c = makeConnector(attachedEp('r2', 'left'), freeEp(0, 0))
    const r1 = routeConnector(c, shapeMap)
    const r2 = routeConnector(c, moved)
    // r2.left moved from x=300 to x=500
    expect(r2.points[0]).toBeGreaterThan(r1.points[0]!)
  })
})

// ---------------------------------------------------------------------------
// hitTestConnector
// ---------------------------------------------------------------------------

describe('hitTestConnector', () => {
  const shapeMap: ShapeMap = {}
  const c = makeConnector(freeEp(0, 0), freeEp(100, 0))  // horizontal line at y=0

  it('hits a point on the line', () => {
    expect(hitTestConnector(c, shapeMap, { x: 50, y: 0 })).toBe(true)
  })

  it('hits a point within tolerance', () => {
    expect(hitTestConnector(c, shapeMap, { x: 50, y: 5 })).toBe(true)
  })

  it('misses a point far away', () => {
    expect(hitTestConnector(c, shapeMap, { x: 50, y: 20 })).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// snapToAnchor
// ---------------------------------------------------------------------------

describe('snapToAnchor', () => {
  const shapeMap: ShapeMap = { r1: makeRect('r1', 0, 0, 100, 80) }

  it('snaps to a nearby anchor', () => {
    // right anchor = (100, 40)
    const result = snapToAnchor({ x: 102, y: 41 }, shapeMap)
    expect(result.snapped).toBe(true)
    expect(result.shapeId).toBe('r1')
    expect(result.anchor).toBe('right')
  })

  it('no snap when too far away', () => {
    const result = snapToAnchor({ x: 500, y: 500 }, shapeMap)
    expect(result.snapped).toBe(false)
    expect(result.shapeId).toBeNull()
  })

  it('excludes a shape by id', () => {
    // Even though right anchor is close, r1 is excluded
    const result = snapToAnchor({ x: 102, y: 41 }, shapeMap, 'r1')
    expect(result.snapped).toBe(false)
  })
})
