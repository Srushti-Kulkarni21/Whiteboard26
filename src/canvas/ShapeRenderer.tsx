/**
 * ShapeRenderer — pure render function for a single shape.
 *
 * Returns a Konva Group (or null) for any FlowShape type.
 * No store reads — all data is passed as props.
 * Used by StaticLayer, ActiveLayer, and ShapeLayer (legacy).
 */

import { Rect, Ellipse, Text, Group, Line, Path } from 'react-konva'
import { worldToScreen } from '../lib/transform'
import {
  autoTextColor, shapePadding, ellipseTextWidth, resolveAlign,
  DEFAULT_SHAPE_FONT_SIZE, DEFAULT_TEXT_FONT_SIZE, DEFAULT_STICKY_FONT_SIZE,
} from '../lib/textHelpers'
import type {
  Shape, Viewport,
  RectShape, RoundedRectShape, EllipseShape, DiamondShape,
  ParallelogramShape, CylinderShape, DocumentShape, PillShape,
  TextShape, StickyShape, TextAlign,
} from '../lib/types'

const SEL_COLOR      = '#3b82f6'
const DEFAULT_STROKE = '#1a1a2e'

type NonConnector = Exclude<Shape, { type: 'connector' }>

// ---------------------------------------------------------------------------
// Entry point — dispatch by type
// ---------------------------------------------------------------------------

export function renderShape(
  shape: NonConnector,
  viewport: Viewport,
  isSelected: boolean,
  hideText: boolean,
) {
  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom
  const base = { shape, sx, sy, sw, sh, viewport, isSelected, hideText }

  switch (shape.type) {
    case 'rect':          return <RectNode          {...base} shape={shape as RectShape} />
    case 'rounded-rect':  return <RoundedRectNode   {...base} shape={shape as RoundedRectShape} />
    case 'ellipse':       return <EllipseNode       {...base} shape={shape as EllipseShape} />
    case 'diamond':       return <DiamondNode       {...base} shape={shape as DiamondShape} />
    case 'parallelogram': return <ParallelogramNode {...base} shape={shape as ParallelogramShape} />
    case 'cylinder':      return <CylinderNode      {...base} shape={shape as CylinderShape} />
    case 'document':      return <DocumentNode      {...base} shape={shape as DocumentShape} />
    case 'pill':          return <PillNode          {...base} shape={shape as PillShape} />
    case 'text':          return <TextNode          {...base} shape={shape as TextShape} />
    case 'sticky':        return <StickyNode        {...base} shape={shape as StickyShape} />
    default:              return null
  }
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
        text={text} fontSize={fontSize} fill={fill}
        align={align} verticalAlign={verticalAlign}
        wrap="word" perfectDrawEnabled={false}
      />
    </Group>
  )
}

// ---------------------------------------------------------------------------
// Flowchart shape nodes (identical to ShapeLayer, extracted here)
// ---------------------------------------------------------------------------

interface FlowNodeProps {
  shape: { fill: string; stroke: string; text?: string; fontSize?: number; align?: TextAlign }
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
    <ShapeText sx={sx} sy={sy} sw={sw} sh={sh}
      padH={padH * viewport.zoom} padV={padV * viewport.zoom}
      text={shape.text} fontSize={fontSize} fill={fill} align={align} />
  )
}

function stroke(props: FlowNodeProps) {
  return props.isSelected ? SEL_COLOR : (props.shape.stroke || DEFAULT_STROKE)
}
function strokeW(props: FlowNodeProps) { return props.isSelected ? 2 : 1.5 }

function RectNode(p: FlowNodeProps & { shape: RectShape }) {
  const { sx, sy, sw, sh } = p
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh} fill={p.shape.fill}
      stroke={stroke(p)} strokeWidth={strokeW(p)}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {flowText(p)}
  </Group>
}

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

function EllipseNode(p: FlowNodeProps & { shape: EllipseShape }) {
  const { sx, sy, sw, sh, viewport } = p
  const textW = ellipseTextWidth(p.shape.width) * viewport.zoom
  const vPad  = shapePadding('ellipse') * 1.5 * viewport.zoom
  return <Group>
    <Ellipse x={sx + sw / 2} y={sy + sh / 2} radiusX={sw / 2} radiusY={sh / 2}
      fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {!p.hideText && 'text' in p.shape && p.shape.text !== undefined && (
      <ShapeText sx={sx} sy={sy} sw={sw} sh={sh}
        padH={(sw - textW) / 2} padV={vPad}
        text={p.shape.text ?? ''} fill={autoTextColor(p.shape.fill)}
        fontSize={(p.shape.fontSize ?? DEFAULT_SHAPE_FONT_SIZE) * viewport.zoom}
        align={resolveAlign(p.shape as Parameters<typeof resolveAlign>[0])} />
    )}
  </Group>
}

