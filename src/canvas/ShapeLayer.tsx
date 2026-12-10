/**
 * Renders all shapes and selection handles on a single Konva Layer.
 *
 * Uses the normalized shapeMap + shapeIds for z-order. Each shape type maps
 * to the appropriate Konva primitive. Selection handles are drawn on top of
 * the selected shape.
 */

import { Layer, Rect, Ellipse, Text, Group, Line } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { getHandles, worldToScreen } from '../lib/transform'
import type { Shape, Viewport } from '../lib/types'

interface ShapeLayerProps {
  viewport: Viewport
}

const HANDLE_SIZE = 8
const SELECTION_COLOR = '#3b82f6'

export function ShapeLayer({ viewport }: ShapeLayerProps) {
  const shapeIds = useCanvasStore((s) => s.shapeIds)
  const shapeMap = useCanvasStore((s) => s.shapeMap)
  const selection = useCanvasStore((s) => s.selection)

  return (
    <Layer>
      {shapeIds.map((id) => {
        const shape = shapeMap[id]
        if (!shape) return null
        return (
          <ShapeNode
            key={id}
            shape={shape}
            viewport={viewport}
            isSelected={selection.id === id}
          />
        )
      })}
    </Layer>
  )
}

// ---------------------------------------------------------------------------
// Individual shape renderer
// ---------------------------------------------------------------------------

interface ShapeNodeProps {
  shape: Shape
  viewport: Viewport
  isSelected: boolean
}

function ShapeNode({ shape, viewport, isSelected }: ShapeNodeProps) {
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width * viewport.zoom
  const sh = shape.height * viewport.zoom

  return (
    <Group>
      {shape.type === 'rect' && (
        <Rect
          x={sx}
          y={sy}
          width={sw}
          height={sh}
          fill={shape.fill}
          stroke={isSelected ? SELECTION_COLOR : shape.stroke}
          strokeWidth={isSelected ? 2 : 1.5}
          cornerRadius={4}
          shadowEnabled={false}
          perfectDrawEnabled={false}
        />
      )}

      {shape.type === 'ellipse' && (
        <Ellipse
          x={sx + sw / 2}
          y={sy + sh / 2}
          radiusX={sw / 2}
          radiusY={sh / 2}
          fill={shape.fill}
          stroke={isSelected ? SELECTION_COLOR : shape.stroke}
          strokeWidth={isSelected ? 2 : 1.5}
          shadowEnabled={false}
          perfectDrawEnabled={false}
        />
      )}

      {shape.type === 'text' && (
        <Text
          x={sx}
          y={sy}
          width={sw}
          height={sh}
          text={shape.text}
          fontSize={shape.fontSize * viewport.zoom}
          fill={shape.fill}
          align="left"
          verticalAlign="top"
          wrap="word"
          perfectDrawEnabled={false}
        />
      )}

      {shape.type === 'sticky' && (
        <Group>
          <Rect
            x={sx}
            y={sy}
            width={sw}
            height={sh}
            fill={shape.fill}
            stroke={isSelected ? SELECTION_COLOR : '#d4b96a'}
            strokeWidth={isSelected ? 2 : 1}
            cornerRadius={4}
            shadowColor="rgba(0,0,0,0.12)"
            shadowBlur={8}
            shadowOffsetY={3}
            shadowEnabled
            perfectDrawEnabled={false}
          />
          <Text
            x={sx + 10 * viewport.zoom}
            y={sy + 10 * viewport.zoom}
            width={sw - 20 * viewport.zoom}
            height={sh - 20 * viewport.zoom}
            text={shape.text}
            fontSize={shape.fontSize * viewport.zoom}
            fill="#374151"
            align="left"
            verticalAlign="top"
            wrap="word"
            perfectDrawEnabled={false}
          />
        </Group>
      )}

      {isSelected && <SelectionHandles shape={shape} viewport={viewport} />}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Selection handles
// ---------------------------------------------------------------------------

interface SelectionHandlesProps {
  shape: Shape
  viewport: Viewport
}

function SelectionHandles({ shape, viewport }: SelectionHandlesProps) {
  const handles = getHandles(shape, viewport)
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width * viewport.zoom
  const sh = shape.height * viewport.zoom

  return (
    <Group>
      {/* Dashed selection bounding box */}
      <Line
        points={[sx, sy, sx + sw, sy, sx + sw, sy + sh, sx, sy + sh, sx, sy]}
        stroke={SELECTION_COLOR}
        strokeWidth={1.5}
        dash={[5, 4]}
        listening={false}
        perfectDrawEnabled={false}
      />
      {/* Handle squares */}
      {handles.map((h) => (
        <Rect
          key={h.key}
          x={h.cx - HANDLE_SIZE / 2}
          y={h.cy - HANDLE_SIZE / 2}
          width={HANDLE_SIZE}
          height={HANDLE_SIZE}
          fill="white"
          stroke={SELECTION_COLOR}
          strokeWidth={1.5}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  )
}
