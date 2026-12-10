/**
 * Renders all shapes and selection handles on a single Konva Layer.
 *
 * Text inside shapes:
 *   - rect / ellipse: optional label, centered, clipped to shape bounds
 *   - text: standalone text box, left-aligned by default
 *   - sticky: padded note text, centered by default
 *
 * While the TextEditor overlay is active for a shape, the Konva text node
 * is hidden to avoid double-rendering.
 */

import { Layer, Rect, Ellipse, Text, Group, Line } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { getHandles, worldToScreen } from '../lib/transform'
import {
  autoTextColor,
  shapePadding,
  ellipseTextWidth,
  resolveAlign,
  DEFAULT_SHAPE_FONT_SIZE,
  DEFAULT_TEXT_FONT_SIZE,
  DEFAULT_STICKY_FONT_SIZE,
} from '../lib/textHelpers'
import type { Shape, RectShape, EllipseShape, TextShape, StickyShape, Viewport } from '../lib/types'

interface ShapeLayerProps {
  viewport: Viewport
}

const HANDLE_SIZE = 8
const SELECTION_COLOR = '#3b82f6'

export function ShapeLayer({ viewport }: ShapeLayerProps) {
  const shapeIds  = useCanvasStore((s) => s.shapeIds)
  const shapeMap  = useCanvasStore((s) => s.shapeMap)
  const selection = useCanvasStore((s) => s.selection)
  const isEditing = useCanvasStore((s) => s.isEditing)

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
            hideText={isEditing && selection.id === id}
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
  /** While the DOM textarea overlay is active, hide the Konva text node. */
  hideText: boolean
}

