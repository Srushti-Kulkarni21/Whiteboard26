/**
 * UILayer — selection handles.
 *
 * Exported as a named component so ActiveLayer can import it.
 * Also exported as a Konva Layer wrapper for standalone use.
 */

import { Layer, Group, Line, Rect } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { getHandles, worldToScreen } from '../lib/transform'
import type { Viewport, Shape } from '../lib/types'

const HANDLE_SIZE = 8
const SEL_COLOR   = '#3b82f6'

// ---------------------------------------------------------------------------
// Selection handle group — used by ActiveLayer directly
// ---------------------------------------------------------------------------

interface SelectionHandlesProps {
  shapeId: string
  viewport: Viewport
}

export function SelectionHandles({ shapeId, viewport }: SelectionHandlesProps) {
  const shape = useCanvasStore((s) => s.shapeMap[shapeId]) as Shape | undefined
  if (!shape || shape.type === 'connector') return null

  const handles = getHandles(shape, viewport)
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  return (
    <Group>
      <Line
        points={[sx, sy, sx+sw, sy, sx+sw, sy+sh, sx, sy+sh, sx, sy]}
        stroke={SEL_COLOR} strokeWidth={1.5} dash={[5, 4]}
        listening={false} perfectDrawEnabled={false}
      />
      {handles.map((h) => (
        <Rect key={h.key}
          x={h.cx - HANDLE_SIZE/2} y={h.cy - HANDLE_SIZE/2}
          width={HANDLE_SIZE} height={HANDLE_SIZE}
          fill="white" stroke={SEL_COLOR} strokeWidth={1.5}
          listening={false} perfectDrawEnabled={false}
        />
      ))}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Standalone UILayer (used at canvas level if needed)
// ---------------------------------------------------------------------------

export function UILayer({ viewport }: { viewport: Viewport }) {
  const selId = useCanvasStore((s) => s.selection.id)
  if (!selId) return <Layer listening={false} />
  return (
    <Layer listening={false}>
      <SelectionHandles shapeId={selId} viewport={viewport} />
    </Layer>
  )
}
