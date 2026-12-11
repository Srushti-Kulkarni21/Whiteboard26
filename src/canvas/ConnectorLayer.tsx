/**
 * Renders all connectors, their arrowheads, labels, and anchor highlights.
 *
 * Lives on its own Konva Layer on top of ShapeLayer so connectors are always
 * drawn above shapes. Anchor highlights (shown when connector tool is active
 * or an endpoint is being dragged) are rendered here too.
 */

import { Layer, Line, Circle, Arrow, Group, Rect, Text } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { routeConnector, getAnchors } from '../lib/connectorGeometry'
import { worldToScreen } from '../lib/transform'
import type {
  ConnectorShape, Viewport, Shape, AnchorSide,
  ArrowheadStyle,
} from '../lib/types'

interface ConnectorLayerProps {
  viewport: Viewport
  /** Shape id whose anchors to highlight (connector tool hover). */
  highlightShapeId?: string | null
  /** Whether the connector tool is active (shows all anchor dots). */
  showAllAnchors?: boolean
}

const SEL_COLOR    = '#3b82f6'
const ANCHOR_COLOR = '#3b82f6'
const ANCHOR_R     = 5

export function ConnectorLayer({ viewport, highlightShapeId, showAllAnchors }: ConnectorLayerProps) {
  const shapeIds  = useCanvasStore((s) => s.shapeIds)
  const shapeMap  = useCanvasStore((s) => s.shapeMap)
  const selection = useCanvasStore((s) => s.selection)
  const isEditing = useCanvasStore((s) => s.isEditing)

  const connectors = shapeIds
    .map((id) => shapeMap[id])
    .filter((s): s is ConnectorShape => !!s && s.type === 'connector')

  return (
    <Layer>
      {/* Anchor highlights */}
      {showAllAnchors && Object.values(shapeMap)
        .filter((s): s is Exclude<Shape, ConnectorShape> => s.type !== 'connector')
        .map((shape) => {
          const bbox = { x: shape.x, y: shape.y, w: shape.width, h: shape.height }
          const isHighlighted = shape.id === highlightShapeId
          return getAnchors(bbox).map(({ side, pt }) => {
            const { x: sx, y: sy } = worldToScreen(pt.x, pt.y, viewport)
            return (
              <Circle
                key={`${shape.id}-${side}`}
                x={sx} y={sy}
                radius={ANCHOR_R * (isHighlighted ? 1.5 : 1)}
                fill={isHighlighted ? ANCHOR_COLOR : '#94a3b8'}
                stroke="white"
                strokeWidth={1.5}
                opacity={isHighlighted ? 1 : 0.6}
                listening={false}
                perfectDrawEnabled={false}
              />
            )
          })
        })}

      {/* Connectors */}
      {connectors.map((c) => {
        const isSelected = selection.id === c.id
        const hideLabel  = isEditing && selection.id === c.id
        return (
          <ConnectorNode
            key={c.id}
            connector={c}
            shapeMap={shapeMap}
            viewport={viewport}
            isSelected={isSelected}
            hideLabel={hideLabel}
          />
        )
      })}
    </Layer>
  )
}

// ---------------------------------------------------------------------------
// Individual connector
// ---------------------------------------------------------------------------

interface ConnectorNodeProps {
  connector: ConnectorShape
  shapeMap: Record<string, Shape>
  viewport: Viewport
  isSelected: boolean
  hideLabel: boolean
}

