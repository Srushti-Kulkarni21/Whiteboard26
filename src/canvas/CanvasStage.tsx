/**
 * Root canvas component.
 *
 * Owns the container div, the Konva Stage, and wires up all interaction
 * handlers from useCanvasInteraction. Child layers are kept separate:
 *   Grid      — dot-grid background (listening=false)
 *   ShapeLayer — all shapes + selection handles
 *   TextEditor — DOM overlay for inline text editing
 */

import { useEffect, useRef, useState } from 'react'
import { Stage } from 'react-konva'
import { useCanvasStore } from '../store/canvasStore'
import { useCanvasInteraction } from './useCanvasInteraction'
import { hitTestHandle, handleCursor, hitTestShape } from '../lib/transform'
import { Grid } from './Grid'
import { ShapeLayer } from './ShapeLayer'
import { TextEditor } from './TextEditor'

export function CanvasStage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })

  const viewport = useCanvasStore((s) => s.viewport)
  const activeTool = useCanvasStore((s) => s.activeTool)

  const {
    onKeyDown, onKeyUp, onWheel,
    onPointerDown, onPointerMove, onPointerUp,
    onDoubleClick,
  } = useCanvasInteraction()

  // -------------------------------------------------------------------------
  // Track container size
  // -------------------------------------------------------------------------
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) {
        const { width, height } = entry.contentRect
        setSize({ width, height })
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // -------------------------------------------------------------------------
  // Dynamic cursor
  // -------------------------------------------------------------------------
  function getCursor(e: React.MouseEvent<HTMLDivElement>): string {
    const { viewport: vp, activeTool: tool, selection: sel, shapeMap } =
      useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top

    if (tool !== 'select') return 'crosshair'

    if (sel.id) {
      const shape = shapeMap[sel.id]
      if (shape) {
        const h = hitTestHandle(shape, sx, sy, vp)
        if (h) return handleCursor(h)
        if (hitTestShape(shape, sx, sy, vp)) return 'move'
      }
    }
    return 'default'
  }

  const [cursor, setCursor] = useState('default')

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        outline: 'none',
        background: '#f8fafc',
        cursor,
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => {
        onPointerMove(e)
        setCursor(getCursor(e))
      }}
      onPointerUp={onPointerUp}
      onDoubleClick={onDoubleClick}
    >
      <Stage
        width={size.width}
        height={size.height}
        // Disable Konva's internal event handling — we manage all events on
        // the container div for unified pan/zoom/tool logic.
        listening={false}
      >
        <Grid width={size.width} height={size.height} viewport={viewport} />
        <ShapeLayer viewport={viewport} />
      </Stage>

      {/* Inline text editor — DOM overlay, positioned absolutely */}
      <TextEditor viewport={viewport} />

      {/* Show current tool name when not select */}
      {activeTool !== 'select' && (
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(0,0,0,0.6)',
            color: 'white',
            fontSize: 12,
            padding: '4px 10px',
            borderRadius: 999,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          {activeTool === 'rect' && 'Draw rectangle'}
          {activeTool === 'ellipse' && 'Draw ellipse'}
          {activeTool === 'text' && 'Click to place text'}
          {activeTool === 'sticky' && 'Click to place sticky note'}
        </div>
      )}
    </div>
  )
}
