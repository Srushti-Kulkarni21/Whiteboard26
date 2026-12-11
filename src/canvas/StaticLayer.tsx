/**
 * StaticLayer — renders all shapes that are NOT currently being dragged or
 * actively selected with handles.
 *
 * Performance contract:
 *   • Each ShapeCell subscribes to exactly one shape via a fine-grained
 *     Zustand selector, so moving shape A doesn't re-render shape B.
 *   • ShapeCell is wrapped in React.memo with a stable prop equality check.
 *   • Shapes outside the viewport are skipped before creating any React nodes.
 *   • The Konva Layer has listening={false} — no hit-testing on this layer.
 */

import { memo } from 'react'
import { Layer } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { isVisible } from '../lib/culling'
import { renderShape } from './ShapeRenderer'
import type { Viewport, Shape } from '../lib/types'

interface StaticLayerProps {
  viewport: Viewport
  screenWidth: number
  screenHeight: number
  /** Id of the shape currently being moved/resized — excluded from this layer */
  activeShapeId: string | null
}

export function StaticLayer({ viewport, screenWidth, screenHeight, activeShapeId }: StaticLayerProps) {
  // Subscribe to only shapeIds (the ordered list) — changes when shapes are added/removed
  const shapeIds = useCanvasStore((s) => s.shapeIds)
  const isEditing   = useCanvasStore((s) => s.isEditing)
  const selectionId = useCanvasStore((s) => s.selection.id)

  const screen = { width: screenWidth, height: screenHeight }

  // Pre-read shapeMap once for culling (we only need x/y/w/h/type for the cull)
  const shapeMap = useCanvasStore((s) => s.shapeMap)

  return (
    <Layer listening={false}>
      {shapeIds.map((id) => {
        // Skip connectors (rendered in ConnectorLayer) and the active shape
        const shape = shapeMap[id]
        if (!shape) return null
        if (shape.type === 'connector') return null
        if (id === activeShapeId) return null

        // Viewport cull — skip shapes entirely off-screen
        const bounds = { x: shape.x, y: shape.y, width: shape.width, height: shape.height }
        if (!isVisible(bounds, viewport, screen)) return null

        return (
          <ShapeCell
            key={id}
            id={id}
            viewport={viewport}
            isSelected={id === selectionId && id !== activeShapeId}
            hideText={isEditing && id === selectionId}
          />
        )
      })}
    </Layer>
  )
}

// ---------------------------------------------------------------------------
// ShapeCell — per-shape subscription + memoization
// ---------------------------------------------------------------------------

interface ShapeCellProps {
  id: string
  viewport: Viewport
  isSelected: boolean
  hideText: boolean
}

/** Fine-grained selector: re-renders only when this specific shape changes */
function useShape(id: string): Shape | undefined {
  return useCanvasStore((s) => s.shapeMap[id])
}

const ShapeCell = memo(function ShapeCell({ id, viewport, isSelected, hideText }: ShapeCellProps) {
  const shape = useShape(id)
  if (!shape || shape.type === 'connector') return null
  return renderShape(shape, viewport, isSelected, hideText)
}, (prev, next) => {
  // Re-render only when the shape data, viewport, or selection state changes.
  // Using referential equality on shape (Zustand creates new objects on mutation)
  // and deep equality would be too slow — the selector already handles this.
  return (
    prev.id        === next.id        &&
    prev.isSelected === next.isSelected &&
    prev.hideText   === next.hideText   &&
    prev.viewport   === next.viewport   // viewport object identity — set by parent
  )
})
