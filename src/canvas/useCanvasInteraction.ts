/**
 * All pointer/keyboard/wheel interaction logic for the canvas.
 *
 * Live drag frames call updateShape (silent, no history).
 * Final committed values call commitShape / commitAdd / commitDelete.
 *
 * New in this file:
 *   • Alt+drag duplicates the dragged shape
 *   • Ctrl+D duplicates the selected shape
 *   • Tab  = add connected child (below selected shape)
 *   • Enter = add connected sibling (right of selected shape)
 *   • Double-click empty canvas → opens ShapePicker
 *   • Smart alignment guides during move (passed back via setGuides callback)
 */

import { useCallback, useRef, useState } from 'react'
import {
  useCanvasStore,
  makeRectPayload, makeRoundedRectPayload, makeEllipsePayload,
  makeDiamondPayload, makeParallelogramPayload, makeCylinderPayload,
  makeDocumentPayload, makePillPayload,
  makeTextPayload, makeStickyPayload,
  makeConnectorPayload, nanoid,
} from '../store/canvasStore'
import {
  screenToWorld, zoomAroundPoint,
  hitTestShape, hitTestHandle, applyHandleResize,
} from '../lib/transform'
import { findGuides } from '../lib/smartGuides'
import type { Guide } from '../lib/smartGuides'
import type { HandleIndex, ShapePatch, FlowShape, ConnectorEndpoint } from '../lib/types'
import type { ShapePickerState } from './ShapePicker'

const MIN_DRAG_SIZE = 4
// Offset for duplicate spawning (Ctrl+D / Alt+drag)
const DUP_OFFSET = 20
// Gap between Tab/Enter connected shapes
const CHILD_GAP = 32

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

