/**
 * Mind map connector layer.
 *
 * Draws curved branches between parent→child pairs using the branch color
 * system. Runs in a separate Konva Layer on top of ShapeLayer.
 *
 * We bypass ConnectorShape entirely for mind map edges — the edges are
 * derived from the parentMap and re-computed on every render, so there's
 * nothing to store or undo for them (node add/remove already handles that).
 */

import { Layer, Shape as KonvaShape } from 'react-konva'
import { useMindMapStore } from '../store/mindMapStore'
import { useCanvasStore } from '../store/canvasStore'
import { worldToScreen } from '../lib/transform'
import { branchColorForNode } from '../lib/mindMapLayout'
import type { Viewport } from '../lib/types'

interface MindMapLayerProps {
  viewport: Viewport
}

export function MindMapLayer({ viewport }: MindMapLayerProps) {
  const { active, parentMap, collapsed, rootId } = useMindMapStore()
  const shapeMap = useCanvasStore((s) => s.shapeMap)

  if (!active) return null

  // Build node list from parentMap
  interface NodeEntry { id: string; parentId: string | null; width: number; height: number }
  const nodeMap = new Map<string, NodeEntry>()
  for (const id of Object.keys(parentMap)) {
    const s = shapeMap[id]
    if (!s || s.type === 'connector') continue
    nodeMap.set(id, {
      id,
      parentId: parentMap[id] === '' ? null : (parentMap[id] ?? null),
      width: s.width,
      height: s.height,
    })
  }

  const childrenMap = new Map<string, string[]>()
  for (const [id, n] of nodeMap) {
    if (!childrenMap.has(id)) childrenMap.set(id, [])
    if (n.parentId) {
      if (!childrenMap.has(n.parentId)) childrenMap.set(n.parentId, [])
      childrenMap.get(n.parentId)!.push(id)
    }
  }

  const edges: Array<{ parentId: string; childId: string; color: string }> = []

  for (const [id, n] of nodeMap) {
    if (!n.parentId) continue
    // Skip children of collapsed nodes
    let pid: string | null = n.parentId
    let isHidden = false
    while (pid) {
      if (collapsed.has(pid)) { isHidden = true; break }
      pid = nodeMap.get(pid)?.parentId ?? null
    }
    if (isHidden) continue

    const color = branchColorForNode(id, nodeMap as unknown as Map<string, import('../lib/mindMapLayout').MindMapNode>, childrenMap as unknown as Map<string, string[]>)
    edges.push({ parentId: n.parentId, childId: id, color })
  }

  return (
    <Layer listening={false}>
      {edges.map(({ parentId, childId, color }) => {
        const parentShape = shapeMap[parentId]
        const childShape  = shapeMap[childId]
        if (!parentShape || parentShape.type === 'connector') return null
        if (!childShape  || childShape.type  === 'connector') return null

        // Connection points: right-center of parent, left-center of child
        // (or appropriate side depending on layout direction)
        const pCX = parentShape.x + parentShape.width  / 2
        const pCY = parentShape.y + parentShape.height / 2
        const cCX = childShape.x  + childShape.width   / 2
        const cCY = childShape.y  + childShape.height  / 2

        // Pick connection side based on relative position
        const goRight = cCX >= pCX
        const fromX = goRight ? parentShape.x + parentShape.width : parentShape.x
        const fromY = pCY
        const toX   = goRight ? childShape.x : childShape.x + childShape.width
        const toY   = cCY

        // If this is the root, use center-to-edge
        const isRootEdge = parentId === rootId

        const { x: sfx, y: sfy } = worldToScreen(fromX, fromY, viewport)
        const { x: stx, y: sty } = worldToScreen(toX,   toY,   viewport)

        const zoom = viewport.zoom
        const lineW = isRootEdge ? 2.5 * zoom : 1.8 * zoom

        return (
          <KonvaShape
            key={`${parentId}-${childId}`}
            stroke={color}
            strokeWidth={lineW}
            listening={false}
            perfectDrawEnabled={false}
            sceneFunc={(ctx, shape) => {
              ctx.beginPath()
              ctx.moveTo(sfx, sfy)
              // Cubic bezier: control points offset horizontally
              const cp = Math.abs(stx - sfx) * 0.5
              ctx.bezierCurveTo(
                sfx + (goRight ? cp : -cp), sfy,
                stx + (goRight ? -cp : cp), sty,
                stx, sty,
              )
              ctx.strokeShape(shape)
            }}
          />
        )
      })}
    </Layer>
  )
}
