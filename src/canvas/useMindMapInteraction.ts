/**
 * Keyboard interaction for mind map mode.
 *
 * Tab    → add a child node below/right of selected node
 * Enter  → add a sibling node (same parent, same level)
 * Delete → remove selected node and its entire subtree
 *
 * All shape mutations go through canvasStore history so they are undoable.
 */

import { useCallback } from 'react'
import { useCanvasStore, nanoid, makeConnectorPayload } from '../store/canvasStore'
import { useMindMapStore } from '../store/mindMapStore'
import { computeMindMapLayout } from '../lib/mindMapLayout'
import type { ConnectorEndpoint, RoundedRectShape } from '../lib/types'

// Default node size
const NODE_W = 140
const NODE_H = 44

// Default fill/stroke for new nodes
const NODE_FILL   = '#ffffff'
const NODE_STROKE = '#1a1a2e'

function isEditingText(): boolean {
  const t = document.activeElement as HTMLElement | null
  return !!(t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable))
}

/** Make a rounded-rect mind map node payload */
function makeNodePayload(x: number, y: number): Omit<RoundedRectShape, 'id'> {
  return {
    type: 'rounded-rect',
    x, y, width: NODE_W, height: NODE_H,
    fill: NODE_FILL, stroke: NODE_STROKE,
    text: '', fontSize: 14, align: 'center',
  }
}

export function useMindMapInteraction() {
  const onMindMapKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isEditingText()) return
    const { active } = useMindMapStore.getState()
    if (!active) return

    const { selection } = useCanvasStore.getState()
    if (!selection.id) return

    if (e.key === 'Tab') {
      e.preventDefault()
      addChildNode(selection.id)
      return
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      addSiblingNode(selection.id)
      return
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      deleteSubtree(selection.id)
      return
    }
  }, [])

  return { onMindMapKeyDown }
}

// ---------------------------------------------------------------------------
// Add child
// ---------------------------------------------------------------------------

export function addChildNode(parentId: string): void {
  const { history, _addShapeRaw, _removeShapeRaw, shapeMap, setSelection, startEditing } =
    useCanvasStore.getState()
  const { setParent, removeNode } = useMindMapStore.getState()
  const parent = shapeMap[parentId]
  if (!parent || parent.type === 'connector') return

  const newId = nanoid()
  const connId = nanoid()

  // Initial position — will be corrected by tidy layout immediately after
  const newShape: RoundedRectShape = {
    ...makeNodePayload(parent.x + parent.width + 60, parent.y),
    id: newId,
  }
  const fromEp: ConnectorEndpoint = { shapeId: parentId, anchor: 'right', x: 0, y: 0 }
  const toEp:   ConnectorEndpoint = { shapeId: newId,    anchor: 'left',  x: 0, y: 0 }
  const connector = { id: connId, ...makeConnectorPayload(fromEp, toEp), routing: 'curved' as const }

  history.push({
    label: 'mindmap add child',
    do: () => {
      _addShapeRaw(newShape)
      _addShapeRaw(connector)
      setParent(newId, parentId)
      runTidyLayout()
    },
    undo: () => {
      _removeShapeRaw(connId)
      _removeShapeRaw(newId)
      removeNode(newId)
      runTidyLayout()
    },
  })
  useCanvasStore.setState({})

  setSelection(newId)
  // Start editing immediately — the user just created this node
  setTimeout(() => startEditing(newId), 16)
}

// ---------------------------------------------------------------------------
// Add sibling
// ---------------------------------------------------------------------------

export function addSiblingNode(nodeId: string): void {
  const { getParentId, rootId } = useMindMapStore.getState()
  const parentId = getParentId(nodeId)

  // If selected node is root, add a child instead
  if (!parentId || nodeId === rootId) {
    addChildNode(nodeId)
    return
  }
  addChildNode(parentId)
}

// ---------------------------------------------------------------------------
// Delete node + subtree
// ---------------------------------------------------------------------------

export function deleteSubtree(nodeId: string): void {
  const { rootId, removeNode } = useMindMapStore.getState()
  if (nodeId === rootId) return // don't delete the root

  const { history, _addShapeRaw, _removeShapeRaw, shapeMap } =
    useCanvasStore.getState()

  // Collect all shape ids to remove (node + descendants + their connectors)
  const allNodeIds = collectSubtreeIds(nodeId)
  const connectorIds: string[] = []
  for (const el of Object.values(shapeMap)) {
    if (el.type !== 'connector') continue
    if (
      (el.from.shapeId && allNodeIds.includes(el.from.shapeId)) ||
      (el.to.shapeId   && allNodeIds.includes(el.to.shapeId))
    ) {
      connectorIds.push(el.id)
    }
  }

  // Also find the connector from parent to this node
  const parentConnectors: string[] = []
  for (const el of Object.values(shapeMap)) {
    if (el.type !== 'connector') continue
    if (el.to.shapeId === nodeId || el.from.shapeId === nodeId) {
      if (!connectorIds.includes(el.id)) parentConnectors.push(el.id)
    }
  }

  const toRemoveShapes  = allNodeIds.map((id) => shapeMap[id]).filter(Boolean)
  const toRemoveConns   = [...connectorIds, ...parentConnectors].map((id) => shapeMap[id]).filter(Boolean)
  const toRemoveAll     = [...toRemoveShapes, ...toRemoveConns].filter((s): s is NonNullable<typeof s> => !!s)
  const parentId        = useMindMapStore.getState().getParentId(nodeId)

  history.push({
    label: 'mindmap delete subtree',
    do: () => {
      for (const s of toRemoveAll) _removeShapeRaw(s.id)
      for (const id of allNodeIds) removeNode(id)
      runTidyLayout()
    },
    undo: () => {
      for (const s of toRemoveAll) _addShapeRaw(s)
      for (const id of allNodeIds) {
        const pid = id === nodeId ? (parentId ?? '') : (useMindMapStore.getState().getParentId(id) ?? '')
        useMindMapStore.getState().setParent(id, pid)
      }
      runTidyLayout()
    },
  })
  useCanvasStore.setState({})
}

function collectSubtreeIds(nodeId: string): string[] {
  const { getChildIds } = useMindMapStore.getState()
  const result: string[] = [nodeId]
  for (const cid of getChildIds(nodeId)) {
    result.push(...collectSubtreeIds(cid))
  }
  return result
}

// ---------------------------------------------------------------------------
// Tidy layout — re-arrange all mind map nodes
// ---------------------------------------------------------------------------

export function runTidyLayout(): void {
  const { rootId, parentMap, collapsed } = useMindMapStore.getState()
  if (!rootId) return

  const { shapeMap, _updateShapeRaw } = useCanvasStore.getState()

  // Build MindMapNode list
  const nodes = Object.keys(parentMap).map((id) => {
    const s = shapeMap[id]
    if (!s || s.type === 'connector') return null
    return {
      id,
      parentId: parentMap[id] === '' ? null : (parentMap[id] ?? null),
      width:  s.width,
      height: s.height,
      collapsed: collapsed.has(id),
    }
  }).filter((n): n is NonNullable<typeof n> => n !== null)

  const root = shapeMap[rootId]
  if (!root || root.type === 'connector') return

  const rootCX = root.x + root.width  / 2
  const rootCY = root.y + root.height / 2

  const { positions } = computeMindMapLayout(nodes, rootCX, rootCY)

  for (const [id, pos] of positions) {
    if (id === rootId) continue  // don't move the root
    _updateShapeRaw(id, { x: pos.x, y: pos.y })
  }
}