// ---------------------------------------------------------------------------
// Spawn a connected sibling — used by Tab/Enter shortcuts
// ---------------------------------------------------------------------------
function spawnConnected(
  sourceId: string,
  direction: 'right' | 'bottom',
): void {
  const { shapeMap, history, _addShapeRaw, _removeShapeRaw, setSelection, startEditing } =
    useCanvasStore.getState()
  const source = shapeMap[sourceId]
  if (!source || source.type === 'connector') return

  const newId  = nanoid()
  const connId = nanoid()
  const dx = direction === 'right' ? source.width + CHILD_GAP : 0
  const dy = direction === 'bottom' ? source.height + CHILD_GAP : 0

  const newShape: FlowShape = {
    ...(source as FlowShape),
    id: newId,
    x: source.x + dx,
    y: source.y + dy,
    text: '',
  }
  const fromEp: ConnectorEndpoint = {
    shapeId: sourceId,
    anchor: direction === 'right' ? 'right' : 'bottom',
    x: 0, y: 0,
  }
  const toEp: ConnectorEndpoint = {
    shapeId: newId,
    anchor: direction === 'right' ? 'left' : 'top',
    x: 0, y: 0,
  }
  const connector = { id: connId, ...makeConnectorPayload(fromEp, toEp) }

  history.push({
    label: 'spawn connected',
    do:   () => { _addShapeRaw(newShape); _addShapeRaw(connector) },
    undo: () => { _removeShapeRaw(connId); _removeShapeRaw(newId) },
  })
  useCanvasStore.setState({}) // trigger re-render
  setSelection(newId)
  startEditing(newId)
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useCanvasInteraction(
  setGuides: (guides: Guide[]) => void,
  setShapePicker: (s: ShapePickerState) => void,
  gridSnap: boolean,
) {
  const drag = useRef<{
    type: 'pan' | 'create' | 'move' | 'resize'
    startScreenX: number
    startScreenY: number
    startWorldX: number
    startWorldY: number
    startVpX?: number
    startVpY?: number
    shapeId?: string
    shapeOrigX?: number
    shapeOrigY?: number
    origBounds?: { x: number; y: number; width: number; height: number }
    handle?: HandleIndex
    /** True when this is an Alt+drag duplicate */
    isDuplicate?: boolean
    /** Id of the original shape when duplicating */
    dupSourceId?: string
  } | null>(null)

  // The shape id currently being moved/resized — drives ActiveLayer
  const [activeShapeId, setActiveShapeId] = useState<string | null>(null)

  const spaceDown    = useRef(false)
  // RAF throttle — prevents doing layout work more than once per frame
  const rafPending   = useRef(false)
  const pendingEvent = useRef<React.PointerEvent<HTMLDivElement> | null>(null)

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

    const { selection, shapeMap, commitDelete, commitDuplicate, startEditing, undo, redo, setActiveTool, setSelection } =
      useCanvasStore.getState()

    // Undo / Redo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return }

    // Ctrl+D — duplicate
    if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
      e.preventDefault()
      if (selection.id) {
        const newId = commitDuplicate(selection.id, DUP_OFFSET, DUP_OFFSET)
        if (newId) setSelection(newId)
      }
      return
    }

    // Tool shortcuts (no modifier)
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      switch (e.key.toLowerCase()) {
        case 'v': e.preventDefault(); setActiveTool('select');    return
        case 'r': e.preventDefault(); setActiveTool('rect');      return
        case 'e': e.preventDefault(); setActiveTool('ellipse');   return
        case 't': e.preventDefault(); setActiveTool('text');      return
        case 's': e.preventDefault(); setActiveTool('sticky');    return
        case 'c': e.preventDefault(); setActiveTool('connector'); return
      }
    }

    // Delete / Backspace
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selection.id) commitDelete(selection.id)
      return
    }

    // Tab  → connected child (below)
    // Enter → connected sibling (right)
    if ((e.key === 'Tab' || e.key === 'Enter') && selection.id) {
      e.preventDefault()
      const shape = shapeMap[selection.id]
      if (shape && shape.type !== 'connector') {
        spawnConnected(selection.id, e.key === 'Tab' ? 'bottom' : 'right')
        return
      }
    }

    // Printable char starts editing selected shape
    if (selection.id) {
      const shape = shapeMap[selection.id]
      if (shape && shapeIsEditable(shape.type)) {
        if (isPrintable(e.key) && !e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          startEditing(selection.id, e.key)
          return
        }
      }
    }
  }, [setGuides, setShapePicker, gridSnap]) // deps intentionally loose — handlers read from store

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
      setSelection, isEditing, stopEditing, commitDuplicate,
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
      // Resize handle check
      if (selection.id && !isEditing) {
        const sel = shapeMap[selection.id]
        if (sel && sel.type !== 'connector') {
          const h = hitTestHandle(sel, sx, sy, viewport)
          if (h) {
            drag.current = {
              type: 'resize',
              startScreenX: sx, startScreenY: sy,
              startWorldX: world.x, startWorldY: world.y,
              shapeId: sel.id, handle: h,
              origBounds: { x: sel.x, y: sel.y, width: sel.width, height: sel.height },
            }
            setActiveShapeId(sel.id)
            return
          }
        }
      }

      // Hit-test shapes
      const hit = [...shapeIds].reverse().find((id) =>
        hitTestShape(shapeMap[id]!, sx, sy, viewport),
      )

      if (hit) {
        if (isEditing && hit !== selection.id) stopEditing()
        setSelection(hit)
        useCanvasStore.setState((s) => ({
          shapeIds: [...s.shapeIds.filter((id) => id !== hit), hit],
        }))
        const s = shapeMap[hit]!
        if (s.type === 'connector') { drag.current = null; return }

        // Alt+drag → duplicate first, then move the copy
        if (e.altKey) {
          const newId = commitDuplicate(hit, 0, 0)
          if (!newId) return
          setSelection(newId)
          const copy = useCanvasStore.getState().shapeMap[newId]!
          if (copy.type === 'connector') return
          drag.current = {
            type: 'move',
            startScreenX: sx, startScreenY: sy,
            startWorldX: world.x, startWorldY: world.y,
            shapeId: newId,
            shapeOrigX: copy.x, shapeOrigY: copy.y,
            isDuplicate: true, dupSourceId: hit,
          }
          setActiveShapeId(newId)
          return
        }

        drag.current = {
          type: 'move',
          startScreenX: sx, startScreenY: sy,
          startWorldX: world.x, startWorldY: world.y,
          shapeId: hit,
          shapeOrigX: s.x, shapeOrigY: s.y,
        }
        setActiveShapeId(hit)
      } else {
        if (isEditing) stopEditing()
        setSelection(null)
        setGuides([])
        drag.current = null
      }
      return
    }

    // ---- Text / sticky: place on click ------------------------------------
    if (activeTool === 'text' || activeTool === 'sticky') {
      const payload = activeTool === 'text'
        ? makeTextPayload(world.x, world.y)
        : makeStickyPayload(world.x, world.y)
      const { commitAdd, setActiveTool, startEditing, setSelection: setSel } = useCanvasStore.getState()
      const id = commitAdd(payload)
      setSel(id)
      setActiveTool('select')
      startEditing(id)
      return
    }

    // ---- Flowchart shape: begin drag --------------------------------------
    drag.current = {
      type: 'create',
      startScreenX: sx, startScreenY: sy,
      startWorldX: world.x, startWorldY: world.y,
    }
  }, [setGuides, setShapePicker, gridSnap])

  // -------------------------------------------------------------------------
  // Pointer move — RAF-throttled so work runs at most once per frame
  // -------------------------------------------------------------------------
  const doPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const { viewport, updateShape, commitAdd, setSelection, activeTool, shapeMap, shapeIds } =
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
        const payload =
          activeTool === 'rect'          ? makeRectPayload(x, y, w, h)
          : activeTool === 'rounded-rect'? makeRoundedRectPayload(x, y, w, h)
          : activeTool === 'diamond'     ? makeDiamondPayload(x, y, w, h)
          : activeTool === 'parallelogram'? makeParallelogramPayload(x, y, w, h)
          : activeTool === 'cylinder'    ? makeCylinderPayload(x, y, w, h)
          : activeTool === 'document'    ? makeDocumentPayload(x, y, w, h)
          : activeTool === 'pill'        ? makePillPayload(x, y, w, h)
          : makeEllipsePayload(x, y, w, h)
        const id = commitAdd(payload)
        drag.current.shapeId = id
        setSelection(id)
      } else {
        updateShape(drag.current.shapeId, { x, y, width: w, height: h })
      }
      return
    }

    if (drag.current.type === 'move' && drag.current.shapeId) {
      const rawX = (drag.current.shapeOrigX ?? 0) + (world.x - drag.current.startWorldX)
      const rawY = (drag.current.shapeOrigY ?? 0) + (world.y - drag.current.startWorldY)

      // Smart guides — compare against all other shapes
      const moving = shapeMap[drag.current.shapeId]
      const others = shapeIds
        .filter((id) => id !== drag.current!.shapeId)
        .map((id) => shapeMap[id]!)

      let finalX = rawX
      let finalY = rawY
      let guides: Guide[] = []

      if (moving && moving.type !== 'connector') {
        const mockShape = { ...moving, x: rawX, y: rawY }
        const snap = findGuides(mockShape, others, gridSnap)
        finalX = rawX + snap.dx
        finalY = rawY + snap.dy
        guides = snap.guides
      }

      updateShape(drag.current.shapeId, { x: finalX, y: finalY })
      setGuides(guides)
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
  }, [setGuides, setShapePicker, gridSnap])

  // RAF-throttled wrapper — fires doPointerMove at most once per animation frame
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Store the event (synthetic events are pooled; persist before RAF fires)
    e.persist?.()
    pendingEvent.current = e
    if (!rafPending.current) {
      rafPending.current = true
      requestAnimationFrame(() => {
        rafPending.current = false
        const ev = pendingEvent.current
        if (ev) doPointerMove(ev)
      })
    }
  }, [doPointerMove])

  // -------------------------------------------------------------------------
  // Pointer up
  // -------------------------------------------------------------------------
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const d = drag.current
    drag.current = null
    setActiveShapeId(null)
    setGuides([]) // clear guides on release

    const { viewport, shapeMap, commitDelete, setActiveTool, setSelection } =
      useCanvasStore.getState()

    if (d.type === 'create' && d.shapeId) {
      const rect = e.currentTarget.getBoundingClientRect()
      const sx   = e.clientX - rect.left
      const sy   = e.clientY - rect.top
      const dxS  = Math.abs(sx - d.startScreenX)
      const dyS  = Math.abs(sy - d.startScreenY)
      if (dxS < MIN_DRAG_SIZE && dyS < MIN_DRAG_SIZE) {
        commitDelete(d.shapeId)
        setSelection(null)
      } else {
        const shape = shapeMap[d.shapeId]
        if (shape && shape.type !== 'connector') {
          const world = screenToWorld(sx, sy, viewport)
          const x = Math.min(d.startWorldX, world.x)
          const y = Math.min(d.startWorldY, world.y)
          const w = Math.abs(world.x - d.startWorldX)
          const h = Math.abs(world.y - d.startWorldY)
          useCanvasStore.getState().updateShape(d.shapeId, { x, y, width: w, height: h })
        }
        setActiveTool('select')
      }
      return
    }

    if (d.type === 'move' && d.shapeId) {
      const shape = shapeMap[d.shapeId]
      if (shape && shape.type !== 'connector' && d.shapeOrigX !== undefined && d.shapeOrigY !== undefined) {
        if (shape.x !== d.shapeOrigX || shape.y !== d.shapeOrigY) {
          const moved: ShapePatch    = { x: shape.x, y: shape.y }
          const original: ShapePatch = { x: d.shapeOrigX, y: d.shapeOrigY }
          const { _updateShapeRaw, history } = useCanvasStore.getState()
          history.undo()
          _updateShapeRaw(d.shapeId, original)
          history.push({
            label: d.isDuplicate ? 'duplicate+move' : 'move',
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
        const finalBounds: ShapePatch = { x: shape.x, y: shape.y, width: shape.width, height: shape.height }
        const origBounds:  ShapePatch = { x: d.origBounds.x, y: d.origBounds.y, width: d.origBounds.width, height: d.origBounds.height }
        const { _updateShapeRaw, history } = useCanvasStore.getState()
        history.push({
          label: 'resize',
          do:   () => { _updateShapeRaw(d.shapeId!, finalBounds) },
          undo: () => { _updateShapeRaw(d.shapeId!, origBounds) },
        })
      }
    }
  }, [setGuides, setShapePicker, gridSnap])

  // -------------------------------------------------------------------------
  // Double-click — edit shape, or open shape picker on empty canvas
  // -------------------------------------------------------------------------
  const onDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const { viewport, shapeIds, shapeMap, selection, setSelection, startEditing } =
      useCanvasStore.getState()
    const rect = e.currentTarget.getBoundingClientRect()
    const sx   = e.clientX - rect.left
    const sy   = e.clientY - rect.top

    // Find topmost hit shape
    let targetId = [...shapeIds].reverse().find((id) =>
      hitTestShape(shapeMap[id]!, sx, sy, viewport),
    ) ?? null

    if (!targetId && selection.id && shapeMap[selection.id] &&
        hitTestShape(shapeMap[selection.id]!, sx, sy, viewport)) {
      targetId = selection.id
    }

    if (targetId) {
      const shape = shapeMap[targetId]
      if (!shape || !shapeIsEditable(shape.type)) return
      if (targetId !== selection.id) setSelection(targetId)
      startEditing(targetId)
      return
    }

    // Double-click on empty canvas → open shape picker
    setShapePicker({ open: true, screenX: sx, screenY: sy })
  }, [setShapePicker])

  return {
    onKeyDown, onKeyUp, onWheel,
    onPointerDown, onPointerMove, onPointerUp,
    onDoubleClick,
    activeShapeId,
  }
}