function ConnectorNode({ connector, shapeMap, viewport, isSelected, hideLabel }: ConnectorNodeProps) {
  const { points, mid } = routeConnector(connector, shapeMap)

  // Convert world points to screen
  const screenPts = []
  for (let i = 0; i < points.length; i += 2) {
    const { x, y } = worldToScreen(points[i]!, points[i + 1]!, viewport)
    screenPts.push(x, y)
  }

  const zoom      = viewport.zoom
  const color     = isSelected ? SEL_COLOR : connector.strokeColor
  const lineWidth = connector.strokeWidth * zoom
  const dash      = connector.lineStyle === 'dashed' ? [8 * zoom, 5 * zoom] : undefined

  const hasArrowStart = connector.arrowStart !== 'none'
  const hasArrowEnd   = connector.arrowEnd   !== 'none'

  // Midpoint in screen space for label
  const { x: midSx, y: midSy } = worldToScreen(mid.x, mid.y, viewport)

  const label     = connector.label ?? ''
  const labelSize = (connector.labelFontSize ?? 12) * zoom

  return (
    <Group>
      {/* Line */}
      <Line
        points={screenPts}
        stroke={color}
        strokeWidth={lineWidth}
        dash={dash}
        lineCap="round"
        lineJoin="round"
        listening={false}
        perfectDrawEnabled={false}
      />

      {/* Arrowheads */}
      {hasArrowStart && (
        <Arrowhead
          pts={screenPts}
          end="start"
          style={connector.arrowStart}
          color={color}
          size={lineWidth * 4}
        />
      )}
      {hasArrowEnd && (
        <Arrowhead
          pts={screenPts}
          end="end"
          style={connector.arrowEnd}
          color={color}
          size={lineWidth * 4}
        />
      )}

      {/* Label */}
      {!hideLabel && label && (
        <Group>
          {/* Background pill */}
          <Rect
            x={midSx - labelSize * label.length * 0.3 - 4}
            y={midSy - labelSize * 0.75}
            width={labelSize * label.length * 0.6 + 8}
            height={labelSize * 1.5}
            fill="white"
            cornerRadius={3}
            listening={false}
          />
          <Text
            x={midSx - labelSize * label.length * 0.3 - 4}
            y={midSy - labelSize * 0.75}
            width={labelSize * label.length * 0.6 + 8}
            height={labelSize * 1.5}
            text={label}
            fontSize={labelSize}
            fill="#1a1a2e"
            align="center"
            verticalAlign="middle"
            listening={false}
            perfectDrawEnabled={false}
          />
        </Group>
      )}

      {/* Selection endpoints */}
      {isSelected && screenPts.length >= 4 && (
        <>
          <Circle
            x={screenPts[0]!} y={screenPts[1]!}
            radius={5} fill="white" stroke={SEL_COLOR} strokeWidth={2}
            listening={false}
          />
          <Circle
            x={screenPts[screenPts.length - 2]!} y={screenPts[screenPts.length - 1]!}
            radius={5} fill="white" stroke={SEL_COLOR} strokeWidth={2}
            listening={false}
          />
        </>
      )}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Arrowhead renderer
// ---------------------------------------------------------------------------

interface ArrowheadProps {
  pts: number[]
  end: 'start' | 'end'
  style: ArrowheadStyle
  color: string
  size: number
}

function Arrowhead({ pts, end, style, color, size }: ArrowheadProps) {
  let tipX: number, tipY: number, tailX: number, tailY: number

  if (end === 'end') {
    tipX  = pts[pts.length - 2]!
    tipY  = pts[pts.length - 1]!
    tailX = pts[pts.length - 4]!
    tailY = pts[pts.length - 3]!
  } else {
    tipX  = pts[0]!
    tipY  = pts[1]!
    tailX = pts[2]!
    tailY = pts[3]!
  }

  const angle = Math.atan2(tipY - tailY, tipX - tailX)

  if (style === 'dot') {
    return <Circle x={tipX} y={tipY} radius={size / 2.5} fill={color} listening={false} />
  }

  if (style === 'diamond') {
    const d = size
    const cos = Math.cos(angle); const sin = Math.sin(angle)
    // Four points of the diamond along the connector axis
    const pts_ = [
      tipX - cos * d, tipY - sin * d,       // back
      tipX - cos * d / 2 + sin * d / 3, tipY - sin * d / 2 - cos * d / 3,  // right
      tipX - cos * d * 1.5, tipY - sin * d * 1.5,                           // far back
      tipX - cos * d / 2 - sin * d / 3, tipY - sin * d / 2 + cos * d / 3,  // left
    ]
    return (
      <Line
        points={[tipX, tipY, ...pts_]}
        closed
        fill={color}
        stroke={color}
        strokeWidth={1}
        listening={false}
        perfectDrawEnabled={false}
      />
    )
  }

  // 'arrow' or 'filled-arrow'
  const filled = style === 'filled-arrow'
  return (
    <Arrow
      points={[tailX, tailY, tipX, tipY]}
      fill={filled ? color : 'transparent'}
      stroke={color}
      strokeWidth={1}
      pointerLength={size}
      pointerWidth={size * 0.7}
      listening={false}
      perfectDrawEnabled={false}
    />
  )
}

// Re-export for use in interaction hook
export type { AnchorSide }
