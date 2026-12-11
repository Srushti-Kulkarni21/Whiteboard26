/**
 * QuickConnect overlay.
 *
 * Shows four "+" handles on the hovered/selected shape.
 * Handles are DOM elements (not Konva) for instant mouse-event response.
 *
 * Layout: positioned absolutely inside the canvas container div,
 * coordinates derived from the shape's world-space bounding box
 * via worldToScreen.
 */

import { useState } from 'react'
import { worldToScreen } from '../lib/transform'
import { useQuickConnect } from './useQuickConnect'
import type { AnchorSide, FlowShape, Viewport } from '../lib/types'

interface QuickConnectProps {
  /** The shape to show handles for — must be a FlowShape. */
  shape: FlowShape
  viewport: Viewport
  containerRef: React.RefObject<HTMLDivElement>
}

const HANDLE_SIZE = 20
const HANDLE_OFFSET = 10  // pixels from the shape edge (screen space)

const SIDES: AnchorSide[] = ['top', 'right', 'bottom', 'left']

export function QuickConnect({ shape, viewport, containerRef }: QuickConnectProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [dragPt, setDragPt] = useState<{ x: number; y: number } | null>(null)
  const [hoverSide, setHoverSide] = useState<AnchorSide | null>(null)

  const { onHandleClick, onHandleDragStart, onHandleDragMove, onHandleDragEnd } = useQuickConnect()

  const { x: sx, y: sy } = worldToScreen(shape.x, shape.y, viewport)
  const sw = shape.width  * viewport.zoom
  const sh = shape.height * viewport.zoom

  function handlePosition(side: AnchorSide): { left: number; top: number } {
    const half = HANDLE_SIZE / 2
    switch (side) {
      case 'top':    return { left: sx + sw / 2 - half, top: sy - half - HANDLE_OFFSET }
      case 'right':  return { left: sx + sw - half + HANDLE_OFFSET, top: sy + sh / 2 - half }
      case 'bottom': return { left: sx + sw / 2 - half, top: sy + sh - half + HANDLE_OFFSET }
      case 'left':   return { left: sx - half - HANDLE_OFFSET, top: sy + sh / 2 - half }
      default:       return { left: 0, top: 0 }
    }
  }

  function handleFromEndpoint(side: AnchorSide): { x: number; y: number } {
    const half = HANDLE_SIZE / 2
    const pos = handlePosition(side)
    return { x: pos.left + half, y: pos.top + half }
  }

  return (
    <>
      {SIDES.map((side) => {
        const pos = handlePosition(side)
        const isHovered = hoverSide === side
        return (
          <div
            key={side}
            onMouseEnter={() => setHoverSide(side)}
            onMouseLeave={() => setHoverSide(null)}
            onClick={(e) => {
              e.stopPropagation()
              onHandleClick(shape.id, side, e.clientX, e.clientY)
            }}
            onPointerDown={(e) => {
              onHandleDragStart(e, shape.id, side)
            }}
            onPointerMove={(e) => {
              if (!containerRef.current) return
              onHandleDragMove(e, containerRef.current.getBoundingClientRect(), (s) => {
                setIsDragging(s.isDragging)
                setDragPt(s.dragToScreen)
              })
            }}
            onPointerUp={(e) => {
              if (!containerRef.current) return
              onHandleDragEnd(e, containerRef.current.getBoundingClientRect(), (s) => {
                setIsDragging(s.isDragging)
                setDragPt(null)
              })
            }}
            style={{
              position: 'absolute',
              left: pos.left,
              top:  pos.top,
              width:  HANDLE_SIZE,
              height: HANDLE_SIZE,
              borderRadius: '50%',
              background: isHovered ? '#3b82f6' : 'white',
              border: '2px solid #3b82f6',
              color: isHovered ? 'white' : '#3b82f6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
              fontWeight: 'bold',
              lineHeight: 1,
              cursor: 'pointer',
              zIndex: 30,
              userSelect: 'none',
              transition: 'background 0.1s, color 0.1s',
              boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
            }}
          >
            +
          </div>
        )
      })}

      {/* Live connector preview line during drag */}
      {isDragging && dragPt && (() => {
        const side = hoverSide ?? 'right'
        const from = handleFromEndpoint(side)
        const len = Math.hypot(dragPt.x - from.x, dragPt.y - from.y)
        const angle = Math.atan2(dragPt.y - from.y, dragPt.x - from.x) * 180 / Math.PI
        return (
          <div
            style={{
              position: 'absolute',
              left: from.x,
              top:  from.y,
              width: len,
              height: 2,
              background: '#3b82f6',
              transformOrigin: '0 50%',
              transform: `rotate(${angle}deg)`,
              pointerEvents: 'none',
              zIndex: 25,
            }}
          />
        )
      })()}
    </>
  )
}
