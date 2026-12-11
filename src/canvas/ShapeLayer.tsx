/**
 * Renders all non-connector shapes and their selection handles.
 * Connectors are rendered separately in ConnectorLayer.
 *
 * Shape types: rect, rounded-rect, ellipse, diamond, parallelogram,
 *              cylinder, document, pill, text, sticky.
 */

import { Layer, Rect, Ellipse, Text, Group, Line, Path } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { getHandles, worldToScreen } from '../lib/transform'
import {
  autoTextColor, shapePadding, ellipseTextWidth, resolveAlign,
  DEFAULT_SHAPE_FONT_SIZE, DEFAULT_TEXT_FONT_SIZE, DEFAULT_STICKY_FONT_SIZE,
} from '../lib/textHelpers'
import type {
  Shape, Viewport,
  RectShape, RoundedRectShape, EllipseShape, DiamondShape,
  ParallelogramShape, CylinderShape, DocumentShape, PillShape,
  TextShape, StickyShape,
} from '../lib/types'

interface ShapeLayerProps { viewport: Viewport }

const HANDLE_SIZE    = 8
const SEL_COLOR      = '#3b82f6'
const DEFAULT_STROKE = '#1a1a2e'

// ---------------------------------------------------------------------------
// Layer
// ---------------------------------------------------------------------------