function DiamondNode(p: FlowNodeProps & { shape: DiamondShape }) {
  const { sx, sy, sw, sh } = p
  const cx = sx + sw / 2; const cy = sy + sh / 2
  return <Group>
    <Path data={`M ${cx} ${sy} L ${sx+sw} ${cy} L ${cx} ${sy+sh} L ${sx} ${cy} Z`}
      fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)} perfectDrawEnabled={false} />
    {flowText(p, 20, 12)}
  </Group>
}

function ParallelogramNode(p: FlowNodeProps & { shape: ParallelogramShape }) {
  const { sx, sy, sw, sh, viewport } = p
  const offset = sh * 0.25
  const d = `M ${sx+offset} ${sy} L ${sx+sw} ${sy} L ${sx+sw-offset} ${sy+sh} L ${sx} ${sy+sh} Z`
  return <Group>
    <Path data={d} fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)} perfectDrawEnabled={false} />
    {flowText(p, 20 + offset / viewport.zoom, 8)}
  </Group>
}

function CylinderNode(p: FlowNodeProps & { shape: CylinderShape }) {
  const { sx, sy, sw, sh } = p
  const ry = Math.min(sh * 0.18, 20)
  const f = p.shape.fill; const str = stroke(p); const sw_ = strokeW(p)
  return <Group>
    <Rect x={sx} y={sy+ry} width={sw} height={sh-ry*2} fill={f} stroke="transparent" perfectDrawEnabled={false} />
    <Line points={[sx, sy+ry, sx, sy+sh-ry]} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    <Line points={[sx+sw, sy+ry, sx+sw, sy+sh-ry]} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    <Ellipse x={sx+sw/2} y={sy+sh-ry} radiusX={sw/2} radiusY={ry} fill={f} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    <Ellipse x={sx+sw/2} y={sy+ry} radiusX={sw/2} radiusY={ry} fill={f} stroke={str} strokeWidth={sw_} perfectDrawEnabled={false} />
    {flowText(p, 10, 10 + ry)}
  </Group>
}

function DocumentNode(p: FlowNodeProps & { shape: DocumentShape }) {
  const { sx, sy, sw, sh } = p
  const wave = sh * 0.12
  const d = `M ${sx} ${sy} L ${sx+sw} ${sy} L ${sx+sw} ${sy+sh-wave}
    Q ${sx+sw*0.75} ${sy+sh+wave*0.5} ${sx+sw*0.5} ${sy+sh-wave}
    Q ${sx+sw*0.25} ${sy+sh-wave*2.5} ${sx} ${sy+sh-wave} Z`
  return <Group>
    <Path data={d} fill={p.shape.fill} stroke={stroke(p)} strokeWidth={strokeW(p)} perfectDrawEnabled={false} />
    {flowText(p, 10, 8)}
  </Group>
}

function PillNode(p: FlowNodeProps & { shape: PillShape }) {
  const { sx, sy, sw, sh } = p
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh} fill={p.shape.fill}
      stroke={stroke(p)} strokeWidth={strokeW(p)} cornerRadius={sh/2}
      shadowEnabled={false} perfectDrawEnabled={false} />
    {flowText(p, sh * 0.3, 8)}
  </Group>
}

function TextNode(p: { shape: TextShape; sx: number; sy: number; sw: number; sh: number; viewport: Viewport; hideText: boolean; isSelected: boolean }) {
  const { shape, sx, sy, sw, sh, viewport, hideText } = p
  const fontSize = (shape.fontSize ?? DEFAULT_TEXT_FONT_SIZE) * viewport.zoom
  return <Group>
    {!hideText && (
      <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
        <Text x={sx} y={sy} width={sw} height={sh}
          text={shape.text} fontSize={fontSize} fill={shape.fill}
          align={resolveAlign(shape)} verticalAlign="top"
          wrap="word" perfectDrawEnabled={false} />
      </Group>
    )}
  </Group>
}

function StickyNode(p: { shape: StickyShape; sx: number; sy: number; sw: number; sh: number; viewport: Viewport; isSelected: boolean; hideText: boolean }) {
  const { shape, sx, sy, sw, sh, viewport, isSelected, hideText } = p
  const pad = shapePadding('sticky') * viewport.zoom
  const fontSize = (shape.fontSize ?? DEFAULT_STICKY_FONT_SIZE) * viewport.zoom
  return <Group>
    <Rect x={sx} y={sy} width={sw} height={sh}
      fill={shape.fill} stroke={isSelected ? SEL_COLOR : '#d4b96a'}
      strokeWidth={isSelected ? 2 : 1} cornerRadius={4}
      shadowColor="rgba(0,0,0,0.12)" shadowBlur={8} shadowOffsetY={3} shadowEnabled
      perfectDrawEnabled={false} />
    {!hideText && (
      <Group clipX={sx} clipY={sy} clipWidth={sw} clipHeight={sh}>
        <Text x={sx+pad} y={sy+pad} width={sw-pad*2} height={sh-pad*2}
          text={shape.text} fontSize={fontSize} fill={autoTextColor(shape.fill)}
          align={resolveAlign(shape)} verticalAlign="top"
          wrap="word" perfectDrawEnabled={false} />
      </Group>
    )}
  </Group>
}
