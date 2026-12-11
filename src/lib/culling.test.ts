import { describe, it, expect } from 'vitest'
import { isVisible, visibleWorldRect, visibleShapeIds } from './culling'
import type { Viewport } from './types'
import type { ScreenSize } from './culling'

const VP: Viewport = { x: 0, y: 0, zoom: 1 }
const SCREEN: ScreenSize = { width: 1280, height: 720 }

// ---------------------------------------------------------------------------
// visibleWorldRect
// ---------------------------------------------------------------------------

describe('visibleWorldRect', () => {
  it('at zoom 1 covers the full screen in world units plus padding', () => {
    const r = visibleWorldRect(VP, SCREEN)
    expect(r.left).toBeLessThan(0)       // padding extends left of origin
    expect(r.top).toBeLessThan(0)
    expect(r.right).toBeGreaterThan(1280)
    expect(r.bottom).toBeGreaterThan(720)
  })

  it('at zoom 2, world rect is half screen size', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 2 }
    const r = visibleWorldRect(vp, SCREEN)
    // Without padding: 1280/2 = 640 wide, 720/2 = 360 tall
    expect(r.right - r.left).toBeGreaterThan(640)   // padding adds some
    expect(r.right - r.left).toBeLessThan(720)       // but not more than a full CULL_PADDING/zoom on each side
  })

  it('accounts for pan offset', () => {
    const vp: Viewport = { x: 500, y: 300, zoom: 1 }
    const r = visibleWorldRect(vp, SCREEN)
    expect(r.left).toBeLessThan(500)
    expect(r.right).toBeGreaterThan(500 + 1280)
  })
})

// ---------------------------------------------------------------------------
// isVisible
// ---------------------------------------------------------------------------

describe('isVisible', () => {
  it('shape fully inside viewport is visible', () => {
    expect(isVisible({ x: 100, y: 100, width: 100, height: 80 }, VP, SCREEN)).toBe(true)
  })

  it('shape at origin is visible', () => {
    expect(isVisible({ x: 0, y: 0, width: 50, height: 50 }, VP, SCREEN)).toBe(true)
  })

  it('shape far to the right is not visible', () => {
    expect(isVisible({ x: 5000, y: 0, width: 100, height: 80 }, VP, SCREEN)).toBe(false)
  })

  it('shape far below is not visible', () => {
    expect(isVisible({ x: 0, y: 5000, width: 100, height: 80 }, VP, SCREEN)).toBe(false)
  })

  it('shape partially overlapping left edge is still visible', () => {
    // Shape starts at x=-50, extends to x=50 → overlaps the visible area
    expect(isVisible({ x: -50, y: 100, width: 100, height: 80 }, VP, SCREEN)).toBe(true)
  })

  it('shape just outside right edge is not visible (beyond padding)', () => {
    // Screen is 1280 wide, padding is 64px → visible to 1344 world units
    expect(isVisible({ x: 1400, y: 0, width: 100, height: 80 }, VP, SCREEN)).toBe(false)
  })

  it('null bounds (connector) is always visible', () => {
    expect(isVisible(null, VP, SCREEN)).toBe(true)
  })

  it('works at zoom 2 (world rect is smaller)', () => {
    const vp: Viewport = { x: 0, y: 0, zoom: 2 }
    // At zoom 2, world visible rect is ~640×360 + padding
    // shape at x=1000 should be culled
    expect(isVisible({ x: 1000, y: 0, width: 100, height: 80 }, vp, SCREEN)).toBe(false)
    // shape at x=200 should be visible
    expect(isVisible({ x: 200, y: 100, width: 100, height: 80 }, vp, SCREEN)).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// visibleShapeIds
// ---------------------------------------------------------------------------

describe('visibleShapeIds', () => {
  const shapeMap = {
    visible:   { type: 'rect', x: 100,  y: 100,  width: 100, height: 80 },
    offscreen: { type: 'rect', x: 5000, y: 100,  width: 100, height: 80 },
    connector: { type: 'connector' as const },
  }

  it('filters out off-screen shapes', () => {
    const ids = ['visible', 'offscreen', 'connector']
    const result = visibleShapeIds(ids, shapeMap, VP, SCREEN)
    expect(result).toContain('visible')
    expect(result).not.toContain('offscreen')
  })

  it('always keeps connectors', () => {
    const result = visibleShapeIds(['connector'], shapeMap, VP, SCREEN)
    expect(result).toContain('connector')
  })

  it('filters missing ids', () => {
    const result = visibleShapeIds(['nonexistent'], shapeMap, VP, SCREEN)
    expect(result).toHaveLength(0)
  })

  it('handles 2000 shapes efficiently', () => {
    const bigMap: Record<string, { type: string; x: number; y: number; width: number; height: number }> = {}
    const ids: string[] = []
    for (let i = 0; i < 2000; i++) {
      const id = `s${i}`
      ids.push(id)
      // Scatter shapes in a 10,000×10,000 world
      bigMap[id] = { type: 'rect', x: (i % 50) * 220, y: Math.floor(i / 50) * 100, width: 160, height: 80 }
    }
    const start = performance.now()
    const result = visibleShapeIds(ids, bigMap, VP, SCREEN)
    const elapsed = performance.now() - start
    // Should complete in well under 1ms
    expect(elapsed).toBeLessThan(10)
    // Only a subset should be visible (screen is 1280×720)
    expect(result.length).toBeLessThan(2000)
  })
})