export function ShapeLayer({ viewport }: ShapeLayerProps) {
  const shapeIds  = useCanvasStore((s) => s.shapeIds)
  const shapeMap  = useCanvasStore((s) => s.shapeMap)
  const selection = useCanvasStore((s) => s.selection)
  const isEditing = useCanvasStore((s) => s.isEditing)

  return (
    <Layer>
      {shapeIds.map((id) => {
        const shape = shapeMap[id]
        if (!shape || shape.type === 'connector') return null
        return (
          <ShapeNode
            key={id}
            shape={shape as Exclude<Shape, { type: 'connector' }>}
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
// Dispatch per shape type
// ---------------------------------------------------------------------------

type NonConnector = Exclude<Shape, { type: 'connector' }>

interface NodeProps {
  shape: NonConnector
  viewport: Viewport
  isSelected: boolean
  hideText: boolean
}

function ShapeNode(props: NodeProps) {
  const { shape, viewport } = props
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom
  const base = { ...props, sx, sy, sw, sh }

  return (
    <Group>
      {shape.type === 'rect'          && <RectNode          {...base} shape={shape as RectShape} />}
      {shape.type === 'rounded-rect'  && <RoundedRectNode   {...base} shape={shape as RoundedRectShape} />}
      {shape.type === 'ellipse'       && <EllipseNode       {...base} shape={shape as EllipseShape} />}
      {shape.type === 'diamond'       && <DiamondNode       {...base} shape={shape as DiamondShape} />}
      {shape.type === 'parallelogram' && <ParallelogramNode {...base} shape={shape as ParallelogramShape} />}
      {shape.type === 'cylinder'      && <CylinderNode      {...base} shape={shape as CylinderShape} />}
      {shape.type === 'document'      && <DocumentNode      {...base} shape={shape as DocumentShape} />}
      {shape.type === 'pill'          && <PillNode          {...base} shape={shape as PillShape} />}
      {shape.type === 'text'          && <TextNode          {...base} shape={shape as TextShape} />}
      {shape.type === 'sticky'        && <StickyNode        {...base} shape={shape as StickyShape} />}
      {props.isSelected && <SelectionHandles shape={shape} viewport={viewport} />}
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Shared text helper
// ---------------------------------------------------------------------------

interface TextOverlayProps {
  sx: number; sy: number; sw: number; sh: number
  padH: number; padV: number
  text: string; fontSize: number; fill: string
  align: ReturnType<typeof resolveAlign>
  verticalAlign?: string
}

function ShapeText({ sx, sy, sw, sh, padH, padV, text, fontSize, fill, align, verticalAlign = 'middle' }: TextOverlayProps) {
  return (
    <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
      <Text
        x={sx + padH} y={sy + padV}
        width={sw - padH * 2} height={sh - padV * 2}
        text={text}
        fontSize={fontSize}
        fill={fill}
        align={align}
        verticalAlign={verticalAlign}
        wrap="word"
        perfectDrawEnabled={false}
      />
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Flowchart shape nodes
// ---------------------------------------------------------------------------

interface FlowNodeProps {
  shape: { fill: string; stroke: string; text?: string; fontSize?: number; align?: import('../lib/types').TextAlign }
  sx: number; sy: number; sw: number; sh: number
  viewport: Viewport; isSelected: boolean; hideText: boolean
}

function flowText(props: FlowNodeProps, padH = 10, padV = 10) {
  const { shape, sx, sy, sw, sh, viewport, hideText } = props
  if (hideText || !('text' in shape) || shape.text === undefined) return null
  const fontSize = (shape.fontSize ?? DEFAULT_SHAPE_FONT_SIZE) * viewport.zoom
  const fill     = autoTextColor(shape.fill)
  const align    = resolveAlign(shape as unknown as Parameters<typeof resolveAlign>[0])
  return (
    <ShapeText
      sx={sx} sy={sy} sw={sw} sh={sh}
      padH={padH * viewport.zoom} padV={padV * viewport.zoom}
      text={shape.text} fontSize={fontSize} fill={fill} align={align}
    />
  )
}

function stroke(props: FlowNodeProps) {
  return props.isSelected ? SEL_COLOR : (props.shape.stroke || DEFAULT_STROKE)
}
function strokeW(props: FlowNodeProps) { return props.isSelected ? 2 : 1.5 }

// --- Rect ---
function RectNode(p: FlowNodeProps & { shape: RectShape }) {
  const { sx, sy, sw, sh } = p
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh} fill={p.shape.fill}
      stroke={stroke(p)} strokeWidth={strokeW(p)} cornerRadius={0}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {flowText(p)}
  </Group>
}

// --- Rounded rect ---
function RoundedRectNode(p: FlowNodeProps & { shape: RoundedRectShape }) {
  const { sx, sy, sw, sh, viewport } = p
  const r = Math.min(sw, sh) * 0.15
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh} fill={p.shape.fill}
      stroke={stroke(p)} strokeWidth={strokeW(p)} cornerRadius={r}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {flowText(p, 10 + r / viewport.zoom, 8)}
  </Group>
}

// --- Ellipse ---
function EllipseNode(p: FlowNodeProps & { shape: EllipseShape }) {
  const { sx, sy, sw, sh, viewport } = p
  const textW = ellipseTextWidth(p.shape.width) * viewport.zoom
  const vPad  = shapePadding('ellipse') * 1.5 * viewport.zoom
  const tProps: TextOverlayProps = {
    sx, sy, sw, sh,
    padH: (sw - textW) / 2, padV: vPad,
    text: p.shape.text ?? '', fontSize: (p.shape.fontSize ?? DEFAULT_SHAPE_FONT_SIZE) * viewport.zoom,
    fill: autoTextColor(p.shape.fill),
    align: resolveAlign(p.shape as Parameters<typeof resolveAlign>[0]),
  }
  return <Group>
    <Ellipse x={sx + sw / 2} y={sy + sh / 2} radiusX={sw / 2} radiusY={sh / 2}
      fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {!p.hideText && 'text' in p.shape && p.shape.text !== undefined &&
      <ShapeText {...tProps} />}
  </Group>
}

// --- Diamond ---
function DiamondNode(p: FlowNodeProps & { shape: DiamondShape }) {
  const { sx, sy, sw, sh } = p
  const cx = sx + sw / 2; const cy = sy + sh / 2
  const pts = `${cx},${sy} ${sx + sw},${cy} ${cx},${sy + sh} ${sx},${cy}`
  return <Group>
    <Path
      data={`M ${cx} ${sy} L ${sx + sw} ${cy} L ${cx} ${sy + sh} L ${sx} ${cy} Z`}
      fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)}
      perfectDrawEnabled={false}
    />
    {/* suppress ts warning — pts is used for the visual only via Path above */}
    {void pts}
    {flowText(p, 20, 12)}
  </Group>
}

// --- Parallelogram ---
function ParallelogramNode(p: FlowNodeProps & { shape: ParallelogramShape }) {
  const { sx, sy, sw, sh, viewport } = p
  const offset = sh * 0.25  // slant
  const d = `M ${sx + offset} ${sy} L ${sx + sw} ${sy} L ${sx + sw - offset} ${sy + sh} L ${sx} ${sy + sh} Z`
  return <Group>
    <Path data={d} fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)} perfectDrawEnabled={false} />
    {flowText(p, 20 + offset / viewport.zoom, 8)}
  </Group>
}

// --- Cylinder ---
function CylinderNode(p: FlowNodeProps & { shape: CylinderShape }) {
  const { sx, sy, sw, sh } = p
  const ry = Math.min(sh * 0.18, 20)  // ellipse half-height at top/bottom
  const fill = p.shape.fill; const str = stroke(p); const sw_ = strokeW(p)
  return <Group>
    {/* Body */}
    <Rect x={sx} y={sy + ry} width={sw} height={sh - ry * 2} fill={fill}
      stroke="transparent" perfectDrawEnabled={false} />
    {/* Left + right sides */}
    <Line points={[sx, sy + ry, sx, sy + sh - ry]} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    <Line points={[sx + sw, sy + ry, sx + sw, sy + sh - ry]} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    {/* Bottom ellipse */}
    <Ellipse x={sx + sw / 2} y={sy + sh - ry} radiusX={sw / 2} radiusY={ry}
      fill={fill} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    {/* Top ellipse */}
    <Ellipse x={sx + sw / 2} y={sy + ry} radiusX={sw / 2} radiusY={ry}
      fill={fill} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    {flowText(p, 10, 10 + ry)}
  </Group>
}

// --- Document ---
function DocumentNode(p: FlowNodeProps & { shape: DocumentShape }) {
  const { sx, sy, sw, sh } = p
  const wave = sh * 0.12
  // Bottom of rect; wave is a simple arc via quadratic Bézier
  const d = `M ${sx} ${sy}
    L ${sx + sw} ${sy}
    L ${sx + sw} ${sy + sh - wave}
    Q ${sx + sw * 0.75} ${sy + sh + wave * 0.5} ${sx + sw * 0.5} ${sy + sh - wave}
    Q ${sx + sw * 0.25} ${sy + sh - wave * 2.5} ${sx} ${sy + sh - wave}
    Z`
  return <Group>
    <Path data={d} fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)} perfectDrawEnabled={false} />
    {flowText(p, 10, 8)}
  </Group>
}

// --- Pill (stadium) ---
function PillNode(p: FlowNodeProps & { shape: PillShape }) {
  const { sx, sy, sw, sh } = p
  const r = sh / 2
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh} fill={p.shape.fill}
      stroke={stroke(p)} strokeWidth={strokeW(p)} cornerRadius={r}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {flowText(p, r * 0.6, 8)}
  </Group>
}

// --- Standalone text ---
function TextNode(p: { shape: TextShape; sx: number; sy: number; sw: number; sh: number; viewport: Viewport; hideText: boolean }) {
  const { shape, sx, sy, sw, sh, viewport, hideText } = p
  const fontSize = (shape.fontSize ?? DEFAULT_TEXT_FONT_SIZE) * viewport.zoom
  const align    = resolveAlign(shape)
  return <Group>
    {!hideText && (
      <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
        <Text x={sx} y={sy} width={sw} height={sh}
          text={shape.text} fontSize={fontSize} fill={shape.fill}
          align={align} verticalAlign="top" wrap="word" perfectDrawEnabled={false} />
      </Group>
    )}
  </Group>
}

// --- Sticky note ---
function StickyNode(p: { shape: StickyShape; sx: number; sy: number; sw: number; sh: number; viewport: Viewport; isSelected: boolean; hideText: boolean }) {
  const { shape, sx, sy, sw, sh, viewport, isSelected, hideText } = p
  const pad      = shapePadding('sticky') * viewport.zoom
  const fontSize = (shape.fontSize ?? DEFAULT_STICKY_FONT_SIZE) * viewport.zoom
  const align    = resolveAlign(shape)
  const textColor = autoTextColor(shape.fill)
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh}
      fill={shape.fill} stroke={isSelected ? SEL_COLOR : '#d4b96a'}
      strokeWidth={isSelected ? 2 : 1} cornerRadius={4}
      shadowColor="rgba(0,0,0,0.12)" shadowBlur={8} shadowOffsetY={3} shadowEnabled
      perfectDrawEnabled={false} />
    {!hideText && (
      <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
        <Text x={sx + pad} y={sy + pad} width={sw - pad * 2} height={sh - pad * 2}
          text={shape.text} fontSize={fontSize} fill={textColor}
          align={align} verticalAlign="top" wrap="word" perfectDrawEnabled={false} />
      </Group>
    )}
  </Group>
}

// ---------------------------------------------------------------------------
// Selection handles
// ---------------------------------------------------------------------------

function SelectionHandles({ shape, viewport }: { shape: NonConnector; viewport: Viewport }) {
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
