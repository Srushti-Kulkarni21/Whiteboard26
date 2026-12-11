/**
 * useQuickConnect — "+" handle interaction.
 *
 * Click a "+" handle → create a sibling of the same type, connect it,
 *   start editing.
 * Drag a "+" handle → show live connector preview; drop on empty space
 *   creates a new shape at drop point; drop on existing shape connects to it.
 *
 * All mutations go through commitAdd / commitShape so they are undoable.
 */

import { useRef, useCallback } from 'react'
import { useCanvasStore, makeConnectorPayload, nanoid } from '../store/canvasStore'
import { screenToWorld, worldToScreen } from '../lib/transform'
import { snapToAnchor } from '../lib/connectorGeometry'
import type { AnchorSide, ConnectorEndpoint, FlowShape } from '../lib/types'

// Gap between spawned shapes, in world units
const SPAWN_GAP = 32
const DEFAULT_W = 160
const DEFAULT_H = 80

// ---------------------------------------------------------------------------
// Payload factory for any flowchart shape type
// ---------------------------------------------------------------------------

function cloneShapeAt(
  source: FlowShape,
  x: number,
  y: number,
): Omit<FlowShape, 'id'> {
  // Clone the source shape at a new position, preserving type/style
  return {
    ...source,
    x,
    y,
    // Reset text so the user starts fresh
    text: '',
  } as Omit<FlowShape, 'id'>
}

// ---------------------------------------------------------------------------
// Anchor-side → spawn offset (world units)
// ---------------------------------------------------------------------------

