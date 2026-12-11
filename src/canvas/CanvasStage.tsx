/**
 * Root canvas component.
 * Owns the container div, the Konva Stage, and all interaction handlers.
 *
 * Layer order (bottom → top):
 *   1. Grid         — dot-grid background
 *   2. ShapeLayer   — all non-connector shapes
 *   3. ConnectorLayer — connectors, arrowheads, anchor highlights
 *
 * TextEditor is a DOM overlay positioned above everything.
 */

import { useEffect, useRef, useState } from 'react'
import { Stage } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { useCanvasInteraction } from './useCanvasInteraction'
import { useConnectorInteraction } from './useConnectorInteraction'
import { hitTestHandle, handleCursor, hitTestShape, worldToScreen } from '../lib/transform'
import { hitTestConnector, routeConnector } from '../lib/connectorGeometry'
import { Grid } from './Grid'
import { ShapeLayer } from './ShapeLayer'
import { ConnectorLayer } from './ConnectorLayer'
import { TextEditor } from './TextEditor'
import type { ConnectorShape } from '../lib/types'

export function CanvasStage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  const [hoverShapeId, setHoverShapeId] = useState<string | null>(null)

  const viewport    = useCanvasStore((s) => s.viewport)
  const activeTool  = useCanvasStore((s) => s.activeTool)

  const {
    onKeyDown, onKeyUp, onWheel,
    onPointerDown, onPointerMove, onPointerUp,
    onDoubleClick,
  } = useCanvasInteraction()

  const {
    onConnectorPointerDown,
    onConnectorPointerMove,
    onConnectorPointerUp,
  } = useConnectorInteraction()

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

  // Dynamic cursor
  const [cursor, setCursor] = useState('default')

  function computeCursor(e: React.MouseEvent<HTMLDivElement>): string {
    if (isConnectorTool) return 'crosshair'
    const { viewport: vp, activeTool: tool, selection: sel, shapeMap } = useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top

    if (tool !== 'select') return 'crosshair'
    if (sel.id) {
      const shape = shapeMap[sel.id]
      if (shape && shape.type !== 'connector') {
        const h = hitTestHandle(shape, sx, sy, vp)
        if (h) return handleCursor(h)
        if (hitTestShape(shape, sx, sy, vp)) return 'move'
      }
      if (shape?.type === 'connector') {
        // Check endpoint drag handles (world-space points)
        const { points } = routeConnector(shape as ConnectorShape, shapeMap)
        const fromSx = worldToScreen(points[0]!, points[1]!, vp).x
        const fromSy = worldToScreen(points[0]!, points[1]!, vp).y
        const toSx   = worldToScreen(points[points.length - 2]!, points[points.length - 1]!, vp).x
        const toSy   = worldToScreen(points[points.length - 2]!, points[points.length - 1]!, vp).y
        const hit = 12
        if (Math.hypot(sx - fromSx, sy - fromSy) < hit || Math.hypot(sx - toSx, sy - toSy) < hit) {
          return 'grab'
        }
        return 'move'
      }
    }

    // Check if hovering over a connector
    const { shapeIds } = useCanvasStore.getState()
    const { viewport: vp2, shapeMap: sm } = useCanvasStore.getState()
    const rect2 = e.currentTarget.getBoundingClientRect()
    const sx2 = e.clientX - rect2.left
    const sy2 = e.clientY - rect2.top
    const world = { x: sx2 / vp2.zoom + vp2.x, y: sy2 / vp2.zoom + vp2.y }
    for (let i = shapeIds.length - 1; i >= 0; i--) {
      const s = sm[shapeIds[i]!]
      if (s?.type === 'connector' && hitTestConnector(s as ConnectorShape, sm, world)) {
        return 'pointer'
      }
    }

    return 'default'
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
      onKeyDown={onKeyDown}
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
        <ShapeLayer viewport={viewport} />
        <ConnectorLayer
          viewport={viewport}
          highlightShapeId={hoverShapeId}
          showAllAnchors={isConnectorTool}
        />
      </Stage>

      <TextEditor viewport={viewport} />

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
    </div>
  )
}
