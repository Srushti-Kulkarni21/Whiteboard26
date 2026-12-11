/**
 * Connector tool interaction logic.
 *
 * Handles:
 *   - Drawing a new connector by dragging from one anchor to another
 *   - Dragging either endpoint to re-attach
 *   - Clicking a connector to select it
 *   - Double-click / Enter to edit connector label
 */

import { useRef, useCallback } from 'react'
import { useCanvasStore, makeConnectorPayload } from '../store/canvasStore'
import { screenToWorld } from '../lib/transform'
import { hitTestConnector, snapToAnchor, routeConnector } from '../lib/connectorGeometry'
import type { ConnectorShape, ConnectorEndpoint, ShapePatch } from '../lib/types'

interface DragState {
  type: 'draw' | 'move-endpoint'
  startScreenX: number
  startScreenY: number
  // draw
  fromEndpoint?: ConnectorEndpoint
  draftId?: string
  // move-endpoint
  connectorId?: string
  endpointKey?: 'from' | 'to'
  otherShapeId?: string | null
}

export interface ConnectorInteractionState {
  /** Shape id being hovered (for anchor highlights). */
  hoverShapeId: string | null
}

export function useConnectorInteraction() {
  const drag        = useRef<DragState | null>(null)
  const hoverShapeRef = useRef<string | null>(null)

  // -------------------------------------------------------------------------
  // Hover — find shape under cursor for anchor highlights
  // -------------------------------------------------------------------------
  const onConnectorPointerMove = useCallback((
    sx: number, sy: number,
    setHoverShapeId: (id: string | null) => void,
  ) => {
    const { viewport, shapeMap, shapeIds } = useCanvasStore.getState()
    const world = screenToWorld(sx, sy, viewport)

    if (drag.current?.type === 'draw' || drag.current?.type === 'move-endpoint') {
      // Live update the draft connector endpoint
      const snap = snapToAnchor(world, shapeMap,
        drag.current.type === 'move-endpoint' ? drag.current.otherShapeId ?? undefined : undefined,
      )
      const ep: ConnectorEndpoint = { shapeId: snap.shapeId, anchor: snap.anchor, x: snap.point.x, y: snap.point.y }

      if (drag.current.type === 'draw' && drag.current.draftId) {
        useCanvasStore.getState().updateShape(drag.current.draftId, { to: ep } as ShapePatch)
      }
      if (drag.current.type === 'move-endpoint' && drag.current.connectorId) {
        const key = drag.current.endpointKey!
        useCanvasStore.getState().updateShape(drag.current.connectorId, { [key]: ep } as ShapePatch)
      }
      setHoverShapeId(snap.shapeId)
      hoverShapeRef.current = snap.shapeId
      return
    }

    // Find hovered shape for anchor highlights
    let found: string | null = null
    for (let i = shapeIds.length - 1; i >= 0; i--) {
      const s = shapeMap[shapeIds[i]!]
      if (!s || s.type === 'connector') continue
      if (
        world.x >= s.x && world.x <= s.x + s.width &&
        world.y >= s.y && world.y <= s.y + s.height
      ) {
        found = s.id
        break
      }
    }
    if (found !== hoverShapeRef.current) {
      hoverShapeRef.current = found
      setHoverShapeId(found)
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer down — start drawing or moving endpoint
  // -------------------------------------------------------------------------
  const onConnectorPointerDown = useCallback((
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)

    const { viewport, shapeMap, shapeIds, setSelection, commitAdd } = useCanvasStore.getState()
    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const world = screenToWorld(sx, sy, viewport)

    // Check if clicking near an existing connector endpoint (to drag it)
    const selectedId = useCanvasStore.getState().selection.id
    if (selectedId) {
      const sel = shapeMap[selectedId]
      if (sel?.type === 'connector') {
        const { points } = routeConnector(sel, shapeMap)
        const fromWorldX = points[0]!; const fromWorldY = points[1]!
        const toWorldX = points[points.length - 2]!; const toWorldY = points[points.length - 1]!
        const hit = 20 / viewport.zoom
        if (Math.hypot(world.x - fromWorldX, world.y - fromWorldY) < hit) {
          drag.current = {
            type: 'move-endpoint',
            startScreenX: sx, startScreenY: sy,
            connectorId: sel.id,
            endpointKey: 'from',
            otherShapeId: sel.to.shapeId,
          }
          return
        }
        // Check to endpoint
        const toPt = { x: toWorldX, y: toWorldY }
        if (Math.hypot(world.x - toPt.x, world.y - toPt.y) < hit) {
          drag.current = {
            type: 'move-endpoint',
            startScreenX: sx, startScreenY: sy,
            connectorId: sel.id,
            endpointKey: 'to',
            otherShapeId: sel.from.shapeId,
          }
          return
        }
      }
    }

    // Check if clicking on a connector line (to select it)
    for (let i = shapeIds.length - 1; i >= 0; i--) {
      const s = shapeMap[shapeIds[i]!]
      if (!s || s.type !== 'connector') continue
      if (hitTestConnector(s, shapeMap, world)) {
        setSelection(s.id)
        return
      }
    }

    // Start drawing a new connector from the nearest anchor
    const snap = snapToAnchor(world, shapeMap)
    const fromEp: ConnectorEndpoint = {
      shapeId: snap.shapeId,
      anchor: snap.anchor,
      x: snap.point.x,
      y: snap.point.y,
    }
    const toEp: ConnectorEndpoint = { shapeId: null, anchor: 'auto', x: world.x, y: world.y }

    const draftId = commitAdd(makeConnectorPayload(fromEp, toEp))
    setSelection(draftId)

    drag.current = {
      type: 'draw',
      startScreenX: sx, startScreenY: sy,
      fromEndpoint: fromEp,
      draftId,
    }
  }, [])

  // -------------------------------------------------------------------------
  // Pointer up — commit
  // -------------------------------------------------------------------------
  const onConnectorPointerUp = useCallback((
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!drag.current) return
    const d = drag.current
    drag.current = null

    const { viewport, shapeMap, commitShape, commitDelete, setSelection } = useCanvasStore.getState()
    const rect  = e.currentTarget.getBoundingClientRect()
    const sx    = e.clientX - rect.left
    const sy    = e.clientY - rect.top
    const world = screenToWorld(sx, sy, viewport)

    if (d.type === 'draw' && d.draftId) {
      const snap = snapToAnchor(world, shapeMap, d.fromEndpoint?.shapeId ?? undefined)
      const toEp: ConnectorEndpoint = { shapeId: snap.shapeId, anchor: snap.anchor, x: snap.point.x, y: snap.point.y }

      // Too short — delete the draft
      const dxS = Math.abs(sx - d.startScreenX)
      const dyS = Math.abs(sy - d.startScreenY)
      if (dxS < 8 && dyS < 8) {
        commitDelete(d.draftId)
        setSelection(null)
        return
      }

      // Commit final to-endpoint
      commitShape(d.draftId, { to: toEp } as Parameters<typeof commitShape>[1])
      return
    }

    if (d.type === 'move-endpoint' && d.connectorId) {
      const connector = shapeMap[d.connectorId] as ConnectorShape | undefined
      if (!connector) return
      const snap = snapToAnchor(world, shapeMap, d.otherShapeId ?? undefined)
      const ep: ConnectorEndpoint = { shapeId: snap.shapeId, anchor: snap.anchor, x: snap.point.x, y: snap.point.y }
      commitShape(d.connectorId, { [d.endpointKey!]: ep } as Parameters<typeof commitShape>[1])
    }
  }, [])

  return { onConnectorPointerDown, onConnectorPointerMove, onConnectorPointerUp }
}
