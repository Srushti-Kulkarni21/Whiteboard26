/**
 * Collapse/expand toggle buttons for mind map nodes.
 *
 * DOM overlay — one small circle per node that has children,
 * positioned at the right-center edge of the node.
 */

import { useMindMapStore } from '../store/mindMapStore'
import { useCanvasStore } from '../store/canvasStore'
import { worldToScreen } from '../lib/transform'
import type { Viewport } from '../lib/types'

interface MindMapCollapseOverlayProps {
  viewport: Viewport
}

const TOGGLE_SIZE = 16

export function MindMapCollapseOverlay({ viewport }: MindMapCollapseOverlayProps) {
  const { active, parentMap, collapsed, toggleCollapse } = useMindMapStore()
  const shapeMap = useCanvasStore((s) => s.shapeMap)

  if (!active) return null

  // Build a set of node ids that have children
  const hasChildren = new Set<string>()
  for (const pid of Object.values(parentMap)) {
    if (pid) hasChildren.add(pid)
  }

  return (
    <>
      {[...hasChildren].map((nodeId) => {
        const shape = shapeMap[nodeId]
        if (!shape || shape.type === 'connector') return null

        const isCollapsed = collapsed.has(nodeId)

        // Position at right-center edge
        const rightEdgeWorld  = { x: shape.x + shape.width, y: shape.y + shape.height / 2 }
        const { x: sx, y: sy } = worldToScreen(rightEdgeWorld.x, rightEdgeWorld.y, viewport)

        return (
          <div
            key={nodeId}
            onClick={(e) => {
              e.stopPropagation()
              toggleCollapse(nodeId)
            }}
            style={{
              position: 'absolute',
              left: sx - TOGGLE_SIZE / 2,
              top:  sy - TOGGLE_SIZE / 2,
              width:  TOGGLE_SIZE,
              height: TOGGLE_SIZE,
              borderRadius: '50%',
              background: 'white',
              border: '1.5px solid #94a3b8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 11,
              fontWeight: 'bold',
              color: '#475569',
              cursor: 'pointer',
              zIndex: 25,
              userSelect: 'none',
              lineHeight: 1,
              boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
            }}
          >
            {isCollapsed ? '+' : '−'}
          </div>
        )
      })}
    </>
  )
}
