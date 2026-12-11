/**
 * Root canvas component.
 *
 * Layer order (bottom → top):
 *   1. Grid           — dot-grid background
 *   2. ShapeLayer     — flowchart shapes
 *   3. ConnectorLayer — connectors, arrowheads, anchor highlights
 *
 * DOM overlays (above Konva, below toolbar):
 *   • SmartGuides     — alignment guide lines
 *   • QuickConnect    — "+" handles on hovered/selected shape
 *   • TextEditor      — inline textarea
 *   • ShapePicker     — command palette on empty double-click
 */

import { useEffect, useRef, useState } from 'react'
import { Stage } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { useCanvasInteraction } from './useCanvasInteraction'
import { useConnectorInteraction } from './useConnectorInteraction'
import { hitTestHandle, handleCursor, hitTestShape, worldToScreen, screenToWorld } from '../lib/transform'
import { hitTestConnector, routeConnector } from '../lib/connectorGeometry'
import { Grid } from './Grid'
import { StaticLayer } from './StaticLayer'
import { ActiveLayer } from './ActiveLayer'
import { ConnectorLayer } from './ConnectorLayer'
import { TextEditor } from './TextEditor'
import { QuickConnect } from './QuickConnect'
import { ShapePicker } from './ShapePicker'
import { MindMapLayer } from './MindMapLayer'
import { MindMapCollapseOverlay } from './MindMapCollapseOverlay'
import { useMindMapInteraction } from './useMindMapInteraction'
import { useMindMapStore } from '../store/mindMapStore'
import { PerfOverlay } from './PerfOverlay'
import type { ConnectorShape, FlowShape } from '../lib/types'
import type { Guide } from '../lib/smartGuides'
import type { ShapePickerState } from './ShapePicker'

const GUIDE_COLOR = '#3b82f6'

