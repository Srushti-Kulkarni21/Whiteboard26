import { describe, it, expect } from 'vitest'
import {
  computeMindMapLayout,
  getSubtreeIds,
  branchColorForNode,
  BRANCH_COLORS,
  H_GAP,
  V_GAP,
} from './mindMapLayout'
import type { MindMapNode } from './mindMapLayout'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function node(id: string, parentId: string | null, w = 120, h = 40): MindMapNode {
  return { id, parentId, width: w, height: h }
}

function buildMap(nodes: MindMapNode[]) {
  return new Map(nodes.map((n) => [n.id, n]))
}

function buildChildren(nodes: MindMapNode[]) {
  const map = new Map<string, string[]>()
  for (const n of nodes) {
    if (!map.has(n.id)) map.set(n.id, [])
    if (n.parentId !== null) {
      if (!map.has(n.parentId)) map.set(n.parentId, [])
      map.get(n.parentId)!.push(n.id)
    }
  }
  return map
}

// ---------------------------------------------------------------------------
// computeMindMapLayout — root only
// ---------------------------------------------------------------------------

describe('computeMindMapLayout — root only', () => {
  it('places the root at the given center', () => {
    const nodes = [node('root', null, 120, 40)]
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    const p = positions.get('root')!
    // root center should be (0,0), so top-left = (-60, -20)
    expect(p.x).toBeCloseTo(-60)
    expect(p.y).toBeCloseTo(-20)
  })

  it('handles non-zero root center', () => {
    const nodes = [node('root', null, 100, 50)]
    const { positions } = computeMindMapLayout(nodes, 300, 200)
    const p = positions.get('root')!
    expect(p.x).toBeCloseTo(250)
    expect(p.y).toBeCloseTo(175)
  })
})

// ---------------------------------------------------------------------------
// computeMindMapLayout — root + children
// ---------------------------------------------------------------------------

describe('computeMindMapLayout — with children', () => {
  it('places all children', () => {
    const nodes = [
      node('root', null),
      node('c1', 'root'),
      node('c2', 'root'),
    ]
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    expect(positions.has('root')).toBe(true)
    expect(positions.has('c1')).toBe(true)
    expect(positions.has('c2')).toBe(true)
  })

  it('children do not overlap root', () => {
    const nodes = [node('root', null), node('c1', 'root'), node('c2', 'root')]
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    const root = positions.get('root')!
    const c1   = positions.get('c1')!
    const c2   = positions.get('c2')!
    // Each child must be separated from root
    const rootCX = root.x + 60; const rootCY = root.y + 20
    const c1CX   = c1.x + 60;   const c1CY   = c1.y + 20
    const c2CX   = c2.x + 60;   const c2CY   = c2.y + 20
    const d1 = Math.hypot(c1CX - rootCX, c1CY - rootCY)
    const d2 = Math.hypot(c2CX - rootCX, c2CY - rootCY)
    expect(d1).toBeGreaterThan(50)
    expect(d2).toBeGreaterThan(50)
  })

  it('sibling children are vertically separated', () => {
    const nodes = [
      node('root', null),
      node('p', 'root'),
      node('c1', 'p'),
      node('c2', 'p'),
    ]
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    const c1 = positions.get('c1')!
    const c2 = positions.get('c2')!
    // c1 and c2 should not overlap vertically
    expect(Math.abs(c2.y - c1.y)).toBeGreaterThanOrEqual(40 + V_GAP - 1)
  })

  it('children go to the right of parent (horizontal layout)', () => {
    const nodes = [
      node('root', null),
      node('p', 'root'),     // right-side child (angle ~ 0)
      node('c', 'p'),
    ]
    // Force single child so it goes straight right
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    const pPos = positions.get('p')!
    const cPos = positions.get('c')!
    // c should be to the right of p
    expect(cPos.x).toBeGreaterThan(pPos.x + 120 + H_GAP - 1)
  })
})

// ---------------------------------------------------------------------------
// computeMindMapLayout — collapsed nodes
// ---------------------------------------------------------------------------

describe('computeMindMapLayout — collapsed', () => {
  it('collapsed node hides its children from layout', () => {
    const nodes = [
      node('root', null),
      { ...node('p', 'root'), collapsed: true },
      node('c1', 'p'),
      node('c2', 'p'),
    ]
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    // p exists but its children should NOT be positioned
    expect(positions.has('p')).toBe(true)
    expect(positions.has('c1')).toBe(false)
    expect(positions.has('c2')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// computeMindMapLayout — empty / edge cases
// ---------------------------------------------------------------------------

describe('computeMindMapLayout — edge cases', () => {
  it('returns empty map for empty input', () => {
    const { positions } = computeMindMapLayout([], 0, 0)
    expect(positions.size).toBe(0)
  })

  it('handles deeply nested tree without crashing', () => {
    const nodes: MindMapNode[] = [node('root', null)]
    for (let i = 1; i <= 10; i++) {
      nodes.push(node(`n${i}`, i === 1 ? 'root' : `n${i - 1}`))
    }
    expect(() => computeMindMapLayout(nodes, 0, 0)).not.toThrow()
    const { positions } = computeMindMapLayout(nodes, 0, 0)
    expect(positions.size).toBe(nodes.length)
  })
})

// ---------------------------------------------------------------------------
// getSubtreeIds
// ---------------------------------------------------------------------------

describe('getSubtreeIds', () => {
  const nodes = [
    node('root', null),
    node('c1', 'root'),
    node('c2', 'root'),
    node('gc1', 'c1'),
    node('gc2', 'c1'),
  ]
  const nodeMap      = buildMap(nodes)
  const childrenMap  = buildChildren(nodes)

  it('returns all descendants', () => {
    const ids = getSubtreeIds('root', childrenMap, nodeMap, true)
    expect(ids).toContain('c1')
    expect(ids).toContain('c2')
    expect(ids).toContain('gc1')
    expect(ids).toContain('gc2')
    expect(ids).not.toContain('root')
  })

  it('stops at a collapsed node', () => {
    const collapsedMap = new Map(nodeMap)
    collapsedMap.set('c1', { ...collapsedMap.get('c1')!, collapsed: true })
    const ids = getSubtreeIds('root', childrenMap, collapsedMap)
    expect(ids).toContain('c1')
    expect(ids).not.toContain('gc1')
    expect(ids).not.toContain('gc2')
  })
})

// ---------------------------------------------------------------------------
// branchColorForNode
// ---------------------------------------------------------------------------

describe('branchColorForNode', () => {
  const nodes = [
    node('root', null),
    node('c1', 'root'),
    node('c2', 'root'),
    node('gc1', 'c1'),
  ]
  const nodeMap     = buildMap(nodes)
  const childrenMap = buildChildren(nodes)

  it('root has a fixed dark color', () => {
    const color = branchColorForNode('root', nodeMap, childrenMap)
    expect(color).toBe('#1a1a2e')
  })

  it('root-children get distinct branch colors', () => {
    const color1 = branchColorForNode('c1', nodeMap, childrenMap)
    const color2 = branchColorForNode('c2', nodeMap, childrenMap)
    expect(BRANCH_COLORS).toContain(color1)
    expect(BRANCH_COLORS).toContain(color2)
    expect(color1).not.toBe(color2)
  })

  it('grandchild inherits its parent branch color', () => {
    const parentColor = branchColorForNode('c1', nodeMap, childrenMap)
    const childColor  = branchColorForNode('gc1', nodeMap, childrenMap)
    expect(childColor).toBe(parentColor)
  })
})
