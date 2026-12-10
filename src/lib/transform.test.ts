import { describe, it, expect } from 'vitest'
import {
  worldToScreen,
  screenToWorld,
  zoomAroundPoint,
  hitTestShape,
  hitTestHandle,
  applyHandleResize,
} from './transform'
import type { Viewport, RectShape, EllipseShape } from './types'

// ---------------------------------------------------------------------------
// Coordinate transforms
// ---------------------------------------------------------------------------

describe('worldToScreen', () => {
  it('maps origin correctly at zoom 1 with no pan', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 1 }
    expect(worldToScreen(0, 0, vp)).toEqual({ x: 0, y: 0 })
    expect(worldToScreen(100, 200, vp)).toEqual({ x: 100, y: 200 })
  })

  it('applies zoom scaling', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 2 }
    expect(worldToScreen(50, 50, vp)).toEqual({ x: 100, y: 100 })
  })

  it('applies pan offset', () => {
    const vp: Viewport = { x: 100, y: 50, zoom: 1 }
    // world (100,50) → screen (0,0)
    expect(worldToScreen(100, 50, vp)).toEqual({ x: 0, y: 0 })
    // world (200,100) → screen (100,50)
    expect(worldToScreen(200, 100, vp)).toEqual({ x: 100, y: 50 })
  })

  it('applies both zoom and pan', () => {
    const vp: Viewport = { x: 100, y: 100, zoom: 2 }
    // screen = (world - pan) * zoom
    expect(worldToScreen(150, 150, vp)).toEqual({ x: 100, y: 100 })
  })
})

describe('screenToWorld', () => {
  it('inverts worldToScreen exactly', () => {
    const vp: Viewport = { x: 42, y: -17, zoom: 1.5 }
    const world = { x: 300, y: 200 }
    const screen = worldToScreen(world.x, world.y, vp)
    const back = screenToWorld(screen.x, screen.y, vp)
    expect(back.x).toBeCloseTo(world.x)
    expect(back.y).toBeCloseTo(world.y)
  })

  it('handles zoom < 1', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 0.5 }
    // screen (50, 50) → world (100, 100)
    const result = screenToWorld(50, 50, vp)
    expect(result.x).toBeCloseTo(100)
    expect(result.y).toBeCloseTo(100)
  })
})

describe('zoomAroundPoint', () => {
  it('keeps the focus point stationary in world space', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 1 }
    const focusScreen = { x: 400, y: 300 }

    // world point under focus before zoom
    const worldBefore = screenToWorld(focusScreen.x, focusScreen.y, vp)

    const newVp = zoomAroundPoint(vp, 2, focusScreen.x, focusScreen.y)

    // world point under focus after zoom should be the same
    const worldAfter = screenToWorld(focusScreen.x, focusScreen.y, newVp)

    expect(worldAfter.x).toBeCloseTo(worldBefore.x)
    expect(worldAfter.y).toBeCloseTo(worldBefore.y)
  })

  it('clamps zoom to minZoom', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 0.15 }
    const result = zoomAroundPoint(vp, 0.1, 0, 0, 0.1, 4)
    expect(result.zoom).toBeCloseTo(0.1)
  })

  it('clamps zoom to maxZoom', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 3.9 }
    const result = zoomAroundPoint(vp, 2, 0, 0, 0.1, 4)
    expect(result.zoom).toBeCloseTo(4)
  })
})

// ---------------------------------------------------------------------------
// Hit testing
// ---------------------------------------------------------------------------

const BASE_VP: Viewport = { x: 0, y: 0, zoom: 1 }

const makeRect = (overrides?: Partial<RectShape>): RectShape => ({
  id: 'r1', type: 'rect',
  x: 100, y: 100, width: 200, height: 150,
  fill: '#fff', stroke: '#000',
  ...overrides,
})

const makeEllipse = (overrides?: Partial<EllipseShape>): EllipseShape => ({
  id: 'e1', type: 'ellipse',
  x: 100, y: 100, width: 200, height: 150,
  fill: '#fff', stroke: '#000',
  ...overrides,
})

describe('hitTestShape — rect', () => {
  it('hits center', () => {
    expect(hitTestShape(makeRect(), 200, 175, BASE_VP)).toBe(true)
  })

  it('misses outside right', () => {
    expect(hitTestShape(makeRect(), 320, 175, BASE_VP)).toBe(false)
  })

  it('misses outside top', () => {
    expect(hitTestShape(makeRect(), 200, 80, BASE_VP)).toBe(false)
  })

  it('hits near edge (within padding)', () => {
    // right edge is at 300; padding is 4px
    expect(hitTestShape(makeRect(), 303, 175, BASE_VP)).toBe(true)
  })
})

describe('hitTestShape — ellipse', () => {
  it('hits center', () => {
    // center at (200, 175)
    expect(hitTestShape(makeEllipse(), 200, 175, BASE_VP)).toBe(true)
  })

  it('misses corner (outside ellipse but inside AABB)', () => {
    // Top-left corner of bounding box is inside box but outside ellipse
    expect(hitTestShape(makeEllipse(), 105, 105, BASE_VP)).toBe(false)
  })

  it('misses far outside', () => {
    expect(hitTestShape(makeEllipse(), 400, 400, BASE_VP)).toBe(false)
  })
})

describe('hitTestShape — with zoom and pan', () => {
  it('still hits at zoom 2', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 2 }
    // world (200, 175) → screen (400, 350) at zoom 2
    expect(hitTestShape(makeRect(), 400, 350, vp)).toBe(true)
  })

  it('still misses outside at zoom 2', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 2 }
    expect(hitTestShape(makeRect(), 100, 100, vp)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Resize handles
// ---------------------------------------------------------------------------

describe('hitTestHandle', () => {
  it('hits nw handle at top-left corner', () => {
    const shape = makeRect() // x:100 y:100 w:200 h:150 → screen TL at (100,100)
    expect(hitTestHandle(shape, 100, 100, BASE_VP)).toBe('nw')
  })

  it('hits se handle at bottom-right corner', () => {
    // se at (300, 250)
    expect(hitTestHandle(makeRect(), 300, 250, BASE_VP)).toBe('se')
  })

  it('returns null when not on a handle', () => {
    expect(hitTestHandle(makeRect(), 200, 175, BASE_VP)).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Resize math
// ---------------------------------------------------------------------------

describe('applyHandleResize', () => {
  const orig = { x: 100, y: 100, width: 200, height: 150 }

  it('se handle expands width and height', () => {
    const r = applyHandleResize(orig, 'se', 50, 30)
    expect(r).toEqual({ x: 100, y: 100, width: 250, height: 180 })
  })

  it('nw handle moves origin and shrinks', () => {
    const r = applyHandleResize(orig, 'nw', 20, 10)
    expect(r).toEqual({ x: 120, y: 110, width: 180, height: 140 })
  })

  it('n handle only adjusts height', () => {
    const r = applyHandleResize(orig, 'n', 0, -20)
    expect(r).toEqual({ x: 100, y: 80, width: 200, height: 170 })
  })

  it('enforces minimum width of 10', () => {
    const r = applyHandleResize(orig, 'e', -300, 0)
    expect(r.width).toBe(10)
  })

  it('enforces minimum height of 10', () => {
    const r = applyHandleResize(orig, 's', 0, -300)
    expect(r.height).toBe(10)
  })
})