export function CanvasStage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  const [hoverShapeId,  setHoverShapeId]  = useState<string | null>(null)
  const [guides,        setGuides]        = useState<Guide[]>([])
  const [gridSnap,      _setGridSnap]     = useState(false)
  const [shapePicker,   setShapePicker]   = useState<ShapePickerState>({ open: false, screenX: 0, screenY: 0 })

  const viewport    = useCanvasStore((s) => s.viewport)
  const activeTool  = useCanvasStore((s) => s.activeTool)
  const selection   = useCanvasStore((s) => s.selection)
  const shapeMap    = useCanvasStore((s) => s.shapeMap)

  const {
    onKeyDown, onKeyUp, onWheel,
    onPointerDown, onPointerMove, onPointerUp,
    onDoubleClick,
    activeShapeId,
  } = useCanvasInteraction(setGuides, setShapePicker, gridSnap)

  const {
    onConnectorPointerDown,
    onConnectorPointerMove,
    onConnectorPointerUp,
  } = useConnectorInteraction()

  const { onMindMapKeyDown } = useMindMapInteraction()
  const mindMapActive = useMindMapStore((s) => s.active)
  const isConnectorTool = activeTool === 'connector'

  // Track container size
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const obs = new ResizeObserver((entries) => {
      const e = entries[0]
      if (e) setSize({ width: e.contentRect.width, height: e.contentRect.height })
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  // -------------------------------------------------------------------------
  // Dynamic cursor
  // -------------------------------------------------------------------------
  const [cursor, setCursor] = useState('default')

  function computeCursor(e: React.MouseEvent<HTMLDivElement>): string {
    if (isConnectorTool) return 'crosshair'
    const { viewport: vp, activeTool: tool, selection: sel, shapeMap: sm, shapeIds } =
      useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const world = screenToWorld(sx, sy, vp)

    if (tool !== 'select') return 'crosshair'

    if (sel.id) {
      const shape = sm[sel.id]
      if (shape && shape.type !== 'connector') {
        const h = hitTestHandle(shape, sx, sy, vp)
        if (h) return handleCursor(h)
        if (hitTestShape(shape, sx, sy, vp)) return 'move'
      }
      if (shape?.type === 'connector') {
        const { points } = routeConnector(shape as ConnectorShape, sm)
        const ep = (i: number) => worldToScreen(points[i]!, points[i + 1]!, vp)
        const p0 = ep(0)
        const pN = ep(points.length - 2)
        if (Math.hypot(sx - p0.x, sy - p0.y) < 12 || Math.hypot(sx - pN.x, sy - pN.y) < 12)
          return 'grab'
        return 'move'
      }
    }

    for (let i = shapeIds.length - 1; i >= 0; i--) {
      const s = sm[shapeIds[i]!]
      if (s?.type === 'connector' && hitTestConnector(s as ConnectorShape, sm, world))
        return 'pointer'
    }
    return 'default'
  }

  // -------------------------------------------------------------------------
  // QuickConnect visibility: show on selected FlowShape in select mode
  // -------------------------------------------------------------------------
  const quickConnectShape: FlowShape | null = (() => {
    if (activeTool !== 'select' || !selection.id) return null
    const s = shapeMap[selection.id]
    if (!s || s.type === 'connector') return null
    return s as FlowShape
  })()

  // -------------------------------------------------------------------------
  // Smart guide lines (DOM overlay)
  // -------------------------------------------------------------------------
  function GuideLines() {
    if (guides.length === 0) return null
    return (
      <>
        {guides.map((g, i) => {
          if (g.axis === 'x') {
            const sx = worldToScreen(g.value, 0, viewport).x
            return (
              <div key={i} style={{
                position: 'absolute', left: sx, top: 0, width: 1, height: '100%',
                background: GUIDE_COLOR, opacity: 0.7, pointerEvents: 'none', zIndex: 15,
              }} />
            )
          } else {
            const sy = worldToScreen(0, g.value, viewport).y
            return (
              <div key={i} style={{
                position: 'absolute', top: sy, left: 0, height: 1, width: '100%',
                background: GUIDE_COLOR, opacity: 0.7, pointerEvents: 'none', zIndex: 15,
              }} />
            )
          }
        })}
      </>
    )
  }

  const toolLabel: Record<string, string> = {
    rect: 'Draw rectangle', 'rounded-rect': 'Draw rounded rectangle',
    ellipse: 'Draw ellipse', diamond: 'Draw diamond',
    parallelogram: 'Draw parallelogram', cylinder: 'Draw cylinder',
    document: 'Draw document', pill: 'Draw pill',
    text: 'Click to place text', sticky: 'Click to place sticky note',
    connector: 'Drag to connect shapes',
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      style={{
        width: '100%', height: '100%', position: 'relative',
        outline: 'none', background: '#f8fafc',
        cursor, userSelect: 'none', WebkitUserSelect: 'none',
      }}
      onKeyDown={(e) => { if (mindMapActive) { onMindMapKeyDown(e); if (e.defaultPrevented) return } onKeyDown(e) }}
      onKeyUp={onKeyUp}
      onWheel={onWheel}
      onPointerDown={isConnectorTool ? onConnectorPointerDown : onPointerDown}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const sx = e.clientX - rect.left
        const sy = e.clientY - rect.top
        if (isConnectorTool) {
          onConnectorPointerMove(sx, sy, setHoverShapeId)
        } else {
          onPointerMove(e)
          setHoverShapeId(null)
        }
        setCursor(computeCursor(e))
      }}
      onPointerUp={isConnectorTool ? onConnectorPointerUp : onPointerUp}
      onDoubleClick={onDoubleClick}
    >
      <Stage width={size.width} height={size.height} listening={false}>
        <Grid width={size.width} height={size.height} viewport={viewport} />
        <StaticLayer
          viewport={viewport}
          screenWidth={size.width}
          screenHeight={size.height}
          activeShapeId={activeShapeId}
        />
        <ActiveLayer viewport={viewport} activeShapeId={activeShapeId} />
        <ConnectorLayer
          viewport={viewport}
          highlightShapeId={hoverShapeId}
          showAllAnchors={isConnectorTool}
        />
        <MindMapLayer viewport={viewport} />
      </Stage>

      {/* Smart alignment guide lines */}
      <GuideLines />

      {/* Mind map collapse toggles */}
      <MindMapCollapseOverlay viewport={viewport} />

      {/* Quick-connect "+" handles on selected shape */}
      {quickConnectShape && (
        <QuickConnect
          shape={quickConnectShape}
          viewport={viewport}
          containerRef={containerRef as React.RefObject<HTMLDivElement>}
        />
      )}

      {/* Inline text editor */}
      <TextEditor viewport={viewport} />

      {/* Shape picker palette */}
      <ShapePicker
        state={shapePicker}
        viewport={viewport}
        onClose={() => setShapePicker({ open: false, screenX: 0, screenY: 0 })}
      />

      {/* Tool hint */}
      {activeTool !== 'select' && toolLabel[activeTool] && (
        <div style={{
          position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(0,0,0,0.6)', color: 'white', fontSize: 12,
          padding: '4px 10px', borderRadius: 999,
          pointerEvents: 'none', userSelect: 'none',
        }}>
          {toolLabel[activeTool]}
        </div>
      )}

      {/* Dev performance overlay */}
      <PerfOverlay screenWidth={size.width} screenHeight={size.height} />
    </div>
  )
}
