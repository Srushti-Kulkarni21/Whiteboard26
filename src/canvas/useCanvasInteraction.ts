/**
 * All pointer/keyboard/wheel interaction logic for the canvas.
 *
 * Returns event handlers to attach to the stage container div.
 * Keeps CanvasStage.tsx free of event-handling logic.
 */

import { useCallback, useRef } from 'react'
import { useCanvasStore, makeRectPayload, makeEllipsePayload, makeTextPayload, makeStickyPayload } from '../store/canvasStore'
import { screenToWorld, zoomAroundPoint, hitTestShape, hitTestHandle, applyHandleResize } from '../lib/transform'
import type { HandleIndex } from '../lib/types'

const MIN_DRAG_SIZE = 4 // px — ignore accidental sub-pixel drags

export function useCanvasInteraction() {
  // -------------------------------------------------------------------------
  // Refs for drag state (not React state — avoids re-renders during drag)
  // -------------------------------------------------------------------------
  const drag = useRef<{
    type: 'pan' | 'create' | 'move' | 'resize'
    startScreenX: number
    startScreenY: number
    startWorldX: number
    startWorldY: number
    // pan
    startVpX?: number
    startVpY?: number
    // create
    shapeId?: string
    // move
    shapeOrigX?: number
    shapeOrigY?: number
    // resize
    handle?: HandleIndex
    origBounds?: { x: number; y: number; width: number; height: number }
  } | null>(null)

  const spaceDown = useRef(false)

  // -------------------------------------------------------------------------
  // Keyboard
  // -------------------------------------------------------------------------
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.code === 'Space' && e.target === e.currentTarget) {
        e.preventDefault()
        spaceDown.current = true
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingText(e)) {
        const { selection, deleteShape } = useCanvasStore.getState()
        if (selection.id) deleteShape(selection.id)
      }
    },
    [],
  )

  const onKeyUp = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.code === 'Space') spaceDown.current = false
  }, [])

  // -------------------------------------------------------------------------
  // Wheel — zoom + pan
  // -------------------------------------------------------------------------
  const onWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const { viewport, setViewport } = useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top

    if (e.ctrlKey || e.metaKey) {
      // Zoom (ctrl+scroll or pinch)
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      setViewport(zoomAroundPoint(viewport, factor, sx, sy))
    } else {
      // Pan (plain scroll or two-finger trackpad)
      const dx = e.deltaX / viewport.zoom
      const dy = e.deltaY / viewport.zoom
      setViewport({ x: viewport.x + dx, y: viewport.y + dy })
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer events
  // -------------------------------------------------------------------------
  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button === 2) return // ignore right-click
      e.currentTarget.setPointerCapture(e.pointerId)

      const { viewport, activeTool, selection, shapeIds, shapeMap, setSelection, bringToFront } =
        useCanvasStore.getState()
      const rect = e.currentTarget.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const world = screenToWorld(sx, sy, viewport)

      // ---- Middle mouse or Space+drag → pan --------------------------------
      if (e.button === 1 || spaceDown.current) {
        drag.current = {
          type: 'pan',
          startScreenX: sx,
          startScreenY: sy,
          startWorldX: world.x,
          startWorldY: world.y,
          startVpX: viewport.x,
          startVpY: viewport.y,
        }
        return
      }

      // ---- Select tool -----------------------------------------------------
      if (activeTool === 'select') {
        // Check resize handle on selected shape first
        if (selection.id) {
          const selectedShape = shapeMap[selection.id]
          if (selectedShape) {
            const h = hitTestHandle(selectedShape, sx, sy, viewport)
            if (h) {
              drag.current = {
                type: 'resize',
                startScreenX: sx,
                startScreenY: sy,
                startWorldX: world.x,
                startWorldY: world.y,
                handle: h,
                origBounds: {
                  x: selectedShape.x,
                  y: selectedShape.y,
                  width: selectedShape.width,
                  height: selectedShape.height,
                },
              }
              return
            }
          }
        }

        // Hit-test shapes back-to-front
        const hit = [...shapeIds].reverse().find((id) =>
          hitTestShape(shapeMap[id]!, sx, sy, viewport),
        )

        if (hit) {
          setSelection(hit)
          bringToFront(hit)
          const s = shapeMap[hit]!
          drag.current = {
            type: 'move',
            startScreenX: sx,
            startScreenY: sy,
            startWorldX: world.x,
            startWorldY: world.y,
            shapeId: hit,
            shapeOrigX: s.x,
            shapeOrigY: s.y,
          }
        } else {
          setSelection(null)
          drag.current = null
        }
        return
      }

      // ---- Draw tools — text / sticky: place on click ----------------------
      if (activeTool === 'text' || activeTool === 'sticky') {
        const payload =
          activeTool === 'text'
            ? makeTextPayload(world.x, world.y)
            : makeStickyPayload(world.x, world.y)
        const { addShape, setSelection, setActiveTool } = useCanvasStore.getState()
        const id = addShape(payload)
        setSelection(id)
        setActiveTool('select')
        return
      }

      // ---- Draw tools — rect / ellipse: begin drag -------------------------
      drag.current = {
        type: 'create',
        startScreenX: sx,
        startScreenY: sy,
        startWorldX: world.x,
        startWorldY: world.y,
      }
    },
    [],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!drag.current) return
      const rect = e.currentTarget.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const { viewport, updateShape, addShape, setSelection, activeTool } =
        useCanvasStore.getState()
      const world = screenToWorld(sx, sy, viewport)

      // ---- Pan -------------------------------------------------------------
      if (drag.current.type === 'pan') {
        const dxScreen = sx - drag.current.startScreenX
        const dyScreen = sy - drag.current.startScreenY
        useCanvasStore.getState().setViewport({
          x: (drag.current.startVpX ?? 0) - dxScreen / viewport.zoom,
          y: (drag.current.startVpY ?? 0) - dyScreen / viewport.zoom,
        })
        return
      }

      // ---- Create ----------------------------------------------------------
      if (drag.current.type === 'create') {
        const dxScreen = Math.abs(sx - drag.current.startScreenX)
        const dyScreen = Math.abs(sy - drag.current.startScreenY)
        // Skip until a meaningful drag has started
        if (dxScreen < MIN_DRAG_SIZE && dyScreen < MIN_DRAG_SIZE) return

        const x = Math.min(drag.current.startWorldX, world.x)
        const y = Math.min(drag.current.startWorldY, world.y)
        const width = Math.abs(world.x - drag.current.startWorldX)
        const height = Math.abs(world.y - drag.current.startWorldY)

        if (!drag.current.shapeId) {
          // First move — create a preview shape
          const payload =
            activeTool === 'rect'
              ? makeRectPayload(x, y, width, height)
              : makeEllipsePayload(x, y, width, height)
          const id = addShape(payload)
          drag.current.shapeId = id
          setSelection(id)
        } else {
          updateShape(drag.current.shapeId, { x, y, width, height })
        }
        return
      }

      // ---- Move ------------------------------------------------------------
      if (drag.current.type === 'move' && drag.current.shapeId) {
        const dx = world.x - drag.current.startWorldX
        const dy = world.y - drag.current.startWorldY
        updateShape(drag.current.shapeId, {
          x: (drag.current.shapeOrigX ?? 0) + dx,
          y: (drag.current.shapeOrigY ?? 0) + dy,
        })
        return
      }

      // ---- Resize ----------------------------------------------------------
      if (
        drag.current.type === 'resize' &&
        drag.current.handle &&
        drag.current.origBounds
      ) {
        const { selection } = useCanvasStore.getState()
        if (!selection.id) return
        const dxWorld = world.x - drag.current.startWorldX
        const dyWorld = world.y - drag.current.startWorldY
        const newBounds = applyHandleResize(
          drag.current.origBounds,
          drag.current.handle,
          dxWorld,
          dyWorld,
        )
        updateShape(selection.id, newBounds)
      }
    },
    [],
  )

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!drag.current) return

      // If create drag was too small, remove the shape
      if (drag.current.type === 'create' && drag.current.shapeId) {
        const rect = e.currentTarget.getBoundingClientRect()
        const sx = e.clientX - rect.left
        const sy = e.clientY - rect.top
        const dxScreen = Math.abs(sx - drag.current.startScreenX)
        const dyScreen = Math.abs(sy - drag.current.startScreenY)
        if (dxScreen < MIN_DRAG_SIZE && dyScreen < MIN_DRAG_SIZE) {
          useCanvasStore.getState().deleteShape(drag.current.shapeId)
          useCanvasStore.getState().setSelection(null)
        } else {
          // Switch back to select after drawing
          useCanvasStore.getState().setActiveTool('select')
        }
      }

      drag.current = null
    },
    [],
  )

  // -------------------------------------------------------------------------
  // Double-click — inline text edit trigger
  // -------------------------------------------------------------------------
  const onDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const { viewport, shapeIds, shapeMap, selection, setSelection } =
        useCanvasStore.getState()
      const rect = e.currentTarget.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top

      let targetId = selection.id
      // If the click didn't land on the selected shape, re-hit-test
      if (!targetId || !hitTestShape(shapeMap[targetId]!, sx, sy, viewport)) {
        targetId = [...shapeIds].reverse().find((id) =>
          hitTestShape(shapeMap[id]!, sx, sy, viewport),
        ) ?? null
        if (targetId) setSelection(targetId)
      }

      if (!targetId) return
      const shape = shapeMap[targetId]
      if (shape?.type === 'text' || shape?.type === 'sticky') {
        // Signal text editing via selection handle field (re-using it as a flag)
        useCanvasStore.getState().setSelection(targetId, 'n' as HandleIndex) // 'n' = "editing"
      }
    },
    [],
  )

  return { onKeyDown, onKeyUp, onWheel, onPointerDown, onPointerMove, onPointerUp, onDoubleClick }
}

// ---------------------------------------------------------------------------
// Helper: is a text input currently focused?
// ---------------------------------------------------------------------------
function isEditingText(e: React.KeyboardEvent): boolean {
  const target = e.target as HTMLElement
  return target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable
}
