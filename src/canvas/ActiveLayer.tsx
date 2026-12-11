/**
 * ActiveLayer — renders only the shape currently being dragged or resized.
 *
 * This is a separate Konva canvas element, so only this layer is redrawn
 * during pointer-move events, not the entire static scene.
 *
 * Also renders selection handles for the selected shape.
 */

import { Layer } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { renderShape } from './ShapeRenderer'
import { SelectionHandles } from './UILayer'
import type { Viewport } from '../lib/types'

interface ActiveLayerProps {
  viewport: Viewport
  /** The shape id being dragged/resized. null = nothing active. */
  activeShapeId: string | null
}

export function ActiveLayer({ viewport, activeShapeId }: ActiveLayerProps) {
  // Fine-grained: only reads the one active shape
  const shape     = useCanvasStore((s) => activeShapeId ? s.shapeMap[activeShapeId] : undefined)
  const isEditing = useCanvasStore((s) => s.isEditing)
  const selId     = useCanvasStore((s) => s.selection.id)

  if (!activeShapeId) {
    // No drag — render selected shape with handles (if any)
    return <SelectedShapeLayer viewport={viewport} />
  }

  if (!shape || shape.type === 'connector') return null

  const hideText = isEditing && activeShapeId === selId

  return (
    <Layer>
      {renderShape(shape, viewport, true, hideText)}
      <SelectionHandles shapeId={activeShapeId} viewport={viewport} />
    </Layer>
  )
}

// When nothing is being dragged, show the selected shape in this layer
// (so its handles update without touching StaticLayer)
function SelectedShapeLayer({ viewport }: { viewport: Viewport }) {
  const selId = useCanvasStore((s) => s.selection.id)
  const shape = useCanvasStore((s) => selId ? s.shapeMap[selId] : undefined)

  if (!selId || !shape || shape.type === 'connector') return null

  return (
    <Layer>
      <SelectionHandles shapeId={selId} viewport={viewport} />
    </Layer>
  )
}
