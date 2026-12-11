/**
 * All pointer/keyboard/wheel interaction logic for the canvas.
 *
 * Live drag frames call updateShape (silent, no history).
 * Final committed values call commitShape / commitAdd / commitDelete.
 */

import { useCallback, useRef } from 'react'
import {
  useCanvasStore,
  makeRectPayload, makeRoundedRectPayload, makeEllipsePayload,
  makeDiamondPayload, makeParallelogramPayload, makeCylinderPayload,
  makeDocumentPayload, makePillPayload,
  makeTextPayload, makeStickyPayload,
} from '../store/canvasStore'
import {
  screenToWorld, zoomAroundPoint,
  hitTestShape, hitTestHandle, applyHandleResize,
} from '../lib/transform'
import type { HandleIndex, ShapePatch } from '../lib/types'

const MIN_DRAG_SIZE = 4

function shapeIsEditable(type: string): boolean {
  return type !== 'connector'
}

function isEditingText(e: React.KeyboardEvent): boolean {
  const t = e.target as HTMLElement
  return t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable
}

function isPrintable(key: string): boolean {
  return key.length === 1
}

export function useCanvasInteraction() {
  const drag = useRef<{
    type: 'pan' | 'create' | 'move' | 'resize'
    startScreenX: number
    startScreenY: number
    startWorldX: number
    startWorldY: number
    startVpX?: number
    startVpY?: number
    shapeId?: string
    // snapshot of shape state at drag-start, for committing the final delta
    shapeOrigX?: number
    shapeOrigY?: number
    origBounds?: { x: number; y: number; width: number; height: number }
    handle?: HandleIndex
  } | null>(null)

  const spaceDown = useRef(false)

  // -------------------------------------------------------------------------
  // Keyboard
  // -------------------------------------------------------------------------
  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isEditingText(e)) return

    // Space → pan mode
    if (e.code === 'Space' && e.target === e.currentTarget) {
      e.preventDefault()
      spaceDown.current = true
      return
    }

    const { selection, shapeMap, commitDelete, startEditing, undo, redo, setActiveTool } =
      useCanvasStore.getState()

    // Undo / Redo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault(); undo(); return
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
      e.preventDefault(); redo(); return
    }

    // Tool shortcuts
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      switch (e.key.toLowerCase()) {
        case 'v': e.preventDefault(); setActiveTool('select');      return
        case 'r': e.preventDefault(); setActiveTool('rect');        return
        case 'e': e.preventDefault(); setActiveTool('ellipse');     return
        case 't': e.preventDefault(); setActiveTool('text');        return
        case 's': e.preventDefault(); setActiveTool('sticky');      return
        case 'c': e.preventDefault(); setActiveTool('connector');   return
      }
    }

    // Delete / Backspace
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selection.id) commitDelete(selection.id)
      return
    }

    // Enter or printable char → start editing selected shape
    if (selection.id) {
      const shape = shapeMap[selection.id]
      if (shape && shapeIsEditable(shape.type)) {
        if (e.key === 'Enter') {
          e.preventDefault()
          startEditing(selection.id)
          return
        }
        if (isPrintable(e.key) && !e.ctrlKey && !e.metaKey) {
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
  // Wheel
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
      setSelection, isEditing, stopEditing,
    } = useCanvasStore.getState()

    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const world = screenToWorld(sx, sy, viewport)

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
      if (selection.id && !isEditing) {
        const sel = shapeMap[selection.id]
        if (sel && sel.type !== 'connector') {
          const h = hitTestHandle(sel, sx, sy, viewport)
          if (h) {
            drag.current = {
              type: 'resize',
              startScreenX: sx, startScreenY: sy,
              startWorldX: world.x, startWorldY: world.y,
              shapeId: sel.id,
              handle: h,
              origBounds: { x: sel.x, y: sel.y, width: sel.width, height: sel.height },
            }
            return
          }
        }
      }

      const hit = [...shapeIds].reverse().find((id) =>
        hitTestShape(shapeMap[id]!, sx, sy, viewport),
      )

      if (hit) {
        if (isEditing && hit !== selection.id) stopEditing()
        setSelection(hit)
        // Bring to front silently (no history — z-order changes are not undoable per spec)
        useCanvasStore.setState((s) => ({
          shapeIds: [...s.shapeIds.filter((id) => id !== hit), hit],
        }))
        const s = shapeMap[hit]!
        if (s.type === 'connector') {
          drag.current = null
          return
        }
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
      const { commitAdd, setActiveTool, startEditing, setSelection } = useCanvasStore.getState()
      const id = commitAdd(payload)
      setSelection(id)
      setActiveTool('select')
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
  // Pointer move — silent live updates
  // -------------------------------------------------------------------------
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const { viewport, updateShape, commitAdd, setSelection, activeTool } =
      useCanvasStore.getState()
    const world = screenToWorld(sx, sy, viewport)

    if (drag.current.type === 'pan') {
      useCanvasStore.getState().setViewport({
        x: (drag.current.startVpX ?? 0) - (sx - drag.current.startScreenX) / viewport.zoom,
        y: (drag.current.startVpY ?? 0) - (sy - drag.current.startScreenY) / viewport.zoom,
      })
      return
    }

    if (drag.current.type === 'create') {
      const dxS = Math.abs(sx - drag.current.startScreenX)
      const dyS = Math.abs(sy - drag.current.startScreenY)
      if (dxS < MIN_DRAG_SIZE && dyS < MIN_DRAG_SIZE) return

      const x = Math.min(drag.current.startWorldX, world.x)
      const y = Math.min(drag.current.startWorldY, world.y)
      const w = Math.abs(world.x - drag.current.startWorldX)
      const h = Math.abs(world.y - drag.current.startWorldY)

      if (!drag.current.shapeId) {
        // Create the shape committed (undoable) on first significant move
        const payload = activeTool === 'rect'
          ? makeRectPayload(x, y, w, h)
          : activeTool === 'rounded-rect' ? makeRoundedRectPayload(x, y, w, h)
          : activeTool === 'diamond'      ? makeDiamondPayload(x, y, w, h)
          : activeTool === 'parallelogram' ? makeParallelogramPayload(x, y, w, h)
          : activeTool === 'cylinder'     ? makeCylinderPayload(x, y, w, h)
          : activeTool === 'document'     ? makeDocumentPayload(x, y, w, h)
          : activeTool === 'pill'         ? makePillPayload(x, y, w, h)
          : makeEllipsePayload(x, y, w, h)
        const id = commitAdd(payload)
        drag.current.shapeId = id
        setSelection(id)
      } else {
        // Subsequent moves: silent live update
        updateShape(drag.current.shapeId, { x, y, width: w, height: h })
      }
      return
    }

    if (drag.current.type === 'move' && drag.current.shapeId) {
      updateShape(drag.current.shapeId, {
        x: (drag.current.shapeOrigX ?? 0) + (world.x - drag.current.startWorldX),
        y: (drag.current.shapeOrigY ?? 0) + (world.y - drag.current.startWorldY),
      })
      return
    }

    if (drag.current.type === 'resize' && drag.current.handle && drag.current.origBounds) {
      updateShape(drag.current.shapeId!, applyHandleResize(
        drag.current.origBounds,
        drag.current.handle,
        world.x - drag.current.startWorldX,
        world.y - drag.current.startWorldY,
      ))
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer up — commit the final state
  // -------------------------------------------------------------------------
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const d = drag.current
    drag.current = null

    const { viewport, shapeMap, commitShape, commitDelete, setActiveTool, setSelection } =
      useCanvasStore.getState()

    if (d.type === 'create' && d.shapeId) {
      const rect = e.currentTarget.getBoundingClientRect()
      const sx   = e.clientX - rect.left
      const sy   = e.clientY - rect.top
      const dxS  = Math.abs(sx - d.startScreenX)
      const dyS  = Math.abs(sy - d.startScreenY)
      if (dxS < MIN_DRAG_SIZE && dyS < MIN_DRAG_SIZE) {
        // Too small — delete it (commitDelete pushes an undo entry)
        commitDelete(d.shapeId)
        setSelection(null)
      } else {
        // Commit final size — the shape already exists; we just need to fix
        // the history entry's snapshot with the final bounds
        const shape = shapeMap[d.shapeId]
        if (shape) {
          const world = screenToWorld(sx, sy, viewport)
          const x = Math.min(d.startWorldX, world.x)
          const y = Math.min(d.startWorldY, world.y)
          const w = Math.abs(world.x - d.startWorldX)
          const h = Math.abs(world.y - d.startWorldY)
          // Update the live shape to final size (silent, commitAdd already pushed history)
          useCanvasStore.getState().updateShape(d.shapeId, { x, y, width: w, height: h })
        }
        setActiveTool('select')
      }
      return
    }

    if (d.type === 'move' && d.shapeId) {
      const shape = shapeMap[d.shapeId]
      if (shape && shape.type !== 'connector' && d.shapeOrigX !== undefined && d.shapeOrigY !== undefined) {
        const moved: ShapePatch = { x: shape.x, y: shape.y }
        const original: ShapePatch = { x: d.shapeOrigX, y: d.shapeOrigY }
        // Only push if actually moved
        if (shape.x !== d.shapeOrigX || shape.y !== d.shapeOrigY) {
          commitShape(d.shapeId, moved)
          // Rewind: undo will restore original. We need to fix the history
          // entry's before-state. Easier: just push a manual command.
          // commitShape captures current→before automatically, so we need to
          // ensure the "before" snapshot is the original position.
          // Since commitShape reads shapeMap[id] BEFORE the patch, and we
          // already applied the live move, the before-patch it captures IS
          // the final position (wrong). Fix: use _updateShapeRaw to restore
          // original, then commitShape, then updateShape to re-apply final.
          const { _updateShapeRaw, history } = useCanvasStore.getState()
          // Pop the bad entry we just pushed
          // Instead, build the command manually:
          history.undo() // remove the bad push
          _updateShapeRaw(d.shapeId, original) // restore so do() can replay
          history.push({
            label: 'move',
            do:   () => { _updateShapeRaw(d.shapeId!, moved) },
            undo: () => { _updateShapeRaw(d.shapeId!, original) },
          })
        }
      }
      return
    }

    if (d.type === 'resize' && d.shapeId && d.origBounds) {
      const shape = shapeMap[d.shapeId]
      if (shape && shape.type !== 'connector') {
        const finalBounds: ShapePatch = {
          x: shape.x, y: shape.y, width: shape.width, height: shape.height,
        }
        const origBounds: ShapePatch = {
          x: d.origBounds.x, y: d.origBounds.y,
          width: d.origBounds.width, height: d.origBounds.height,
        }
        const { _updateShapeRaw, history } = useCanvasStore.getState()
        history.push({
          label: 'resize',
          do:   () => { _updateShapeRaw(d.shapeId!, finalBounds) },
          undo: () => { _updateShapeRaw(d.shapeId!, origBounds) },
        })
      }
    }
  }, [])

  // -------------------------------------------------------------------------
  // Double-click — open inline editor
  // -------------------------------------------------------------------------
  const onDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const { viewport, shapeIds, shapeMap, selection, setSelection, startEditing } =
      useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx   = e.clientX - rect.left
    const sy   = e.clientY - rect.top

    let targetId = [...shapeIds].reverse().find((id) =>
      hitTestShape(shapeMap[id]!, sx, sy, viewport),
    ) ?? null

    if (!targetId && selection.id && shapeMap[selection.id] &&
        hitTestShape(shapeMap[selection.id]!, sx, sy, viewport)) {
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