function spawnOffset(
  shape: FlowShape,
  side: AnchorSide,
): { x: number; y: number } {
  const w = shape.width  ?? DEFAULT_W
  const h = shape.height ?? DEFAULT_H
  switch (side) {
    case 'right':  return { x: w + SPAWN_GAP, y: 0 }
    case 'left':   return { x: -(w + SPAWN_GAP), y: 0 }
    case 'bottom': return { x: 0, y: h + SPAWN_GAP }
    case 'top':    return { x: 0, y: -(h + SPAWN_GAP) }
    default:       return { x: w + SPAWN_GAP, y: 0 }
  }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface QuickConnectState {
  /** Whether a drag from a "+" handle is in progress */
  isDragging: boolean
  /** Live "to" point in screen space during drag */
  dragToScreen: { x: number; y: number } | null
  /** Shape id being hovered during drag (for highlight) */
  dragHoverShapeId: string | null
}

export function useQuickConnect() {
  const dragRef = useRef<{
    fromShapeId: string
    side: AnchorSide
    draftConnectorId: string | null
    startScreenX: number
    startScreenY: number
  } | null>(null)

  const stateRef = useRef<QuickConnectState>({
    isDragging: false,
    dragToScreen: null,
    dragHoverShapeId: null,
  })

  // ---- Click on "+" handle (no drag, just spawn) --------------------------

  const onHandleClick = useCallback((
    sourceId: string,
    side: AnchorSide,
    _screenX: number,
    _screenY: number,
  ) => {
    const { shapeMap, setSelection, startEditing, history, _addShapeRaw, _removeShapeRaw } =
      useCanvasStore.getState()
    const source = shapeMap[sourceId]
    if (!source || source.type === 'connector') return

    const offset  = spawnOffset(source, side)
    const newX    = source.x + offset.x
    const newY    = source.y + offset.y
    const payload = cloneShapeAt(source, newX, newY)

    // Commit shape + connector as a single atomic command
    const newShapeId    = nanoid()
    const connectorId   = nanoid()
    const newShape      = { ...payload, id: newShapeId } as FlowShape
    const fromEp: ConnectorEndpoint = { shapeId: sourceId, anchor: side, x: 0, y: 0 }
    const toEp:   ConnectorEndpoint = { shapeId: newShapeId, anchor: oppositeSide(side), x: 0, y: 0 }
    const connectorShape = {
      id: connectorId,
      ...makeConnectorPayload(fromEp, toEp),
    }

    // Push as a single undoable command covering both elements
    history.push({
      label: 'quick-connect spawn',
      do: () => {
        _addShapeRaw(newShape)
        _addShapeRaw(connectorShape)
      },
      undo: () => {
        _removeShapeRaw(connectorId)
        _removeShapeRaw(newShapeId)
      },
    })
    // Trigger re-render (history.push doesn't call set)
    useCanvasStore.setState({})

    setSelection(newShapeId)
    startEditing(newShapeId)
  }, [])

  // ---- Drag start from "+" handle ----------------------------------------

  const onHandleDragStart = useCallback((
    e: React.PointerEvent<HTMLElement>,
    sourceId: string,
    side: AnchorSide,
  ) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      fromShapeId: sourceId,
      side,
      draftConnectorId: null,
      startScreenX: e.clientX,
      startScreenY: e.clientY,
    }
    stateRef.current = { isDragging: true, dragToScreen: { x: e.clientX, y: e.clientY }, dragHoverShapeId: null }
  }, [])

  // ---- Drag move ----------------------------------------------------------

  const onHandleDragMove = useCallback((
    e: React.PointerEvent<HTMLElement>,
    containerRect: DOMRect,
    setUiState: (s: QuickConnectState) => void,
  ) => {
    if (!dragRef.current) return
    const sx = e.clientX - containerRect.left
    const sy = e.clientY - containerRect.top
    const { viewport, shapeMap } = useCanvasStore.getState()
    const world = screenToWorld(sx, sy, viewport)
    const snap  = snapToAnchor(world, shapeMap, dragRef.current.fromShapeId)

    stateRef.current = {
      isDragging: true,
      dragToScreen: worldToScreen(snap.point.x, snap.point.y, viewport),
      dragHoverShapeId: snap.shapeId,
    }
    setUiState({ ...stateRef.current })
  }, [])

  // ---- Drag end -----------------------------------------------------------

  const onHandleDragEnd = useCallback((
    e: React.PointerEvent<HTMLElement>,
    containerRect: DOMRect,
    setUiState: (s: QuickConnectState) => void,
  ) => {
    if (!dragRef.current) return
    const d = dragRef.current
    dragRef.current = null

    const sx = e.clientX - containerRect.left
    const sy = e.clientY - containerRect.top
    const { viewport, shapeMap, history, _addShapeRaw, _removeShapeRaw, setSelection, startEditing } =
      useCanvasStore.getState()
    const world = screenToWorld(sx, sy, viewport)
    const snap  = snapToAnchor(world, shapeMap, d.fromShapeId)

    const source = shapeMap[d.fromShapeId]
    if (!source || source.type === 'connector') {
      setUiState({ isDragging: false, dragToScreen: null, dragHoverShapeId: null })
      return
    }

    // Was too short — cancel
    const dxS = Math.abs(e.clientX - (d.startScreenX))
    const dyS = Math.abs(e.clientY - (d.startScreenY))
    if (dxS < 8 && dyS < 8) {
      setUiState({ isDragging: false, dragToScreen: null, dragHoverShapeId: null })
      return
    }

    let targetShapeId: string | null = snap.shapeId
    let newShapeId: string | null = null

    // If dropped on empty space, create a new shape at drop point
    if (!targetShapeId) {
      newShapeId = nanoid()
      const newShape = {
        ...cloneShapeAt(source, world.x - source.width / 2, world.y - source.height / 2),
        id: newShapeId,
      } as FlowShape
      targetShapeId = newShapeId

      const fromEp: ConnectorEndpoint = { shapeId: d.fromShapeId, anchor: d.side, x: 0, y: 0 }
      const toEp:   ConnectorEndpoint = { shapeId: newShapeId, anchor: oppositeSide(d.side), x: 0, y: 0 }
      const connectorId = nanoid()
      const connectorShape = { id: connectorId, ...makeConnectorPayload(fromEp, toEp) }

      history.push({
        label: 'quick-connect drag',
        do: () => { _addShapeRaw(newShape); _addShapeRaw(connectorShape) },
        undo: () => { _removeShapeRaw(connectorId); _removeShapeRaw(newShapeId!) },
      })
      useCanvasStore.setState({})
      setSelection(newShapeId)
      startEditing(newShapeId)
    } else {
      // Dropped on existing shape — just connect
      const fromEp: ConnectorEndpoint = { shapeId: d.fromShapeId, anchor: d.side, x: 0, y: 0 }
      const toEp:   ConnectorEndpoint = { shapeId: targetShapeId, anchor: snap.anchor, x: 0, y: 0 }
      const connectorId = nanoid()
      const connectorShape = { id: connectorId, ...makeConnectorPayload(fromEp, toEp) }

      history.push({
        label: 'quick-connect to existing',
        do: () => { _addShapeRaw(connectorShape) },
        undo: () => { _removeShapeRaw(connectorId) },
      })
      useCanvasStore.setState({})
      setSelection(connectorId)
    }

    setUiState({ isDragging: false, dragToScreen: null, dragHoverShapeId: null })
  }, [])

  return { onHandleClick, onHandleDragStart, onHandleDragMove, onHandleDragEnd }
}

function oppositeSide(side: AnchorSide): AnchorSide {
  switch (side) {
    case 'right':  return 'left'
    case 'left':   return 'right'
    case 'bottom': return 'top'
    case 'top':    return 'bottom'
    default:       return 'auto'
  }
}