function ShapeNode({ shape, viewport, isSelected, hideText }: ShapeNodeProps) {
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  return (
    <Group>
      {shape.type === 'rect' && (
        <RectNode
          shape={shape}
          sx={sx} sy={sy} sw={sw} sh={sh}
          viewport={viewport}
          isSelected={isSelected}
          hideText={hideText}
        />
      )}
      {shape.type === 'ellipse' && (
        <EllipseNode
          shape={shape}
          sx={sx} sy={sy} sw={sw} sh={sh}
          viewport={viewport}
          isSelected={isSelected}
          hideText={hideText}
        />
      )}
      {shape.type === 'text' && (
        <TextNode
          shape={shape}
          sx={sx} sy={sy} sw={sw} sh={sh}
          viewport={viewport}
          hideText={hideText}
        />
      )}
      {shape.type === 'sticky' && (
        <StickyNode
          shape={shape}
          sx={sx} sy={sy} sw={sw} sh={sh}
          viewport={viewport}
          isSelected={isSelected}
          hideText={hideText}
        />
      )}
      {isSelected && <SelectionHandles shape={shape} viewport={viewport} />}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Rect
// ---------------------------------------------------------------------------

interface RectNodeProps {
  shape: RectShape
  sx: number; sy: number; sw: number; sh: number
  viewport: Viewport
  isSelected: boolean
  hideText: boolean
}

function RectNode({ shape, sx, sy, sw, sh, viewport, isSelected, hideText }: RectNodeProps) {
  const pad       = shapePadding('rect') * viewport.zoom
  const fontSize  = (shape.fontSize ?? DEFAULT_SHAPE_FONT_SIZE) * viewport.zoom
  const align     = resolveAlign(shape)
  const textColor = autoTextColor(shape.fill)
  const hasText   = !!shape.text

  return (
    <Group>
      <Rect
        x={sx} y={sy} width={sw} height={sh}
        fill={shape.fill}
        stroke={isSelected ? SELECTION_COLOR : shape.stroke}
        strokeWidth={isSelected ? 2 : 1.5}
        cornerRadius={4}
        shadowEnabled={false}
        perfectDrawEnabled={false}
      />
      {hasText && !hideText && (
        // Clip text to the rect bounds
        <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
          <Text
            x={sx + pad} y={sy + pad}
            width={sw - pad * 2}
            height={sh - pad * 2}
            text={shape.text}
            fontSize={fontSize}
            fill={textColor}
            align={align}
            verticalAlign="middle"
            wrap="word"
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Ellipse
// ---------------------------------------------------------------------------

interface EllipseNodeProps {
  shape: EllipseShape
  sx: number; sy: number; sw: number; sh: number
  viewport: Viewport
  isSelected: boolean
  hideText: boolean
}

function EllipseNode({ shape, sx, sy, sw, sh, viewport, isSelected, hideText }: EllipseNodeProps) {
  // Inscribed text rect inside the ellipse
  const textW     = ellipseTextWidth(shape.width) * viewport.zoom
  const vPad      = shapePadding('ellipse') * 1.5 * viewport.zoom
  const textX     = sx + (sw - textW) / 2
  const textY     = sy + vPad
  const textH     = sh - vPad * 2
  const fontSize  = (shape.fontSize ?? DEFAULT_SHAPE_FONT_SIZE) * viewport.zoom
  const align     = resolveAlign(shape)
  const textColor = autoTextColor(shape.fill)
  const hasText   = !!shape.text

  return (
    <Group>
      <Ellipse
        x={sx + sw / 2} y={sy + sh / 2}
        radiusX={sw / 2} radiusY={sh / 2}
        fill={shape.fill}
        stroke={isSelected ? SELECTION_COLOR : shape.stroke}
        strokeWidth={isSelected ? 2 : 1.5}
        shadowEnabled={false}
        perfectDrawEnabled={false}
      />
      {hasText && !hideText && (
        // Clip to the ellipse bounding box; the inscribed rect ensures text
        // doesn't visually bleed to the corners
        <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
          <Text
            x={textX} y={textY}
            width={textW} height={textH}
            text={shape.text}
            fontSize={fontSize}
            fill={textColor}
            align={align}
            verticalAlign="middle"
            wrap="word"
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Standalone text box
// ---------------------------------------------------------------------------

interface TextNodeProps {
  shape: TextShape
  sx: number; sy: number; sw: number; sh: number
  viewport: Viewport
  hideText: boolean
}

function TextNode({ shape, sx, sy, sw, sh, viewport, hideText }: TextNodeProps) {
  const fontSize = (shape.fontSize ?? DEFAULT_TEXT_FONT_SIZE) * viewport.zoom
  const align    = resolveAlign(shape)

  return (
    <Group>
      {!hideText && (
        <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
          <Text
            x={sx} y={sy}
            width={sw} height={sh}
            text={shape.text}
            fontSize={fontSize}
            fill={shape.fill}
            align={align}
            verticalAlign="top"
            wrap="word"
            perfectDrawEnabled={false}
          />
        </Group>
      )}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Sticky note
// ---------------------------------------------------------------------------

interface StickyNodeProps {
  shape: StickyShape
  sx: number; sy: number; sw: number; sh: number
  viewport: Viewport
  isSelected: boolean
  hideText: boolean
}

function StickyNode({ shape, sx, sy, sw, sh, viewport, isSelected, hideText }: StickyNodeProps) {
  const pad      = shapePadding('sticky') * viewport.zoom
  const fontSize = (shape.fontSize ?? DEFAULT_STICKY_FONT_SIZE) * viewport.zoom
  const align    = resolveAlign(shape)
  const textColor = autoTextColor(shape.fill)

  return (
    <Group>
      <Rect
        x={sx} y={sy} width={sw} height={sh}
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
      {!hideText && (
        <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
          <Text
            x={sx + pad} y={sy + pad}
            width={sw - pad * 2}
            height={sh - pad * 2}
            text={shape.text}
            fontSize={fontSize}
            fill={textColor}
            align={align}
            verticalAlign="top"
            wrap="word"
            perfectDrawEnabled={false}
          />
        </Group>
      )}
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
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  return (
    <Group>
      <Line
        points={[sx, sy, sx + sw, sy, sx + sw, sy + sh, sx, sy + sh, sx, sy]}
        stroke={SELECTION_COLOR}
        strokeWidth={1.5}
        dash={[5, 4]}
        listening={false}
        perfectDrawEnabled={false}
      />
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
