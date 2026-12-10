/**
 * All pointer/keyboard/wheel interaction logic for the canvas.
 *
 * Returns event handlers to attach to the stage container div.
 * Keeps CanvasStage.tsx free of event-handling logic.
 */

import { useCallback, useRef } from 'react'
import {
  useCanvasStore,
  makeRectPayload, makeEllipsePayload, makeTextPayload, makeStickyPayload,
} from '../store/canvasStore'
import {
  screenToWorld, zoomAroundPoint,
  hitTestShape, hitTestHandle, applyHandleResize,
} from '../lib/transform'
import type { HandleIndex } from '../lib/types'

const MIN_DRAG_SIZE = 4 // px — ignore accidental sub-pixel drags

/** Returns true if the shape type can hold text at all. */
function shapeIsEditable(type: string): boolean {
  return type === 'text' || type === 'sticky' || type === 'rect' || type === 'ellipse'
}

/** True when a keyboard event is happening inside a text input / textarea. */
function isEditingText(e: React.KeyboardEvent): boolean {
  const t = e.target as HTMLElement
  return t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable
}

/** True if `key` is a single printable character (not a modifier or control key). */
function isPrintable(key: string): boolean {
  return key.length === 1
}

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
    // create / move / resize
    shapeId?: string
    shapeOrigX?: number
    shapeOrigY?: number
    handle?: HandleIndex
    origBounds?: { x: number; y: number; width: number; height: number }
  } | null>(null)

  const spaceDown = useRef(false)

  // -------------------------------------------------------------------------
  // Keyboard
  // -------------------------------------------------------------------------
  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isEditingText(e)) return

    if (e.code === 'Space' && e.target === e.currentTarget) {
      e.preventDefault()
      spaceDown.current = true
      return
    }

    const { selection, shapeMap, deleteShape, startEditing } = useCanvasStore.getState()

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selection.id) deleteShape(selection.id)
      return
    }

    // Enter or any printable character while a shape is selected → start editing
    if (selection.id) {
      const shape = shapeMap[selection.id]
      if (shape && shapeIsEditable(shape.type)) {
        if (e.key === 'Enter') {
          e.preventDefault()
          startEditing(selection.id)
          return
        }
        if (isPrintable(e.key) && !e.ctrlKey && !e.metaKey) {
          // Start editing with the pressed character as the initial value,
          // replacing the existing text (matches Figma / Miro UX).
          e.preventDefault()
          startEditing(selection.id, e.key)
          return
        }
      }
    }
  }, [])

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
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
      setViewport(zoomAroundPoint(viewport, factor, sx, sy))
    } else {
      setViewport({
        x: viewport.x + e.deltaX / viewport.zoom,
        y: viewport.y + e.deltaY / viewport.zoom,
      })
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer down
  // -------------------------------------------------------------------------
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2) return
    e.currentTarget.setPointerCapture(e.pointerId)

    const {
      viewport, activeTool, selection, shapeIds, shapeMap,
      setSelection, bringToFront, isEditing, stopEditing,
    } = useCanvasStore.getState()

    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const world = screenToWorld(sx, sy, viewport)

    // If editing and click lands outside the selected shape → commit (blur fires)
    // We just need to ensure focus moves away; nothing extra needed here.

    // Middle mouse or Space → pan
    if (e.button === 1 || spaceDown.current) {
      if (isEditing) stopEditing()
      drag.current = {
        type: 'pan',
        startScreenX: sx, startScreenY: sy,
        startWorldX: world.x, startWorldY: world.y,
        startVpX: viewport.x, startVpY: viewport.y,
      }
      return
    }

    // ---- Select tool -------------------------------------------------------
    if (activeTool === 'select') {
      // Check resize handle on selected shape first
      if (selection.id && !isEditing) {
        const sel = shapeMap[selection.id]
        if (sel) {
          const h = hitTestHandle(sel, sx, sy, viewport)
          if (h) {
            drag.current = {
              type: 'resize',
              startScreenX: sx, startScreenY: sy,
              startWorldX: world.x, startWorldY: world.y,
              handle: h,
              origBounds: { x: sel.x, y: sel.y, width: sel.width, height: sel.height },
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
        // Clicking a different shape while editing commits the current edit
        if (isEditing && hit !== selection.id) stopEditing()

        setSelection(hit)
        bringToFront(hit)
        const s = shapeMap[hit]!
        drag.current = {
          type: 'move',
          startScreenX: sx, startScreenY: sy,
          startWorldX: world.x, startWorldY: world.y,
          shapeId: hit,
          shapeOrigX: s.x, shapeOrigY: s.y,
        }
      } else {
        if (isEditing) stopEditing()
        setSelection(null)
        drag.current = null
      }
      return
    }

    // ---- Text / sticky: place on click ------------------------------------
    if (activeTool === 'text' || activeTool === 'sticky') {
      const payload = activeTool === 'text'
        ? makeTextPayload(world.x, world.y)
        : makeStickyPayload(world.x, world.y)
      const { addShape, setActiveTool, startEditing } = useCanvasStore.getState()
      const id = addShape(payload)
      setActiveTool('select')
      // Immediately open the editor on the new shape
      startEditing(id)
      return
    }

    // ---- Rect / ellipse: begin drag ---------------------------------------
    drag.current = {
      type: 'create',
      startScreenX: sx, startScreenY: sy,
      startWorldX: world.x, startWorldY: world.y,
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer move
  // -------------------------------------------------------------------------
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const { viewport, updateShape, addShape, setSelection, activeTool } =
      useCanvasStore.getState()
    const world = screenToWorld(sx, sy, viewport)

    // Pan
    if (drag.current.type === 'pan') {
      useCanvasStore.getState().setViewport({
        x: (drag.current.startVpX ?? 0) - (sx - drag.current.startScreenX) / viewport.zoom,
        y: (drag.current.startVpY ?? 0) - (sy - drag.current.startScreenY) / viewport.zoom,
      })
      return
    }

    // Create
    if (drag.current.type === 'create') {
      const dxS = Math.abs(sx - drag.current.startScreenX)
      const dyS = Math.abs(sy - drag.current.startScreenY)
      if (dxS < MIN_DRAG_SIZE && dyS < MIN_DRAG_SIZE) return

      const x = Math.min(drag.current.startWorldX, world.x)
      const y = Math.min(drag.current.startWorldY, world.y)
      const w = Math.abs(world.x - drag.current.startWorldX)
      const h = Math.abs(world.y - drag.current.startWorldY)

      if (!drag.current.shapeId) {
        const payload = activeTool === 'rect'
          ? makeRectPayload(x, y, w, h)
          : makeEllipsePayload(x, y, w, h)
        const id = addShape(payload)
        drag.current.shapeId = id
        setSelection(id)
      } else {
        updateShape(drag.current.shapeId, { x, y, width: w, height: h })
      }
      return
    }

    // Move
    if (drag.current.type === 'move' && drag.current.shapeId) {
      updateShape(drag.current.shapeId, {
        x: (drag.current.shapeOrigX ?? 0) + (world.x - drag.current.startWorldX),
        y: (drag.current.shapeOrigY ?? 0) + (world.y - drag.current.startWorldY),
      })
      return
    }

    // Resize
    if (drag.current.type === 'resize' && drag.current.handle && drag.current.origBounds) {
      const { selection } = useCanvasStore.getState()
      if (!selection.id) return
      updateShape(selection.id, applyHandleResize(
        drag.current.origBounds,
        drag.current.handle,
        world.x - drag.current.startWorldX,
        world.y - drag.current.startWorldY,
      ))
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer up
  // -------------------------------------------------------------------------
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return

    if (drag.current.type === 'create' && drag.current.shapeId) {
      const rect = e.currentTarget.getBoundingClientRect()
      const sx   = e.clientX - rect.left
      const sy   = e.clientY - rect.top
      const dxS  = Math.abs(sx - drag.current.startScreenX)
      const dyS  = Math.abs(sy - drag.current.startScreenY)
      if (dxS < MIN_DRAG_SIZE && dyS < MIN_DRAG_SIZE) {
        useCanvasStore.getState().deleteShape(drag.current.shapeId)
        useCanvasStore.getState().setSelection(null)
      } else {
        useCanvasStore.getState().setActiveTool('select')
      }
    }

    drag.current = null
  }, [])

  // -------------------------------------------------------------------------
  // Double-click — open inline editor for all shape types
  // -------------------------------------------------------------------------
  const onDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const { viewport, shapeIds, shapeMap, selection, setSelection, startEditing } =
      useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx   = e.clientX - rect.left
    const sy   = e.clientY - rect.top

    // Find the topmost shape under the cursor
    let targetId = [...shapeIds].reverse().find((id) =>
      hitTestShape(shapeMap[id]!, sx, sy, viewport),
    ) ?? null

    if (!targetId && selection.id && hitTestShape(shapeMap[selection.id]!, sx, sy, viewport)) {
      targetId = selection.id
    }

    if (!targetId) return

    const shape = shapeMap[targetId]
    if (!shape || !shapeIsEditable(shape.type)) return

    if (targetId !== selection.id) setSelection(targetId)
    startEditing(targetId)
  }, [])

  return {
    onKeyDown, onKeyUp, onWheel,
    onPointerDown, onPointerMove, onPointerUp,
    onDoubleClick,
  }
}
