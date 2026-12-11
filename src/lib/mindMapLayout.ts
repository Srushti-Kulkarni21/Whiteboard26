/**
 * Mind map layout engine — pure functions, no React, no store access.
 *
 * Layout strategy:
 *   - Root node is centered at the origin (or its current position).
 *   - Root's children are distributed radially in equal angular sectors.
 *   - Each child's subtree is laid out as a horizontal tree going right
 *     (children stacked vertically, each subtree non-overlapping).
 *   - The whole subtree for a "left-side" branch (angle > 90°) mirrors
 *     horizontally so text reads naturally.
 *
 * All coordinates are in world space.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MindMapNode {
  id: string
  parentId: string | null
  /** Current bounding-box width in world units */
  width: number
  /** Current bounding-box height in world units */
  height: number
  collapsed?: boolean
}

export interface LayoutResult {
  /** Map from nodeId → new {x, y} top-left position */
  positions: Map<string, { x: number; y: number }>
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Horizontal gap between a parent's right edge and a child's left edge */
export const H_GAP = 48
/** Vertical gap between sibling nodes */
export const V_GAP = 20
/** Radial distance from root center to first-level children */
export const ROOT_RADIUS = 180

// ---------------------------------------------------------------------------
// Tree helpers
// ---------------------------------------------------------------------------

/** Build a children map from a flat list of nodes */
function buildChildrenMap(nodes: MindMapNode[]): Map<string, string[]> {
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

/** Collect all descendant ids (depth-first) */
export function getSubtreeIds(
  nodeId: string,
  childrenMap: Map<string, string[]>,
  nodeMap: Map<string, MindMapNode>,
  includeCollapsed = false,
): string[] {
  const result: string[] = []
  const node = nodeMap.get(nodeId)
  if (node?.collapsed && !includeCollapsed) return result

  const children = childrenMap.get(nodeId) ?? []
  for (const cid of children) {
    result.push(cid)
    result.push(...getSubtreeIds(cid, childrenMap, nodeMap, includeCollapsed))
  }
  return result
}

// ---------------------------------------------------------------------------
// Subtree height — total vertical space consumed by a subtree
// ---------------------------------------------------------------------------

function subtreeHeight(
  nodeId: string,
  childrenMap: Map<string, string[]>,
  nodeMap: Map<string, MindMapNode>,
): number {
  const node = nodeMap.get(nodeId)
  if (!node) return 0
  if (node.collapsed) return node.height

  const children = (childrenMap.get(nodeId) ?? [])
  if (children.length === 0) return node.height

  const childrenTotalH = children.reduce((sum, cid) => {
    return sum + subtreeHeight(cid, childrenMap, nodeMap)
  }, 0) + (children.length - 1) * V_GAP

  return Math.max(node.height, childrenTotalH)
}

// ---------------------------------------------------------------------------
// Layout a single horizontal subtree rooted at `nodeId`
// Parent's center is at (parentCX, parentCY). Children go to the right.
// Returns positions map (top-left corners).
// ---------------------------------------------------------------------------

// Clean separate implementation to avoid the confused logic above
function layoutHorizontal_simple(
  nodeId: string,
  parentRightOrLeft: number,  // right edge of parent (or left edge for mirrored)
  centerY: number,
  childrenMap: Map<string, string[]>,
  nodeMap: Map<string, MindMapNode>,
  positions: Map<string, { x: number; y: number }>,
  direction: 1 | -1,
): void {
  const node = nodeMap.get(nodeId)
  if (!node) return

  const x = direction === 1 ? parentRightOrLeft : parentRightOrLeft - node.width
  const y = centerY - node.height / 2
  positions.set(nodeId, { x, y })

  if (node.collapsed) return
  const children = childrenMap.get(nodeId) ?? []
  if (children.length === 0) return

  const totalChildH = children.reduce((s, cid) =>
    s + subtreeHeight(cid, childrenMap, nodeMap), 0,
  ) + (children.length - 1) * V_GAP

  let curY = centerY - totalChildH / 2

  for (const cid of children) {
    const ch = subtreeHeight(cid, childrenMap, nodeMap)
    const cCenterY = curY + ch / 2
    const parentEdge = direction === 1 ? x + node.width + H_GAP : x - H_GAP
    layoutHorizontal_simple(cid, parentEdge, cCenterY, childrenMap, nodeMap, positions, direction)
    curY += ch + V_GAP
  }
}

// ---------------------------------------------------------------------------
// Main layout entry point
// ---------------------------------------------------------------------------

/**
 * Compute positions for all nodes in the mind map.
 *
 * @param nodes    All nodes (root has parentId === null)
 * @param rootX    Current world-space x of the root node's center
 * @param rootY    Current world-space y of the root node's center
 */
export function computeMindMapLayout(
  nodes: MindMapNode[],
  rootX: number,
  rootY: number,
): LayoutResult {
  const positions = new Map<string, { x: number; y: number }>()
  if (nodes.length === 0) return { positions }

  const nodeMap      = new Map(nodes.map((n) => [n.id, n]))
  const childrenMap  = buildChildrenMap(nodes)
  const root         = nodes.find((n) => n.parentId === null)
  if (!root) return { positions }

  // Place root
  positions.set(root.id, { x: rootX - root.width / 2, y: rootY - root.height / 2 })

  if (root.collapsed) return { positions }

  const children = childrenMap.get(root.id) ?? []
  if (children.length === 0) return { positions }

  // Distribute children radially around the root
  const angleStep = (2 * Math.PI) / children.length
  // Start at right (0°), going clockwise
  const startAngle = -Math.PI / 2 + angleStep / 2  // offset so first child isn't exactly top

  children.forEach((cid, i) => {
    const angle   = startAngle + i * angleStep
    const child   = nodeMap.get(cid)
    if (!child) return

    // Direction: right half = right-going tree, left half = mirrored
    const goRight = Math.cos(angle) >= 0
    const dir: 1 | -1 = goRight ? 1 : -1

    // Child center position on the radius
    const cCenterX = rootX + Math.cos(angle) * ROOT_RADIUS
    const cCenterY = rootY + Math.sin(angle) * ROOT_RADIUS

    // Lay out the child's subtree horizontally from its center
    const parentEdge = dir === 1
      ? cCenterX - child.width / 2
      : cCenterX + child.width / 2

    layoutHorizontal_simple(cid, parentEdge, cCenterY, childrenMap, nodeMap, positions, dir)
  })

  return { positions }
}

// ---------------------------------------------------------------------------
// Branch color assignment
// ---------------------------------------------------------------------------

export const BRANCH_COLORS = [
  '#3b82f6', // blue
  '#10b981', // green
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // purple
  '#06b6d4', // cyan
  '#f97316', // orange
  '#ec4899', // pink
]

/**
 * Returns the branch color for a node.
 * Root children each get a fixed color; their descendants inherit it.
 */
export function branchColorForNode(
  nodeId: string,
  nodeMap: Map<string, MindMapNode>,
  childrenMap: Map<string, string[]>,
): string {
  // Walk up to find which root-child this node belongs to
  let current = nodeMap.get(nodeId)
  if (!current) return BRANCH_COLORS[0]!

  // If this is the root or a root-child, return directly
  if (current.parentId === null) return '#1a1a2e'

  const parent = nodeMap.get(current.parentId)
  if (!parent || parent.parentId === null) {
    // This is a root-child — assign color by index
    const siblings = childrenMap.get(parent?.id ?? '') ?? []
    const idx = siblings.indexOf(nodeId)
    return BRANCH_COLORS[idx % BRANCH_COLORS.length]!
  }

  // Walk up further
  let walkId: string | null = current.parentId
  while (walkId) {
    const walkNode = nodeMap.get(walkId)
    if (!walkNode) break
    if (walkNode.parentId === null) {
      // walkId is a root-child — index lookup handled below
      break
    }
    walkId = walkNode.parentId
  }

  // Fallback: find root-child ancestor
  const rootChildId = findRootChildAncestor(nodeId, nodeMap)
  if (!rootChildId) return '#1a1a2e'
  const root = nodeMap.get(nodeMap.get(rootChildId)?.parentId ?? '')
  const siblings = childrenMap.get(root?.id ?? '') ?? []
  const idx = siblings.indexOf(rootChildId)
  return BRANCH_COLORS[idx % BRANCH_COLORS.length]!
}

function findRootChildAncestor(
  nodeId: string,
  nodeMap: Map<string, MindMapNode>,
): string | null {
  let cur = nodeMap.get(nodeId)
  if (!cur) return null
  while (cur.parentId !== null) {
    const parent = nodeMap.get(cur.parentId)
    if (!parent) return null
    if (parent.parentId === null) return cur.id  // cur is a root-child
    cur = parent
  }
  return null  // nodeId is root itself
}
